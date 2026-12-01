import { describe, expect, it } from 'vitest'

import { unitGrid, unsupportedCells } from '../src/breach'
import type { UnitCell } from '../src/breach'

type Vec3 = [number, number, number]

/** A floor slab panel 4 x 3 m, 13 cm thick, laid in 10 cm blocks (`MEMBER_CAGE.unit` of the houses). */
const DIMS: Vec3 = [4, 0.13, 3]
const cells = unitGrid(DIMS, 1, { size: [0.1, 0.1, 0.13], bond: 'stack' }, 4096)
const within = (cell: UnitCell, x: number, z: number, r: number): boolean => Math.hypot(cell.center[0] - x, cell.center[2] - z) < r

describe('the blocks of a slab hang from its edges by its steel', () => {
  it('a hole in the middle drops nothing else: every block left has a path to an edge', () => {
    const out = new Set(cells.flatMap((cell, i) => (within(cell, 0.3, -0.2, 0.55) ? [i] : [])))
    expect(unsupportedCells(cells, 1, DIMS, (i) => !out.has(i))).toEqual([])
  })

  it('a hole at a corner drops nothing else: the blocks by the corner still reach the edges round it', () => {
    const out = new Set(cells.flatMap((cell, i) => (within(cell, -1.9, -1.4, 0.45) && !(cell.center[0] < -1.95 && cell.center[2] < -1.45) ? [i] : [])))
    expect(unsupportedCells(cells, 1, DIMS, (i) => !out.has(i))).toEqual([])
  })

  it('a ring knocked out round an island drops the island, and only it', () => {
    const ring = (cell: UnitCell): boolean => within(cell, 0.5, 0.2, 0.6) && !within(cell, 0.5, 0.2, 0.4)
    const island = cells.flatMap((cell, i) => (within(cell, 0.5, 0.2, 0.4) ? [i] : []))
    expect(island.length).toBeGreaterThan(0)
    expect(unsupportedCells(cells, 1, DIMS, (i) => !ring(cells[i]!))).toEqual(island)
  })
})
