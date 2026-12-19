import { describe, expect, it } from 'vitest'

import { boxMinus, clumpPieces } from '../src/breach'
import type { UnitCell } from '../src/breach'

const volume = (b: UnitCell) => b.size[0] * b.size[1] * b.size[2]
const overlap = (a: UnitCell, b: UnitCell) => [0, 1, 2].every((k) => Math.abs(a.center[k]! - b.center[k]!) < (a.size[k]! + b.size[k]!) / 2 - 1e-9)

describe('what of a block flies round the concrete its bars keep (boxMinus, clumpPieces)', () => {
  it('a corner taken out of a block leaves three boxes, none over the corner, with the rest of its volume', () => {
    const block: UnitCell = { center: [0, 0, 0], size: [0.2, 0.1, 0.1] }
    const corner: UnitCell = { center: [-0.065, 0, -0.015], size: [0.07, 0.1, 0.07] }
    const left = boxMinus(block, corner)
    expect(left.length).toBeLessThanOrEqual(3)
    expect(left.reduce((s, b) => s + volume(b), 0)).toBeCloseTo(volume(block) - volume(corner), 12)
    for (const b of left) expect(overlap(b, corner)).toBe(false)
    expect(boxMinus(block, { center: [1, 0, 0], size: [0.1, 0.1, 0.1] })).toEqual([block])
    expect(boxMinus(block, block)).toEqual([])
  })

  it('pieces that touch over a whole face are joined, pieces with a kept lump between them are not', () => {
    // a row of blocks along x, each with the same strip left in front of its bar: the strips join; the pieces either side of a lump never cover it
    const strips = [0, 1, 2, 3].map((n) => ({ center: [n * 0.1, 0, 0.04] as [number, number, number], size: [0.1, 0.1, 0.02] as [number, number, number], of: [n * 0.1, 0, 0] as [number, number, number] }))
    const lump: UnitCell = { center: [0.15, 0, 0], size: [0.4, 0.07, 0.06] }
    const apart = [{ center: [0, 0, -0.045] as [number, number, number], size: [0.1, 0.1, 0.01] as [number, number, number], of: [0, 0, 0] as [number, number, number] }]
    const out = clumpPieces([...strips, ...apart], 2, [0.1, 0.1], 1)
    expect(out.reduce((s, b) => s + volume(b), 0)).toBeCloseTo([...strips, ...apart].reduce((s, b) => s + volume(b), 0), 12)
    for (const b of out) expect(overlap(b, lump)).toBe(false)
    const joined = out.find((b) => Math.abs(b.size[0] - 0.4) < 1e-9)
    expect(joined, 'the four strips are one piece').toBeDefined()
    expect(joined!.of[0], 'flying as the four blocks it came from').toBeCloseTo(0.15, 12)
  })
})
