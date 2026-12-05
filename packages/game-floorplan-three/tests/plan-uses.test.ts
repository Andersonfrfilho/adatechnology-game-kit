import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { TYPE_MAP } from '@adatechnology/game-floorplan-interactables'
import { residentialItems } from '@adatechnology/game-floorplan-residential'

import { PLAN_FURNITURE_HAND_PARTS, PLAN_FURNITURE_SEATS, PLAN_FURNITURE_WITHOUT_USE, planFurnitureSeats } from '../src'
import { furnitureSpec } from '../src/furniture/spec'
import { furnitureItems } from '../src/test-area/furniture-items'
import { fakeDocument } from './helpers/fake-document'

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

  it('the way into and out of the sauna goes through its doorway: no tall part of the cabin (but the door, which the hand opens) lies on the way to the bench', () => {
    const { spec, size, openings } = furnitureSpec(THREE, 'sauna', { document: fakeDocument as never })
    const door = openings.find((opening) => opening.kind === 'door')
    expect(door, 'the door of the sauna is a front the hand opens').toBeDefined()
    const doorParts = new Set(door?.parts ?? [])
    const walls = spec.parts.filter((part) => !doorParts.has(part.id) && part.shape.kind === 'box' && part.shape.size[1] > 1.5)
    const seat = planFurnitureSeats('sauna', size)[0]
    if (!seat?.entry) throw new Error('the sauna seat has no entry')
    const inside = (x: number, z: number): boolean =>
      walls.some((part) => {
        if (part.shape.kind !== 'box') return false
        const [w, , d] = part.shape.size
        const [px, , pz] = part.position ?? [0, 0, 0]
        return Math.abs(x - px) < w / 2 - 1e-6 && Math.abs(z - pz) < d / 2 - 1e-6
      })
    const crossed = (from: readonly number[], to: readonly number[]): boolean => {
      for (let step = 0; step <= 40; step++) {
        const k = step / 40
        if (inside((from[0] ?? 0) + ((to[0] ?? 0) - (from[0] ?? 0)) * k, (from[2] ?? 0) + ((to[2] ?? 0) - (from[2] ?? 0)) * k)) return true
      }
      return false
    }
    expect(crossed(seat.entry, seat.pos), 'from the doorway to the bench').toBe(false)
    expect(crossed(seat.pos, seat.exit), 'from the bench to the doorway').toBe(false)
    // the bench the seat is on is a drawn board under it, not the air between two benches
    expect(spec.parts.some((part) => part.shape.kind === 'box' && Math.abs(((part.position?.[1] ?? 0) + part.shape.size[1] / 2) - seat.pos[1]) < 0.011 && Math.abs((part.position?.[2] ?? 0) - seat.pos[2]) < part.shape.size[2] / 2 && Math.abs(seat.pos[0] - (part.position?.[0] ?? 0)) < part.shape.size[0] / 2)).toBe(true)
  })
})
