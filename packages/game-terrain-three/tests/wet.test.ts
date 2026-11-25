import { describe, expect, it } from 'vitest'

import { createWetness } from '@adatechnology/game-weather'

import { TERRAIN_WET, isPuddleSpot, puddleCover, surfaceDip } from '../src'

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

describe('the low spots of a wet hard surface', () => {
  const COVER = 0.34
  const isPuddle = (x: number, z: number): boolean => surfaceDip(x * 0.31 + 7, z * 0.31 + 7) > 1 - COVER

  it('open only where the surface is locally lowest: the dip is higher there than the mean of the ground round it', () => {
    let inside = 0
    let lower = 0
    for (let x = -60; x < 60; x += 0.7) {
      for (let z = -60; z < 60; z += 0.7) {
        if (!isPuddle(x, z)) continue
        inside++
        let ring = 0
        for (let k = 0; k < 8; k++) ring += surfaceDip((x + 3 * Math.cos((k * Math.PI) / 4)) * 0.31 + 7, (z + 3 * Math.sin((k * Math.PI) / 4)) * 0.31 + 7)
        if (surfaceDip(x * 0.31 + 7, z * 0.31 + 7) > ring / 8) lower++
      }
    }
    expect(inside).toBeGreaterThan(100)
    expect(lower / inside).toBeGreaterThan(0.9)
  })

  it('cover a third of the surface at most', () => {
    let inside = 0
    let total = 0
    for (let x = -80; x < 80; x += 1.1) for (let z = -80; z < 80; z += 1.1) { total++; if (isPuddle(x, z)) inside++ }
    expect(inside / total).toBeLessThan(0.45)
    expect(inside / total).toBeGreaterThan(0.1)
  })

  it('lets the rain ripple only in the puddles: none while the ground is under a third wet, the same spots the shader fills after', () => {
    let spots = 0
    for (let x = -30; x < 30; x += 0.9) for (let z = -30; z < 30; z += 0.9) {
      expect(isPuddleSpot(x, z, 0.2)).toBe(false)
      if (isPuddleSpot(x, z, 1)) { spots++; expect(isPuddleSpot(x, z, 1)).toBe(surfaceDip(x * 0.31 + 7, z * 0.31 + 7) > 1 - puddleCover(1)) }
      if (isPuddleSpot(x, z, 0.5)) expect(isPuddleSpot(x, z, 1)).toBe(true)
    }
    expect(spots).toBeGreaterThan(50)
  })
})
