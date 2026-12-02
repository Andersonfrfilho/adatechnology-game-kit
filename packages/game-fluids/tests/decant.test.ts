import { describe, expect, it } from 'vitest'

import { createFluids } from '../src'

describe('decant', () => {
  it('pours into a vessel outside the world only what the open container holds', () => {
    const world = createFluids()
    world.addContainer({ capacity: 1.5, liquid: 'water', liters: 1, temperature: 20, shape: { kind: 'cylinder', radius: 0.045, height: 0.3 }, opening: 0.015 }, { id: 'bottle' })
    expect(world.decant('bottle', 0.8)).toBeCloseTo(0.8, 6)
    expect(world.decant('bottle', 0.8)).toBeCloseTo(0.2, 6)
    expect(world.container('bottle')?.liters).toBe(0)
    expect(world.decant('bottle', 0.5)).toBe(0)
    world.addContainer({ capacity: 0.35, liquid: 'water', liters: 0.35, temperature: 20, shape: { kind: 'cylinder', radius: 0.033, height: 0.12 }, opening: 0.01 }, { id: 'can' })
    world.close('can')
    expect(world.decant('can', 0.1)).toBe(0)
  })
})
