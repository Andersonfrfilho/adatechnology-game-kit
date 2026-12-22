import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src'
import { groundVolumeOf, lowestPointOf, lowsInto } from '../src/skeleton/ground/volume'
import { copyJoints, jointsUnder, poseJoints } from '../src/skeleton/skeleton'

/**
 * The solvers move one angle at a time and pose again only the joints under it (`reach.ts`, `ground/solve.ts`): the body they read must be the whole forward kinematics', byte for
 * byte, or a clip solved with them would change.
 */
const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
const count = skeleton.count
const every = Int32Array.from({ length: count }, (_, j) => j)

/** A pose spread over the ranges of the joints, past some of them, the same on every run. */
const spreadPose = (seed: number): Float64Array => {
  const pose = pure.createPose(skeleton)
  pose[0] = 0.1
  pose[1] = -0.2
  pose[2] = 0.3
  for (let slot = 3; slot < pose.length; slot++) pose[slot] = 50 * Math.sin(seed + slot * 1.7)
  return pose
}

describe('a pose solved joint by joint', () => {
  it('is the whole body’s, whichever angle moves, and is put back as it was', () => {
    const whole = pure.createPosedSkeleton(skeleton)
    const part = pure.createPosedSkeleton(skeleton)
    const at = pure.createPosedSkeleton(skeleton)
    const pose = spreadPose(1)
    pure.poseSkeleton(skeleton, pose, at, false)
    copyJoints(at, part, every, 0, count)
    for (let joint = 0; joint < count; joint++) {
      const under = jointsUnder(skeleton, [joint])
      for (let k = 0; k < skeleton.slotCount[joint]!; k++) {
        const slot = skeleton.slot[joint]! + k
        const was = pose[slot]!
        pose[slot] = was * 0.5 + 3
        pure.poseSkeleton(skeleton, pose, whole, false)
        poseJoints(skeleton, pose, part, under, 0, under.length)
        expect(part.position, skeleton.defs[joint]!.id).toEqual(whole.position)
        expect(part.orientation, skeleton.defs[joint]!.id).toEqual(whole.orientation)
        expect(part.end, skeleton.defs[joint]!.id).toEqual(whole.end)
        pose[slot] = was
        copyJoints(at, part, under, 0, under.length)
        expect(part.position).toEqual(at.position)
      }
    }
  })

  it('has the lowest heights of its elements as their lowest points have them', () => {
    const volume = groundVolumeOf(skeleton)
    const posed = pure.createPosedSkeleton(skeleton)
    const lows = new Float64Array(volume.count)
    const point = new Float64Array(3)
    for (let seed = 0; seed < 5; seed++) {
      pure.poseSkeleton(skeleton, spreadPose(seed), posed, false)
      lowsInto(volume, posed, null, lows)
      for (let e = 0; e < volume.count; e++) expect(lows[e]).toBe(lowestPointOf(volume, posed, e, point, 0))
    }
  })
})
