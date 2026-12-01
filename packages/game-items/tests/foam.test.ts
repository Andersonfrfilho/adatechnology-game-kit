import { describe, expect, it } from 'vitest'

import { FOAM_GONE, FOAM_RINSE_LITRES, addFoam, emptyFoam, foamLeft, rinseFoam } from '../src/foam'
import type { FoamState } from '../src/foam'

describe('foam', () => {
  it('starts empty and saturates at a full layer', () => {
    const empty: FoamState = emptyFoam()
    expect(foamLeft(empty)).toBe(0)
    expect(foamLeft(addFoam(empty, 0.4))).toBeCloseTo(0.4)
    expect(foamLeft(addFoam(addFoam(empty, 0.7), 0.7))).toBe(1)
    expect(foamLeft(addFoam(empty, -1))).toBe(0)
  })

  it('is rinsed in proportion to the water that runs over it', () => {
    const full = addFoam(emptyFoam(), 1)
    const tap = { flowLps: 0.1 }
    expect(foamLeft(rinseFoam(full, tap, 2))).toBeCloseTo(1 - (0.1 * 2) / FOAM_RINSE_LITRES)
    const strong = foamLeft(rinseFoam(full, { flowLps: 0.2 }, 2))
    expect(strong).toBeLessThan(foamLeft(rinseFoam(full, tap, 2)))
  })

  it('does not change without water and is gone after enough of it', () => {
    const full = addFoam(emptyFoam(), 1)
    expect(foamLeft(rinseFoam(full, { flowLps: 0 }, 10))).toBe(1)
    let state = full
    for (let i = 0; i < 200; i++) state = rinseFoam(state, { flowLps: 0.1 }, 0.05)
    expect(foamLeft(state)).toBe(0)
  })

  it('snaps a film under FOAM_GONE to none', () => {
    expect(foamLeft(rinseFoam({ amount: FOAM_GONE * 1.5 }, { flowLps: 0.1 }, 0.1))).toBe(0)
  })
})
