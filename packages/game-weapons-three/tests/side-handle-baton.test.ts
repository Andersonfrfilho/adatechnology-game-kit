/**
 * The police baton is a side-handle baton, a tonfa (owner, 2026-12-08: it was held by its shaft like a bat). The fist closes round the handle that stands out of the shaft's side (the
 * part its model marks, `holdPart`), the long arm lies along the outside of the forearm toward the elbow and the short end sticks out ahead of the fist; its blows are its own: a jab
 * with the short end, then the flip-out swing with the long arm spun out round the handle. In both cameras, right- and left-handed. Everything is measured on the drawn parts of the
 * model in the world (the handle and the shaft meshes), not on the frame the kit lays the tool in.
 */
import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { HOLD_PART_TAG } from '@adatechnology/game-contracts'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { ATTACK_CLIPS, FIRST_PERSON_CLIPS, phasesOfClip } from '@adatechnology/game-characters-people'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { meleeFamilyOf } from '@adatechnology/game-weapons'

import { createWeaponsTestModule } from '../src'
import { fistRound } from '../src/fx/hand-hold'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

const ID = 'police_baton'
/** How far (m) the hollow of the fist may be off the side handle's axis, and how far past the handle's ends along it. */
const FIST_ON_HANDLE = 0.02
/** At rest the long arm runs along the forearm: at most this far off parallel (radians)... */
const ALONG_FOREARM = (20 * Math.PI) / 180
/** ...its axis at most this far (m) from the forearm's axis (half a forearm, the shaft's half thickness and a few centimetres between them)... */
const BESIDE_FOREARM = 0.08
/** ...and on the little finger's side of it (the outside of the forearm), at least this share of the way across. */
const OUTSIDE = 0.3
/** A blow's striking end goes at the aim: the cosine of 60 degrees. */
const AHEAD = 0.5
// the third person's hand group: HandPose's axes in its space (game-characters-three player/arm-reach.ts `handBasis`)
const HAND_GROUP_TO_POSE = {
  R: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1))),
  L: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1))),
}

type Camera = 'first' | 'third'
type Side = 'R' | 'L'
/** The arm that holds the baton, in the world: the elbow, the wrist, the middle of the palm and the hand's turn (`HandPose` axes). */
type Arm = { elbow: THREE.Vector3; wrist: THREE.Vector3; palm: THREE.Vector3; turn: THREE.Quaternion }

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

const setup = (camera: Camera, side: Side): { room: TestRoom; arm: () => Arm } => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, clips: FIRST_PERSON_CLIPS })
  const avatar = createPlayerAvatar(THREE, { phasesOfClip, cascade: false })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: arms, dominantHand: side })
  rooms.push(room)
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  room.setAvatar(toRoomAvatar(avatar, { strikeClips: ATTACK_CLIPS }))
  room.setCameraMode(camera)
  // the body looks down -z
  room.look([0, 1.7, 5], [0, 1.7, -11])
  const arm = (): Arm => {
    if (camera === 'first') {
      room.camera.updateMatrixWorld(true)
      const eye = room.camera.matrixWorld
      const joints = arms.joints(side)
      const hand = arms.handPose(side)
      return {
        elbow: joints.elbow.clone().applyMatrix4(eye),
        wrist: joints.wrist.clone().applyMatrix4(eye),
        palm: hand.position.clone().applyMatrix4(eye),
        turn: room.camera.getWorldQuaternion(new THREE.Quaternion()).multiply(hand.quaternion),
      }
    }
    const limb = side === 'R' ? avatar.rig.arms[1]! : avatar.rig.arms[0]!
    const elbow = limb.el as unknown as THREE.Object3D
    const group = elbow.getObjectByName(`hand_group_${side}`)!
    avatar.root.updateMatrixWorld(true)
    return {
      elbow: elbow.getWorldPosition(new THREE.Vector3()),
      wrist: group.getWorldPosition(new THREE.Vector3()),
      // the palm, where the target puts it: a palm's depth under the hand group (game-characters-three arm-reach `wristOf`)
      palm: group.localToWorld(new THREE.Vector3(0, -0.042, 0)),
      turn: group.getWorldQuaternion(new THREE.Quaternion()).multiply(HAND_GROUP_TO_POSE[side]),
    }
  }
  return { room, arm }
}

/** The baton in the hand that draws it. */
const batonInHand = (room: TestRoom): THREE.Object3D => {
  const found: THREE.Object3D[] = []
  room.scene.traverse((node) => {
    if (node.name !== 'weapon-in-hand' || !node.visible) return
    const model = node.getObjectByName(ID)
    if (model) found.push(model)
  })
  expect(found.length, 'the baton is in a hand').toBe(1)
  return found[0]!
}

/** A drawn cylinder of the model as a segment in the world: its ends along its own axis (a cylinder's y) and its radius. */
type Bar = { from: THREE.Vector3; to: THREE.Vector3; radius: number }
const barOf = (mesh: THREE.Mesh): Bar => {
  mesh.updateWorldMatrix(true, false)
  const geometry = mesh.geometry as THREE.CylinderGeometry
  const half = geometry.parameters.height / 2
  const scale = new THREE.Vector3().setFromMatrixScale(mesh.matrixWorld)
  return {
    from: new THREE.Vector3(0, -half, 0).applyMatrix4(mesh.matrixWorld),
    to: new THREE.Vector3(0, half, 0).applyMatrix4(mesh.matrixWorld),
    radius: geometry.parameters.radiusTop * scale.x,
  }
}

/**
 * The parts of the drawn baton in the world: the side handle (the bar the model marks, `HOLD_PART_TAG`), oriented from its root on the shaft to its free end; the shaft (the longest
 * bar), from the end of its short side (the one nearer the handle) to the end of its long arm.
 */
const partsOf = (model: THREE.Object3D): { handle: Bar; shaft: Bar } => {
  let handleMesh: THREE.Mesh | undefined
  let shaftMesh: THREE.Mesh | undefined
  model.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh || !(mesh.geometry instanceof THREE.CylinderGeometry)) return
    if (mesh.userData[HOLD_PART_TAG] === true) handleMesh = mesh
    if (!shaftMesh || mesh.geometry.parameters.height > (shaftMesh.geometry as THREE.CylinderGeometry).parameters.height) shaftMesh = mesh
  })
  expect(handleMesh, 'the model marks its side handle').toBeDefined()
  const handle = barOf(handleMesh!)
  const shaft = barOf(shaftMesh!)
  const handleMiddle = handle.from.clone().lerp(handle.to, 0.5)
  if (shaft.from.distanceTo(handleMiddle) > shaft.to.distanceTo(handleMiddle)) [shaft.from, shaft.to] = [shaft.to, shaft.from]
  const line = new THREE.Line3(shaft.from, shaft.to)
  const root = line.closestPointToPoint(handleMiddle, false, new THREE.Vector3())
  if (handle.from.distanceTo(root) > handle.to.distanceTo(root)) [handle.from, handle.to] = [handle.to, handle.from]
  return { handle, shaft }
}

/** How far (m) the hollow of the fist is off the side handle's axis segment. */
const fistOff = (arm: Arm, handle: Bar): number => {
  const hollow = hollowOf(arm, handle.radius)
  return new THREE.Line3(handle.from, handle.to).closestPointToPoint(hollow, true, new THREE.Vector3()).distanceTo(hollow)
}

/** Where the hollow of the fist is (the bar a fist closes on runs through it), from the middle of the palm and the hand's turn, for a bar of `radius`. */
const hollowOf = (arm: Arm, radius: number): THREE.Vector3 => {
  const round = fistRound(radius)
  return new THREE.Vector3(round.along, -round.depth, 0).applyQuaternion(arm.turn).add(arm.palm)
}

const fmt = (v: THREE.Vector3): string => v.toArray().map((value) => value.toFixed(2)).join(', ')

const settle = (room: TestRoom, frames: number): void => {
  for (let frame = 0; frame < frames; frame++) room.update(1 / 60)
}

const CASES = (['third', 'first'] as const).flatMap((camera) => (['R', 'L'] as const).map((side) => [camera, side] as const))
const label = (camera: Camera, side: Side): string => `${camera} person, ${side === 'R' ? 'right' : 'left'}-handed`

describe('the police baton is held as a tonfa', () => {
  it('it strikes with a family of its own, in one hand only', () => {
    expect(meleeFamilyOf(ID)?.id).toBe('side_handle')
    expect(meleeFamilyOf(ID)?.blows.map((blow) => blow.motion)).toEqual(['jab', 'flip_swing'])
  })

  for (const [camera, side] of CASES) {
    it(`${label(camera, side)}: at rest the fist is round the side handle and the long arm lies along the outside of the forearm`, () => {
      const { room, arm } = setup(camera, side)
      room.setTool(ID)
      settle(room, 90)
      const { handle, shaft } = partsOf(batonInHand(room))
      const now = arm()
      // the fist round the handle: the hollow on the handle's axis, between its root and its free end
      const hollow = hollowOf(now, handle.radius)
      const axis = new THREE.Line3(handle.from, handle.to)
      const share = axis.closestPointToPointParameter(hollow, false)
      const off = axis.closestPointToPoint(hollow, true, new THREE.Vector3()).distanceTo(hollow)
      expect(off, `the fist's hollow ${(off * 100).toFixed(1)} cm off the side handle (${share.toFixed(2)} of the way out)`).toBeLessThanOrEqual(FIST_ON_HANDLE)
      // the long arm along the forearm, toward the elbow, beside it on the little finger's side
      const forearm = now.elbow.clone().sub(now.wrist)
      const longArm = shaft.to.clone().sub(shaft.from).normalize()
      const angle = longArm.angleTo(forearm)
      if (process.env.TONFA_REPORT) console.log(`TONFA rest ${camera} ${side} angle ${((angle * 180) / Math.PI).toFixed(1)} shaft ${fmt(longArm)} forearm ${fmt(forearm.clone().normalize())} grip ${fmt(now.wrist)} elbow ${fmt(now.elbow)}`)
      expect(angle, `the long arm ${fmt(longArm)} against the forearm toward the elbow ${fmt(forearm.clone().normalize())}`).toBeLessThanOrEqual(ALONG_FOREARM)
      const middle = now.elbow.clone().lerp(now.wrist, 0.5)
      const nearest = new THREE.Line3(shaft.from, shaft.to).closestPointToPoint(middle, false, new THREE.Vector3())
      const across = nearest.sub(middle)
      across.addScaledVector(forearm.clone().normalize(), -across.dot(forearm.clone().normalize()))
      expect(across.length(), `the shaft's axis ${(across.length() * 100).toFixed(1)} cm from the forearm's`).toBeLessThanOrEqual(BESIDE_FOREARM)
      // the right hand's HandPose z runs from the thumb to the little finger, the left's the other way
      const littleFinger = new THREE.Vector3(0, 0, side === 'R' ? 1 : -1).applyQuaternion(now.turn)
      expect(across.clone().normalize().dot(littleFinger), 'the shaft on the little finger’s side of the forearm').toBeGreaterThan(OUTSIDE)
    }, 60000)
  }

  for (const [camera, side] of CASES) {
    it(`${label(camera, side)}: the jab leads with the short end, the flip-out swing with the long arm`, () => {
      const { room, arm } = setup(camera, side)
      room.setTool(ID)
      settle(room, 60)
      const model = batonInHand(room)
      const aim = camera === 'third' ? new THREE.Vector3(0, 0, -1) : room.camera.getWorldDirection(new THREE.Vector3())
      for (const [index, blow] of meleeFamilyOf(ID)!.blows.entries()) {
        // the jab strikes with the short end (the shaft's end near the handle), the swing with the far end of the long arm
        const end = (): THREE.Vector3 => {
          const { shaft } = partsOf(model)
          return (index === 0 ? shaft.from : shaft.to).clone()
        }
        const other = (): THREE.Vector3 => {
          const { shaft } = partsOf(model)
          return (index === 0 ? shaft.to : shaft.from).clone()
        }
        const events = ATTACK_CLIPS.find((clip) => clip.id === blow.clip)!.events ?? []
        const strikeAt = events.find((event) => event.type === 'phase' && (event.data as { label?: string } | undefined)?.label === 'attack_clip.phase.strike')!.t
        const impactAt = events.find((event) => event.type === 'impact')!.t
        room.use()
        let from: THREE.Vector3 | null = null
        let to: THREE.Vector3 | null = null
        let behind: THREE.Vector3 | null = null
        let grip: THREE.Vector3 | null = null
        const last = Math.ceil(impactAt * 60)
        for (let frame = 1; frame <= last; frame++) {
          room.update(1 / 60)
          if (!from && frame >= Math.round(strikeAt * 60)) from = end()
          if (frame === last) {
            to = end()
            behind = other()
            grip = partsOf(model).handle.from.clone()
            // the shaft spins in the fist (the flip-out swing): the fist stays round the handle through the blow
            const off = fistOff(arm(), partsOf(model).handle)
            expect(off, `${blow.motion}: the fist's hollow ${(off * 100).toFixed(1)} cm off the side handle at the impact`).toBeLessThanOrEqual(FIST_ON_HANDLE)
          }
        }
        const way = to!.clone().sub(from!)
        const speed = way.length() / (last / 60 - Math.round(strikeAt * 60) / 60)
        const lead = way.normalize().dot(aim)
        const report = `${blow.motion}: the striking end goes ${fmt(way)} at ${speed.toFixed(1)} m/s, aim ${fmt(aim)}`
        expect(speed, report).toBeGreaterThan(1)
        expect(lead, report).toBeGreaterThan(AHEAD)
        // at the impact the striking end is the front of the baton: ahead of its other end and of the handle
        expect(to!.dot(aim), `${blow.motion}: the striking end ahead of the other end`).toBeGreaterThan(behind!.dot(aim))
        expect(to!.dot(aim), `${blow.motion}: the striking end ahead of the fist`).toBeGreaterThan(grip!.dot(aim))
        // the blow ends and the next one follows within the family's reset
        settle(room, 30)
      }
    }, 60000)
  }
})
