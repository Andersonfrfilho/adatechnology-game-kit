import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { ATTACK_CLIPS, FIRST_PERSON_CLIPS } from '@adatechnology/game-characters-people'
import { ARM_JOINT_LIMITS, createFirstPersonArms, createPlayerAvatar, elbowFlexionOf, toRoomAvatar, wristAnglesOf, wristReachOf } from '@adatechnology/game-characters-three'
import { MELEE_FAMILIES, meleeFamilyOf } from '@adatechnology/game-weapons'

import { createWeaponsTestModule } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

// Every blade, club and tool of the catalogue, in both cameras, held and through every blow of its family: the fist stays closed on the handle and the tool turns with it (owner,
// 2026-12-01: "a pegada quebra na animação"), the other hand stays on the shaft of a two-handed tool, the arm bends only as a person's does, and the tool never goes into the head.

type Camera = 'first' | 'third'
type Worst = { view: number; body: number; palm: number; turn: number; support: number; wrist: number; elbow: number; head: number; frame: Record<string, string> }

const BARE = new Set(['hand', 'kick', 'shove', 'fists'])
const ids = [...arsenal.weapons.values()].filter((def) => (def.action.kind === 'melee' || def.action.kind === 'tool') && !BARE.has(def.id)).map((def) => def.id)
const TWO_HANDED = new Set(MELEE_FAMILIES.filter((family) => family.id === 'bat_swing' || family.id === 'two_hand_swing').flatMap((family) => family.weapons))
const DEGREES = 180 / Math.PI
/** The palm of the rich body: from the wrist joint to the middle of the palm (game-characters-three `ARM_REACH.palm`). */
const PALM = 0.042
// the third person's hand group: `HandPose`'s axes in its space (game-characters-three player/arm-reach.ts `handBasis`)
const HAND_GROUP_TO_POSE = {
  R: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1))),
  L: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1))),
}

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

type Drawn = { palm: THREE.Vector3; turn: THREE.Quaternion; shoulder: THREE.Vector3 | null; elbow: THREE.Vector3 | null; wrist: THREE.Vector3 | null }

const setupRoom = (camera: Camera): { room: TestRoom; drawn: (side: 'R' | 'L') => Drawn | null; head: () => THREE.Box3 | null; body: () => THREE.Mesh[] } => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, clips: FIRST_PERSON_CLIPS })
  const avatar = createPlayerAvatar(THREE, { cascade: false })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: arms })
  rooms.push(room)
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  room.setAvatar(toRoomAvatar(avatar, { strikeClips: ATTACK_CLIPS }))
  room.setCameraMode(camera)
  room.look([0, 1.7, 5], [0, 1.6, -11])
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
    const palm = wrist.clone().addScaledVector(new THREE.Vector3(0, -1, 0).applyQuaternion(turn), PALM * scale)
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

const measure = (camera: Camera, id: string): Worst => {
  const { room, drawn, head, body } = setupRoom(camera)
  const worst: Worst = { view: 0, body: 0, palm: 0, turn: 0, support: 0, wrist: 0, elbow: 0, head: 0, frame: {} }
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
      if (side === 'L' && targets.slideL) {
        const shaft = new THREE.Line3(new THREE.Vector3(...targets.slideL.from), new THREE.Vector3(...targets.slideL.to))
        off = Math.min(off, shaft.closestPointToPoint(hand.palm, true, new THREE.Vector3()).distanceTo(hand.palm))
      }
      if (side === 'L') supported = true
      keep(side === 'R' ? 'palm' : 'support', off, frame)
      if (side === 'R') keep('turn', hand.turn.angleTo(new THREE.Quaternion(...target.quaternion)) * DEGREES, frame)
      if (hand.shoulder && hand.elbow && hand.wrist) {
        keep('wrist', wristReachOf(wristAnglesOf(THREE, { forearm: hand.wrist.clone().sub(hand.elbow), hand: hand.turn, side })), frame)
        keep('elbow', elbowFlexionOf(hand.shoulder, hand.elbow, hand.wrist) * DEGREES, frame)
      }
    }
    const box = head()
    if (box) keep('head', depthIntoHead(room, box), frame)
    keep('body', depthIntoBody(room, body()), frame)
    const right = camera === 'first' ? drawn('R') : null
    if (right) keep('view', outOfView(room, right.palm), frame)
  }
  room.setTool(id)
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
  if (TWO_HANDED.has(id)) expect(supported, `${id} is swung with both hands, but no left hand was asked for`).toBe(true)
  return worst
}

describe('blades, clubs and tools in the hands: the grip holds through the blow, in both cameras', () => {
  it('the catalogue has them', () => expect(ids.length).toBeGreaterThan(25))

  for (const camera of ['first', 'third'] as const) {
    it.each(ids)(`${camera} person, %s: fist on the handle and turning with the tool, the other hand on the shaft, the arm in its range, the tool out of the head and the body, the hand in view`, (id) => {
      const w = measure(camera, id)
      const at = (key: string): string => w.frame[key] ?? 'held'
      expect(w.palm, `the right palm leaves the handle (${at('palm')})`).toBeLessThan(0.02)
      expect(w.turn, `the tool turns loose in the fist (${at('turn')})`).toBeLessThan(12)
      expect(w.support, `the left palm leaves the shaft (${at('support')})`).toBeLessThan(0.02)
      expect(w.wrist, `the wrist bends past its range (${at('wrist')})`).toBeLessThanOrEqual(1.001)
      expect(w.elbow, `the elbow folds past its range (${at('elbow')})`).toBeLessThanOrEqual(ARM_JOINT_LIMITS.elbowFlexion * DEGREES + 0.1)
      expect(w.head, `the tool goes into the head (${at('head')})`).toBeLessThan(0.005)
      expect(w.body, `the tool passes through the trunk or a leg (${at('body')})`).toBeLessThan(0.005)
      expect(w.view, `the hand leaves the view (${at('view')})`).toBe(0)
    }, 120000)
  }
})
