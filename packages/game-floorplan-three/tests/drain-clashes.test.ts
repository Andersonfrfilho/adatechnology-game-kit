import { DRAIN_BORE, SHAFT_BOARD, SHAFT_ROOM, drainRunOf } from '@adatechnology/game-floorplan-structure'
import { describe, expect, it } from 'vitest'

import { routingPlanOf } from '../src/construction-stages/installation-routes'
import type { HouseRecord } from '../src/kernel-types'
import { planOf } from './helpers/houses'

const HOUSES = [['mansion', 1], ['mid_modern_townhouse', 1], ['mid_modern_townhouse', 2], ['mid_modern_townhouse', 3]] as const

type Box = readonly [number, number, number, number, number, number]
const overlaps = (a: Box, b: Box): boolean => [0, 1, 2].every((k) => Math.min(a[k + 3]!, b[k + 3]!) - Math.max(a[k]!, b[k]!) > 0.001)

/** The boxings of every run of a house: its shafts over the ground and its level stretches under a slab. */
function boxingsOf(template: string, seed: number) {
  const plan = planOf(template, seed) as unknown as HouseRecord
  const routing = routingPlanOf(plan)
  const boxes = (plan.utilities?.plumbing?.points ?? []).flatMap((point) => {
    const run = drainRunOf(routing, point)
    if (!run?.shafts.length) return []
    const half = DRAIN_BORE[point.kind]! / 2 + SHAFT_ROOM + SHAFT_BOARD
    const shafts = run.shafts.flatMap((s) => s.storeys.map((l): Box => [s.u - half, l.y0, s.v - half, s.u + half, l.y1, s.v + half]))
    const level = run.points.slice(1).flatMap((b, i): Box[] => {
      const a = run.points[i]!
      if (Math.abs(a[1] - b[1]) > 1e-4 || a[1] <= 0) return []
      return [[Math.min(a[0], b[0]) - half, a[1] - half, Math.min(a[2], b[2]) - half, Math.max(a[0], b[0]) + half, a[1] + half, Math.max(a[2], b[2]) + half]]
    })
    // what the fixture's own drop through the slab goes into, no route leaves behind
    const own = level.length ? [[point.u - half, level[0]![1], point.v - half, point.u + half, level[0]![4], point.v + half] as Box] : []
    return [{ id: point.id, shafts, level, own }]
  })
  return { routing, boxes }
}

describe.each(HOUSES)('%s #%i: the drain boxings of a house are planned together', (template, seed) => {
  const { routing, boxes } = boxingsOf(template, seed)

  it('no two stacks stand in the same spot', () => {
    const shared = boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => a.shafts.some((x) => b.shafts.some((y) => overlaps(x, y)))).map((b) => `${a.id} x ${b.id}`))
    expect(shared).toEqual([])
  })

  it('no boxing goes through furniture or a light fitting', () => {
    const through = boxes.flatMap((run) => (routing.obstacles ?? []).filter((o) => {
      const box: Box = [o.aabb[0]!, o.y0, o.aabb[1]!, o.aabb[2]!, o.y1, o.aabb[3]!]
      const inOwn = (b: Box): boolean => run.own.some((d) => Math.max(b[0], box[0]) >= d[0] - 0.001 && Math.max(b[2], box[2]) >= d[2] - 0.001 && Math.min(b[3], box[3]) <= d[3] + 0.001 && Math.min(b[5], box[5]) <= d[5] + 0.001)
      return [...run.shafts, ...run.level].some((b) => overlaps(b, box) && !inOwn(b))
    }).map((o) => `${run.id} through ${o.aabb.join(' ')} at ${o.y0.toFixed(2)}`))
    expect(through).toEqual([])
  })
})
