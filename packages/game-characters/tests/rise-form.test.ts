import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * Two ways up from a fall (owner, 2026-12-21): with strength, through the full squat on both flat feet (the firm rise, as before); tired or weak, one leg after the other ("quando estamos
 * cansados, ou pessoas que não têm muita força, usam uma perna depois a outra"), the leg of the strong side ahead (a right-handed body plants its right foot first), and now and then the front
 * knee gives for a moment ("pode até simular às vezes uma bambeada"). The choice reads the tiredness, the age and the build (`RISE_FORM_RULES`), by the seed.
 */
const body = (age: number, muscularity: 'weak' | 'medium' | 'strong' = 'medium') => pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age, build: 1, muscularity }))
const MAN = body(30)
const SEEDS = Array.from({ length: 200 }, (_, i) => pure.fallSeedOf({ direction: [0, -1], energy: 0.7 }, `body#${i}`))
const shove = (tiredness: number, handedness: pure.Handedness = 'right'): pure.FallRequest => ({ direction: [0, -1], cause: 'shove', energy: 0.7, balance: { base: 'standing', tiredness }, handedness })
const oneLegShare = (skeleton: pure.Skeleton, request: pure.FallRequest): number => SEEDS.filter((seed) => pure.fallOf(skeleton, request, seed)!.rise === 'one-leg').length / SEEDS.length

describe('the rise: firm or one leg after the other', () => {
  it('rested and strong it rises firm; tired it rises on one leg; a knockout always on one leg', () => {
    expect(oneLegShare(MAN, shove(0))).toBe(0)
    expect(oneLegShare(MAN, shove(1))).toBe(1)
    expect(oneLegShare(MAN, { direction: [0, -1], cause: 'knockout', energy: 1, handedness: 'right' })).toBe(1)
    const middling = oneLegShare(MAN, shove(0.5))
    expect(middling).toBeGreaterThan(0.2)
    expect(middling).toBeLessThan(0.8)
  }, 120000)

  it('an old or weak body tends to one leg rested; the choice is the same for the same request, body and seed', () => {
    expect(oneLegShare(body(80), shove(0))).toBe(1)
    expect(oneLegShare(body(30, 'weak'), shove(0.3))).toBeGreaterThan(oneLegShare(MAN, shove(0.3)))
    for (const seed of SEEDS.slice(0, 20)) expect(pure.fallOf(MAN, shove(0.5), seed)).toEqual(pure.fallOf(MAN, shove(0.5), seed))
  }, 120000)

  it('on one leg the right-handed puts the right leg ahead, the left-handed the left (the mirror); the clips are among those asked with the handedness', () => {
    const right = pure.fallOf(MAN, shove(1, 'right'), SEEDS[0])!
    const left = pure.fallOf(MAN, shove(1, 'left'), SEEDS[0])!
    const { handedness: _, ...unhanded } = shove(1)
    const firm = pure.fallOf(MAN, unhanded, SEEDS[0])!.up
    expect(right.up).toBe(pure.ground.tiredRiseIdOf(firm, 'r', right.wobble === true))
    expect(left.up).toBe(pure.ground.tiredRiseIdOf(firm, 'l', left.wobble === true))
    expect(pure.fallClipIdsOf('shove', 'back', 'right')).toContain(right.up)
    expect(pure.fallClipIdsOf('shove', 'back', 'left')).toContain(left.up)
    const lunge = (id: string, posture: string) => pure.ground.groundAnimationsOf(MAN).find((a) => a.id === id)!.keys.some((k) => k.posture === posture)
    expect(lunge(right.up, 'rise_lunge_m')).toBe(true)
    expect(lunge(left.up, 'rise_lunge')).toBe(true)
  }, 120000)

  it('the wobble: near none rested, more often the more tired, never on a firm rise', () => {
    const wobbles = (tiredness: number): number => SEEDS.filter((seed) => pure.fallOf(MAN, { direction: [0, -1], cause: 'knockout', energy: 1, handedness: 'right', balance: { base: 'standing', tiredness } }, seed)!.wobble === true).length / SEEDS.length
    expect(wobbles(0)).toBe(0)
    expect(wobbles(1)).toBeGreaterThan(wobbles(0.4))
    expect(wobbles(1)).toBeGreaterThan(0.25)
    for (const seed of SEEDS) {
      const plan = pure.fallOf(MAN, shove(0.5), seed)!
      if (plan.rise === 'firm') expect(plan.wobble).toBeUndefined()
      if (plan.wobble) expect(plan.up).toMatch(/_wobble$/)
    }
  }, 120000)

  it('without the handedness every rise is the firm one (a caller that has not asked the one-leg clips)', () => {
    for (const seed of SEEDS.slice(0, 20)) {
      const plan = pure.fallOf(MAN, { direction: [0, -1], cause: 'knockout', energy: 1 }, seed)!
      expect(plan.up).toBe('knockout_get_up_back')
      expect(plan.rise).toBeUndefined()
    }
    expect(pure.fallClipIdsOf('knockout').some((id) => id.includes('_tired_'))).toBe(false)
  })
})
