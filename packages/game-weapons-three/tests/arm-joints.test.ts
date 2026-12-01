import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import {
  ARM_JOINT_LIMITS,
  FIRST_PERSON_RIG,
  createFirstPersonArms,
  createPlayerAvatar,
  elbowFlexionOf,
  toRoomAvatar,
  wristAnglesOf,
  wristReachOf,
} from '@adatechnology/game-characters-three'

import { createWeaponsTestModule } from '../src'
import { hasWeaponModel } from '../src/models'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

// Every weapon of the catalogue, in both cameras, held, fired and reloaded empty: each arm bends at its joints (shoulder, elbow, wrist) and only as far as a human arm does
// (`ARM_JOINT_LIMITS`). A hand the arm cannot follow showed a wrist bent at a right angle and the forearm leaving the hand at the side (owner, 2026-11-30, HK UMP9 in first person).

type Camera = 'first' | 'third'
type Worst = { reach: number; flexion: number; deviation: number; elbow: number; joint: number; frame: string; palm: number; palmFrame: string; turn: number; twist: number; turnFrame: string }
type Joints = { shoulder: THREE.Vector3; elbow: THREE.Vector3; wrist: THREE.Vector3; hand: THREE.Quaternion; joint: number; palm: THREE.Vector3; turn: THREE.Quaternion }

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

const DEGREES = 180 / Math.PI
const ids = [...arsenal.weapons.values()].filter((def) => def.action.kind === 'firearm' || def.category === 'launcher' || def.category === 'flame').filter((def) => hasWeaponModel(def.id)).map((def) => def.id)
// the third person's hand group: HandPose's axes in its space (game-characters-three player/arm-reach.ts `handBasis`)
const HAND_GROUP_TO_POSE = {
  R: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1))),
  L: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1))),
}

const setupRoom = (camera: Camera): { room: TestRoom; sample: (side: 'R' | 'L') => Joints | null } => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, {})
  const avatar = createPlayerAvatar(THREE, { cascade: false })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: arms })
  rooms.push(room)
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  room.setAvatar(toRoomAvatar(avatar))
  room.setCameraMode(camera)
  room.look([0, 1.7, 5], [0, 1.6, -11])
  const fingers = new THREE.Vector3()
  const sample = (side: 'R' | 'L'): Joints | null => {
    if (camera === 'first') {
      const joints = arms.joints(side)
      const hand = arms.handPose(side)
      // the forearm must end where the hand's wrist is: the palm a wrist's length behind along the hand's own fingers
      fingers.set(1, 0, 0).applyQuaternion(hand.quaternion)
      const wristOfHand = hand.position.clone().addScaledVector(fingers, -FIRST_PERSON_RIG.wrist * (room.handState().targets?.scale ?? 1))
      // the arms are drawn in the camera's space; the targets are in the world
      room.camera.updateMatrixWorld(true)
      const palm = hand.position.clone().applyMatrix4(room.camera.matrixWorld)
      const turn = room.camera.getWorldQuaternion(new THREE.Quaternion()).multiply(hand.quaternion)
      return { ...joints, hand: hand.quaternion, joint: wristOfHand.distanceTo(joints.wrist), palm, turn }
    }
    const arm = side === 'R' ? avatar.rig.arms[1]! : avatar.rig.arms[0]!
    const upper = arm.g as unknown as THREE.Object3D
    const elbow = arm.el as unknown as THREE.Object3D
    const group = elbow.getObjectByName(`hand_group_${side}`)
    if (!group) return null
    avatar.root.updateMatrixWorld(true)
    const hand = group.getWorldQuaternion(new THREE.Quaternion()).multiply(HAND_GROUP_TO_POSE[side])
    // the palm, where the target puts it: a palm's depth under the hand group (game-characters-three arm-reach `wristOf`)
    const palm = group.localToWorld(new THREE.Vector3(0, -0.042, 0))
    return { shoulder: upper.getWorldPosition(new THREE.Vector3()), elbow: elbow.getWorldPosition(new THREE.Vector3()), wrist: group.getWorldPosition(new THREE.Vector3()), hand, joint: 0, palm, turn: hand }
  }
  return { room, sample }
}

const emptyWorst = (): Worst => ({ reach: 0, flexion: 0, deviation: 0, elbow: 0, joint: 0, frame: '', palm: 0, palmFrame: '', turn: 0, twist: 0, turnFrame: '' })

const measure = (camera: Camera, id: string): Record<'R' | 'L', Worst> => {
  const { room, sample } = setupRoom(camera)
  const worst: Record<'R' | 'L', Worst> = { R: emptyWorst(), L: emptyWorst() }
  const track = (frame: string): void => {
    if (room.handState().stance !== 'hold') return
    for (const side of ['R', 'L'] as const) {
      const joints = sample(side)
      if (!joints || !room.handState().targets?.[side]) continue
      const angles = wristAnglesOf(THREE, { forearm: joints.wrist.clone().sub(joints.elbow), hand: joints.hand, side })
      const reach = wristReachOf(angles)
      const w = worst[side]
      if (reach > w.reach) Object.assign(w, { reach, flexion: angles.flexion * DEGREES, deviation: angles.deviation * DEGREES, frame })
      w.elbow = Math.max(w.elbow, elbowFlexionOf(joints.shoulder, joints.elbow, joints.wrist) * DEGREES)
      w.joint = Math.max(w.joint, joints.joint)
      const target = room.handState().targets![side]!
      const palm = joints.palm.distanceTo(new THREE.Vector3(...target.position))
      if (palm > w.palm) Object.assign(w, { palm, palmFrame: frame })
      // the residual turn of the hand off the grip's, and its part about the forearm's axis (the hand's x)
      const residual = new THREE.Quaternion(...target.quaternion).invert().multiply(joints.turn)
      const turn = 2 * Math.acos(Math.min(1, Math.abs(residual.w))) * DEGREES
      const twist = 2 * Math.atan2(Math.abs(residual.x), Math.abs(residual.w)) * DEGREES
      // the turn is held to its grip once the hold has settled (the first half second blends from the hand's last place), while held and fired
      if (turn > w.turn && /^(hold ([3-9]\d|\d{3,})|shot )/.test(frame)) Object.assign(w, { turn, twist, turnFrame: frame })
    }
  }
  const step = (frames: number, label: string): void => {
    for (let i = 0; i < frames; i++) {
      room.update(1 / 60)
      if (i % 2 === 0) track(`${label} ${i}`)
    }
  }
  room.setTool(id)
  step(60, 'hold')
  for (let shot = 0; shot < 40 && room.tool.ammo > 0; shot++) {
    room.use()
    step(6, `shot ${shot}`)
  }
  step(30, 'after the shots')
  room.reload()
  step(60 * 9, 'reload')
  return worst
}

describe('arm joints with every weapon: bend at the joints, inside the human range', () => {
  it('the catalogue has them', () => expect(ids.length).toBeGreaterThan(120))

  for (const camera of ['first', 'third'] as const) {
    it.each(ids)(`${camera} person, %s: the wrist and the elbow stay in their range, the forearm ends at the hand's wrist`, (id) => {
      const worst = measure(camera, id)
      for (const side of ['R', 'L'] as const) {
        const w = worst[side]
        const where = `${side} hand at ${w.frame}: flexion ${w.flexion.toFixed(0)}°, deviation ${w.deviation.toFixed(0)}°, elbow ${w.elbow.toFixed(0)}°`
        expect(w.reach, `the wrist bends past its range (${where})`).toBeLessThanOrEqual(1.001)
        expect(w.elbow, `the elbow folds past its range (${where})`).toBeLessThanOrEqual(ARM_JOINT_LIMITS.elbowFlexion * DEGREES + 0.1)
        expect(w.joint, `the forearm does not end at the hand's wrist (${where})`).toBeLessThan(0.002)
        // the weapon hand keeps the turn of its grip, in both views (the support hand's grip on a forend and a palm out of reach are measured, not yet held: the next pull request)
        if (side === 'R') expect(w.turn, `the weapon hand turns off its grip (${side} hand at ${w.turnFrame}: ${w.turn.toFixed(0)}°, ${w.twist.toFixed(0)}° about the knuckles)`).toBeLessThanOrEqual(15)
        if (process.env.ARM_JOINTS_REPORT) console.log(`ARMJ ${camera} ${id} ${side} palm ${(w.palm * 100).toFixed(1)} cm @${w.palmFrame} turn ${w.turn.toFixed(0)}° (twist ${w.twist.toFixed(0)}°) @${w.turnFrame}`)
      }
    }, 120000)
  }
})
