import { describe, expect, it } from 'vitest'

import { createHouseholdAssemblies } from '../src'

const assemblies = createHouseholdAssemblies()

/** Widest one plank of the outhouse is (10 cm, the builder's boards), with room for a batten laid on it; what is nailed to it (a holder) may make it thicker, never wider. */
const PLANK_WIDE = 0.12
/** Tallest the floor and the roof reach: what stands taller is the wall. */
const WALL_FROM = 1.2

const sortedSize = (size: readonly number[]): number[] => [...size].sort((a, b) => a - b)

describe('a wall of sawn boards is assembled board by board, each nailed to the next, never glued into one lump with the strength of many', () => {
  const parts = assemblies.assemble('pt-BR', 'outhouse').destructible.parts
  // the door is a leaf of its own, hung on its hinges; the body's parts are named after their material
  const wall = parts.filter((part) => part.id.startsWith('wood_soft') && part.shape.kind === 'box' && sortedSize(part.shape.size)[2]! >= WALL_FROM)

  it('every tall wooden part of the outhouse is one plank: no part spans the floor and two walls', () => {
    expect(wall.length).toBeGreaterThan(30)
    for (const part of wall) expect(sortedSize(part.shape.size)[1], part.id).toBeLessThanOrEqual(PLANK_WIDE)
  })
})
