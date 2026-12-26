import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/** A kick to the trunk (`createTrunkKickLayer`): the chest and the ribs go away from who kicks and the head after it, the belly folds with the arms in front, a roundhouse throws the body across; the feet stay, no jump. */
const BODIES = [
  ['a woman', { stature: 1.62, sex: 'female', age: 30, build: 1.2, muscularity: 'medium' }],
  ['an old man', { stature: 1.68, sex: 'male', age: 75, build: 1, muscularity: 'weak' }],
].map(([id, spec]) => [id as string, pure.buildSkeleton(pure.bodyMeasuresOf(spec as Parameters<typeof pure.bodyMeasuresOf>[0]))] as const)
const STEP = 1 / 60

describe.each(BODIES)('a kick to the trunk of %s', (_, skeleton) => {
  const layer = pure.createTrunkKickLayer(skeleton)
  const rest = pure.createPose(skeleton)
  const at = (t: number, kick: pure.TrunkKick, stance = rest, arms = 1) => {
    const pose = Float64Array.from(stance)
    layer.lay(pose, kick, t, arms)
    const posed = pure.createPosedSkeleton(skeleton)
    pure.poseSkeleton(skeleton, pose, posed)
    const of = (id: string): readonly [number, number, number] => {
      const j = skeleton.index.get(id)! * 3
      return [posed.position[j]!, posed.position[j + 1]!, posed.position[j + 2]!]
    }
    return { pose, of }
  }
  const kickOf = (kind: 'front' | 'round', region: pure.AimRegion): pure.TrunkKick => pure.trunkKickOf({ kind, leg: 'R', region, away: [0, -1], trained: false })!

  it('the chest: the shoulders go back at once, the head later than they, the hands ahead of the hips', () => {
    const kick = kickOf('front', 'chest')
    expect(kick.how).toBe('thrown')
    const [before, soon, late] = [at(0, kick), at(0.1, kick), at(0.34, kick)]
    expect(soon.of('thoracic')[2]).toBeLessThan(before.of('thoracic')[2] - 0.03)
    const nod = (shot: ReturnType<typeof at>): number => Math.atan2(shot.of('head')[2] - shot.of('neck')[2], shot.of('head')[1] - shot.of('neck')[1])
    expect(nod(soon)).toBeGreaterThan(nod(before))
    expect(nod(late)).toBeLessThan(nod(before))
    for (const side of ['L', 'R']) expect(at(0.25, kick).of(`wrist${side}`)[2]).toBeGreaterThan(at(0.25, kick).of('pelvis')[2] + 0.15)
  })

  it('the belly: the hips go back, the trunk folds over it, the hands in front of the trunk', () => {
    const kick = kickOf('front', 'stomach')
    expect(kick.how).toBe('folded')
    const [before, folded] = [at(0, kick), at(0.25, kick)]
    expect(folded.of('pelvis')[2]).toBeLessThan(before.of('pelvis')[2] - 0.08)
    expect(folded.of('neck')[1]).toBeLessThan(before.of('neck')[1] - 0.1)
    const belly = pure.bodyHurtPlaceOf(skeleton, 'stomach').at
    for (const side of ['L', 'R']) {
      expect(folded.of(`wrist${side}`)[2]).toBeGreaterThan(folded.of('lumbar')[2] + 0.15)
      // on the belly, not held out ahead of it
      const [wrist, trunk] = [folded.of(`wrist${side}`), folded.of('lumbar')]
      expect(Math.hypot(...wrist.map((v, k) => v - trunk[k]!))).toBeLessThan(Math.hypot(...belly) + 0.13)
    }
  })

  it('the ribs: thrown with the blow as the chest is, not left to bend over them', () => {
    for (const region of ['ribsL', 'ribsR'] as const) expect(kickOf('front', region)).toEqual(kickOf('front', 'chest'))
  })

  it('a roundhouse with the right leg throws it to its own right, not at who kicks', () => {
    const kick = kickOf('round', 'chest')
    const [before, thrown] = [at(0, kick), at(0.2, kick)]
    expect(thrown.of('neck')[0]).toBeLessThan(before.of('neck')[0] - 0.12)
    expect(thrown.of('neck')[2]).toBeLessThan(before.of('neck')[2])
  })

  it('the step from a stance begins with the feet where they are, and ends with them side by side', () => {
    const guard = pure.kickGuardPoseOf(skeleton)
    const feet = pure.standingFeetOf(skeleton, guard)
    const plan = pure.trunkKickStepOf([0, -1], 0.4, feet)
    const solver = pure.steppingSolverOf(skeleton, plan)
    const offOf = (key: pure.SequenceKey, wanted: pure.StandingFeet, by: number): number => {
      const pose = pure.createPose(skeleton)
      for (const [name, value] of Object.entries(key.angles)) {
        const [joint, axis] = name.split('.') as [string, string]
        pose[pure.poseSlot(skeleton, joint, axis)] = value
      }
      const stands = pure.standingFeetOf(skeleton, pose)
      return Math.max(...(['L', 'R'] as const).map((side) => Math.hypot(stands[side].at[0] - wanted[side].at[0], stands[side].at[1] - wanted[side].at[1] + by)))
    }
    const rested = pure.standingFeetOf(skeleton, rest)
    let last = solver.solve(0)
    expect(offOf(last, feet, 0)).toBeLessThan(0.02)
    // from the rest's places they would be this far off: the jump of the foot
    expect(offOf(last, rested, 0)).toBeGreaterThan(0.1)
    for (let k = 1; k <= solver.samples; k++) last = solver.solve(k)
    expect(offOf(last, rested, 0)).toBeLessThan(0.02)
  })

  it('the feet stay, no joint jumps, and it ends where it began', () => {
    const guard = pure.kickGuardPoseOf(skeleton)
    for (const [stance, arms] of [[rest, 1], [guard, 0]] as const) for (const kick of [kickOf('front', 'chest'), kickOf('front', 'stomach'), kickOf('round', 'chest')]) {
      let last = at(0, kick, stance, arms)
      const { of } = last
      let jump = 0, slid = 0
      for (let t = STEP; t <= pure.TRUNK_KICK_SECONDS + STEP; t += STEP) {
        const now = at(t, kick, stance, arms)
        for (let k = 3; k < now.pose.length; k++) jump = Math.max(jump, Math.abs(now.pose[k]! - last.pose[k]!))
        for (const toes of ['toesL', 'toesR']) slid = Math.max(slid, Math.hypot(now.of(toes)[0] - of(toes)[0], now.of(toes)[2] - of(toes)[2]))
        last = now
      }
      console.log(`${kick.how} ${kick.way.map((x) => x.toFixed(1))}: a joint ${jump.toFixed(1)} deg a frame, foot ${(slid * 1000).toFixed(1)} mm`)
      expect(jump).toBeLessThan(16)
      expect(slid).toBeLessThan(0.005)
      for (let k = 3; k < last.pose.length; k++) expect(Math.abs(last.pose[k]! - stance[k]!)).toBeLessThan(0.6)
    }
  })
})
