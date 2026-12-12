import { describe, expect, it } from 'vitest'

import { BRICK_SIZE, createHouseholdAssemblies } from '../src'

const assemblies = createHouseholdAssemblies()

describe('Bloco 1 class invariants across household assemblies', () => {
  it.each(['fireplace', 'bbq', 'gourmet_counter', 'gourmet_counter_small'])('%s: never assigns masonry `units` to individual bricks, thin linings, or horizontal slabs', (type) => {
    const { parts } = assemblies.assemble('pt-BR', type).destructible
    const [u0, u1, u2] = [...BRICK_SIZE].sort((a, b) => a - b)
    for (const part of parts) {
      if (!part.units || part.shape.kind !== 'box') continue
      const [dx, dy, dz] = part.shape.size
      const [s0, s1, s2] = [dx, dy, dz].sort((a, b) => a - b)
      expect(s0).toBeGreaterThanOrEqual(u0 * 0.8)
      expect(s1).toBeGreaterThanOrEqual(u1 * 1.5)
      expect(s2).toBeGreaterThanOrEqual(u2 * 1.5)
      expect(dy).toBeGreaterThanOrEqual(Math.min(dx, dz))
    }
  })

  it('camp_table: assigns brittle `mdf` to the tabletop panel while keeping folding legs in `aluminium`', () => {
    const { parts } = assemblies.assemble('pt-BR', 'camp_table').destructible
    const top = parts.find((p) => p.shape.kind === 'box' && p.shape.size[0] > 0.5 && p.shape.size[2] > 0.5 && p.shape.size[1] < 0.05)
    expect(top).toBeDefined()
    expect(top!.material).toBe('mdf')
    const legs = parts.filter((p) => p.id !== top!.id && p.material === 'aluminium')
    expect(legs.length).toBeGreaterThanOrEqual(4)
  })

  it('well & gourmet_counter: uses stone density (2700 kg/m3) rather than fallback density (800 kg/m3)', () => {
    const well = assemblies.assemble('pt-BR', 'well').destructible.parts
    const stoneVol = (p: (typeof well)[number]) => p.shape.size[0] * p.shape.size[1] * p.shape.size[2] * (p.fill ?? 1)
    const sampleStone = well.find((p) => p.material === 'stone' && p.id !== 'stone')!
    const sampleWood = well.find((p) => p.material === 'wood_soft' && (p.mass ?? 0) > 1)!
    const densityRatio = (sampleStone.mass! / stoneVol(sampleStone)) / (sampleWood.mass! / stoneVol(sampleWood))
    expect(densityRatio).toBeGreaterThan(3)
    const counter = assemblies.assemble('pt-BR', 'gourmet_counter').destructible.parts
    const counterTop = counter.find((p) => p.material === 'stone' && p.shape.size[0] > 1)!
    expect(counterTop.mass).toBeGreaterThan(20)
  })
})
