import { describe, expect, it, vi } from 'vitest'

import { skeleton as pure } from '../src'
import { GROUND_POSTURES } from '../src/skeleton/ground/postures'
import { solveGroundKey } from '../src/skeleton/ground/solve'
import { groundVolumeOf, lowestPointOf, lowsInto } from '../src/skeleton/ground/volume'
import { createReachSolver } from '../src/skeleton/interaction/reach'
import type { DepthOf } from '../src/skeleton/interaction/reach'
import { copyJoints, jointsUnder, poseJoints } from '../src/skeleton/skeleton'

/**
 * The reference solvers: with `whole` on, every joint counts as under every joint, so the same solver code poses the whole body (and reads every element, row and support polygon
 * again) at each trial and needs nothing put back.
 */
const reference = vi.hoisted(() => ({ whole: false }))
vi.mock('../src/skeleton/skeleton', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/skeleton/skeleton')>()
  return {
    ...real,
    jointsUnder: (...[of, roots]: Parameters<typeof real.jointsUnder>) => (reference.whole ? Int32Array.from({ length: of.count }, (_, j) => j) : real.jointsUnder(of, roots)),
  }
})
const bothWays = <T>(solve: () => T): { part: T; whole: T } => {
  const part = solve()
  reference.whole = true
  try {
    return { part, whole: solve() }
  } finally {
    reference.whole = false
  }
}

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

describe('the solvers, posing joint by joint', () => {
  const slots = ['shoulderR.flexion', 'shoulderR.abduction', 'elbowR.flexion', 'hipL.flexion', 'kneeL.flexion', 'ankleL.dorsiflexion']
  const points = ['wristR', 'elbowR', 'kneeL', 'ankleL'].map((joint) => {
    const j = skeleton.index.get(joint)!
    return { joint, at: [skeleton.reference[j * 3]!, skeleton.reference[j * 3 + 1]!, skeleton.reference[j * 3 + 2]!] as const }
  })
  /** A ball in front of the chest that the elbow and the wrist keep out of. */
  const ball: DepthOf = (x, y, z) => Math.max(0, 0.35 - Math.hypot(x + 0.2, y - 1.2, z - 0.25))
  // out of reach on purpose: steps get rejected, which is when the body has to be put back
  const targets = Float64Array.from([-0.1, 1.9, 0.9, -0.2, 1.3, 0.3, 0.3, 0.9, 0.8, 0.2, 0.6, -0.5])

  it.each([
    ['standing on its sole', true, undefined, [1, 0, 0.5, 1]],
    ['standing, keeping out of a volume', true, ball, [1, 0, 0, 1]],
    ['held at the root height', false, undefined, [1, 0.5, 0, 1]],
    ['held, keeping out of a volume', false, ball, [1, 0, 0, 0]],
    ['with no point weighed', true, ball, [0, 0, 0, 0]],
  ] as const)('reach is the whole body’s: %s', (_, stand, depthOf, weights) => {
    const { part, whole } = bothWays(() => {
      const solver = createReachSolver(skeleton, slots, points, [1, 0], stand)
      const pose = pure.createPose(skeleton)
      const rest = pure.createPose(skeleton)
      const worst = solver.solve(pose, targets, Float64Array.from(weights), rest, depthOf, 12)
      return { pose, worst }
    })
    expect(part).toEqual(whole)
  })

  it('a balanced ground key is the whole body’s', () => {
    const volume = groundVolumeOf(skeleton)
    const [crouch] = GROUND_POSTURES.crouch_half(skeleton.measures)
    // the trunk and an arm free too, right after the ankles: variables that move no support part, read right after one that does and before the root's (whose x and z move no height,
    // so they would hide a height left behind)
    const spec = { ...crouch!, free: ['pelvis.flexion', 'hip.flexion', 'ankle.dorsiflexion', 'lumbar.flexion', 'shoulder.flexion', 'root.x', 'root.z'] }
    const { part, whole } = bothWays(() => solveGroundKey(volume, spec, 8, true))
    expect(part).toEqual(whole)
  })
})
