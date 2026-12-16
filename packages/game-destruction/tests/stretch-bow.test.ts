import { describe, expect, it } from 'vitest'

import { stretchBow } from '../src'
import type { BowedStretch } from '../src'

/** A vertical 10 mm bar a charge bowed 3 cm over a bare span of 0.6 m about 1 m up, pushed toward +z. */
const BOWED: BowedStretch = { base: [0, 1, 0.15], axis: [0, 1, 0], push: [0, 0, 1], span: 0.6, bow: 0.03 }
const D = 0.01

describe('the bow a charge leaves on a bar is that of its stretch (`barBow`, `bowAt`)', () => {
  it('is the whole bow at the middle of the stretch and fades to nothing at its ends, as the clamped bar bends', () => {
    expect(stretchBow(BOWED, [0, 1, 0.15], D)).toBeCloseTo(0.03, 9)
    expect(stretchBow(BOWED, [0, 1.15, 0.15], D)).toBeCloseTo(0.015, 9)
    expect(stretchBow(BOWED, [0, 0.7, 0.15], D)).toBe(0)
  })

  // a cut a metre off the bowed stretch finds its bars straight there: before, the bow counted for the whole bar (by its index) and weakened every cut through it
  it('leaves the bar straight where a cut crosses it past the stretch, and leaves the bars of other lines alone', () => {
    expect(stretchBow(BOWED, [0, 2, 0.15], D)).toBe(0)
    expect(stretchBow(BOWED, [0, 0.2, 0.15], D)).toBe(0)
    expect(stretchBow(BOWED, [0.1, 1, 0.15], D)).toBe(0)
  })
})
