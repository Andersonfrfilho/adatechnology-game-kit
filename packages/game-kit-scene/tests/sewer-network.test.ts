import { describe, expect, it } from 'vitest'

import { houseSewerOf } from '@adatechnology/game-floorplan-three'
import { INSPECTION_MAX_DEPTH, JUNCTION_LEG, validateSewer } from '@adatechnology/game-floorplan-structure'

import { streetOf, typologies } from './frontage-helpers'

type HousePlan = NonNullable<Parameters<typeof houseSewerOf>[0]>
const SEEDS = [3, 7, 11] as const

const cases = typologies().flatMap((template) =>
  SEEDS.flatMap((seed) => {
    const plan = streetOf(template, seed)?.lots[0]?.house.plan as unknown as HousePlan | undefined
    const network = plan && houseSewerOf(plan)
    return network ? [{ template, seed, network }] : []
  }),
)

describe('the whole drawn house sewer, every typology and lot of the catalog (NBR 8160)', () => {
  it('covers the catalog', () => {
    expect(cases.length).toBeGreaterThanOrEqual(30)
  })

  for (const { template, seed, network } of cases) {
    describe(`${template} seed ${seed}`, () => {
      it('has no violation', () => {
        expect(validateSewer(network)).toEqual([])
      })

      it('joins every branch on the collector axis, 45 degrees to the flow', () => {
        const collector = network.pipes.find((pipe) => pipe.role === 'collector')!
        const branches = network.pipes.filter((pipe) => pipe.role === 'branch')
        expect(branches.length).toBeGreaterThan(0)
        for (const branch of branches) {
          const end = branch.points[branch.points.length - 1]!
          expect(end[0]).toBeCloseTo(collector.points[0]![0], 6)
          expect(end[1]).toBeLessThanOrEqual(collector.points[0]![1] + 1e-6)
          const last = branch.points[branch.points.length - 2]!
          expect(Math.hypot(end[0] - last[0], end[2] - last[2])).toBeGreaterThanOrEqual(JUNCTION_LEG * Math.SQRT2 - 1e-6)
          expect(Math.abs(end[0] - last[0])).toBeCloseTo(Math.abs(end[2] - last[2]), 6)
        }
      })

      it('keeps every inspection box within the depth limit; a deeper one is a poço de visita', () => {
        for (const box of network.boxes) {
          if (box.kind === 'manhole') expect(-box.bottom).toBeGreaterThan(INSPECTION_MAX_DEPTH)
          else expect(-box.bottom).toBeLessThanOrEqual(INSPECTION_MAX_DEPTH + 1e-9)
        }
      })
    })
  }

  it('flags what the drawing never does: a box too deep, a floating branch, a square junction', () => {
    const { network } = cases[0]!
    const deep = { ...network, boxes: [{ ...network.boxes[network.boxes.length - 1]!, kind: 'inspection' as const, bottom: -1.24 }] }
    expect(validateSewer(deep).map((violation) => violation.code)).toContain('SEWER_BOX_TOO_DEEP')
    const floating = { ...network, pipes: network.pipes.map((pipe) => (pipe.role === 'branch' ? { ...pipe, points: pipe.points.map((point, index, all) => (index === all.length - 1 ? ([point[0], point[1] + 0.08, point[2]] as const) : point)) } : pipe)) }
    expect(validateSewer(floating).map((violation) => violation.code)).toContain('SEWER_BRANCH_DISCONNECTED')
    const square = { ...network, boxes: [], pipes: network.pipes.map((pipe) => (pipe.role === 'branch' ? { ...pipe, points: [pipe.points[0]!, [pipe.points[2]![0] + 1, pipe.points[2]![1] + 0.02, pipe.points[2]![2]] as const, pipe.points[2]!] } : pipe)) }
    expect(validateSewer(square).map((violation) => violation.code)).toContain('SEWER_ILLEGAL_JUNCTION')
  })
})
