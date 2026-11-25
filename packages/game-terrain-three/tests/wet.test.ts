import { describe, expect, it } from 'vitest'

import { createWetness } from '@adatechnology/game-weather'

import { TERRAIN_WET, puddleCover } from '../src'

describe('the wet of the ground', () => {
  it('has no puddle until the ground is a third wet, then grows, and is the last thing to close as the ground dries', () => {
    expect(puddleCover(0)).toBe(0)
    expect(puddleCover(0.33)).toBe(0)
    expect(puddleCover(0.6)).toBeGreaterThan(0)
    expect(puddleCover(1)).toBeGreaterThan(puddleCover(0.6))
    expect(puddleCover(1)).toBeLessThanOrEqual(0.34)
  })

  it('rises while it rains and falls to nothing after it stops (game-weather), one value shared by every ground material', () => {
    const wetness = createWetness()
    for (let t = 0; t < 130; t++) wetness.update(1, 1)
    const wet = wetness.value()
    expect(wet).toBeGreaterThan(0.99)
    for (let t = 0; t < 60; t++) wetness.update(1, 0)
    expect(wetness.value()).toBeLessThan(wet)
    expect(wetness.value()).toBeGreaterThan(0)
    for (let t = 0; t < 200; t++) wetness.update(1, 0)
    expect(wetness.value()).toBe(0)
    expect(TERRAIN_WET).toBe((globalThis as { [key: symbol]: unknown })[Symbol.for('adatechnology.terrain.wet')])
  })
})
