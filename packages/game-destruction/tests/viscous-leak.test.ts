import { describe, expect, it } from 'vitest'
import { createDestruction } from '../src'
import type { DestructibleSpec } from '../src'

/** A plastic bottle of `liters` of a liquid of `viscosity` (mPa·s), opened by a hole of 8 mm at its side. */
const bottle = (viscosity?: number): DestructibleSpec => ({
  parts: [
    {
      id: 'body', material: 'plastic', shape: { kind: 'cylinder', radius: 0.04, height: 0.2 }, position: [0, 0.1, 0], thickness: 0.001,
      contains: { fluid: 'water', liters: 0.5, ...(viscosity === undefined ? {} : { viscosity }) },
    },
  ],
})

/** The litres it loses in one second through the hole, and the rate its `leak` event says. */
function lostInASecond(viscosity?: number): { lost: number; rate: number } {
  const w = createDestruction({ seed: 1 })
  const id = w.add(bottle(viscosity))
  let rate = NaN
  w.on('leak', (e) => (rate = (e as { rate: number }).rate))
  w.vent(id, 'body', { point: [0.04, 0.05, 0], normal: [1, 0, 0] })
  for (let i = 0; i < 10; i++) w.update(0.1)
  return { lost: 0.5 - (w.part(id, 'body')?.liters ?? 0.5), rate }
}

describe('a thick liquid oozes out of a hole, a thin one runs (PartSpec.contains.viscosity)', () => {
  it('water and oil run at the rate of the hole; shampoo and honey, past the laminar limit, much slower', () => {
    const water = lostInASecond()
    expect(water.rate).toBeCloseTo(0.1 * (0.008 / 0.009), 5)
    expect(water.lost).toBeCloseTo(water.rate, 2)
    // cooking oil (60 mPa·s) still runs almost as water through a hole of a few millimetres
    expect(lostInASecond(60).rate).toBeGreaterThan(0.9 * water.rate)
    // shampoo (5000) and honey (3000) ooze: a sixth of water's rate or less
    expect(lostInASecond(5000).rate).toBeLessThan(water.rate / 6)
    expect(lostInASecond(3000).lost).toBeLessThan(water.lost / 4)
  })
})
