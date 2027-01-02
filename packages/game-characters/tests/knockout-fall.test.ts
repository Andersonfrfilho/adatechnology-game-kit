import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * The knockout fall (owner, 2026-12-19): limp, the knees give, nothing breaks the fall; the body goes the way the blow throws it (on its back, or on a side), lies a few seconds and gets up in
 * 3 to 5 s. One body per test, so no test holds the worker long (the ground clips of a body are solved on first read: a second or two).
 */
const MAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
const WOMAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.62, sex: 'female', age: 30, build: 1.2, muscularity: 'medium' }))

/** Where joint `id` of `skeleton` is at the end of ground clip `clip`, in the body's own frame (x its left, z its front), metres. */
const endOf = (skeleton: pure.Skeleton, clip: string, id: string): [number, number, number] => {
  const animation = pure.ground.groundAnimationsOf(skeleton).find((a) => a.id === clip)!
  const pose = pure.createPose(skeleton)
  const posed = pure.createPosedSkeleton(skeleton)
  const t = animation.duration - 1e-3
  pure.samplePose(pure.compileSequence(skeleton, animation), t, pose)
  pure.poseSkeleton(skeleton, pose, posed, false)
  pure.ground.placeGroundFrame(pure.ground.groundOf(skeleton).volume, animation, t, posed)
  const j = skeleton.index.get(id)! * 3
  return [posed.position[j]!, posed.position[j + 1]!, posed.position[j + 2]!]
}

const durationOf = (skeleton: pure.Skeleton, clip: string): number => pure.ground.groundAnimationsOf(skeleton).find((a) => a.id === clip)!.duration

describe('knockout fall', () => {
  it('goes the way the blow throws the body: back when pushed back, else to the side it is pushed to', () => {
    expect(pure.knockoutSideOf([0, -1])).toBe('back')
    expect(pure.knockoutSideOf([0.4, -1])).toBe('back')
    expect(pure.knockoutSideOf([1, -0.3])).toBe('left')
    expect(pure.knockoutSideOf([-1, -0.3])).toBe('right')
    // thrown forward (a blow from behind): onto the side it leans to, never face first
    expect(pure.knockoutSideOf([-0.1, 1])).toBe('right')
    expect(pure.fallClipsOf({ cause: 'knockout', direction: [0, -1] })).toEqual(pure.KNOCKOUT_CLIPS.back)
    expect(pure.fallClipsOf({ cause: 'knockout', direction: [1, 0] })).toEqual(pure.KNOCKOUT_CLIPS.left)
    // a sweep: on the back or a side, never face first (owner, 2026-12-21)
    expect(pure.fallClipsOf({ cause: 'sweep', direction: [1, 0] })).toEqual(pure.SWEEP_CLIPS.left)
    expect(pure.fallClipsOf({ cause: 'sweep', direction: [0, -1] })).toEqual(pure.SWEEP_CLIPS.back)
    expect(pure.fallClipsOf({ cause: 'sweep', direction: [-0.1, 1] })).toEqual(pure.SWEEP_CLIPS.right)
    expect(pure.fallClipIdsOf('knockout')).toHaveLength(6)
  })

  it('lays the body on its back for a blow that pushes it back: the pelvis under 45% of the stature in about 0.32 s, the whole fall under a second, then the lie of a few seconds', () => {
    const plan = pure.fallOf(MAN, { direction: [0, -1], cause: 'knockout', energy: 1 })!
    expect(plan).toMatchObject({ down: 'knockout_back', up: 'knockout_get_up_back', lie: pure.KNOCKOUT_LIE })
    expect(pure.KNOCKOUT_LIE).toBeGreaterThanOrEqual(2)
    expect(pure.KNOCKOUT_LIE).toBeLessThanOrEqual(6)
    const fall = pure.FALL_MEASURED_KNOCKOUT
    // a little slower than the measured sweep (limp: the knees give first), not much
    expect(fall.within).toBeGreaterThan(pure.FALL_MEASURED.within)
    expect(fall.within).toBeLessThan(pure.FALL_MEASURED.within + 0.1)
    const stature = MAN.measures.stature
    expect(pure.fallPelvisHeightAt(MAN, plan, fall.within + 0.01)).toBeLessThan(fall.pelvisBelow * stature)
    expect(pure.fallPelvisHeightAt(MAN, plan, fall.within - 0.05)).toBeGreaterThan(fall.pelvisBelow * stature)
    expect(durationOf(MAN, plan.down) / plan.rate).toBeLessThan(1.1)
    // on its back: the head behind where the feet stood, on the floor, the pelvis down
    const head = endOf(MAN, plan.down, 'head')
    expect(head[2]).toBeLessThan(-0.35 * stature)
    expect(head[1]).toBeLessThan(0.15 * stature)
    expect(endOf(MAN, plan.down, 'pelvis')[1]).toBeLessThan(0.12 * stature)
  }, 30000)

  it('lays the body on the side the blow pushes it to (its left, its right), with the arm under it thrown forward, not propping it', () => {
    const stature = WOMAN.measures.stature
    for (const [direction, side] of [
      [[1, 0], 1],
      [[-1, 0], -1],
    ] as const) {
      const plan = pure.fallOf(WOMAN, { direction, cause: 'knockout', energy: 1 })!
      const head = endOf(WOMAN, plan.down, 'head')
      expect(head[0] * side, plan.down).toBeGreaterThan(0.3 * stature)
      expect(head[1], plan.down).toBeLessThan(0.25 * stature)
      expect(endOf(WOMAN, plan.down, 'pelvis')[1], plan.down).toBeLessThan(0.25 * stature)
      expect(durationOf(WOMAN, plan.down) / plan.rate, plan.down).toBeLessThan(1.1)
    }
  }, 30000)

  it('gets up in 3 to 5 s from the back, from a side and from the face (the face-down rise of a sweep shortened from 6.5 s), standing at the end', () => {
    const standing = pure.createPosedSkeleton(MAN)
    pure.poseSkeleton(MAN, pure.createPose(MAN), standing)
    const pelvis = standing.position[MAN.index.get('pelvis')! * 3 + 1]!
    for (const clip of ['knockout_get_up_back', 'knockout_get_up_left', 'knockout_get_up_right', 'get_up']) {
      const seconds = durationOf(MAN, clip)
      expect(seconds, clip).toBeGreaterThanOrEqual(3)
      expect(seconds, clip).toBeLessThanOrEqual(5)
      expect(pure.groundPelvisHeightAt(MAN, clip, 0), clip).toBeLessThan(0.3 * MAN.measures.stature)
      expect(pure.groundPelvisHeightAt(MAN, clip, seconds - 1e-3), clip).toBeGreaterThan(0.9 * pelvis)
    }
  }, 30000)

  it('passes the floor checks: nothing under the floor, nothing past a joint range, the held postures touching and balanced', () => {
    for (const clip of pure.fallClipIdsOf('knockout')) {
      const animation = pure.ground.groundAnimationsOf(MAN).find((a) => a.id === clip)!
      expect(pure.ground.checkGroundAnimation(MAN, animation).map((f) => pure.ground.groundFailureLine('man', f)), clip).toEqual([])
    }
  }, 30000)
})
