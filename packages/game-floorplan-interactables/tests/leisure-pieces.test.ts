import { describe, expect, it } from 'vitest'

import { TYPE_MAP, create } from '../src'
import { GameInteractables, GameInteractablesHousehold, planOf } from './support/plans'

const kit = { GameInteractables, GameInteractablesHousehold }

/** The leisure pieces of the plans the house turns into household objects (CLAUDE.md §17, §18): the fountain, the gourmet counters and the wall air conditioner. */
const LEISURE_TYPES = ['gourmet_counter', 'gourmet_counter_small', 'fountain', 'wall_ac'] as const

describe('the leisure pieces of the plan are household objects', () => {
  for (const type of LEISURE_TYPES) {
    it(`${type}: the table maps it to a type the household pack has, and the plan lays it as that object`, () => {
      const mapped = TYPE_MAP[type]?.type
      expect(mapped, type).toBe(type)
      const adapter = create(kit)
      expect(adapter.household.types.some((entry) => entry.id === mapped)).toBe(true)
      const r = planOf('single_storey_a', 3)
      const lotItem = r.items.find((item) => item.outdoor) ?? r.items[0]!
      const piece = { ...lotItem, id: `leisure_${type}`, type, w: 1.8, d: 0.65, h: 1, y: 0 }
      const entry = adapter.plan({ ...r, items: [...r.items, piece] }, { seed: r.seed }).items.find((e) => e.id === piece.id)
      expect(entry?.type).toBe(mapped)
    })
  }
})
