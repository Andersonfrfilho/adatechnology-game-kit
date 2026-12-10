import { describe, expect, it } from 'vitest'

import { createVfx } from '../src'

describe('volumetric_smoke: the smoke of the SDK fire without its flames', () => {
  it('is in the ids the host can play', () => {
    expect(createVfx().effectIds()).toEqual(expect.arrayContaining(['volumetric_fire', 'volumetric_smoke']))
  })

  it('gives puffs born at the point, hot flames none, and no embers', () => {
    const vfx = createVfx({ seed: 7 })
    const handle = vfx.play('volumetric_smoke', [0, 2, 0], { values: { radius: 0.2, life: 60, smoke: 4 } })
    expect(handle).not.toBeNull()
    for (let frame = 0; frame < 120; frame++) vfx.update(1 / 60)
    const puffs = vfx.pools().puffs.items
    expect(puffs.length).toBeGreaterThan(0)
    expect(puffs.some((puff) => puff.h0 >= 1)).toBe(false)
    expect(vfx.pools().sparks.count).toBe(0)
    expect(Math.min(...puffs.map((puff) => puff.y))).toBeGreaterThan(1.9)
    expect(Math.min(...puffs.map((puff) => puff.y))).toBeLessThan(2.3)
  })

  it('volumetric_fire still burns with flames, and a height lets them rise from the whole of it', () => {
    const vfx = createVfx({ seed: 7 })
    vfx.play('volumetric_fire', [0, 0, 0], { values: { radius: 0.5, life: 60, height: 2 } })
    let highest = 0
    for (let frame = 0; frame < 60; frame++) {
      vfx.update(1 / 60)
      for (const puff of vfx.pools().puffs.items) if (puff.h0 >= 1) highest = Math.max(highest, puff.y)
    }
    expect(highest).toBeGreaterThan(1.2)
  })

  it('a smokeScale thins the plume: the puffs are born smaller', () => {
    const sizeOf = (smokeScale: number): number => {
      const vfx = createVfx({ seed: 7 })
      vfx.play('volumetric_smoke', [0, 2, 0], { values: { radius: 0.2, life: 60, smoke: 4, smokeScale } })
      for (let frame = 0; frame < 30; frame++) vfx.update(1 / 60)
      return Math.max(...vfx.pools().puffs.items.map((puff) => puff.s1))
    }
    expect(sizeOf(0.5)).toBeLessThan(sizeOf(1) * 0.6)
  })
})

describe('volumetric_smoke heat', () => {
  it('smokeHeat 0 gives smoke born cold, the default one born warm like the Lab', () => {
    const heatOf = (smokeHeat?: number): number => {
      const vfx = createVfx({ seed: 7 })
      vfx.play('volumetric_smoke', [0, 2, 0], { values: { radius: 0.2, life: 60, smoke: 4, ...(smokeHeat !== undefined ? { smokeHeat } : {}) } })
      for (let frame = 0; frame < 30; frame++) vfx.update(1 / 60)
      return Math.max(...vfx.pools().puffs.items.map((puff) => puff.h0))
    }
    expect(heatOf(0)).toBe(0)
    expect(heatOf()).toBeCloseTo(0.25, 5)
  })

  it('a fire played with a track rides on the thing: its flames and the smoke-only plume are born where the thing is now', () => {
    const ride = (effect: string): ReturnType<ReturnType<typeof createVfx>['pools']>['puffs']['items'] => {
      const vfx = createVfx({ seed: 7 })
      const there: [number, number, number] = [0, 1, 0]
      vfx.play(effect, [0, 1, 0], { values: { radius: 0.3, life: 60, smoke: 4 }, track: () => ({ point: there }) })
      for (let frame = 0; frame < 30; frame++) vfx.update(1 / 60)
      there[0] = 40
      for (let frame = 0; frame < 30; frame++) vfx.update(1 / 60)
      return vfx.pools().puffs.items.filter((puff) => puff.x > 30)
    }
    expect(ride('volumetric_fire').some((puff) => puff.h0 >= 1)).toBe(true)
    const smoke = ride('volumetric_smoke')
    expect(smoke.length).toBeGreaterThan(0)
    expect(Math.min(...smoke.map((puff) => puff.y))).toBeGreaterThan(0.9)
    expect(Math.min(...smoke.map((puff) => puff.y))).toBeLessThan(1.4)
  })
})
