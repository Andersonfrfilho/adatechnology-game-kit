import { describe, expect, it } from 'vitest'

import { polylineLength, wireRuns } from '../src'
import type { Vec3 } from '../src'

// the riser of the padrão: from the top of the meter box (1.95 m) up the pole to its head, strapped on a pole laid in stretches cut at 2.36 m
const RISER: Vec3[] = [[0.05, 1.95, 0.14], [0.05, 2.15, 0.14], [0.05, 5.95, 0.115], [0, 6.07, 0]]
const stretchOf = (point: Vec3): string => (point[1] < 2.362 ? 'below' : 'above')

describe('wireRuns: a wire fixed along what it runs on goes with the part under each stretch of it', () => {
  it('a riser up two stretches of a pole is two runs that meet at the seam: one stays with the stub, the other goes with the top', () => {
    const runs = wireRuns({ points: RISER, step: 0.05, holderOf: stretchOf })
    expect(runs.map((run) => run.holder)).toEqual(['below', 'above'])
    const [below, above] = runs as [(typeof runs)[0], (typeof runs)[0]]
    expect(below.points.at(-1)).toEqual(above.points[0])
    expect(Math.abs(below.points.at(-1)![1] - 2.362)).toBeLessThanOrEqual(0.05)
    for (const p of below.points) expect(p[1]).toBeLessThanOrEqual(2.362 + 0.05)
    for (const p of above.points) expect(p[1]).toBeGreaterThanOrEqual(2.362 - 0.05)
    expect(below.points[0]).toEqual(RISER[0])
    expect(above.points.at(-1)).toEqual(RISER.at(-1))
    // whole, the two runs are the wire: nothing added, nothing lost
    expect(polylineLength(below.points) + polylineLength(above.points)).toBeCloseTo(polylineLength(RISER), 9)
  })

  it('a wire on one part only is one run along all of it', () => {
    const runs = wireRuns({ points: [[0, 0, 0], [0, 1, 0]], step: 0.1, holderOf: () => 'box' })
    expect(runs).toHaveLength(1)
    expect(runs[0]!.points[0]).toEqual([0, 0, 0])
    expect(runs[0]!.points.at(-1)).toEqual([0, 1, 0])
  })

  it('no run reaches from one part across another: each point of a run is read on its own holder, but for the seam it shares', () => {
    const holderOf = (point: Vec3): number => Math.floor(point[1] / 0.7)
    const runs = wireRuns({ points: [[0, 0, 0], [0, 3, 0]], step: 0.05, holderOf })
    expect(runs.map((run) => run.holder)).toEqual([0, 1, 2, 3, 4])
    for (const run of runs) for (const p of run.points.slice(1, -1)) expect(holderOf(p)).toBe(run.holder)
  })
})
