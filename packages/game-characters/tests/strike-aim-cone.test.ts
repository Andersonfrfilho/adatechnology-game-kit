import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * The aim of a blow stays in the cone in front of the chest (owner, 2026-12-20: running and shoving, with the other body beside or behind, the hand chased it and the arm crossed the player's own
 * body backwards). The other body at 0, 45, 90, 135 and 180 degrees: the knuckles go ahead of the shoulders' plane, the arm's forearm and hand stay out of the own trunk, and past the cone the
 * blow goes straight ahead.
 */
const DEGREES = [0, 45, 90, 135, 180] as const
const body = pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30 })
const skeleton = pure.buildSkeleton(body)

describe('aimInConeOf', () => {
  it.each(DEGREES)('the other body at %i degrees: kept at the cone edge or straight ahead', (degrees) => {
    const radians = (degrees * Math.PI) / 180
    const out = new Float64Array(3)
    const moved = pure.aimInConeOf([0.8 * Math.sin(radians), 1.3, 0.8 * Math.cos(radians)], out)
    if (degrees <= pure.STRIKE_AIM_CONE) {
      expect(moved).toBe(false)
      expect(out[0]).toBeCloseTo(0.8 * Math.sin(radians), 9)
    } else {
      expect(moved).toBe(true)
      expect(out[0]).toBeCloseTo(0, 9)
      expect(out[2]).toBeCloseTo(0.8, 9)
      expect(out[1]).toBe(1.3)
    }
  })
})

describe.each(['L', 'R'] as const)('the %s arm aimed at the other body', (side) => {
  it.each(DEGREES)('at %i degrees: the knuckles ahead of the shoulder, the forearm and hand out of the own trunk', (degrees) => {
    const radians = (degrees * Math.PI) / 180
    const guard = pure.bodyAnimationsOf(skeleton).find((animation) => animation.id === 'fight_guard')!
    const pose = pure.createPose(skeleton)
    pure.samplePose(pure.compileSequence(skeleton, pure.fightGuardOf(guard, side)), 0, pose)
    const posed = pure.createPosedSkeleton(skeleton)
    pure.poseSkeleton(skeleton, pose, posed)
    const knuckle = skeleton.index.get(`middleMCP${side}`)! * 3
    const contact = Float64Array.from([posed.position[knuckle]!, posed.position[knuckle + 1]!, posed.position[knuckle + 2]!])
    const arm = pure.createStrikeArm(skeleton, side)
    arm.aim(pose, true, [0.7 * Math.sin(radians), 1.3, 0.7 * Math.cos(radians)], 1, contact)
    pure.poseSkeleton(skeleton, pose, posed)
    const shoulder = skeleton.index.get(`shoulder${side}`)! * 3
    expect(posed.position[knuckle + 2]!).toBeGreaterThan(posed.position[shoulder + 2]!)
    const shell = pure.interaction.bodyShellOf(skeleton)
    const rest = new Float64Array(pure.interaction.armTrunkSamples(shell))
    const restPosed = pure.createPosedSkeleton(skeleton)
    pure.poseSkeleton(skeleton, pure.createPose(skeleton), restPosed)
    pure.interaction.armTrunkDepths(shell, restPosed, rest)
    const depths = new Float64Array(rest.length)
    pure.interaction.armTrunkDepths(shell, posed, depths)
    // capsules: upper arms L,R (0,1), forearms L,R (2,3), hands L,R (4,5), 6 samples each: the aimed side's forearm and hand
    let worst = 0
    for (const capsule of side === 'L' ? [2, 4] : [3, 5]) {
      for (let k = capsule * 6; k < capsule * 6 + 6; k++) worst = Math.max(worst, depths[k]! - rest[k]!)
    }
    expect(worst).toBeLessThanOrEqual(0.005)
  })
})
