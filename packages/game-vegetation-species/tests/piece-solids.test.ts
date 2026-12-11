import { describe, expect, it } from 'vitest'
import { generate } from '@adatechnology/game-vegetation'
import type { Lod } from '@adatechnology/game-vegetation'

import { pieceSolidFaults } from '../../game-vegetation/tests/helpers/piece-solids-check'
import { listIds, toSpec } from '../src'

const LODS: readonly Lod[] = [0, 1, 2]

// every species of the pack, as a house or a street draws it: each wood and pot piece says the cylinders it is drawn as (game-vegetation `PlantPiece.solids`)
describe('every species: its wood and pot pieces are held as the cylinders they are drawn as', () => {
  it.each(listIds())('%s', (id) => {
    const faults = LODS.flatMap((lod) => [1, 7].flatMap((seed) => pieceSolidFaults(generate(toSpec(id), { seed, lod, species: id })).map((fault) => `lod ${lod} seed ${seed}: ${fault}`)))
    expect(faults).toEqual([])
  })
})
