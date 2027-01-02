import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * The hips of a blow turn the chest past what the trunk's twist joints tell the cone (a hook's pivot): an aim on the arm's own side then leaves the hand behind the chest's plane. The trunk, which
 * still has range, comes round to it: the arm pushed forward alone took the fist off the aim (a blocked hook stopped 7 cm short of the guard).
 */
const body = pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30 })
const skeleton = pure.buildSkeleton(body)
const slotOf = (joint: string, axis: string): number => {
  const i = skeleton.index.get(joint)!
  return skeleton.slot[i]! + skeleton.defs[i]!.axes.findIndex((a) => a.name === axis)
}

describe.each(['L', 'R'] as const)('the %s arm with the hips turned away from the aim', (side) => {
  const own = side === 'L' ? 1 : -1
  it.each([35, 40, 45])('hips turned %i degrees: the knuckles get to the aim, the wrist and the knuckles ahead of the shoulders', (hips) => {
    const guard = pure.bodyAnimationsOf(skeleton).find((animation) => animation.id === 'fight_guard')!
    const pose = pure.createPose(skeleton)
    pure.samplePose(pure.compileSequence(skeleton, pure.fightGuardOf(guard, side)), 0, pose)
    const pelvis = slotOf('pelvis', 'twist')
    pose[pelvis] = pose[pelvis]! - own * hips
    const posed = pure.createPosedSkeleton(skeleton)
    pure.poseSkeleton(skeleton, pose, posed)
    const knuckle = skeleton.index.get(`middleMCP${side}`)! * 3
    const contact = Float64Array.from([posed.position[knuckle]!, posed.position[knuckle + 1]!, posed.position[knuckle + 2]!])
    const aim = [own * 0.15, 1.38, 0.55]
    const arm = pure.createStrikeArm(skeleton, side)
    arm.aim(pose, true, aim, 1, contact)
    pure.poseSkeleton(skeleton, pose, posed)
    const p = posed.position
    expect(Math.hypot(p[knuckle]! - aim[0]!, p[knuckle + 1]! - aim[1]!, p[knuckle + 2]! - aim[2]!)).toBeLessThan(0.02)
    const sh = skeleton.index.get(`shoulder${side}`)! * 3
    const l = skeleton.index.get('shoulderL')! * 3
    const r = skeleton.index.get('shoulderR')! * 3
    const lx = p[l]! - p[r]!, lz = p[l + 2]! - p[r + 2]!
    const length = Math.hypot(lx, lz)
    for (const joint of [`wrist${side}`, `middleMCP${side}`]) {
      const k = skeleton.index.get(joint)! * 3
      expect((p[k]! - p[sh]!) * (-lz / length) + (p[k + 2]! - p[sh + 2]!) * (lx / length)).toBeGreaterThan(pure.STRIKE_AHEAD - 0.005)
    }
  })
})
