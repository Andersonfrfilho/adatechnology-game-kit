import { describe, expect, it } from 'vitest'

import { skeleton } from '../src'

describe('the regions each punch takes', () => {
  it('are regions of the aim, with an answer; the hook and the uppercut keep to the side that faces the fist', () => {
    for (const strike of Object.keys(skeleton.PUNCH_PLACES)) {
      for (const side of [1, -1]) {
        const regions = skeleton.punchRegionsOf(strike, side)!
        expect(new Set(regions).size).toBe(regions.length)
        for (const region of regions) expect(skeleton.AIM_REGIONS).toContain(region)
      }
    }
    for (const region of skeleton.PUNCH_STOOP_REGIONS) expect(skeleton.punchRegionsOf('jab', 1)).not.toContain(region)
    expect(skeleton.punchRegionsOf('hook', 1)).toEqual(['head', 'neck', 'ribsL', 'upperArmL'])
    expect(skeleton.punchRegionsOf('hook', -1)).toEqual(['head', 'neck', 'ribsR', 'upperArmR'])
    expect(skeleton.punchRegionsOf('uppercut', -1)).toEqual(['head', 'stomach', 'ribsR'])
    expect(new Set(skeleton.punchRegionsOf('jab', 1))).toEqual(new Set(skeleton.punchRegionsOf('jab', -1)))
    expect(skeleton.punchRegionsOf('shove_two_hands', 1)).toBeNull()
  })

  it('answer with the reactions there are: the head, the chest, the belly, the ribs of the side hit', () => {
    expect(['head', 'neck', 'chest', 'upperArmL', 'ribsR', 'stomach', 'pelvis', 'thighL', 'shinR'].map((region) => skeleton.punchAnswerOf(region as never))).toEqual(['head', 'head', 'chest', 'chest', 'ribsR', 'stomach', 'stomach', 'leg', 'leg'])
  })
})
