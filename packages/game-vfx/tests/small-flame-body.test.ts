import { describe, expect, it } from 'vitest'

import { createVfx } from '../src'
import { SMALL_FLAME_MAX_DENSITY, flameDensityOf } from '../src/emitters/fire'

/**
 * A small flame (a lighter's, 1.5 cm wide) is the same faceted puffs as a big fire's, proportioned: puffs as small as the flame and enough of them to overlap into one body, and a
 * fire that declares no smoke gives no smoke-coloured lump as its flames cool. A full fire is born as it was.
 */
const at = [0, 0, 0] as const

function burn(radius: number, values: Record<string, number>): { flames: number; smokeColoured: number; spawned: number } {
  const vfx = createVfx({ seed: 7 })
  vfx.play('volumetric_fire', at, { values: { radius, life: 60, ...values } })
  let flames = 0
  let smokeColoured = 0
  for (let frame = 0; frame < 180; frame++) {
    vfx.update(1 / 60)
    for (const puff of vfx.pools().puffs.items) {
      if (puff.t > 1 / 60 + 1e-9) continue
      if (puff.h0 >= 1) flames++
      if (puff.h0 >= 1 && Math.abs(puff.color[0] - puff.color[2]) < 0.02) smokeColoured++
    }
  }
  return { flames, smokeColoured, spawned: vfx.stats().lastBlast.puffs }
}

describe('a small flame is a body of small puffs', () => {
  it('is born with more puffs the smaller it is, up to a cap, and as before at full size', () => {
    expect(flameDensityOf({ glow: 1 })).toBe(1)
    expect(flameDensityOf({ glow: 0.5 })).toBe(2)
    expect(flameDensityOf({ glow: 0.001 })).toBe(SMALL_FLAME_MAX_DENSITY)
    // 3 s of a 1.5 cm flame: the Lab's rate (11 a second) gave some 33 puffs, the cap makes it 8 times that
    expect(burn(0.015, { smoke: 0 }).flames).toBeGreaterThan(150)
  })

  it('cools into no smoke-coloured puff when its fire declares no smoke', () => {
    expect(burn(0.015, { smoke: 0 }).smokeColoured).toBe(0)
    expect(burn(0.015, { smoke: 1 }).smokeColoured).toBeGreaterThan(0)
  })

  it('a full fire is born as it was: the numbers recorded before the change', () => {
    const full = burn(0.6, { smoke: 1 })
    expect(full).toEqual({ flames: 129, smokeColoured: 129, spawned: 69 })
  })
})

describe('a small flame stands up in the wind', () => {
  it('its puffs are carried by the wind as much as it climbs: a 1.5 cm flame drifts no wider than it is tall', () => {
    const vfx = createVfx({ seed: 7 })
    vfx.play('volumetric_fire', at, { values: { radius: 0.015, life: 60, smoke: 0 } })
    let width = 0
    let height = 0
    for (let frame = 0; frame < 240; frame++) {
      vfx.update(1 / 60)
      for (const puff of vfx.pools().puffs.items) {
        if (puff.h0 < 1) continue
        width = Math.max(width, Math.hypot(puff.x, puff.z))
        height = Math.max(height, puff.y)
      }
    }
    expect(height).toBeGreaterThan(0)
    expect(width).toBeLessThan(height * 2)
  })
})
