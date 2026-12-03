import { describe, expect, it } from 'vitest'

import { INSPECTION_MAX_DEPTH, JOINT_GAP, MANHOLE_SIZE, sewerJunctionsOf, sewerNetworkOf, validateSewer } from '../src'

const drains = [
  { kind: 'flush', u: 2, v: 6, bore: 0.1 },
  { kind: 'shower', u: 3, v: 7, bore: 0.05 },
  { kind: 'tap', u: 14, v: 16, bore: 0.05 },
  { kind: 'machine', u: 12, v: 15, bore: 0.05 },
  { kind: 'tub', u: 8.1, v: 9, bore: 0.05 },
] as const

const OUTLETS = [[-1.8, -9], [8, -40], [30, -60], [8, -80], [-20, -120]] as const

describe('the drawn house sewer (NBR 8160)', () => {
  for (const outlet of OUTLETS) {
    describe(`outlet ${outlet.join(', ')}`, () => {
      const network = sewerNetworkOf({ drains, outlet })!

      it('has no violation, however far the outlet', () => {
        expect(validateSewer(network)).toEqual([])
      })

      it('takes a poço de visita wherever a box would be deeper than the inspection box limit, an inspection box elsewhere', () => {
        for (const box of network.boxes.filter((candidate) => candidate.kind !== 'floor_drain')) {
          const isDeep = -box.bottom > INSPECTION_MAX_DEPTH
          expect(box.kind).toBe(isDeep ? 'manhole' : 'inspection')
          if (isDeep) expect(box.size).toBeGreaterThanOrEqual(MANHOLE_SIZE)
        }
      })

      it('lays every branch to end on the collector axis', () => {
        const collector = network.pipes.find((pipe) => pipe.role === 'collector')!
        const [top] = collector.points
        for (const branch of network.pipes.filter((pipe) => pipe.role === 'branch')) {
          const end = branch.points[branch.points.length - 1]!
          expect(end[0]).toBe(top![0])
          expect(end[1]).toBeLessThanOrEqual(top![1] + 1e-9)
        }
      })
    })
  }

  it('needs a poço de visita at a 60 m outlet, which the 1,03 m and 1,24 m inspection boxes of before were', () => {
    const network = sewerNetworkOf({ drains, outlet: [30, -60] })!
    expect(network.boxes.some((box) => box.kind === 'manhole')).toBe(true)
  })

  it('flags an inspection box deeper than 1,00 m', () => {
    const network = sewerNetworkOf({ drains, outlet: [8, -40] })!
    const deep = { ...network, boxes: network.boxes.map((box) => (box.kind === 'inspection' ? { ...box, bottom: -1.03 } : box)) }
    expect(validateSewer(deep).map((violation) => violation.code)).toContain('SEWER_BOX_TOO_DEEP')
  })

  it('staggers the joints of fixtures on one wet wall (same v, either side of the collector): none within the gap of another, none lying over another', () => {
    const wall = [
      { kind: 'flush', u: 1, v: 5, bore: 0.1 },
      { kind: 'tap', u: 2, v: 5, bore: 0.05 },
      { kind: 'shower', u: 3, v: 5, bore: 0.05 },
      { kind: 'flush', u: 19, v: 5, bore: 0.1 },
    ] as const
    const network = sewerNetworkOf({ drains: wall, outlet: [10, -6] })!
    const joints = sewerJunctionsOf({ drains: wall, collectorU: network.run.collectorU })
    const along = joints.map((junction) => junction.jointV).sort((a, b) => b - a)
    expect(along).toHaveLength(4)
    for (let index = 1; index < along.length; index++) expect(along[index - 1]! - along[index]!).toBeGreaterThanOrEqual(JOINT_GAP - 1e-9)
    expect(validateSewer(network)).toEqual([])
  })
})
