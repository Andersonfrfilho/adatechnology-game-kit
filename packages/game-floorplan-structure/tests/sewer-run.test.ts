import { describe, expect, it } from 'vitest'

import { INSPECTION_SPACING, SEWER_RUN, sewerBranchOf, sewerCollectorOf, sewerStopsOf } from '../src'

const drains = [
  { kind: 'flush', u: 2, v: 6 },
  { kind: 'shower', u: 3, v: 7 },
  { kind: 'tap', u: 14, v: 16 },
  { kind: 'machine', u: 12, v: 15 },
] as const

describe('the house sewer run (NBR 8160)', () => {
  it('takes the toilet and any branch over 3 m as 100 mm at 1 %, the short others as 2 %', () => {
    expect(sewerBranchOf({ kind: 'flush', distance: 1, bore: 0.1 }).fall).toBe(SEWER_RUN.fall.main)
    expect(sewerBranchOf({ kind: 'tap', distance: 8, bore: 0.05 })).toEqual({ bore: SEWER_RUN.bore, fall: SEWER_RUN.fall.main })
    expect(sewerBranchOf({ kind: 'tap', distance: 2, bore: 0.05 })).toEqual({ bore: 0.05, fall: SEWER_RUN.fall.branch })
  })

  it('runs straight to the outlet: shorter than going across, and the outlet no deeper than the length asks', () => {
    const outlet: readonly [number, number] = [-1.8, -9]
    const run = sewerCollectorOf({ drains, outlet })!
    const across = run.farV - outlet[1] + Math.abs(run.collectorU - outlet[0])
    expect(run.length).toBeLessThan(across)
    expect(run.end).toBeLessThanOrEqual(run.top)
  })

  it('has a box at the turn, the building box, and none farther than 25 m from the next', () => {
    for (const outlet of [[-1.8, -9], [8, -40], [30, -60]] as const) {
      const run = sewerCollectorOf({ drains, outlet })!
      const stops = sewerStopsOf({ run, outlet, buildingV: 5 })
      expect(stops.some((stop) => stop.v === run.bendV && stop.u === run.collectorU)).toBe(run.bendV > outlet[1] && Math.abs(run.collectorU - outlet[0]) > 1e-6)
      const path = [{ u: run.collectorU, v: run.farV }, ...stops, { u: outlet[0], v: outlet[1] }]
      const gaps = path.slice(1).map((point, index) => Math.hypot(point.u - path[index]!.u, point.v - path[index]!.v))
      for (const gap of gaps) expect(gap).toBeLessThanOrEqual(INSPECTION_SPACING + 0.5)
    }
  })
})
