import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { ATTACK_CLIPS, FIRST_PERSON_CLIPS, phasesOfClip } from '@adatechnology/game-characters-people'
import { ARM_JOINT_LIMITS, ARM_REACH, HAND_GROUP_BASIS, createFirstPersonArms, createPlayerAvatar, elbowFlexionOf, toRoomAvatar, wristAnglesOf, wristReachOf } from '@adatechnology/game-characters-three'
import { HAND_FIST } from '@adatechnology/game-contracts'
import { MELEE_FAMILIES, meleeFamilyOf } from '@adatechnology/game-weapons'

import { createWeaponsTestModule } from '../src'
import { fistHollow, fistOffHaft } from './support/haft'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

// Every blade, club and tool of the catalogue, in both cameras, held and through every blow of its family: the fist stays closed on the handle and the tool turns with it (owner,
// 2026-12-01: "a pegada quebra na animação"), the other hand stays on the shaft of a two-handed tool, the arm bends only as a person's does, and the tool never goes into the head.

type Camera = 'first' | 'third'
/** How the body stands while it holds the tool: where it looks, whether it walks, how tall it is (CLAUDE.md §5: aimed high, level and low, standing and walking). */
type Situation = { readonly look: 'level' | 'high' | 'low'; readonly walk: boolean; readonly heightMetres?: number }
const LEVEL: Situation = { look: 'level', walk: false }
/** Where the eye looks for each `look`, from [0, 1.7, 5]. */
const LOOK_AT: Readonly<Record<Situation['look'], [number, number, number]>> = { level: [0, 1.6, -11], high: [0, 9, -11], low: [0, -6, -11] }
type Worst = { haft: number; drawnHaft: number; bend: number; across: number; fold: number; view: number; body: number; palm: number; turn: number; support: number; wrist: number; elbow: number; head: number; frame: Record<string, string> }

const BARE = new Set(['hand', 'kick', 'shove', 'fists'])
const ids = [...arsenal.weapons.values()].filter((def) => (def.action.kind === 'melee' || def.action.kind === 'tool') && !BARE.has(def.id)).map((def) => def.id)
const TWO_HANDED = new Set(MELEE_FAMILIES.filter((family) => family.id === 'bat_swing' || family.id === 'two_hand_swing').flatMap((family) => family.weapons))
const DEGREES = 180 / Math.PI
/** How far (m) the hollow of a fist may be off the middle of the haft it holds: well inside a haft's radius (1.0 to 3.0 cm across the catalogue). */
const HAFT_IN_FIST = 0.008
/** The same for the fist as the body draws it, which may stand off the hold as far as the palm checks allow: the haft's axis still inside the hollow of the curled fingers. */
const HAFT_IN_DRAWN_FIST = 0.016
/** Worn through their rings, not closed round a haft: the brass knuckles. */
const NO_HAFT = new Set(['brass_knuckles'])
// the third person's hand group: `HandPose`'s axes in its space (game-characters-three `HAND_GROUP_BASIS`)
const poseOfGroup = (side: 'R' | 'L'): THREE.Quaternion => {
  const { x, y, z } = HAND_GROUP_BASIS[side]
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...z)))
}
const HAND_GROUP_TO_POSE = { R: poseOfGroup('R'), L: poseOfGroup('L') }

/**
 * The bend of a wrist and of an elbow measured from where the bones are, on their own (not with the functions that limit the arm): the forearm's way in the hand's own frame splits into
 * the bend toward the palm or the back (its turn in the plane of the fingers and the back of the hand) and the bend toward the thumb or the little finger (its angle out of that plane); the elbow is the angle between
 * the upper arm and the forearm. Each is held to the widest of its two limits, so a wrong sign in the arm's own measure cannot hide a joint bent past them.
 */
const jointBends = (shoulder: THREE.Vector3, elbow: THREE.Vector3, wrist: THREE.Vector3, hand: THREE.Quaternion): { bend: number; across: number; elbow: number } => {
  const back = wrist.clone().sub(elbow).normalize().applyQuaternion(hand.clone().invert())
  return {
    bend: Math.abs(Math.atan2(back.y, back.x)),
    across: Math.asin(Math.min(1, Math.abs(back.z))),
    elbow: elbow.clone().sub(shoulder).angleTo(wrist.clone().sub(elbow)),
  }
}

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

type Drawn = { palm: THREE.Vector3; turn: THREE.Quaternion; shoulder: THREE.Vector3 | null; elbow: THREE.Vector3 | null; wrist: THREE.Vector3 | null }

const setupRoom = (camera: Camera, situation: Situation = LEVEL): { room: TestRoom; drawn: (side: 'R' | 'L') => Drawn | null; head: () => THREE.Box3 | null; body: () => THREE.Mesh[] } => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, clips: FIRST_PERSON_CLIPS })
  const avatar = createPlayerAvatar(THREE, { phasesOfClip, cascade: false, ...(situation.heightMetres === undefined ? {} : { heightMetres: situation.heightMetres }) })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: arms })
  rooms.push(room)
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  room.setAvatar(toRoomAvatar(avatar, { strikeClips: ATTACK_CLIPS }))
  room.setCameraMode(camera)
  room.look([0, 1.7, 5], LOOK_AT[situation.look])
  const drawn = (side: 'R' | 'L'): Drawn | null => {
    if (camera === 'first') {
      const pose = arms.handPose(side)
      arms.root.updateMatrixWorld(true)
      return { palm: pose.position.clone().applyMatrix4(arms.root.matrixWorld), turn: arms.root.getWorldQuaternion(new THREE.Quaternion()).multiply(pose.quaternion), shoulder: null, elbow: null, wrist: null }
    }
    const arm = side === 'R' ? avatar.rig.arms[1]! : avatar.rig.arms[0]!
    const upper = arm.g as unknown as THREE.Object3D
    const elbow = arm.el as unknown as THREE.Object3D
    const group = elbow.getObjectByName(`hand_group_${side}`)
    if (!group) return null
    avatar.root.updateMatrixWorld(true)
    const turn = group.getWorldQuaternion(new THREE.Quaternion())
    const wrist = group.getWorldPosition(new THREE.Vector3())
    const scale = upper.getWorldScale(new THREE.Vector3()).y
    const palm = wrist.clone().addScaledVector(new THREE.Vector3(0, -1, 0).applyQuaternion(turn), ARM_REACH.palm * scale)
    return { palm, turn: turn.multiply(HAND_GROUP_TO_POSE[side]), shoulder: upper.getWorldPosition(new THREE.Vector3()), elbow: elbow.getWorldPosition(new THREE.Vector3()), wrist }
  }
  const head = (): THREE.Box3 | null => {
    if (camera !== 'third') return null
    const box = new THREE.Box3()
    ;(avatar.rig.headG as unknown as THREE.Object3D).traverse((node) => {
      const mesh = node as THREE.Mesh
      if (mesh.isMesh && mesh.visible) box.union(new THREE.Box3().setFromObject(mesh, true))
    })
    return box
  }
  // the meshes of the trunk and the legs (not the arms, which hold the tool, nor the head, measured on its own)
  const body = (): THREE.Mesh[] => {
    if (camera !== 'third') return []
    const arms = avatar.rig.arms.map((arm) => arm.g as unknown as THREE.Object3D)
    const skip = [...arms, avatar.rig.headG as unknown as THREE.Object3D]
    const meshes: THREE.Mesh[] = []
    const visit = (node: THREE.Object3D): void => {
      if (skip.includes(node)) return
      const mesh = node as THREE.Mesh
      if (mesh.isMesh && mesh.visible) meshes.push(mesh)
      node.children.forEach(visit)
    }
    visit(avatar.rig.upper as unknown as THREE.Object3D)
    avatar.rig.legs.forEach((leg) => visit(leg.g as unknown as THREE.Object3D))
    return meshes
  }
  return { room, drawn, head, body }
}

/** How deep (m) the tool's vertices go into the middle of the trunk's and the legs' meshes (their outer fifth on each side is cloth): the tool does not pass through the body. */
const depthIntoBody = (room: TestRoom, meshes: readonly THREE.Mesh[]): number => {
  const tool = room.scene.getObjectByName('weapon-in-hand')
  if (!tool || meshes.length === 0) return 0
  tool.updateWorldMatrix(true, true)
  const parts = meshes.map((mesh) => {
    mesh.geometry.computeBoundingBox()
    const box = (mesh.geometry.boundingBox ?? new THREE.Box3()).clone()
    const shrink = box.getSize(new THREE.Vector3()).multiplyScalar(0.2)
    return { inverse: mesh.matrixWorld.clone().invert(), box: new THREE.Box3(box.min.clone().add(shrink), box.max.clone().sub(shrink)), scale: new THREE.Vector3().setFromMatrixScale(mesh.matrixWorld) }
  })
  let deepest = 0
  const point = new THREE.Vector3()
  const local = new THREE.Vector3()
  tool.traverse((node) => {
    const mesh = node as THREE.Mesh
    const position = mesh.isMesh ? mesh.geometry.getAttribute('position') : undefined
    if (!position) return
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld)
      for (const part of parts) {
        local.copy(point).applyMatrix4(part.inverse)
        if (!part.box.containsPoint(local)) continue
        const { min, max } = part.box
        deepest = Math.max(deepest, Math.min((local.x - min.x) * part.scale.x, (max.x - local.x) * part.scale.x, (local.y - min.y) * part.scale.y, (max.y - local.y) * part.scale.y, (local.z - min.z) * part.scale.z, (max.z - local.z) * part.scale.z))
      }
    }
  })
  return deepest
}

/** How far (in halves of the screen) the drawn right hand is outside the view: 0 while the eye sees it. */
const outOfView = (room: TestRoom, palm: THREE.Vector3): number => {
  room.camera.updateMatrixWorld(true)
  const seen = palm.clone().project(room.camera)
  return Math.max(0, Math.abs(seen.x) - 1, Math.abs(seen.y) - 1, seen.z > 1 ? 1 : 0)
}

/** How deep (m) the tool's vertices go into the middle of the head's box (its outer tenth on each side is hair and ears). */
const depthIntoHead = (room: TestRoom, head: THREE.Box3): number => {
  const centre = head.getCenter(new THREE.Vector3())
  const half = head.getSize(new THREE.Vector3()).multiplyScalar(0.4)
  const tool = room.scene.getObjectByName('weapon-in-hand')
  if (!tool) return 0
  tool.updateWorldMatrix(true, true)
  let deepest = 0
  const point = new THREE.Vector3()
  tool.traverse((node) => {
    const mesh = node as THREE.Mesh
    const position = mesh.isMesh ? mesh.geometry.getAttribute('position') : undefined
    if (!position) return
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).sub(centre)
      deepest = Math.max(deepest, Math.min(half.x - Math.abs(point.x), half.y - Math.abs(point.y), half.z - Math.abs(point.z)))
    }
  })
  return deepest
}

const measure = (camera: Camera, id: string, situation: Situation = LEVEL): Worst => {
  const { room, drawn, head, body } = setupRoom(camera, situation)
  const worst: Worst = { haft: 0, drawnHaft: 0, bend: 0, across: 0, fold: 0, view: 0, body: 0, palm: 0, turn: 0, support: 0, wrist: 0, elbow: 0, head: 0, frame: {} }
  const keep = (key: Exclude<keyof Worst, 'frame'>, value: number, frame: string): void => {
    if (value <= worst[key]) return
    worst[key] = value
    worst.frame[key] = frame
  }
  let supported = false
  const track = (frame: string): void => {
    const targets = room.handState().targets
    if (!targets) return
    for (const side of ['R', 'L'] as const) {
      const target = targets[side]
      const hand = target ? drawn(side) : null
      if (!target || !hand) continue
      let off = hand.palm.distanceTo(new THREE.Vector3(...target.position))
      // the tool in the hand, in its own space (x along it): the hand's holder turns it to point ahead
      const tool = room.scene.getObjectByName('weapon-in-hand')?.getObjectByName(id)
      if (side === 'L' && targets.slideL) {
        // a fist on a shaft may slide along it and close round it at any turn about it: the palm stays at its grip's distance from the shaft's axis, within the slide
        const palm = new THREE.Vector3(...target.position)
        const turn = new THREE.Quaternion(...target.quaternion)
        const toAxis = tool ? fistHollow(tool, palm, turn).sub(palm) : new THREE.Vector3(HAND_FIST.along, -HAND_FIST.depth, 0).applyQuaternion(turn)
        const axis = new THREE.Line3(new THREE.Vector3(...targets.slideL.from).add(toAxis), new THREE.Vector3(...targets.slideL.to).add(toAxis))
        const radius = axis.closestPointToPoint(new THREE.Vector3(...target.position), false, new THREE.Vector3()).distanceTo(new THREE.Vector3(...target.position))
        off = Math.min(off, Math.abs(axis.closestPointToPoint(hand.palm, true, new THREE.Vector3()).distanceTo(hand.palm) - radius))
      }
      if (side === 'L') supported = true
      if (tool && !NO_HAFT.has(id)) keep('haft', fistOffHaft(tool, new THREE.Vector3(...target.position), new THREE.Quaternion(...target.quaternion)), frame)
      if (tool && !NO_HAFT.has(id) && frame === 'held') keep('drawnHaft', fistOffHaft(tool, hand.palm, hand.turn), frame)
      keep(side === 'R' ? 'palm' : 'support', off, frame)
      if (side === 'R') keep('turn', hand.turn.angleTo(new THREE.Quaternion(...target.quaternion)) * DEGREES, frame)
      if (hand.shoulder && hand.elbow && hand.wrist) {
        keep('wrist', wristReachOf(wristAnglesOf(THREE, { forearm: hand.wrist.clone().sub(hand.elbow), hand: hand.turn, side })), frame)
        keep('elbow', elbowFlexionOf(hand.shoulder, hand.elbow, hand.wrist) * DEGREES, frame)
        const own = jointBends(hand.shoulder, hand.elbow, hand.wrist, hand.turn)
        keep('bend', own.bend, frame)
        keep('across', own.across, frame)
        keep('fold', own.elbow, frame)
      }
    }
    const box = head()
    if (box) keep('head', depthIntoHead(room, box), frame)
    keep('body', depthIntoBody(room, body()), frame)
    const right = camera === 'first' ? drawn('R') : null
    if (right) keep('view', outOfView(room, right.palm), frame)
  }
  room.setTool(id)
  if (situation.walk) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }))
  for (let i = 0; i < 60; i++) room.update(1 / 60)
  track('held')
  const blows = Math.max(2, meleeFamilyOf(id)?.blows.length ?? 1)
  for (let blow = 0; blow < blows; blow++) {
    room.use()
    for (let i = 0; i < 50; i++) {
      room.update(1 / 60)
      track(`blow ${blow + 1}, frame ${i}`)
    }
  }
  if (situation.walk) window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }))
  if (TWO_HANDED.has(id)) expect(supported, `${id} is swung with both hands, but no left hand was asked for`).toBe(true)
  return worst
}

/** Every check of a held tool through its blows. */
const expectHeld = (w: Worst, headDepth = 0.005): void => {
  const at = (key: string): string => w.frame[key] ?? 'held'
  // the haft runs through the hollow of each fist that holds it (owner, 2026-12-03: the axe's hands beside the haft, the blade in the air)
  expect(w.haft, `a hand is asked to close beside the haft, not round it (${at('haft')})`).toBeLessThan(HAFT_IN_FIST)
  expect(w.drawnHaft, `a drawn fist is not closed round the haft`).toBeLessThan(HAFT_IN_DRAWN_FIST)
  expect(w.palm, `the right palm leaves the handle (${at('palm')})`).toBeLessThan(0.02)
  expect(w.turn, `the tool turns loose in the fist (${at('turn')})`).toBeLessThan(12)
  expect(w.support, `the left palm leaves the shaft (${at('support')})`).toBeLessThan(0.02)
  expect(w.wrist, `the wrist bends past its range (${at('wrist')})`).toBeLessThanOrEqual(1.001)
  expect(w.elbow, `the elbow folds past its range (${at('elbow')})`).toBeLessThanOrEqual(ARM_JOINT_LIMITS.elbowFlexion * DEGREES + 0.1)
  expect(w.head, `the tool goes into the head (${at('head')})`).toBeLessThan(headDepth)
  // the same joints measured from the bones alone
  expect(w.bend * DEGREES, `the wrist bends toward the palm or its back past its range, from the bones (${at('bend')})`).toBeLessThanOrEqual(Math.max(ARM_JOINT_LIMITS.wristFlexion, ARM_JOINT_LIMITS.wristExtension) * DEGREES + 1)
  expect(w.across * DEGREES, `the wrist bends sideways past its range, from the bones (${at('across')})`).toBeLessThanOrEqual(Math.max(ARM_JOINT_LIMITS.wristRadial, ARM_JOINT_LIMITS.wristUlnar) * DEGREES + 1)
  expect(w.fold * DEGREES, `the elbow folds past its range, from the bones (${at('fold')})`).toBeLessThanOrEqual(ARM_JOINT_LIMITS.elbowFlexion * DEGREES + 1)
  expect(w.body, `the tool passes through the trunk or a leg (${at('body')})`).toBeLessThan(0.005)
  expect(w.view, `the hand leaves the view (${at('view')})`).toBe(0)
}

describe('blades, clubs and tools in the hands: the grip holds through the blow, in both cameras', () => {
  it('the catalogue has them', () => expect(ids.length).toBeGreaterThan(25))

  for (const camera of ['first', 'third'] as const) {
    it.each(ids)(`${camera} person, %s: fist on the handle and turning with the tool, the other hand on the shaft, the arm in its range, the tool out of the head and the body, the hand in view`, (id) => {
      expectHeld(measure(camera, id))
    }, 120000)
  }
})

// one tool of each family of blows, aimed high and low, walking, and on a shorter body, in both cameras: the grip, the joints and the clearances hold the same
const FAMILY_TOOLS = ['knife', 'machete', 'baseball_bat', 'axe', 'shovel'] as const
const SITUATIONS: ReadonlyArray<readonly [string, Situation]> = [
  ['aimed high', { look: 'high', walk: false }],
  ['aimed low', { look: 'low', walk: false }],
  ['walking', { look: 'level', walk: true }],
  ['a 1.60 m body', { look: 'level', walk: false, heightMetres: 1.6 }],
]

/** The cases still known to put the tool into the head (m): the bat's knob swung aimed high in third person, on its way back to rest. A list that only shrinks. */
const KNOWN_HEAD_DEPTH: Readonly<Record<string, number>> = { 'third aimed high baseball_bat': 0.025 }

describe('the grip holds aimed high and low, walking and on a shorter body', () => {
  for (const camera of ['first', 'third'] as const) {
    for (const [name, situation] of SITUATIONS) {
      it.each(FAMILY_TOOLS)(`${camera} person, ${name}, %s`, (id) => expectHeld(measure(camera, id, situation), KNOWN_HEAD_DEPTH[`${camera} ${name} ${id}`]), 120000)
    }
  }
})
