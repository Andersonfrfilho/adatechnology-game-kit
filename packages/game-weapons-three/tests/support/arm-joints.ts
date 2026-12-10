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

import { createWeaponsTestModule } from '../../src'
import { hasWeaponModel } from '../../src/models'
import { VIEWMODEL_NODE_NAME } from '../../src/laser-raycast'
import { phasesOfClip } from '@adatechnology/game-characters-people'
import { roomPhysics } from './room-physics'
import { arsenal, stubRenderer } from './reload-room'

// Every weapon of the catalogue, in each camera, held, fired and reloaded empty: each arm bends at its joints (shoulder, elbow, wrist) and only as far as a human arm does
// (`ARM_JOINT_LIMITS`). A hand the arm cannot follow showed a wrist bent at a right angle and the forearm leaving the hand at the side (owner, 2026-11-30, HK UMP9 in first person).

export type Camera = 'first' | 'third'
/** The body that holds the gun: its standing height and how long its arms are against the rig's own proportions (1). */
export type Body = { readonly name: string; readonly heightMetres?: number; readonly arm: number }
export const GROWN: Body = { name: 'grown body', arm: 1 }
/** A shorter body with shorter arms still: the grips are where its own hand gets to, not a grown body's metres. */
const SHORT: Body = { name: 'short body', heightMetres: 1.6, arm: 0.92 }
type Worst = { unit: number; reach: number; flexion: number; deviation: number; elbow: number; joint: number; frame: string; palm: number; palmFrame: string; steadyPalm: number; steadyPalmFrame: string; turn: number; twist: number; turnFrame: string }
export type Joints = { shoulder: THREE.Vector3; elbow: THREE.Vector3; wrist: THREE.Vector3; hand: THREE.Quaternion; joint: number; palm: THREE.Vector3; turn: THREE.Quaternion }

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

const DEGREES = 180 / Math.PI
export const ids = [...arsenal.weapons.values()].filter((def) => def.action.kind === 'firearm' || def.category === 'launcher' || def.category === 'flame').filter((def) => hasWeaponModel(def.id)).map((def) => def.id)
// the third person's hand group: HandPose's axes in its space (game-characters-three player/arm-reach.ts `handBasis`)
const HAND_GROUP_TO_POSE = {
  R: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1))),
  L: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1))),
}

/** Shortens the body's arms (upper arm and forearm) to `arm` of their length, as a body built with shorter arms. */
const shortenArms = (avatar: ReturnType<typeof createPlayerAvatar>, arm: number): void => {
  for (const [index, side] of [[1, 'R'], [0, 'L']] as const) {
    const elbow = avatar.rig.arms[index]!.el as unknown as THREE.Object3D
    elbow.position.multiplyScalar(arm)
    elbow.getObjectByName(`hand_group_${side}`)?.position.multiplyScalar(arm)
    elbow.getObjectByName(`hand_${side}`)?.position.multiplyScalar(arm)
  }
}

export const setupRoom = (camera: Camera, body: Body): { room: TestRoom; sample: (side: 'R' | 'L') => Joints | null } => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, {})
  const avatar = createPlayerAvatar(THREE, { phasesOfClip, cascade: false, ...(body.heightMetres ? { heightMetres: body.heightMetres } : {}) })
  if (body.arm !== 1) shortenArms(avatar, body.arm)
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

/** The frames the hold has settled in (the first half second blends from the hand's last place): held and fired, not the reload's hand trips. */
const STEADY = /^(hold ([3-9]\d|\d{3,})|shot )/
/** The frame the grips are read at, and how far (m, in the gun's frame) a hand may be from its grip and still be holding it. */
const SETTLED = 'hold 30'
const GRIP_HELD = 0.03
const emptyWorst = (): Worst => ({ unit: 0, reach: 0, flexion: 0, deviation: 0, elbow: 0, joint: 0, frame: '', palm: 0, palmFrame: '', steadyPalm: 0, steadyPalmFrame: '', turn: 0, twist: 0, turnFrame: '' })

/** The longest reload of the catalogue (frames), and the frames watched after a reload ends while the hand goes back to its grip. */
const RELOAD_FRAMES = 60 * 9
const AFTER_RELOAD = 60

const measure = (camera: Camera, id: string, body: Body): Record<'R' | 'L', Worst> => {
  const { room, sample } = setupRoom(camera, body)
  const worst: Record<'R' | 'L', Worst> = { R: emptyWorst(), L: emptyWorst() }
  // where each hand holds the gun, in the gun's own frame, once the hold has settled: a frame counts as holding while the hand is still there (a hand that works a bolt or a slide leaves it)
  const gripAt: Record<'R' | 'L', THREE.Vector3 | null> = { R: null, L: null }
  const inGun = (position: readonly number[]): THREE.Vector3 | null => {
    const gun = room.scene.getObjectByName(VIEWMODEL_NODE_NAME)
    return gun ? gun.worldToLocal(new THREE.Vector3(position[0], position[1], position[2])) : null
  }
  const track = (frame: string): void => {
    if (room.handState().stance !== 'hold') return
    for (const side of ['R', 'L'] as const) {
      const joints = sample(side)
      if (!joints || !room.handState().targets?.[side]) continue
      // a hand target is a rotation: a quaternion off unit length turns and scales the hand, and the wrist measured from it leaves its range
      worst[side].unit = Math.max(worst[side].unit, Math.abs(Math.hypot(...room.handState().targets![side]!.quaternion) - 1))
      const angles = wristAnglesOf(THREE, { forearm: joints.wrist.clone().sub(joints.elbow), hand: joints.hand, side })
      const reach = wristReachOf(angles)
      const w = worst[side]
      if (reach > w.reach) Object.assign(w, { reach, flexion: angles.flexion * DEGREES, deviation: angles.deviation * DEGREES, frame })
      w.elbow = Math.max(w.elbow, elbowFlexionOf(joints.shoulder, joints.elbow, joints.wrist) * DEGREES)
      w.joint = Math.max(w.joint, joints.joint)
      const target = room.handState().targets![side]!
      const palm = joints.palm.distanceTo(new THREE.Vector3(...target.position))
      if (palm > w.palm) Object.assign(w, { palm, palmFrame: frame })
      const local = inGun(target.position)
      if (frame === SETTLED) gripAt[side] = local
      const holding = STEADY.test(frame) && local !== null && gripAt[side] !== null && local.distanceTo(gripAt[side]) < GRIP_HELD
      if (palm > w.steadyPalm && holding) Object.assign(w, { steadyPalm: palm, steadyPalmFrame: frame })
      // the residual turn of the hand off the grip's, and its part about the forearm's axis (the hand's x)
      const residual = new THREE.Quaternion(...target.quaternion).invert().multiply(joints.turn)
      const turn = 2 * Math.acos(Math.min(1, Math.abs(residual.w))) * DEGREES
      const twist = 2 * Math.atan2(Math.abs(residual.x), Math.abs(residual.w)) * DEGREES
      // the turn is held to its grip once the hold has settled (the first half second blends from the hand's last place), while held and fired
      if (turn > w.turn && STEADY.test(frame)) Object.assign(w, { turn, twist, turnFrame: frame })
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
  // watched to the end of the reload and the hand back on its grip (the hold blends in half a second), not for the nine seconds of the longest reload whatever the weapon:
  // most end in two to four, and the measures of every weapon came out the same
  for (let frame = 0, done = -1; frame < RELOAD_FRAMES && (done < 0 || frame < done + AFTER_RELOAD); frame++) {
    room.update(1 / 60)
    if (frame % 2 === 0) track(`reload ${frame}`)
    if (done < 0 && !room.tool.reloading) done = frame
  }
  return worst
}

/**
 * The test of one camera (`arm-joints-first.test.ts`, `arm-joints-third.test.ts`): a file for each camera, so CI deals them to two shards (one file over the whole
 * arsenal in both cameras took 11 minutes alone).
 */
export function describeArmJoints(camera: Camera): void {
  describe(`arm joints with every weapon, ${camera} person: bend at the joints, inside the human range`, () => {
    it('the catalogue has them', () => expect(ids.length).toBeGreaterThan(120))

    // the first-person arms are the view's own; the body's proportions are seen in third person
    for (const body of camera === 'first' ? [GROWN] : [GROWN, SHORT]) {
      it.each(ids)(`${camera} person, ${body.name}, %s: the wrist and the elbow stay in their range, the forearm ends at the hand's wrist`, (id) => {
        const worst = measure(camera, id, body)
        for (const side of ['R', 'L'] as const) {
          const w = worst[side]
          const where = `${side} hand at ${w.frame}: flexion ${w.flexion.toFixed(0)}°, deviation ${w.deviation.toFixed(0)}°, elbow ${w.elbow.toFixed(0)}°`
          expect(w.unit, `the hand's target is not a unit quaternion (${where})`).toBeLessThan(1e-6)
          expect(w.reach, `the wrist bends past its range (${where})`).toBeLessThanOrEqual(1.001)
          expect(w.elbow, `the elbow folds past its range (${where})`).toBeLessThanOrEqual(ARM_JOINT_LIMITS.elbowFlexion * DEGREES + 0.1)
          expect(w.joint, `the forearm does not end at the hand's wrist (${where})`).toBeLessThan(0.002)
          // the weapon hand keeps the turn of its grip, in both views (the support hand's grip on a forend and a palm out of reach are measured, not yet held: the next pull request)
          if (side === 'R') expect(w.steadyPalm, `the weapon hand's palm is off its grip (${side} hand at ${w.steadyPalmFrame}: ${(w.steadyPalm * 100).toFixed(1)} cm)`).toBeLessThan(0.02)
          if (side === 'R') expect(w.turn, `the weapon hand turns off its grip (${side} hand at ${w.turnFrame}: ${w.turn.toFixed(0)}°, ${w.twist.toFixed(0)}° about the knuckles)`).toBeLessThanOrEqual(15)
          if (process.env.ARM_JOINTS_REPORT) console.log(`ARMJ ${camera} ${body.name} ${id} ${side} palm ${(w.palm * 100).toFixed(1)} cm @${w.palmFrame} steady ${(w.steadyPalm * 100).toFixed(1)} cm @${w.steadyPalmFrame} turn ${w.turn.toFixed(0)}° (twist ${w.twist.toFixed(0)}°) @${w.turnFrame}`)
        }
      }, 120000)
    }
  })
}
