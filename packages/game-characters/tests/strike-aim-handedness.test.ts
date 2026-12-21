import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * The cone of the aim and the chest's plane hold mirrored (owner, 2026-12-20: "lutadores destros e canhotos de verdade"): the southpaw's right arm aimed at a point ends where the orthodox left arm aimed at its
 * mirror ends, the mirror of it; the side the arm crosses its own chest to (the cone of 45 degrees against 60) is the arm's, so it follows the hand, not the guard.
 */
const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30 }))
const guard = pure.BODY_ANIMATIONS.find((animation) => animation.id === 'fight_guard')!
const DEGREES = [-135, -90, -75, -60, -45, 0, 45, 60, 75, 90, 135] as const

type Aimed = { readonly pose: Float64Array; readonly posed: pure.PosedSkeleton }
const aimed = (lead: 'L' | 'R', degrees: number): Aimed => {
  const side = lead
  const radians = ((lead === 'L' ? degrees : -degrees) * Math.PI) / 180
  const pose = pure.createPose(skeleton)
  pure.samplePose(pure.compileSequence(skeleton, pure.handedAnimationOf(guard, lead)), 0, pose)
  const posed = pure.createPosedSkeleton(skeleton)
  pure.poseSkeleton(skeleton, pose, posed)
  const knuckle = skeleton.index.get(`middleMCP${side}`)! * 3
  const contact = Float64Array.from([posed.position[knuckle]!, posed.position[knuckle + 1]!, posed.position[knuckle + 2]!])
  pure.createStrikeArm(skeleton, side).aim(pose, true, [0.7 * Math.sin(radians), 1.3, 0.7 * Math.cos(radians)], 1, contact)
  pure.poseSkeleton(skeleton, pose, posed, true)
  return { pose, posed }
}
const twistOf = (pose: Float64Array): number => ['thoracic', 'lumbar'].reduce((sum, joint) => sum + pose[pure.poseSlot(skeleton, joint, 'twist')]!, 0)

describe('the aim of a southpaw arm is the mirror of the orthodox one', () => {
  it.each(DEGREES)('an aim at %i degrees: the right arm of the southpaw at its mirror ends the mirror of the left arm of the orthodox, the trunk turned the other way by the same', (degrees) => {
    const orthodox = aimed('L', degrees)
    const southpaw = aimed('R', degrees)
    for (const joint of ['middleMCP', 'wrist', 'elbow', 'shoulder']) {
      const l = skeleton.index.get(`${joint}L`)! * 3
      const r = skeleton.index.get(`${joint}R`)! * 3
      expect(Math.abs(southpaw.posed.position[r]! + orthodox.posed.position[l]!), `${joint} x`).toBeLessThan(0.02)
      expect(Math.abs(southpaw.posed.position[r + 1]! - orthodox.posed.position[l + 1]!), `${joint} y`).toBeLessThan(0.02)
      expect(Math.abs(southpaw.posed.position[r + 2]! - orthodox.posed.position[l + 2]!), `${joint} z`).toBeLessThan(0.02)
    }
    expect(twistOf(southpaw.pose)).toBeCloseTo(-twistOf(orthodox.pose), 0)
  })

  it('the cone across the chest is the arm\'s: a right fist aimed to the left is held at 45 degrees, as a left fist aimed to the right', () => {
    const out = new Float64Array(3)
    const radians = (-80 * Math.PI) / 180
    pure.aimInConeOf([0.8 * Math.sin(radians), 1.3, 0.8 * Math.cos(radians)], out, pure.STRIKE_AIM_CONE, 0, -1, pure.STRIKE_AIM_CONE_ACROSS)
    expect(Math.atan2(out[0]!, out[2]!) * (180 / Math.PI)).toBeCloseTo(-pure.STRIKE_AIM_CONE_ACROSS, 6)
    const mirrored = new Float64Array(3)
    pure.aimInConeOf([-0.8 * Math.sin(radians), 1.3, 0.8 * Math.cos(radians)], mirrored, pure.STRIKE_AIM_CONE, 0, 1, pure.STRIKE_AIM_CONE_ACROSS)
    expect(mirrored[0]).toBeCloseTo(-out[0]!, 9)
    expect(mirrored[2]).toBeCloseTo(out[2]!, 9)
  })
})
