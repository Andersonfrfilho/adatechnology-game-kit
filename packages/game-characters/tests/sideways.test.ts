import { describe, expect, it } from 'vitest'

import { BUMP_RULES, SIDEWAYS_TURN, sidewaysAnglesOf } from '../src/skeleton'

describe('the shoulder turned to slip through a gap', () => {
  it('turns the chest the whole turn at full weight, split over lumbar, thoracic and pelvis within their limits, to the side asked, and nothing at weight 0', () => {
    const left = sidewaysAnglesOf(1, 1)
    const total = left['lumbar.twist']! + left['thoracic.twist']! + left['pelvis.twist']!
    expect(total).toBeCloseTo(SIDEWAYS_TURN, 9)
    expect(left['lumbar.twist']!).toBeLessThanOrEqual(BUMP_RULES.lumbarMax)
    expect(left['thoracic.twist']!).toBeLessThanOrEqual(BUMP_RULES.thoracicMax)
    const right = sidewaysAnglesOf(-1, 1)
    for (const key of Object.keys(left)) expect(right[key]).toBeCloseTo(-left[key]!, 9)
    const none = sidewaysAnglesOf(1, 0)
    for (const value of Object.values(none)) expect(value).toBe(0)
    expect(sidewaysAnglesOf(1, 0.5)['pelvis.twist']!).toBeLessThan(left['pelvis.twist']!)
  })
})
