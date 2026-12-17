import { describe, expect, it } from 'vitest'

import { lumpFaces } from '../src/rebar-lump'

/**
 * A lump a bar still grips is broken across where the concrete round the bar cracks across it, not into pieces as long as they are wide. The cracks of a tie come at least
 * the transfer length l_s,max = c + φ/(4·1.8·ρ_s,ef) apart (fib Model Code 2010, 7.6.4.4, eq. 7.6-4; τ_bms = 1.8·f_ctm, table 7.6-2): the bond needs that length to build the
 * tension in the concrete back up to its strength. A blast cracks it as densely as that allows, so a 30 cm lump splits into round(0.30 / l_s,max) pieces:
 * - 5 × 5 cm round a φ10 bar (c 20 mm, ρ 3.1 %): l_s,max 6.4 cm, 5 pieces (as long as wide: 6);
 * - 10 × 10 cm round a φ10 bar (c 45 mm, ρ 0.79 %): l_s,max 22 cm, 1 piece (as long as wide: 3);
 * - 5 × 5 cm round a φ16 bar (c 17 mm, ρ 8.0 %): l_s,max 4.5 cm, 7 pieces (as long as wide: 6).
 * With no grain the cracks are square to the bar, so each piece has one top, a plane square to the bar: the pieces are counted by the heights of those.
 */
const pieces = (side: number, diameter: number): number => {
  const faces = lumpFaces([side, 0.3, side], [[0, -0.15, 0], [0, 0.15, 0]], diameter / 2, 7, 0)
  const up = faces.filter((f) => {
    if (f.length < 3) return false
    const [a, b, c] = [f[0]!, f[1]!, f[2]!]
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    const l = Math.hypot(n[0]!, n[1]!, n[2]!)
    return l > 1e-12 && n[1]! / l > 0.999
  })
  return new Set(up.map((f) => f[0]![1].toFixed(6))).size
}

describe('a lump a bar grips breaks across at the crack spacing (fib MC2010 7.6.4.4)', () => {
  it('splits a 30 cm lump by the transfer length of its bar, not by its width', () => {
    expect(pieces(0.05, 0.01)).toBe(5)
    expect(pieces(0.1, 0.01)).toBe(1)
    expect(pieces(0.05, 0.016)).toBe(7)
  })
})

describe('a lump a bar grips shows no face of its block', () => {
  // the faces of the solid that lie on a side of the box, across the bar
  const boxSides = (size: [number, number, number], at: number): number =>
    lumpFaces(size, [[at, -0.15, 0], [at, 0.15, 0]], 0.005, 3, 0.019).filter((f) =>
      [0, 2].some((k) => [1, -1].some((s) => f.every((p) => Math.abs(p[k]! - (s * size[k]!) / 2) < 1e-9)))).length
  it('breaks off every side across the bar, the bar in the middle or out by the side of its block', () => {
    expect(boxSides([0.05, 0.3, 0.05], 0)).toBe(0)
    // a pillar's bar 7 mm and 3 mm in from a side of the block it is counted in (its 5 mm radius out of it)
    expect(boxSides([0.05, 0.3, 0.05], 0.018)).toBe(0)
    expect(boxSides([0.05, 0.3, 0.05], 0.022)).toBe(0)
  })
})
