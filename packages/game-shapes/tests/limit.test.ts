import { describe, expect, it } from 'vitest'

import { applyStencil, catmullClarkLimit, catmullClarkStep } from '../src'

/** The unit cube as six outward-facing quads (counter-clockwise seen from outside). */
const CUBE_POSITIONS = [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1]
const CUBE_QUADS = [0, 3, 2, 1, 4, 5, 6, 7, 0, 1, 5, 4, 3, 7, 6, 2, 0, 4, 7, 3, 1, 2, 6, 5]

/** A vertex of valence n with a bumpy, asymmetric ring: vertex 0 is the centre, 1..n the edge neighbours, n + 1..2n the face-opposite vertices; the quad k is (centre, E_k, F_k, E_k+1), counter-clockwise from +z. */
const wheel = (n: number) => {
  const positions: number[] = [0.02, -0.03, 0.1]
  const quads: number[] = []
  for (let k = 0; k < n; k++) {
    const a = (2 * Math.PI * k) / n
    positions.push(Math.cos(a) * (1 + 0.2 * Math.sin(3 * a)), Math.sin(a) * (1 - 0.1 * Math.cos(2 * a)), 0.3 * Math.cos(2 * a) + 0.1 * k)
  }
  for (let k = 0; k < n; k++) {
    const a = (2 * Math.PI * (k + 0.5)) / n
    positions.push(1.5 * Math.cos(a), 1.4 * Math.sin(a), 0.2 * Math.sin(a) - 0.2)
  }
  for (let k = 0; k < n; k++) quads.push(0, 1 + k, 1 + n + k, 1 + ((k + 1) % n))
  return { positions, quads, count: 1 + 2 * n }
}

const subdivide = (positions: ArrayLike<number>, quads: ArrayLike<number>, count: number, levels: number) => {
  let p: ArrayLike<number> = positions
  let q: ArrayLike<number> = quads
  let c = count
  for (let i = 0; i < levels; i++) {
    const step = catmullClarkStep(q, c)
    p = applyStencil(step.stencil, p)
    q = step.quads
    c = step.count
  }
  return { positions: p, quads: q, count: c }
}

describe('catmullClarkLimit', () => {
  it('puts the cube\'s corner (valence 3) at (n^2 V + 4 sum E + sum F) / (n (n + 5)) = 1/4 on each axis', () => {
    const { positions } = catmullClarkLimit(CUBE_QUADS, 8, CUBE_POSITIONS)
    for (const d of [0, 1, 2]) expect(positions[d]).toBeCloseTo(0.25, 12)
  })

  it('points the cube\'s normals out of the cube, along the diagonal at each corner', () => {
    const { normals } = catmullClarkLimit(CUBE_QUADS, 8, CUBE_POSITIONS)
    for (let v = 0; v < 8; v++) {
      for (let d = 0; d < 3; d++) {
        const out = CUBE_POSITIONS[v * 3 + d]! === 1 ? 1 : -1
        expect(normals[v * 3 + d]! * out).toBeCloseTo(1 / Math.sqrt(3), 12)
      }
    }
  })

  it('does not move when the mesh is subdivided: the limit of a vertex is the same on any level (cube corners, valence 3)', () => {
    const base = catmullClarkLimit(CUBE_QUADS, 8, CUBE_POSITIONS)
    const fine = subdivide(CUBE_POSITIONS, CUBE_QUADS, 8, 3)
    const refined = catmullClarkLimit(fine.quads, fine.count, fine.positions)
    for (let i = 0; i < 24; i++) {
      expect(refined.positions[i]).toBeCloseTo(base.positions[i]!, 12)
      expect(refined.normals[i]).toBeCloseTo(base.normals[i]!, 12)
    }
  })

  it.each([3, 5, 6, 8])('does not move when the mesh is subdivided, for an asymmetric vertex of valence %i: position and normal', (n) => {
    const { positions, quads, count } = wheel(n)
    const base = catmullClarkLimit(quads, count, positions)
    const fine = subdivide(positions, quads, count, 3)
    const refined = catmullClarkLimit(fine.quads, fine.count, fine.positions)
    for (let d = 0; d < 3; d++) {
      expect(refined.positions[d]).toBeCloseTo(base.positions[d]!, 12)
      expect(refined.normals[d]).toBeCloseTo(base.normals[d]!, 10)
    }
    // the winding goes counter-clockwise seen from +z: the normal looks up
    expect(base.normals[2]).toBeGreaterThan(0.5)
  })

  it('puts a border vertex at (E1 + 4 V + E2) / 6 along the border and leaves its normal unevaluated', () => {
    // one quad: every vertex is on the border, its two border neighbours are the quad's two adjacent corners
    const square = [0, 0, 0, 2, 0, 1, 2, 3, 0, 0, 3, 0]
    const { positions, normals } = catmullClarkLimit([0, 1, 2, 3], 4, square)
    for (let d = 0; d < 3; d++) expect(positions[d]).toBeCloseTo((square[3 + d]! + 4 * square[d]! + square[9 + d]!) / 6, 12)
    expect(Number.isNaN(normals[0]!)).toBe(true)
  })

  it('keeps a vertex in no face where it is, normal unevaluated', () => {
    const { positions, normals } = catmullClarkLimit([0, 1, 2, 3], 5, [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 7, 8, 9])
    expect([...positions.slice(12, 15)]).toEqual([7, 8, 9])
    expect(Number.isNaN(normals[12]!)).toBe(true)
  })

  it('gives the same bytes twice', () => {
    const { positions, quads, count } = wheel(5)
    const a = catmullClarkLimit(quads, count, positions)
    const b = catmullClarkLimit(quads, count, positions)
    expect([...a.positions]).toEqual([...b.positions])
    expect([...a.normals].map(String)).toEqual([...b.normals].map(String))
  })
})
