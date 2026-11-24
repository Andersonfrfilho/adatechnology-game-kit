import { describe, expect, it } from 'vitest'

import type { StructuredResult } from '@adatechnology/game-floorplan-structure'
import { serviceDropPoint } from '@adatechnology/game-floorplan-three'
import type { PlanRect, WirePoint } from '@adatechnology/game-urban'

import { planLots } from '../src/game/assemble/houses'
import { lineRects } from '../src/game/geometry'
import { createReferenceUrban } from '../src/game/plan'
import { attachmentsOf, MAX_SPAN, powerRunsOf, TRANSFORMER_EVERY } from '../src/game/power'
import { POLE_MIN_GAP, POLE_SPACING, polePointsOf, STREET_LIGHT_CURB_SETBACK } from '../src/game/roads'
import { keepOutOf, serviceDropOf, toWorld } from '../src/game/service'
import { plan, SIDEWALK_WIDTH, site } from './helpers'

/** Over a road a drop clears 5.5 m, over a sidewalk 4.5 m (the clearances of the Brazilian distribution standards). */
const ROAD_CLEARANCE = 5.5
const SIDEWALK_CLEARANCE = 4.5

const urban = createReferenceUrban()
const lots = planLots(site)
const poles = polePointsOf({ plan, spacing: POLE_SPACING, setback: STREET_LIGHT_CURB_SETBACK, avoid: keepOutOf(lots, POLE_MIN_GAP) })
const runs = powerRunsOf(poles)
const streets = (plan.lines ?? []).filter((line) => line.kind === 'street' || line.kind === 'avenue')
const roads = streets.flatMap((line) => lineRects(line))
const walks = streets.flatMap((line) => lineRects(line, SIDEWALK_WIDTH))
const isInside = (x: number, z: number, rect: PlanRect): boolean => x >= rect[0] && x <= rect[2] && z >= rect[1] && z <= rect[3]
const pairs = (points: readonly WirePoint[]): Array<[WirePoint, WirePoint]> => Array.from({ length: points.length / 2 }, (_, index) => [points[index * 2]!, points[index * 2 + 1]!])
const same = (a: WirePoint, b: WirePoint): boolean => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-9

describe('the power line runs along one side of each street, pole to pole', () => {
  const wires = urban.power.draw(urban.builder({ seed: 1 }), runs.map((run) => run.map((pole) => attachmentsOf(urban, pole))))

  it('every street pole is on a run of its own street, in order, spans no longer than a utility runs, with a transformer every few poles', () => {
    expect(runs.flat()).toHaveLength(poles.length)
    for (const run of runs) {
      expect(new Set(run.map((pole) => pole.line)).size).toBe(1)
      for (let index = 1; index < run.length; index++) {
        const span = Math.hypot(run[index]!.x - run[index - 1]!.x, run[index]!.z - run[index - 1]!.z)
        expect(span).toBeLessThanOrEqual(MAX_SPAN)
        expect(span).toBeGreaterThan(20)
      }
    }
    const transformers = runs.flat().filter((pole) => pole.transformer).length
    expect(transformers).toBeGreaterThan(0)
    expect(transformers).toBeLessThanOrEqual(Math.ceil(poles.length / TRANSFORMER_EVERY))
  })

  it('every conductor of a span joins the same conductor of the next pole, at the same height, along the street, never diagonally', () => {
    const spans = [...pairs(wires.mediumVoltage), ...pairs(wires.lowVoltage), ...pairs(wires.telecom)]
    for (const run of runs) {
      for (let index = 1; index < run.length; index++) {
        const [a, b] = [attachmentsOf(urban, run[index - 1]!), attachmentsOf(urban, run[index]!)]
        const ends = [...a.mediumVoltage.map((point, k) => [point, b.mediumVoltage[k]!]), ...a.lowVoltage.map((point, k) => [point, b.lowVoltage[k]!]), [a.telecom, b.telecom]] as Array<[WirePoint, WirePoint]>
        for (const [from, to] of ends) {
          expect(from[1]).toBeCloseTo(to[1])
          expect(spans.some(([start]) => same(start, from)), `${run[0]!.line}: a conductor leaves (${from.join(', ')})`).toBe(true)
          expect(spans.some(([, end]) => same(end, to)), `${run[0]!.line}: it reaches (${to.join(', ')})`).toBe(true)
          const along = Math.abs(to[0] - from[0]) > Math.abs(to[2] - from[2]) ? 2 : 0
          expect(Math.abs(to[along] - from[along]), 'parallel to the street').toBeLessThan(1e-9)
        }
      }
    }
  })

  it('no span ends at the ground nor hangs low: every wire of the network stays over 5 m', () => {
    const all = [...wires.mediumVoltage, ...wires.lowVoltage, ...wires.telecom]
    expect(all.length).toBeGreaterThan(0)
    expect(Math.min(...all.map((point) => point[1]))).toBeGreaterThan(5)
  })
})

describe('each house drop is one cable from a pole\'s low-voltage level to the house\'s entrance, clear of the road and the sidewalk', () => {
  const drops = lots.flatMap((house) => {
    const drop = serviceDropOf(house, poles, urban)
    return drop ? [{ house, drop }] : []
  })

  it('starts at a street pole\'s eye bolt under its secondary rack and ends where the entrance ties it', () => {
    expect(drops.length).toBeGreaterThan(10)
    for (const { house, drop } of drops) {
      const bolts = poles.flatMap((pole) => Object.values(attachmentsOf(urban, pole).drop))
      expect(bolts.some((bolt) => same(bolt, drop.from)), house.lot.id).toBe(true)
      const landing = (house.plan as StructuredResult).utilities.electrical.serviceEntrance!.drop[0]!
      const [x, z] = toWorld(house.placement, landing[0], landing[1])
      expect(drop.to, house.lot.id).toEqual([x, landing[2], z])
    }
  })

  it(`clears a road by ${ROAD_CLEARANCE} m and a sidewalk by ${SIDEWALK_CLEARANCE} m all along, as the house draws it`, () => {
    for (const { house, drop } of drops) {
      for (let step = 0; step <= 100; step++) {
        const [x, y, z] = serviceDropPoint(drop.from, drop.to, step / 100)
        if (roads.some((rect) => isInside(x, z, rect))) expect(y, `${house.lot.id} over the road at (${x.toFixed(1)}, ${z.toFixed(1)})`).toBeGreaterThanOrEqual(ROAD_CLEARANCE)
        else if (walks.some((rect) => isInside(x, z, rect))) expect(y, `${house.lot.id} over the sidewalk at (${x.toFixed(1)}, ${z.toFixed(1)})`).toBeGreaterThanOrEqual(SIDEWALK_CLEARANCE)
      }
    }
  })
})
