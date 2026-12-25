import { describe, expect, it } from 'vitest'

import { bloodOf } from '../src/test/battle'

describe('the blood of a round in the battle', () => {
  it('comes out of the point hit, the way the round goes', () => {
    const blood = bloodOf({ point: [3, 1.4, -2] }, { direction: [0.6, -0.1, 0.79] })
    expect(blood.point).toEqual([3, 1.4, -2])
    // a surface's effect faces its normal: back at the gun
    expect(blood.normal).toEqual([-0.6, 0.1, -0.79])
    // the recipe that bleeds at its point, not `blood_hit`, laid out around a creature standing at its origin
    expect(blood).toMatchObject({ effect: 'impact_flesh', param: 'recent' })
  })
})
