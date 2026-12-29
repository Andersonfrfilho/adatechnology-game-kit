import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/** The dead's way up from face down: on the kit's own clip (`get_up`), the hips low until it is on its knees, never in the air, ending where `PRONE_RISE_EXIT` says. */
const BODY = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
const SAMPLES = 61
const riseOf = (): { frames: readonly pure.MixablePose[]; lowest: number[]; hips: number[] } => {
  const clip = pure.ground.groundAnimationsOf(BODY).find((animation) => animation.id === 'get_up')!
  const compiled = pure.compileSequence(BODY, clip)
  const { volume } = pure.ground.groundOf(BODY)
  const pose = pure.createPose(BODY)
  const posed = pure.createPosedSkeleton(BODY)
  const taken = Array.from({ length: SAMPLES }, (_, k) => {
    const t = Math.min(clip.duration - 1e-6, (k / (SAMPLES - 1)) * clip.duration)
    pure.samplePose(compiled, t, pose)
    pure.poseSkeleton(BODY, pose, posed, false)
    pure.ground.placeGroundFrame(volume, clip, t, posed)
    return pure.mixablePoseOf(BODY, posed)
  })
  pure.poseSkeleton(BODY, pure.createPose(BODY), posed, true)
  const { frames } = pure.undeadRiseOf(BODY, { frames: taken, duration: clip.duration }, pure.mixablePoseOf(BODY, posed), { x: 0, z: 0 })
  const root = BODY.index.get('pelvis')! * 3
  return {
    frames,
    lowest: frames.map((frame) => Math.min(...Array.from({ length: BODY.count }, (_, j) => frame.position[j * 3 + 1]!))),
    hips: frames.map((frame) => frame.position[root + 1]!),
  }
}

describe('the dead rise from face down', () => {
  const { frames, lowest, hips } = riseOf()
  it('has a joint by the floor in every frame', () => expect(Math.max(...lowest)).toBeLessThan(0.1))
  it('keeps the hips under its knees-and-hands height for the first half', () => expect(Math.max(...hips.slice(0, SAMPLES >> 1))).toBeLessThan(0.65))
  it('starts with the hips at its place and ends at the exit', () => {
    const root = BODY.index.get('pelvis')! * 3
    expect(Math.hypot(frames[0]!.position[root]!, frames[0]!.position[root + 2]!)).toBeLessThan(1e-3)
    const last = frames[SAMPLES - 1]!
    expect(Math.hypot(last.position[root]! - pure.PRONE_RISE_EXIT.x, last.position[root + 2]! - pure.PRONE_RISE_EXIT.z)).toBeLessThan(0.05)
  })
})
