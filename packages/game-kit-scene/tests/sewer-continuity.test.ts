import { describe, expect, it } from 'vitest'

import { PUBLIC_SIDEWALK, buriedSewerOf, rainRunOf } from '@adatechnology/game-floorplan-three'
import { SEWER_RUN } from '@adatechnology/game-floorplan-structure'
import { DEFAULT_NETWORK_RULES } from '@adatechnology/game-urban/networks'

import { streetOf, typologies } from './frontage-helpers'

const lots = typologies().flatMap((template) => { const street = streetOf(template); return street && street.lots[0]?.connections.length ? [{ template, street, lot: street.lots[0] }] : [] })
const MIN_FALL = SEWER_RUN.fall.main
const EPSILON = 1e-6

describe('the house sewer meets the street network', () => {
  it('lays a street lot for most typologies', () => {
    expect(lots.length).toBeGreaterThanOrEqual(10)
  })

  for (const lot of lots) {
    const plan = lot.lot.house.plan as unknown as Parameters<typeof buriedSewerOf>[0]
    const declared = (plan.utilities?.connections ?? []).find((connection) => connection.network === 'sewer')
    const collector = buriedSewerOf(plan)
    if (!declared || collector.length === 0) continue

    describe(lot.template, () => {
      it('ends the house collector exactly at the connection, whose invert is the pipe bottom there', () => {
        const last = collector[collector.length - 1]!
        expect(last.b[0]).toBeCloseTo(declared.at[0], 6)
        expect(last.b[2]).toBeCloseTo(declared.at[2], 6)
        expect(declared.invert).toBeCloseTo(last.b[1] - SEWER_RUN.bore / 2, 6)
      })

      it('falls along the collector at no less than the minimum and never reverses', () => {
        const run = collector.filter((stretch) => stretch.a[0] === stretch.b[0] || stretch.a[2] === stretch.b[2]).slice(-2)
        for (const stretch of run) {
          const length = Math.hypot(stretch.b[0] - stretch.a[0], stretch.b[2] - stretch.a[2])
          if (length < 1e-3) continue
          expect(stretch.a[1] - stretch.b[1] + EPSILON, `${lot.template} stretch fall`).toBeGreaterThanOrEqual(MIN_FALL * length)
        }
      })

      it('keeps falling through the street lateral to the street collector, with no network violation', () => {
        expect(lot.street.violations).toEqual([])
        const { nodes, edges } = lot.street.generated.networks
        const node = nodes.find((n) => n.kind === 'connection' && n.carries.includes('sewer'))!
        expect(node.invert).toBeCloseTo(declared.invert!, 6)
        const first = edges.find((edge) => edge.kind === 'sewer_lateral' && edge.from === node.id)!
        const drop = nodes.find((n) => n.id === first.to)!
        const length = Math.hypot(drop.at[0] - node.at[0], drop.at[2] - node.at[2])
        expect(node.invert! - drop.invert!).toBeGreaterThanOrEqual(DEFAULT_NETWORK_RULES.minSlope.sewer_lateral * length - EPSILON)
        const second = edges.find((edge) => edge.kind === 'sewer_lateral' && edge.from === drop.id)!
        const joint = nodes.find((n) => n.id === second.to)!
        expect(second.inverts![1]).toBeLessThan(drop.invert!)
        expect(joint.invert!).toBeLessThan(drop.invert!)
      })
    })
  }

  for (const lot of lots) {
    const plan = lot.lot.house.plan as unknown as Parameters<typeof buriedSewerOf>[0]
    const storm = lot.lot.connections.find((connection) => connection.network === 'storm')
    const declared = (plan.utilities?.connections ?? []).find((connection) => connection.network === 'storm')
    if (!storm || !declared) continue
    it(`${lot.template}: the rain pipe ends at the storm connection, under the sidewalk, falling the whole way`, () => {
      const front = plan.lot?.rect?.[1] ?? 0
      const run = rainRunOf(plan, { x: declared.at[0] + 2, z: front + 4 })
      const last = run[run.length - 1]!
      expect(last[0]).toBeCloseTo(declared.at[0], 6)
      expect(last[2]).toBeCloseTo(front - PUBLIC_SIDEWALK, 6)
      // the same point in the world: the plan's origin is the group's, turned half a circle
      expect(lot.lot.house.x - last[0]).toBeCloseTo(storm.at[0], 2)
      expect(lot.lot.house.z - last[2]).toBeCloseTo(storm.at[2], 2)
      expect(last[1]).toBeLessThan(0)
      for (let i = 1; i < run.length; i++) {
        const length = Math.hypot(run[i]![0] - run[i - 1]![0], run[i]![2] - run[i - 1]![2])
        expect(run[i - 1]![1] - run[i]![1] + EPSILON).toBeGreaterThanOrEqual(0.005 * length)
      }
    })
  }
})
