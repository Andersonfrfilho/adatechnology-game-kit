import { describe, expect, it } from 'vitest'

import { generate } from '../src'
import type { Lod } from '../src'
import { pieceSolidFaults } from './helpers/piece-solids-check'
import { SAMPLES } from './samples'

const LODS: readonly Lod[] = [0, 1, 2]

// a bent branch or a tapered pot held as the box around it is mostly air: each wood and pot piece says the cylinders it is drawn as (`PlantPiece.solids`)
describe('every wood and pot piece is held as the cylinders it is drawn as', () => {
  it.each(Object.keys(SAMPLES))('%s', (key) => {
    const faults = LODS.flatMap((lod) => [1, 2].flatMap((seed) => pieceSolidFaults(generate(SAMPLES[key]!, { seed, lod, scale: seed === 2 ? 1.4 : 1 })).map((fault) => `lod ${lod} seed ${seed}: ${fault}`)))
    expect(faults).toEqual([])
  })

  it('a plant in a pot keeps the cylinders of its own stems, raised onto the soil', () => {
    const potted = generate({ archetype: 'potted', pot: { shape: 'terracotta', radius: 0.2 }, plant: { archetype: 'shrub', shape: 'round' } }, { seed: 3 })
    const pot = potted.pieces.find((piece) => piece.kind === 'pot')!
    expect(pot.solids).toHaveLength(1)
    const stems = potted.pieces.filter((piece) => piece.kind !== 'pot' && piece.part === 'wood' && piece.solids)
    expect(stems.length).toBeGreaterThan(0)
    for (const stem of stems) for (const solid of stem.solids!) expect(solid.center[1]).toBeGreaterThan(pot.bounds.max[1] * 0.5)
  })
})
