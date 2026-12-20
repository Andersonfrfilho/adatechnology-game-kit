import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * The shoulder bump (owner, 2026-12-20: "os esbarrões ABREM OS BRAÇOS; deveria ser a animação de OMBROS e TORCENDO, empurrando"): the chest turns 25 to 45 degrees by the energy, the arms stay by the
 * body (the arm of the contact folds in, the other swings forward a little), both bodies react, the head turns to the other late. The open arms are a hard stumble's, never a bump's.
 */
const MAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
const WALK = 1.4
const NORTH = 0
const SOUTH = Math.PI
const body = (place: readonly [number, number], yaw: number, speed: number): pure.BumpBody => ({ place, yaw, velocity: [Math.sin(yaw) * speed, Math.cos(yaw) * speed], mass: 75 })
const margin = pure.shoveOutcomeOf(1, [0, -1]).margin

/** The sum of the pelvis, lumbar and thoracic twist of the angles (the chest's turn about the spine, degrees). */
const turnOf = (angles: Readonly<Record<string, number>>): number => (angles['pelvis.twist'] ?? 0) + (angles['lumbar.twist'] ?? 0) + (angles['thoracic.twist'] ?? 0)

/** The pose of `angles` over the rest pose, posed. */
const posedOf = (angles: Readonly<Record<string, number>>): pure.PosedSkeleton => {
  const posed = pure.createPosedSkeleton(MAN)
  pure.poseSkeleton(MAN, pure.ground.declaredPose(MAN, angles), posed)
  return posed
}
const at = (posed: pure.PosedSkeleton, id: string): readonly [number, number, number] => {
  const i = MAN.index.get(id)!
  return [posed.position[i * 3]!, posed.position[i * 3 + 1]!, posed.position[i * 3 + 2]!]
}

describe('the shoulder bump', () => {
  it('turns the chest 25 to 45 degrees at the peak, more for more energy', () => {
    const turns = [0.05, 0.25, 0.45, 0.7, 0.95].map((share) => {
      const outcome = pure.bumpOutcomeOf(margin * share, [0, -1], undefined, 0.3)
      const angles = outcome.kind === 'stagger' ? pure.bumpRecoveryOf(pure.shoveRecoveryOf([0, -1], pure.shoveOutcomeOf(margin * share, [0, -1]))!, [0, -1], outcome).trunk : pure.staggerOf({ direction: [0, -1], cause: 'bump', energy: margin * share, spin: 0.3 })!.twist!.angles
      return Math.abs(turnOf(angles))
    })
    for (const turn of turns) {
      expect(turn).toBeGreaterThanOrEqual(25 - 1e-9)
      expect(turn).toBeLessThanOrEqual(45 + 1e-9)
    }
    expect(turns[4]!).toBeGreaterThan(turns[0]! + 8)
    // the joints stay within their own limits: the lumbar and the thoracic take what they can, the pelvis the rest
    const angles = pure.staggerOf({ direction: [0, -1], cause: 'bump', energy: margin * 0.45, spin: 0.3 })!.twist!.angles
    expect(Math.abs(angles['lumbar.twist']!)).toBeLessThanOrEqual(5)
    expect(Math.abs(angles['thoracic.twist']!)).toBeLessThanOrEqual(25)
  })

  it('turns the contact shoulder back: the front turns to the side of the contact, the head follows it to the same side, late', () => {
    for (const [spin, sign] of [[0.5, 1], [-0.5, -1]] as const) {
      const plan = pure.staggerOf({ direction: [0, -1], cause: 'bump', energy: margin * 0.3, spin })!
      expect(Math.sign(turnOf(plan.twist!.angles))).toBe(sign)
      expect(Math.sign(plan.twist!.late['neck.twist']!)).toBe(sign)
      // the head does not move when the chest starts, and comes in after: 0 at the contact, 0 before its delay, 1 at its peak, 0 at the end
      expect(pure.bumpLateWeightAt(plan.twist!, 0)).toBe(0)
      expect(pure.bumpLateWeightAt(plan.twist!, plan.twist!.lateBy)).toBe(0)
      expect(pure.bumpTwistWeightAt(plan.twist!, plan.twist!.rise)).toBeCloseTo(1, 6)
      expect(pure.bumpLateWeightAt(plan.twist!, plan.twist!.rise)).toBeLessThan(0.5)
      expect(pure.bumpLateWeightAt(plan.twist!, plan.twist!.lateBy + plan.twist!.rise)).toBeCloseTo(1, 6)
      expect(pure.bumpLateWeightAt(plan.twist!, plan.seconds)).toBe(0)
    }
  })

  it.each([
    ['light', 0.2],
    ['medium', 0.45],
  ])('keeps the hands under the shoulders and by the body (within 25 cm of the hip across) in a %s bump', (_, share) => {
    for (const spin of [0.5, -0.5]) {
      const plan = pure.staggerOf({ direction: [0, -1], cause: 'bump', energy: margin * share, spin })!
      const angles = plan.twist ? plan.twist.angles : pure.bumpRecoveryOf(plan.recovery!, [0, -1], pure.bumpOutcomeOf(margin * share, [0, -1], undefined, spin)).trunk
      const arms = plan.twist ? {} : pure.bumpRecoveryOf(plan.recovery!, [0, -1], pure.bumpOutcomeOf(margin * share, [0, -1], undefined, spin)).arms
      const posed = posedOf({ ...angles, ...arms })
      for (const id of ['L', 'R']) {
        const hand = at(posed, `wrist${id}`)
        expect(hand[1]).toBeLessThan(at(posed, `shoulder${id}`)[1])
        expect(Math.abs(hand[0] - at(posed, `hip${id}`)[0])).toBeLessThanOrEqual(0.25)
        // neither arm opens: from the shoulder the hand is within 32 degrees of straight down (the free arm swings a little forward with the turn, the contact arm goes back), and the layer's own abduction is small
        const from = at(posed, `shoulder${id}`)
        const reach = Math.hypot(hand[0] - from[0], hand[1] - from[1], hand[2] - from[2])
        expect((Math.acos((from[1] - hand[1]) / reach) * 180) / Math.PI).toBeLessThanOrEqual(32)
      }
      for (const [name, value] of Object.entries({ ...angles, ...arms })) {
        if (name.includes('abduction')) expect(Math.abs(value)).toBeLessThanOrEqual(15)
      }
    }
  })

  it('does not open the arms in the stumble of a bump (a shove\'s stumble does)', () => {
    const outcome = pure.bumpOutcomeOf(margin * 0.75, [0, -1])
    expect(outcome.kind).toBe('stagger')
    const shove = pure.shoveRecoveryOf([0, -1], pure.shoveOutcomeOf(margin * 0.75, [0, -1]))!
    expect(shove.arms['shoulder.abduction']).toBeGreaterThan(40)
    const bump = pure.bumpRecoveryOf(shove, [0, -1], outcome)
    for (const [name, value] of Object.entries(bump.arms)) if (name.includes('abduction')) expect(Math.abs(value)).toBeLessThan(10)
    expect(Math.abs(turnOf(bump.trunk))).toBeGreaterThanOrEqual(25)
  })

  it('makes both bodies react, the one who bumps too (a little less when it is heavier)', () => {
    const bump = pure.bumpOf(body([0, 0], NORTH, WALK), body([0.42, 0.15], SOUTH, WALK))
    for (const reaction of [bump.a, bump.b]) {
      expect(reaction.outcome.kind).not.toBe('none')
      const plan = pure.staggerOf(reaction.request)!
      expect(Math.abs(turnOf(plan.twist ? plan.twist.angles : plan.trunk))).toBeGreaterThanOrEqual(25)
    }
    // across the way they turn the opposite ways (a left shoulder to a left shoulder: one front to its left, the other to its right in its own frame is the same side of the street)
    expect(Math.sign(bump.a.outcome.spin)).not.toBe(0)
  })
})

describe('what a body does after the bump', () => {
  it('lifts the arm out and palm up and shakes the head when it stops to complain, over the same body', () => {
    const peak = pure.afterGestureAt('complain', 1, 0.8, 2)
    expect(peak['shoulderL.abduction']).toBeGreaterThan(30)
    expect(peak['forearmL.pronation']).toBeLessThan(-40)
    expect(peak['thoracic.flexion']).toBeGreaterThan(5)
    expect(peak['shoulderR.abduction']).toBeUndefined()
    const shakes = [0.8, 0.9, 1.0, 1.1, 1.2].map((t) => pure.afterGestureAt('complain', 1, t, 2)['neck.twist']!)
    expect(Math.max(...shakes)).toBeGreaterThan(5)
    expect(Math.min(...shakes)).toBeLessThan(-5)
    // nothing before and after
    expect(pure.afterGestureAt('complain', 1, 0, 2)).toEqual({})
    expect(pure.afterGestureAt('complain', 1, 2, 2)).toEqual({})
  })

  it('looks back over the shoulder of the side of the other body when it walks on, and raises a hand to apologise on the right arm', () => {
    expect(pure.afterGestureAt('glance', 1, 0.8, 1.6)['neck.twist']).toBeGreaterThan(20)
    expect(pure.afterGestureAt('glance', -1, 0.8, 1.6)['neck.twist']).toBeLessThan(-20)
    const sorry = pure.afterGestureAt('apologise', -1, 0.8, 1.6)
    expect(sorry['shoulderR.flexion']).toBeGreaterThan(20)
    expect(sorry['shoulderL.flexion']).toBeUndefined()
    // the hand is up at the peak
    const posed = posedOf(sorry)
    expect(at(posed, 'shoulderL')[0]).toBeGreaterThan(0)
    // at chest height, not at the brow: over the belt, under the shoulder, and out in front of the trunk, palm to the other
    expect(at(posed, 'wristR')[1]).toBeGreaterThan(at(posed, 'hipR')[1] + 0.3)
    expect(at(posed, 'wristR')[1]).toBeLessThan(at(posed, 'shoulderR')[1] + 0.05)
    expect(at(posed, 'wristR')[2]).toBeGreaterThan(at(posed, 'shoulderR')[2] + 0.1)
  })

  it('folds the arm of the gesture in when the other body is near (by the gap between the surfaces; the head and the chest keep their part)', () => {
    const far = pure.afterGestureAt('complain', 1, 0.8, 2, undefined, 1)
    const at08 = pure.afterGestureAt('complain', 1, 0.8, 2, undefined, 0.3)
    const near = pure.afterGestureAt('complain', 1, 0.8, 2, undefined, 0.02)
    expect(far['shoulderL.abduction']).toBeGreaterThan(40)
    expect(at08['shoulderL.abduction']!).toBeLessThan(far['shoulderL.abduction']! * 0.5)
    expect(near['shoulderL.abduction']).toBe(0)
    expect(near['thoracic.flexion']).toBe(far['thoracic.flexion'])
  })
})
