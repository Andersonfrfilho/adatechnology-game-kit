import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * Two ways up from a fall (owner, 2026-12-21): one leg after the other most times ("com uma perna de apoio na maioria das vezes": about 4 in 5 rested, `RISE_FORM_RULES.oneLeg`), the leg of
 * the strong side ahead (a right-handed body plants its right foot first), and now and then the front knee gives for a moment ("pode até simular às vezes uma bambeada"); the rest through the
 * full squat on both flat feet (the firm rise). Tired, old or weak, every rise is on one leg; a knockout always. The choice reads the tiredness, the age and the build, by the seed.
 */
const body = (age: number, muscularity: 'weak' | 'medium' | 'strong' = 'medium') => pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age, build: 1, muscularity }))
const MAN = body(30)
const SEEDS = Array.from({ length: 200 }, (_, i) => pure.fallSeedOf({ direction: [0, -1], energy: 0.7 }, `body#${i}`))
const shove = (tiredness: number, handedness: pure.Handedness = 'right'): pure.FallRequest => ({ direction: [0, -1], cause: 'shove', energy: 0.7, balance: { base: 'standing', tiredness }, handedness })
const oneLegShare = (skeleton: pure.Skeleton, request: pure.FallRequest): number => SEEDS.filter((seed) => pure.fallOf(skeleton, request, seed)!.rise === 'one-leg').length / SEEDS.length

describe('the rise: one leg after the other most times, firm the rest', () => {
  it('rested, about 4 in 5 rises on one leg over 200 seeds (RISE_FORM_RULES.oneLeg); tired always on one leg; a knockout always on one leg', () => {
    const rested = oneLegShare(MAN, shove(0))
    expect(pure.RISE_FORM_RULES.oneLeg).toBe(0.8)
    expect(rested).toBeGreaterThan(0.72)
    expect(rested).toBeLessThan(0.88)
    expect(oneLegShare(MAN, shove(1))).toBe(1)
    expect(oneLegShare(MAN, { direction: [0, -1], cause: 'knockout', energy: 1, handedness: 'right' })).toBe(1)
    const middling = oneLegShare(MAN, shove(0.5))
    expect(middling).toBeGreaterThan(rested)
    expect(middling).toBeLessThan(1)
  }, 120000)

  it('an old or weak body always on one leg rested, a strong one rises firm more often; the choice is the same for the same request, body and seed', () => {
    expect(oneLegShare(body(80), shove(0))).toBe(1)
    expect(oneLegShare(body(30, 'weak'), shove(0))).toBe(1)
    expect(oneLegShare(body(30, 'strong'), shove(0))).toBeLessThan(oneLegShare(MAN, shove(0)))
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
    // the back foot brought forward beside the strong one (`rise_close`; `_m` the right leg ahead): every one-leg rise ends so, from the hands and knees or from the seat
    const lunge = (id: string, posture: string) => pure.ground.groundAnimationsOf(MAN).find((a) => a.id === id)!.keys.some((k) => k.posture === posture)
    expect(lunge(right.up, 'rise_close_m')).toBe(true)
    expect(lunge(left.up, 'rise_close')).toBe(true)
  }, 120000)

  it('the wobble: now and then rested, more often the more tired, never on a firm rise', () => {
    const wobbles = (tiredness: number): number => SEEDS.filter((seed) => pure.fallOf(MAN, { direction: [0, -1], cause: 'knockout', energy: 1, handedness: 'right', balance: { base: 'standing', tiredness } }, seed)!.wobble === true).length / SEEDS.length
    expect(wobbles(0)).toBeGreaterThan(0.03)
    expect(wobbles(0)).toBeLessThan(0.2)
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

  it('a body that names its handedness is ready only with its one-leg rises too: without them a fall would solve a clip on the main frame', () => {
    const fresh = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
    for (const id of pure.fallClipIdsOf('knockout')) pure.ground.seedGroundKeys(fresh, id, [])
    expect(pure.fallReady(fresh, 'knockout')).toBe(true)
    expect(pure.fallReady(fresh, 'knockout', undefined, 'right')).toBe(false)
    for (const id of pure.fallClipIdsOf('knockout', undefined, 'right')) pure.ground.seedGroundKeys(fresh, id, [])
    expect(pure.fallReady(fresh, 'knockout', undefined, 'right')).toBe(true)
    expect(pure.fallReady(fresh, 'knockout', undefined, 'left')).toBe(false)
  })
})
