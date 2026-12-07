import { describe, expect, it } from 'vitest'

import { createVfx, LASTING_FIRE_FULL_RADIUS } from '../src'
import type { Puff, VfxWorld } from '../src'

/**
 * The fires of the world (a hearth, a campfire, a barbecue, a burning part, a car) burn as big as what burns: their flames no wider than the fire, a light in
 * proportion to it, and flames and smoke drawn soft and see-through (`Puff.soft`), while a blast's residual fire keeps the Lab's look. Every source goes through
 * one of the two ways a host lights a lasting fire: `play('volumetric_fire')` (household emitters by `SustainedFires`, the vehicles) or `fire()` (burning parts).
 * Radii are the sources' own: the emitters' `size` × 0.5 (`SustainedFires`), a part's half width, a car's fire.
 */
type Source = { readonly name: string; readonly radius: number; readonly height?: number; readonly light: (vfx: VfxWorld) => void }

const at = [0, 0, 0] as const
const playFire = (radius: number, height?: number) => (vfx: VfxWorld): void => {
  vfx.play('volumetric_fire', at, { values: { radius, life: 60, smoke: 1, ...(height !== undefined ? { height } : {}) } })
}
const SOURCES: readonly Source[] = [
  { name: 'fireplace', radius: 0.2, light: playFire(0.2) },
  { name: 'wood stove', radius: 0.11, light: playFire(0.11) },
  { name: 'campfire', radius: 0.25, light: playFire(0.25) },
  { name: 'barbecue', radius: 0.225, light: playFire(0.225) },
  { name: 'burning chair', radius: 0.25, height: 0.9, light: (vfx) => void vfx.fire({ point: at, radius: 0.25, height: 0.9, life: 60, smoke: 1, source: 'chair' }) },
  { name: 'burning car', radius: 0.45, light: playFire(0.45) },
]

const flames = (vfx: VfxWorld): Puff[] => vfx.pools().puffs.items.filter((puff) => puff.h0 >= 1)
const smoke = (vfx: VfxWorld): Puff[] => vfx.pools().puffs.items.filter((puff) => puff.h0 < 1)

/** Burns the source 3 s and answers its widest flame (final size), the brightest and farthest its light got, and every puff it gave off. */
function burn(source: Source): { widest: number; light: number; reach: number; puffs: Puff[] } {
  const vfx = createVfx({ seed: 11 })
  source.light(vfx)
  let widest = 0
  let light = 0
  let reach = 0
  const puffs = new Set<Puff>()
  for (let frame = 0; frame < 180; frame++) {
    vfx.update(1 / 60)
    for (const flame of flames(vfx)) widest = Math.max(widest, flame.s1)
    for (const puff of vfx.pools().puffs.items) puffs.add(puff)
    const fireLight = vfx.pools().lights.fire[0]!
    light = Math.max(light, fireLight.intensity)
    reach = Math.max(reach, fireLight.distance)
  }
  return { widest, light, reach, puffs: [...puffs] }
}

describe('a lasting fire burns as big as what burns, soft and see-through', () => {
  it.each(SOURCES)('$name: flames no wider than the fire, every flame and puff of smoke soft', (source) => {
    const { widest, puffs } = burn(source)
    expect(puffs.length).toBeGreaterThan(0)
    // a flame ball's radius is `s1`: on a hearth 0.4 m wide the Lab's were 0.3 m, wider than the fire
    expect(widest).toBeLessThanOrEqual(source.radius)
    expect(puffs.filter((puff) => puff.soft !== true).length).toBe(0)
  })

  it.each(SOURCES)('$name: a light in proportion to the fire', (source) => {
    const { light, reach } = burn(source)
    const share = Math.min(1, source.radius / LASTING_FIRE_FULL_RADIUS)
    // the Lab's light, at its brightest flicker (1.1), scaled by the fire's share of a full one; its reach halfway between
    expect(light).toBeLessThanOrEqual((1.4 + source.radius * 0.6) * 1.1 * share + 1e-9)
    expect(light).toBeGreaterThan(0)
    expect(reach).toBeLessThanOrEqual((10 + source.radius * 4) * (0.5 + 0.5 * share) + 1e-9)
  })

  it('a fire as wide as the full one burns with the Lab\'s flames', () => {
    const vfx = createVfx({ seed: 11 })
    vfx.play('volumetric_fire', at, { values: { radius: LASTING_FIRE_FULL_RADIUS, life: 60 } })
    let widest = 0
    for (let frame = 0; frame < 120; frame++) {
      vfx.update(1 / 60)
      for (const flame of flames(vfx)) widest = Math.max(widest, flame.s1)
    }
    expect(widest).toBeGreaterThan(LASTING_FIRE_FULL_RADIUS * 0.5)
  })

  it("a blast's residual fire keeps the Lab's solid flames and smoke", () => {
    const vfx = createVfx({ seed: 11 })
    vfx.explosion('fuel_pump', [0, 0, 0], { seed: 3 })
    let seenFire = false
    for (let frame = 0; frame < 240; frame++) {
      vfx.update(1 / 60)
      if (vfx.fires().length > 0) seenFire = true
    }
    expect(seenFire).toBe(true)
    expect(flames(vfx).length + smoke(vfx).length).toBeGreaterThan(0)
    expect(vfx.pools().puffs.items.some((puff) => puff.soft)).toBe(false)
  })
})
