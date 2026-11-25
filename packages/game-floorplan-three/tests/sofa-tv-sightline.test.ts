import * as GameInteractables from '@adatechnology/game-interactables'
import * as GameInteractablesHousehold from '@adatechnology/game-interactables-household'
import * as GameInteractablesThree from '@adatechnology/game-interactables-three'
import { describe, expect, it } from 'vitest'

import { houseOf, planOf } from './helpers/houses'

/**
 * Nothing stands between the sofa and the TV taller than a coffee table with what is on it: the line from the seat to the screen stays clear. A round coffee table
 * was drawn as a dining set, with chairs round it, on the rug in front of the sofa.
 */

const interactives = { GameInteractables, GameInteractablesHousehold, GameInteractablesThree }
/** Metres over the floor anything in the corridor may reach: a coffee table (0.4-0.5 m) and a plant or a book on it. */
const SIGHT_LINE = 0.8
const SEEDS = [1, 2, 3, 4, 5, 6]
const TEMPLATES = ['single_storey_a', 'townhouse', 'mid_modern_single_storey']
const CASES = TEMPLATES.flatMap((template) => SEEDS.map((seed) => [template, seed] as const))

type Rect = readonly [number, number, number, number]
const overlaps = (a: Rect, b: Rect): boolean => a[0] < b[2] - 1e-3 && a[2] > b[0] + 1e-3 && a[1] < b[3] - 1e-3 && a[3] > b[1] + 1e-3

describe('the sofa sees the TV', () => {
  it.each(CASES)('%s, seed %i: nothing taller than a coffee table stands between the sofa and the TV', (template, seed) => {
    const plan = planOf(template, seed)
    const { house } = houseOf(plan, { interactives }, { itemBounds: true })
    const items = plan.items ?? []
    const found: string[] = []
    for (const sofa of items.filter((m) => m.category === 'sofa' || /^sofa/.test(m.type))) {
      const tv = items.find((m) => m.room === sofa.room && m.floor === sofa.floor && /^tv(_|$)/.test(m.type) && !/unit|stand/.test(m.type))
      if (!tv) continue
      const half = Math.max(0.3, Math.min(sofa.w ?? 1, tv.w ?? 1) / 2 - 0.1)
      // the band from the sofa's middle to the TV's, as wide as the narrower of the two less a hand each side
      const alongX = Math.abs(tv.x - sofa.x) > Math.abs(tv.z - sofa.z)
      const corridor: Rect = alongX
        ? [Math.min(sofa.x, tv.x) + 0.45, (sofa.z + tv.z) / 2 - half, Math.max(sofa.x, tv.x) - 0.3, (sofa.z + tv.z) / 2 + half]
        : [(sofa.x + tv.x) / 2 - half, Math.min(sofa.z, tv.z) + 0.45, (sofa.x + tv.x) / 2 + half, Math.max(sofa.z, tv.z) - 0.3]
      const floorY = house.y0(sofa.floor)
      for (const b of house.internal.ctx.itemBounds ?? []) {
        if (b.floor !== sofa.floor || b.id === sofa.id || b.id === tv.id || /tv_unit|rug|ceiling|light|lamp|curtain|blind/.test(b.type)) continue
        if (b.box[4] - floorY <= SIGHT_LINE) continue
        if (overlaps(corridor, [b.box[0], b.box[2], b.box[3], b.box[5]])) found.push(`${b.type} ${b.id}: ${(b.box[4] - floorY).toFixed(2)} m high between ${sofa.id} and ${tv.id}`)
      }
      for (const e of house.interactives?.entries.values() ?? []) {
        if (e.floor !== sofa.floor || e.type === 'sofa' || e.type === 'tv' || /cabinet|socket|switch|curtain|blinds/.test(e.type)) continue
        if (e.pos[0] > corridor[0] && e.pos[0] < corridor[2] && e.pos[2] > corridor[1] && e.pos[2] < corridor[3]) found.push(`${e.type} ${e.id} between ${sofa.id} and ${tv.id}`)
      }
    }
    expect(found).toEqual([])
  }, 120_000)

  it('a round coffee table is a coffee table: no chairs round it', () => {
    const plan = planOf('single_storey_a', 1)
    const { house } = houseOf(plan, { interactives }, { itemBounds: true })
    const table = (house.internal.ctx.itemBounds ?? []).find((b) => b.type === 'coffee_table_round')
    expect(table).toBeDefined()
    const item = (plan.items ?? []).find((m) => m.id === table!.id)!
    // the box of what it drew is the table's own: as wide as the table, as high as it
    expect(table!.box[3] - table!.box[0]).toBeLessThan((item.w ?? 0.6) + 0.05)
    expect(table!.box[4] - house.y0(item.floor)).toBeLessThan((item.h ?? 0.4) + 0.05)
  }, 120_000)
})
