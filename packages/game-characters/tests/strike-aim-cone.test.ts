import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * The aim of a blow stays in the cone in front of the chest (owner, 2026-12-20: running and shoving, with the other body beside or behind, the hand chased it and the arm crossed the player's own
 * body backwards). The other body at 0, 45, 90, 135 and 180 degrees: the knuckles go ahead of the shoulders' plane, the arm's forearm and hand stay out of the own trunk, and past the cone the
 * blow is held at the cone's edge (review 2026-12-20: thrown straight ahead, the fist jumped about 40 degrees as the aim crossed the edge). The cone is the chest's real front (the guard has twisted
 * the trunk 25 degrees to one side), tested against the whole turn the joints can give, never the weighted one.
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
      expect(Math.abs(Math.atan2(out[0]!, out[2]!) * (180 / Math.PI))).toBeCloseTo(pure.STRIKE_AIM_CONE, 6)
      expect(Math.hypot(out[0]!, out[2]!)).toBeCloseTo(0.8, 9)
      expect(out[1]).toBe(1.3)
    }
  })
  it('the edge holds on the side the aim lies, round a chest turned: -90 round a chest at 20 is held at -40', () => {
    const out = new Float64Array(3)
    const radians = (-90 * Math.PI) / 180
    pure.aimInConeOf([0.8 * Math.sin(radians), 1.3, 0.8 * Math.cos(radians)], out, pure.STRIKE_AIM_CONE, 20)
    expect(Math.atan2(out[0]!, out[2]!) * (180 / Math.PI)).toBeCloseTo(-40, 6)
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
    // ahead of the chest's front (the shoulders' line turned a quarter), the cone being round the chest and no longer round the body's own front
    const l = skeleton.index.get('shoulderL')! * 3
    const r = skeleton.index.get('shoulderR')! * 3
    const lx = posed.position[l]! - posed.position[r]!, lz = posed.position[l + 2]! - posed.position[r + 2]!
    const length = Math.hypot(lx, lz)
    expect((posed.position[knuckle]! - posed.position[shoulder]!) * (-lz / length) + (posed.position[knuckle + 2]! - posed.position[shoulder + 2]!) * (lx / length)).toBeGreaterThan(0)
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

describe.each(['L', 'R'] as const)('the trunk and the chest plane, the %s arm', (side) => {
  const guard = pure.bodyAnimationsOf(skeleton).find((animation) => animation.id === 'fight_guard')!
  const sample = (degrees: number) => {
    const radians = (degrees * Math.PI) / 180
    const pose = pure.createPose(skeleton)
    pure.samplePose(pure.compileSequence(skeleton, pure.fightGuardOf(guard, side)), 0, pose)
    const posed = pure.createPosedSkeleton(skeleton)
    pure.poseSkeleton(skeleton, pose, posed)
    const knuckle = skeleton.index.get(`middleMCP${side}`)! * 3
    const contact = Float64Array.from([posed.position[knuckle]!, posed.position[knuckle + 1]!, posed.position[knuckle + 2]!])
    const before = pure.createPose(skeleton)
    before.set(pose)
    pure.createStrikeArm(skeleton, side).aim(pose, true, [0.7 * Math.sin(radians), 1.3, 0.7 * Math.cos(radians)], 1, contact)
    return { pose, before, posed }
  }
  const trunkYaw = (pose: Float64Array): number => pose[skeleton.slot[skeleton.index.get('thoracic')!]! + skeleton.defs[skeleton.index.get('thoracic')!]!.axes.findIndex((a) => a.name === 'twist')]! + pose[skeleton.slot[skeleton.index.get('lumbar')!]! + skeleton.defs[skeleton.index.get('lumbar')!]!.axes.findIndex((a) => a.name === 'twist')]!

  const front = (pose: Float64Array): number => trunkYaw(pose)
  // the turn an aim asks of the trunk: its angle past the cone round the chest's front as the guard has it, up to STRIKE_TRUNK_MAX, whichever side and whichever hand
  it.each([75, 90, -75, -90, 120, -120])('an aim at %i degrees: the trunk turns toward it by what it lacks of the cone round the chest, at most STRIKE_TRUNK_MAX', (degrees) => {
    const { pose, before } = sample(degrees)
    const sign = Math.sign(degrees)
    const past = Math.abs(degrees - front(before)) - (sign === (side === 'R' ? 1 : -1) ? pure.STRIKE_AIM_CONE_ACROSS : pure.STRIKE_AIM_CONE)
    const turn = (trunkYaw(pose) - trunkYaw(before)) * sign
    if (past <= 0) {
      expect(Math.abs(turn)).toBeLessThan(1e-9)
    } else {
      // what the joints can still give toward it: the whole range (30 degrees, thoracic 25 and lumbar 5) less the twist the guard has put there already (the rest is the pelvis' and the feet's)
      const room = 30 - trunkYaw(before) * sign
      expect(turn).toBeGreaterThan(Math.min(past, pure.STRIKE_TRUNK_MAX, room) - 1e-6)
      expect(turn).toBeLessThanOrEqual(pure.STRIKE_TRUNK_MAX + 1e-6)
    }
  })
  it.each([-30, 0, 30])('an aim at %i degrees, inside the cone round the chest: the trunk stays as the clip has it', (degrees) => {
    const { pose, before } = sample(degrees)
    // the guard's chest is turned 25 degrees to one side: these are within 60 of it for both hands
    expect(Math.abs(trunkYaw(pose) - trunkYaw(before))).toBeLessThan(1e-9)
  })
  it.each([[59, 61], [-59, -61], [89, 91]])('aims at %i and %i degrees: the fist is the same, to 5 degrees, at any weight (no jump at the cone)', (a, b) => {
    for (const weight of [0.5, 0.99, 1]) {
      const bearing = (degrees: number): number => {
        const radians = (degrees * Math.PI) / 180
        const pose = pure.createPose(skeleton)
        pure.samplePose(pure.compileSequence(skeleton, pure.fightGuardOf(guard, side)), 0, pose)
        const posed = pure.createPosedSkeleton(skeleton)
        pure.poseSkeleton(skeleton, pose, posed)
        const knuckle = skeleton.index.get(`middleMCP${side}`)! * 3
        const contact = Float64Array.from([posed.position[knuckle]!, posed.position[knuckle + 1]!, posed.position[knuckle + 2]!])
        pure.createStrikeArm(skeleton, side).aim(pose, true, [0.7 * Math.sin(radians), 1.3, 0.7 * Math.cos(radians)], weight, contact)
        pure.poseSkeleton(skeleton, pose, posed)
        const sh = skeleton.index.get(`shoulder${side}`)! * 3
        return Math.atan2(posed.position[knuckle]! - posed.position[sh]!, posed.position[knuckle + 2]! - posed.position[sh + 2]!) * (180 / Math.PI)
      }
      expect(Math.abs(bearing(a) - bearing(b))).toBeLessThan(5)
    }
  })
  it.each([0, 45, 75, 90, 135, 180, -75, -135])('an aim at %i degrees: the wrist and the knuckles stay ahead of the plane of the shoulders', (degrees) => {
    const { posed } = sample(degrees)
    const p = posed.position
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
