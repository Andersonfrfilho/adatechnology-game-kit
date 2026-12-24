import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * The room a folding head is given from whoever struck it (`createHeadRoom`): the hips go back, the feet where they stand, by what the head lacks; nothing moves with room to spare, and it does not
 * depend on the frame rate.
 */
const MAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
/** The most a standing foot slides, metres. */
const FOOT_STILL = 0.03
/** Near enough that the room lacked takes more than a few frames to give. */
const NEAR = 0.15
const HERE = { x: 0, z: 0, yaw: 0 }

/** A body at rest face to face with this one, `ahead` metres in front of it. */
const facing = (ahead: number): pure.ClearanceBody => {
  const posed = pure.createPosedSkeleton(MAN)
  pure.poseSkeleton(MAN, pure.createPose(MAN), posed)
  return { skeleton: MAN, posed, x: 0, y: 0, z: ahead, yaw: Math.PI, arms: false }
}

/** `seconds` of frames at `rate`, each on a fresh rest pose as the play mode lays it; answers the last pose and how far the hips went. */
const run = (room: pure.HeadRoom, other: pure.ClearanceBody | null, rate: number, seconds: number, wanted = true): { pose: Float64Array; gone: number } => {
  let pose = pure.createPose(MAN)
  let gone = 0
  for (let frame = 0; frame < Math.round(seconds * rate); frame++) {
    pose = pure.createPose(MAN)
    gone = room.lay(pose, HERE, other, wanted, 1 / rate)
  }
  return { pose, gone }
}

const ankles = (pose: Float64Array): number[][] => {
  const posed = pure.createPosedSkeleton(MAN)
  pure.poseSkeleton(MAN, pose, posed)
  return ['ankleL', 'ankleR'].map((id) => [0, 1, 2].map((c) => posed.position[MAN.index.get(id)! * 3 + c]!))
}

describe('createHeadRoom', () => {
  it('gives the same room at 30 and at 60 frames a second, on the way and at the end', () => {
    for (const seconds of [1 / 15, 1]) {
      // (the first frame of a blow moves nothing: it is counted apart, so both have the same time after it)
      const [slow, fast] = [30, 60].map((rate) => {
        const room = pure.createHeadRoom(MAN)
        run(room, facing(NEAR), rate, 1 / rate)
        return run(room, facing(NEAR), rate, seconds).gone
      })
      expect(slow).toBeGreaterThan(0.05)
      expect(fast).toBeCloseTo(slow!, 6)
    }
  })

  it('moves the hips back with the feet planted', () => {
    const { pose, gone } = run(pure.createHeadRoom(MAN), facing(NEAR), 60, 1)
    expect(gone).toBeGreaterThan(0.05)
    const rest = ankles(pure.createPose(MAN))
    ankles(pose).forEach((at, foot) => expect(Math.hypot(at[0]! - rest[foot]![0]!, at[2]! - rest[foot]![2]!)).toBeLessThanOrEqual(FOOT_STILL))
  })

  it('the trunk folds less by what the hips do not give yet, only while a blow shows, and is let go after', () => {
    const lumbar = pure.poseSlot(MAN, 'lumbar', 'flexion')
    const room = pure.createHeadRoom(MAN)
    expect(run(room, facing(NEAR), 60, 1 / 60).pose[lumbar]).toBeCloseTo(0, 9)
    expect(run(room, facing(NEAR), 60, 2 / 60).pose[lumbar]).toBeLessThan(-1)
    expect(run(room, facing(NEAR), 60, 1, false).pose[lumbar]).toBeCloseTo(0, 9)
  })

  it('gives it before the blow too, slower, holds still on the frame it touches, and goes home with nobody there', () => {
    const room = pure.createHeadRoom(MAN)
    const first = run(room, facing(NEAR), 60, 1 / 60, false).gone
    expect(first).toBeCloseTo(pure.HEAD_ROOM.speed.near / 60, 6)
    const before = run(room, facing(NEAR), 60, 1, false).gone
    expect(before).toBeGreaterThan(0.05)
    expect(run(room, facing(NEAR), 60, 1 / 60).gone).toBe(before)
    expect(run(room, null, 60, 1, false).gone).toBe(0)
  })

  it('is home at once after reset', () => {
    const room = pure.createHeadRoom(MAN)
    run(room, facing(NEAR), 60, 1)
    room.reset()
    const { pose, gone } = run(room, null, 60, 1 / 60, false)
    expect(gone).toBe(0)
    expect(pose).toEqual(pure.createPose(MAN))
  })

  it('answers numbers with the two heads in the same place', () => {
    for (const ahead of [0, 1e-5]) {
      const other = { ...facing(ahead), yaw: 0 }
      const { pose, gone } = run(pure.createHeadRoom(MAN), other, 60, 1)
      expect(Number.isFinite(gone)).toBe(true)
      expect(pose.every(Number.isFinite)).toBe(true)
    }
  })

  it('leaves the pose alone with room to spare', () => {
    const { pose, gone } = run(pure.createHeadRoom(MAN), facing(2), 60, 1)
    expect(gone).toBe(0)
    expect(pose).toEqual(pure.createPose(MAN))
  })
})
