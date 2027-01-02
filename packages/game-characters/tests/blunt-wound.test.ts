import { describe, expect, it } from 'vitest'

import { bluntWoundOf } from '../src/damage/blunt-wound'

const FACE = 0.022
describe('what a blunt blow leaves', () => {
  it('a light one leaves nothing, and the harder it is the wider the bruise, up to a limit', () => {
    expect(bluntWoundOf({ energy: 3, face: FACE, onBone: false })).toEqual({ bruise: 0, split: null })
    const [light, hard, most, over] = [15, 45, 60, 600].map((energy) => bluntWoundOf({ energy, face: FACE, onBone: false }).bruise)
    expect(light).toBeGreaterThan(FACE)
    expect(hard).toBeGreaterThan(light!)
    expect(over).toBe(most)
  })
  it('the skin splits only over bone and only from a hard one', () => {
    expect(bluntWoundOf({ energy: 45, face: FACE, onBone: false }).split).toBeNull()
    expect(bluntWoundOf({ energy: 12, face: FACE, onBone: true }).split).toBeNull()
    const { bruise, split } = bluntWoundOf({ energy: 45, face: FACE, onBone: true })
    // two to four centimetres long, inside its bruise
    expect(split! * 2).toBeGreaterThan(0.02)
    expect(split! * 2).toBeLessThan(0.04)
    expect(split).toBeLessThan(bruise)
  })
})
