import { describe, expect, it } from 'vitest'

import { applyStencil, catmullClarkStep, packStencil, refineGrid, unpackStencil } from '../src'

/** The unit cube as six outward-facing quads (counter-clockwise seen from outside). */
const CUBE_POSITIONS = [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1]
const CUBE_QUADS = [0, 3, 2, 1, 4, 5, 6, 7, 0, 1, 5, 4, 3, 7, 6, 2, 0, 4, 7, 3, 1, 2, 6, 5]

const level = (positions: ArrayLike<number>, quads: ArrayLike<number>, count: number) => {
  const step = catmullClarkStep(quads, count)
  return { step, positions: applyStencil(step.stencil, positions) }
}

describe('catmullClarkStep', () => {
  it('gives every row of the stencil weights that sum to 1 (an affine map: it moves a body without bending it)', () => {
    const { stencil } = catmullClarkStep(CUBE_QUADS, 8)
    for (let r = 0; r < stencil.count; r++) {
      let sum = 0
      for (let i = stencil.offsets[r]!; i < stencil.offsets[r + 1]!; i++) sum += stencil.weights[i]!
      expect(sum).toBeCloseTo(1, 12)
    }
  })

  it('splits each quad of a cube in four and counts the new vertices (V + E + F)', () => {
    const step = catmullClarkStep(CUBE_QUADS, 8)
    expect(step.count).toBe(8 + 12 + 6)
    expect(step.quads.length / 4).toBe(24)
  })

  it('puts the cube\'s corner (valence 3, an extraordinary vertex) at (Q + 2R) / 3 of the textbook rule', () => {
    const { positions } = level(CUBE_POSITIONS, CUBE_QUADS, 8)
    // corner 0 at the origin: face points at (0.5,0.5,0), (0.5,0,0.5), (0,0.5,0.5): Q = (1/3,1/3,1/3); edge middles (0.5,0,0), (0,0.5,0), (0,0,0.5): R = (1/6,1/6,1/6)
    // P = (Q + 2R) / 3 = (1/3 + 1/3) / 3 = 2/9
    for (const d of [0, 1, 2]) expect(positions[d]).toBeCloseTo(2 / 9, 12)
  })

  it('keeps the cube\'s symmetry: the new vertices are mirrored about its centre', () => {
    const { positions } = level(CUBE_POSITIONS, CUBE_QUADS, 8)
    const count = positions.length / 3
    const mean = [0, 0, 0]
    for (let v = 0; v < count; v++) for (let d = 0; d < 3; d++) mean[d] = mean[d]! + positions[v * 3 + d]! / count
    for (const d of [0, 1, 2]) expect(mean[d]).toBeCloseTo(0.5, 12)
    // the vertex points of two opposite corners sum to (1, 1, 1)
    for (const d of [0, 1, 2]) expect(positions[d]! + positions[6 * 3 + d]!).toBeCloseTo(1, 12)
  })

  it('is a cubic B-spline across a regular grid: a raised row of a flat grid keeps 6/8 of its height at its own vertex', () => {
    // a 5 x 5 flat grid of quads on z = 0 with its middle row raised by 1: across the row the mask is (1 6 1) / 8, along it the row is constant (weights sum to 1)
    const grid: number[] = []
    for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) grid.push(c, r, r === 2 ? 1 : 0)
    const quads: number[] = []
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) quads.push(r * 5 + c, (r + 1) * 5 + c, (r + 1) * 5 + c + 1, r * 5 + c + 1)
    const { step, positions } = level(grid, quads, 25)
    const v = 2 * 5 + 2
    expect(positions[v * 3 + 2]).toBeCloseTo(6 / 8, 12)
    expect(step.count).toBe(25 + 40 + 16)
  })

  it('weighs a valence-5 vertex on itself by the closed form of the rule, and its edge point by 1/4 + 2 (1/4)(1/4)', () => {
    // a fan of 5 quads around a centre vertex (valence 5)
    const n = 5
    const quads: number[] = []
    // centre 0, spokes 1..n at the ends of the edges, 'elbows' n+1..2n between them
    for (let i = 0; i < n; i++) quads.push(0, 1 + ((i + 1) % n), n + 1 + i, 1 + i)
    const count = 1 + 2 * n
    const { stencil, edgePoint } = catmullClarkStep(quads, count)
    // the centre's row: each of its n faces adds 1/n^2 * 1/4 on the centre's corner, each of its n edges 1/n^2 on this end, and (n - 3) / n is its own
    let self = 0
    for (let i = stencil.offsets[0]!; i < stencil.offsets[1]!; i++) if (stencil.sources[i] === 0) self = stencil.weights[i]!
    const closed = (n - 3) / n + n * (1 / (n * n)) * (1 / 4) + n * (1 / (n * n))
    expect(self).toBeCloseTo(closed, 12)
    const row = edgePoint(0, 1)
    let edgeSelf = 0
    for (let i = stencil.offsets[row]!; i < stencil.offsets[row + 1]!; i++) if (stencil.sources[i] === 0) edgeSelf = stencil.weights[i]!
    expect(edgeSelf).toBeCloseTo(1 / 4 + 2 * (1 / 4) * (1 / 4), 12)
  })

  it('smooths the valence-3 corners of a cube: four levels shrink it into its box, no vertex stays at a corner', () => {
    let positions: Float64Array = Float64Array.from(CUBE_POSITIONS)
    let quads: ArrayLike<number> = CUBE_QUADS
    let count = 8
    for (let i = 0; i < 4; i++) {
      const next = level(positions, quads, count)
      positions = next.positions
      quads = next.step.quads
      count = next.step.count
    }
    for (const c of positions) {
      expect(c).toBeGreaterThan(0)
      expect(c).toBeLessThan(1)
    }
    for (let v = 0; v < count; v++) {
      const d = Math.hypot(positions[v * 3]! - 0.5, positions[v * 3 + 1]! - 0.5, positions[v * 3 + 2]! - 0.5)
      expect(d).toBeLessThan(0.5 * Math.sqrt(3) - 0.05)
    }
  })

  it('rejects an edge that two faces share with the same direction', () => {
    expect(() => catmullClarkStep([0, 1, 2, 3, 0, 1, 4, 5], 6)).toThrow(RangeError)
  })

  it('treats a border as a cubic B-spline along it: an open strip of two quads keeps its middle vertex at (E1 + 6 V + E2) / 8', () => {
    const quads = [0, 1, 4, 3, 1, 2, 5, 4]
    const positions = [0, 0, 0, 1, 0, 1, 2, 0, 0, 0, 1, 0, 1, 1, 1, 2, 1, 0]
    const { positions: out } = level(positions, quads, 6)
    expect(out[3 + 2]).toBeCloseTo(6 / 8, 12)
  })
})

describe('applyStencil', () => {
  it('is linear: the subdivision of a sum is the sum of the subdivisions', () => {
    const step = catmullClarkStep(CUBE_QUADS, 8)
    const a = Float64Array.from(CUBE_POSITIONS)
    const b = Float64Array.from(CUBE_POSITIONS, (_, i) => Math.sin(i))
    const sum = a.map((v, i) => v + b[i]!)
    const lhs = applyStencil(step.stencil, sum)
    const pa = applyStencil(step.stencil, a)
    const pb = applyStencil(step.stencil, b)
    lhs.forEach((v, i) => expect(v).toBeCloseTo(pa[i]! + pb[i]!, 12))
  })
})

describe('refineGrid', () => {
  it('follows a structured grid through a level: 2R - 1 rows by 2C columns, the old vertices at the even places', () => {
    // a cylinder band: 3 rows of 4 columns closed round
    const grid = [0, 1, 2].map((r) => [0, 1, 2, 3].map((c) => r * 4 + c))
    const quads: number[] = []
    for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) quads.push(grid[r]![c]!, grid[r + 1]![c]!, grid[r + 1]![(c + 1) % 4]!, grid[r]![(c + 1) % 4]!)
    const step = catmullClarkStep(quads, 12)
    const fine = refineGrid(grid, step)
    expect(fine.length).toBe(5)
    expect(fine.every((row) => row.length === 8)).toBe(true)
    expect(fine[0]![0]).toBe(0)
    expect(fine[2]![2]).toBe(grid[1]![1])
    // every quad of the next level is a cell of the refined grid
    const cells = new Set<string>()
    for (let f = 0; f < step.quads.length / 4; f++) cells.add([...step.quads.slice(f * 4, f * 4 + 4)].sort().join())
    for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) expect(cells.has([fine[r]![c]!, fine[r + 1]![c]!, fine[r + 1]![(c + 1) % 8]!, fine[r]![(c + 1) % 8]!].sort().join())).toBe(true)
  })
})

describe('packStencil', () => {
  it('stores a stencil as data and reads it back bit for bit', () => {
    const { stencil } = catmullClarkStep(CUBE_QUADS, 8)
    const back = unpackStencil(JSON.parse(JSON.stringify(packStencil(stencil))))
    expect(back.count).toBe(stencil.count)
    expect([...back.offsets]).toEqual([...stencil.offsets])
    expect([...back.sources]).toEqual([...stencil.sources])
    expect([...back.weights]).toEqual([...stencil.weights])
  })
})
