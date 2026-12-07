import { describe, expect, it } from 'vitest'

import { fitTree, growTree } from '../src/geometry/branches'
import type { GrowParams } from '../src/geometry/branches'
import { createRng } from '../src/rng'
import type { CrownShape, Vec3 } from '../src/types'

// fitTree scales the crown as a whole: every branch point and every tip moves by the same factors. A branch's last point is its tip's point too, and was
// scaled twice: the last stretch of every branch bent back into it and its tube crossed itself (tree_large, 2026-12-07).

const SHAPES: readonly CrownShape[] = ['round', 'spreading', 'columnar', 'weeping']
const CLEAR_Y = 2

const paramsOf = (shape: CrownShape): GrowParams => ({ height: 9, trunkRadius: 0.25, crownRadius: 4, shape, levels: 3, trunkFraction: 0.36, gnarl: 0.55, primary: 5, lean: 0.03 })

/** The horizontal factor each point of the crown was moved by (points near the trunk axis say nothing of it). */
const factorsOf = (before: readonly Vec3[], after: readonly Vec3[]): number[] =>
  before.flatMap((p, i) => (Math.hypot(p[0], p[2]) > 0.05 ? [Math.hypot(after[i]![0], after[i]![2]) / Math.hypot(p[0], p[2])] : []))

describe('fitTree moves each point of the crown once', () => {
  it.each(SHAPES.flatMap((shape) => [1, 2, 3, 4].map((seed) => [shape, seed] as const)))('%s, seed %s: one horizontal factor for every branch point and tip', (shape, seed) => {
    const tree = growTree(createRng(seed), paramsOf(shape))
    const points = (): Vec3[] => [...tree.branches.flatMap((branch) => branch.pts), ...tree.tips.map((tip) => tip.p)]
    const before = points().map((p): Vec3 => [p[0], p[1], p[2]])
    // a reach far from the grown one, so the factor is far from 1 and a point moved twice shows
    fitTree(tree, 9, 2.5, 0.8, CLEAR_Y)
    const factors = factorsOf(before, points())
    const first = factors[0] as number
    expect(Math.abs(first - 1)).toBeGreaterThan(0.05)
    expect(factors.filter((factor) => Math.abs(factor - first) > 1e-9)).toEqual([])
  })
})
