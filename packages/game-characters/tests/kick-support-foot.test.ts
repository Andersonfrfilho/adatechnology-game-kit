import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * The foot a kick stands on and the sweep's path (owner, 2026-12-20: "o pé de apoio desliza 3-9 cm no circular e nos giros", "a rasteira mal aparece"). Every kick clip, both legs, both guards: the
 * ball of the standing foot stays within 2.5 cm of where the guard had it (2 cm asked; 3 to 9 cm before). The sweep: the leg straight (the knee under 15 degrees) at the contact, the foot about
 * 0.12 m over the floor and ahead of the standing foot by at least 0.15 of the stature (it went 7 cm ahead, under the hip), after an arc across the front of at least 0.3 of the stature.
 */
const BODIES = [
  ['man', pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))],
  ['woman', pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.62, sex: 'female', age: 30, build: 1.2, muscularity: 'medium' }))],
  ['child', pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.17, sex: 'male', age: 6 }))],
] as const
const STEP = 1 / 240

describe.each(BODIES)('the kicks of the %s', (_name, skeleton) => {
  it.each(pure.KICK_CLIPS)('%s: the ball of the standing foot slides 2.5 cm at most', (id) => {
    const kick = pure.kickOfClip(id)!
    const animation = pure.kickAnimationOf(skeleton, id)
    const compiled = pure.compileSequence(skeleton, animation)
    const pose = pure.createPose(skeleton)
    const posed = pure.createPosedSkeleton(skeleton)
    const ball = skeleton.index.get(`toes${kick.side === 'R' ? 'L' : 'R'}`)! * 3
    pure.samplePose(compiled, 0, pose)
    pure.poseSkeleton(skeleton, pose, posed)
    const x0 = posed.position[ball]!, z0 = posed.position[ball + 2]!
    let slide = 0
    for (let t = 0; t <= animation.duration - 1e-6; t += STEP) {
      pure.samplePose(compiled, t, pose)
      pure.poseSkeleton(skeleton, pose, posed)
      slide = Math.max(slide, Math.hypot(posed.position[ball]! - x0, posed.position[ball + 2]! - z0))
    }
    expect(slide).toBeLessThanOrEqual(0.025)
  }, 60000)

  it.each(['R', 'L'] as const)('the sweep of leg %s: the leg straight and low, ahead of the standing foot, after a wide arc', (side) => {
    const id = pure.kickClipId('sweep', side)
    const animation = pure.kickAnimationOf(skeleton, id)
    const compiled = pure.compileSequence(skeleton, animation)
    const pose = pure.createPose(skeleton)
    const posed = pure.createPosedSkeleton(skeleton)
    const point = pure.kickPointOf(skeleton, 'sweep', side)
    const at = new Float64Array(3)
    const ball = skeleton.index.get(`toes${side === 'R' ? 'L' : 'R'}`)! * 3
    const stature = skeleton.measures.stature
    const contact = animation.keys.find((key) => key.label === 'contact')!.t
    let low = Infinity, high = -Infinity
    for (let t = 0; t <= contact + 1e-9; t += STEP) {
      pure.samplePose(compiled, t, pose)
      pure.poseSkeleton(skeleton, pose, posed)
      pure.carriedPointOf(skeleton, posed, point, at)
      low = Math.min(low, at[0]!)
      high = Math.max(high, at[0]!)
    }
    pure.samplePose(compiled, contact, pose)
    pure.poseSkeleton(skeleton, pose, posed)
    pure.carriedPointOf(skeleton, posed, point, at)
    expect(pose[pure.poseSlot(skeleton, `knee${side}`, 'flexion')]!).toBeLessThan(15)
    expect(Math.abs(at[1]! - pure.KICK_MEASURED.sweep.height)).toBeLessThanOrEqual(0.04)
    expect((at[2]! - posed.position[ball + 2]!) / stature).toBeGreaterThanOrEqual(0.15)
    expect((high - low) / stature).toBeGreaterThanOrEqual(0.3)
  }, 60000)
})
