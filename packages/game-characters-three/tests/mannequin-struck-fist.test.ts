import { skeleton as pure } from '@adatechnology/game-characters'
import { describe, expect, it } from 'vitest'

import { armLengthOf } from '../src/avatar/mannequin-shove-palms'
import { createStruckFist } from '../src/avatar/mannequin-struck-fist'

/** The fist that goes on with the body struck (`StruckFist.carry`): the arm within its reach, and no deeper in anybody than it landed. */
const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.75, sex: 'male', age: 30, build: 1 }))
const HAND = 'R'
const knuckle = skeleton.index.get(`middleMCP${HAND}`)! * 3
const shoulder = skeleton.index.get(`shoulder${HAND}`)! * 3
const FRAME = { x: 0, y: 0, z: 0, yaw: 0 }

/** The right arm ahead at the height of the shoulder, the elbow bent by `elbow` degrees. */
const punching = (elbow: number) => {
  const pose = pure.createPose(skeleton)
  pose[pure.poseSlot(skeleton, `shoulder${HAND}`, 'flexion')] = 80
  pose[pure.poseSlot(skeleton, `elbow${HAND}`, 'flexion')] = elbow
  const posed = pure.createPosedSkeleton(skeleton)
  pure.poseSkeleton(skeleton, pose, posed)
  return { pose, posed }
}

/** A body at rest that faces the player, the middle of its chest `z` metres ahead of the knuckles of `posed`, on their line. */
const facing = (posed: pure.PosedSkeleton, z: number): pure.ClearanceBody => {
  const other = pure.createPosedSkeleton(skeleton)
  pure.poseSkeleton(skeleton, pure.createPose(skeleton), other)
  return { skeleton, posed: other, x: posed.position[knuckle]!, y: 0, z: posed.position[knuckle + 2]! + z, yaw: Math.PI, arms: true }
}

/** How deep the finger joints of the fist are in `body`. */
const depthOf = (posed: pure.PosedSkeleton, body: pure.ClearanceBody): number => {
  const { joints, thick } = pure.fistPointsOf(skeleton, HAND)
  return Math.max(...joints.map((j) => pure.interaction.depthIn(pure.interaction.bodyShellOf(skeleton), body.posed, -(posed.position[j * 3]! - body.x), posed.position[j * 3 + 1]!, -(posed.position[j * 3 + 2]! - body.z), undefined, thick)))
}
/** The place ahead at which the fist is 5 mm in the skin. */
const onSkin = (posed: pure.PosedSkeleton): number => {
  let z = 0.5
  while (depthOf(posed, facing(posed, z)) < 0.005) z -= 0.001
  return z
}
const lengthOf = (posed: pure.PosedSkeleton): number => Math.hypot(...[0, 1, 2].map((c) => posed.position[knuckle + c]! - posed.position[shoulder + c]!))

const carried = (elbow: number, way: readonly [number, number, number], after: (body: pure.ClearanceBody, posed: pure.PosedSkeleton) => pure.ClearanceBody[]) => {
  const { pose, posed } = punching(elbow)
  const body = facing(posed, onSkin(posed))
  const bodies = [body]
  const around = { bodies, count: () => bodies.length }
  const fist = createStruckFist(skeleton, new Uint8Array(skeleton.poseSize))
  const from = [...posed.position.subarray(knuckle, knuckle + 3)]
  const before = [...pose]
  const drawn = { posed, frame: FRAME, around }
  const landed = depthOf(posed, body)
  fist.landed(HAND, drawn)
  bodies.splice(0, 1, ...after(body, posed))
  const left = Math.max(...bodies.map((each) => depthOf(posed, each)))
  const went = fist.carry({ ...drawn, pose, hand: HAND, way, stand: true })
  return { went, landed, left, depth: Math.max(...bodies.map((each) => depthOf(posed, each))), moved: [0, 1, 2].map((c) => posed.position[knuckle + c]! - from[c]!), length: lengthOf(posed), same: before.every((angle, k) => angle === pose[k]) }
}

describe('the fist on a body that moves in the frame of the contact', () => {
  it('a body that steps into the punch: the fist gives way with it, no deeper than it landed', () => {
    const { went, landed, left, depth, moved } = carried(50, [0, 0, -0.03], (body) => [{ ...body, z: body.z - 0.03 }])
    expect(went).toBe(true)
    expect(left).toBeGreaterThan(landed + 0.015)
    expect(depth).toBeLessThanOrEqual(landed + 0.0015)
    expect(moved[2]).toBeCloseTo(-0.03, 2)
  })

  it('a body that goes back: the fist goes after it', () => {
    const { went, landed, depth, moved } = carried(50, [0, 0, 0.03], (body) => [{ ...body, z: body.z + 0.03 }])
    expect(went).toBe(true)
    expect(depth).toBeLessThanOrEqual(landed + 0.0015)
    expect(moved[2]).toBeCloseTo(0.03, 2)
  })

  it('never past 0.99 of the reach', () => {
    const { length } = carried(15, [0, 0, 0.1], (body) => [{ ...body, z: body.z + 0.1 }])
    expect(length).toBeLessThanOrEqual(0.99 * armLengthOf(skeleton, HAND) + 1e-3)
  })

  it('somebody in the way: it goes part of the way, or stays as it was', () => {
    const stays = carried(50, [0, 0, 0.04], (body) => [body])
    expect(stays.went).toBe(false)
    expect(stays.same).toBe(true)
    expect(stays.depth).toBe(stays.left)
    const part = carried(50, [0, 0, 0.04], (body) => [{ ...body, z: body.z + 0.025 }])
    expect(part.went).toBe(true)
    expect(part.moved[2]).toBeGreaterThan(0.015)
    expect(part.depth).toBeLessThanOrEqual(part.landed + 0.0015)
  })
})
