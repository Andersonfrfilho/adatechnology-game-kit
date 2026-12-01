import { describe, expect, it } from 'vitest'
import { TYPE_MAP } from '@adatechnology/game-floorplan-interactables'
import { residentialItems } from '@adatechnology/game-floorplan-residential'

import { PLAN_FURNITURE_HAND_PARTS, PLAN_FURNITURE_SEATS, PLAN_FURNITURE_WITHOUT_USE } from '../src'
import { furnitureItems } from '../src/test-area/furniture-items'

const types = [...new Set(residentialItems.map((entry) => entry.type))]

describe('every type of the plans has a use for the body, or says why not (CLAUDE.md §18)', () => {
  it('a type is a household object, has a seat or a hand part (drawer, lid) of its own, or is declared; no type is left out and none declared twice', () => {
    const left = types.filter((type) => !(type in TYPE_MAP) && !(type in PLAN_FURNITURE_SEATS) && !(type in PLAN_FURNITURE_HAND_PARTS) && !(type in PLAN_FURNITURE_WITHOUT_USE))
    expect(left).toEqual([])
    const twice = Object.keys(PLAN_FURNITURE_WITHOUT_USE).filter((type) => type in TYPE_MAP || type in PLAN_FURNITURE_SEATS || type in PLAN_FURNITURE_HAND_PARTS || !types.includes(type))
    expect(twice).toEqual([])
  })

  it('a swing is sat on and a sun lounger lain on, over the piece and inside its box, with the way out beside it', () => {
    const items = furnitureItems({ types: ['swing', 'sun_lounger', 'soaking_tub', 'sauna'], nameOf: (type) => type })
    for (const item of items) {
      const entry = residentialItems.find((candidate) => `furniture_${candidate.type}` === item.id)!
      expect(item.seats?.length, item.id).toBeGreaterThan(0)
      for (const seat of item.seats ?? []) {
        expect(Math.abs(seat.pos[0])).toBeLessThanOrEqual(entry.w / 2)
        expect(Math.abs(seat.pos[2])).toBeLessThanOrEqual(entry.d / 2)
        expect(seat.pos[1]).toBeLessThanOrEqual(Math.max(entry.h, 0.5))
        expect(Math.hypot(seat.exit[0], seat.exit[2])).toBeGreaterThan(0.3)
      }
    }
    expect(items.find((item) => item.id === 'furniture_sun_lounger')?.seats?.[0]?.pose).toBe('lie')
  })
})
