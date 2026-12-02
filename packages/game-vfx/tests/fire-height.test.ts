import { describe, expect, it } from 'vitest'

import { createVfx } from '../src'

/** The heights at which the flames (hot puffs) of a fire `height` metres tall are born, over a second. */
function flameHeights(height: number): number[] {
  const vfx = createVfx({ seed: 7 })
  vfx.fire({ point: [0, 0, 0], radius: 0.5, height, life: 60, seed: 3 })
  const heights: number[] = []
  const seen = new Set<object>()
  for (let frame = 0; frame < 60; frame++) {
    vfx.update(1 / 60)
    for (const puff of vfx.pools().puffs.items) {
      if (seen.has(puff) || puff.h0 < 1) continue
      seen.add(puff)
      heights.push(puff.y)
    }
  }
  return heights
}

describe('a fire with a height (FireOptions.height, FireBody)', () => {
  it('lets its flames off the whole height of what burns, not only at its foot', () => {
    const heights = flameHeights(2)
    expect(heights.length).toBeGreaterThan(20)
    expect(Math.max(...heights)).toBeGreaterThan(1.5)
    expect(heights.filter((y) => y > 1).length).toBeGreaterThan(heights.length / 4)
  })

  it('a flat fire (no height) still burns at its foot, as before', () => {
    const heights = flameHeights(0)
    expect(Math.max(...heights)).toBeLessThan(0.6)
  })

  it('a FireBody to follow gives the fire its size every frame', () => {
    const vfx = createVfx()
    const body = { x: 0, y: 0, z: 0, radius: 0.3, height: 0.5 }
    vfx.fire({ point: [0, 0, 0], radius: 0.3, life: 60, follow: body })
    vfx.update(1 / 60)
    body.radius = 0.8
    body.height = 1.9
    vfx.update(1 / 60)
    expect(vfx.fires()[0]).toMatchObject({ r: 0.8, h: 1.9 })
  })
})
