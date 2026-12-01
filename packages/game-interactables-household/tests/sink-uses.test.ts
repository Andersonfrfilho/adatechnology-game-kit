// Every sink gives water to drink from its tap when a glass is at hand, and the kitchen sink and the laundry tub wash the dirty dishes lying in their bowl; the
// washed dishes go down on a real flat top of the piece (the drainboard, the tub's floor), never in the air, inside a wall or back in the bowl of the kitchen sink.
import { describe, expect, it } from 'vitest'
import type { UseSpec, Vec3, WashUseSpec } from '@adatechnology/game-interactables'
import { GOODS_ITEMS } from '@adatechnology/game-items-goods'
import { DISHES } from '../src/builders/kitchen'
import { boxes, build, localPrims } from './helpers'

const SINKS = ['sink_kitchen', 'sink_bathroom', 'utility_sink'] as const
const WASHERS = ['sink_kitchen', 'utility_sink'] as const
/** A dish set down rests within this of the top it stands on, metres. */
const REST = 0.008

const usesOf = (type: string): UseSpec[] => build(type).spec.uses ?? []
// the dish wash of a sink (a washbasin also washes the hands and the teeth, which wash no dishes)
const washOf = (type: string): WashUseSpec | undefined => usesOf(type).find((u): u is WashUseSpec => u.do === 'wash' && u.dishes !== undefined)

/** The drawn box whose top the point stands on (its top just under the point, the point over it), if any. */
function standsOn(type: string, spot: Vec3): boolean {
  return boxes(localPrims(build(type))).some((b) => {
    const top = b.y + b.h // a box stands on its base (props3d)
    const over = Math.abs(spot[0] - b.x) <= b.w / 2 && Math.abs(spot[2] - b.z) <= b.d / 2
    return over && spot[1] >= top - 1e-6 && spot[1] - top <= REST
  })
}

describe('sinks: drink water and wash the dishes', () => {
  for (const type of SINKS) {
    it(`${type}: offers water from its tap in the glass held, or from the cupped hands`, () => {
      const b = build(type)
      const drinks = (b.spec.uses ?? []).filter((u) => u.do === 'drink')
      const vessel = drinks.find((u) => u.do === 'drink' && u.from === 'vessel')
      const hands = drinks.find((u) => u.do === 'drink' && u.from === 'hands')
      if (vessel?.do !== 'drink' || hands?.do !== 'drink') throw new Error(`${type} has no drink uses`)
      for (const use of [vessel, hands]) expect(b.spec.fixtures?.some((f) => f.id === use.fixture && f.kind === 'tap')).toBe(true)
      // the vessel is the host's to know by what it holds (`vesselAt`), never a list of names here
      expect([vessel.clip, vessel.fillClip]).toEqual(['drink', 'fill_cup'])
      expect(hands.clip).toBe('drink_cupped_hands')
    })
  }

  it('the bathroom basin does not wash dishes', () => {
    expect(washOf('sink_bathroom')).toBeUndefined()
  })

  for (const type of WASHERS) {
    it(`${type}: washes the dishes in its bowl with detergent and a sponge, and sets them down on a real top`, () => {
      const b = build(type)
      const wash = washOf(type)
      expect(wash).toBeDefined()
      if (!wash?.dishes) return
      expect(wash.needs).toEqual(['detergent', 'sponge'])
      expect(wash.dose?.need).toBe(0)
      expect(wash.dishes.ids).toEqual(DISHES)
      expect(b.spec.basins?.some((basin) => basin.id === wash.dishes?.basin)).toBe(true)
      expect(b.spec.fixtures?.some((f) => f.id === wash.fixture)).toBe(true)
      expect(wash.dishes.rack.length).toBeGreaterThanOrEqual(4)
      for (const spot of wash.dishes.rack) expect(standsOn(type, spot), `${type} rack spot ${spot.join(',')}`).toBe(true)
    })
  }

  it('sink_kitchen: the washed dishes go on the drainboard, out of the bowl', () => {
    const b = build('sink_kitchen')
    const basin = b.spec.basins?.[0]
    const rack = washOf('sink_kitchen')?.dishes?.rack ?? []
    if (!basin) throw new Error('no basin')
    for (const spot of rack) expect(spot[0] > basin.to[0] || spot[0] < basin.from[0] || spot[2] > basin.to[2] || spot[2] < basin.from[2]).toBe(true)
  })
})

/** The catalogue footprint [w, h, d] of a goods item, from the catalogue itself. */
const FOOTPRINT: Readonly<Record<string, readonly [number, number, number]>> = Object.fromEntries(GOODS_ITEMS.map((item) => [item.id, [item.size[0], item.size[1], item.size[2]] as const]))

describe('sinks: every item they name is an item of the goods catalogue', () => {
  it('the dishes they wash and what they start with are catalogue ids, laid in the catalogue size', () => {
    for (const id of DISHES) expect(FOOTPRINT[id], id).toBeDefined()
    for (const type of WASHERS) {
      for (const c of build(type).spec.containers ?? []) {
        for (const [i, stack] of (c.contents ?? []).entries()) {
          if (!stack) continue
          const size = FOOTPRINT[stack.type]
          expect(size, `${type} ${stack.type}`).toBeDefined()
          expect(c.slots[i]?.max).toEqual([size?.[0], size?.[1], size?.[2]])
        }
      }
    }
  })
})

describe('sinks: what they start with, the same in every room that builds them', () => {
  // the house builds its kitchen sink from 0.6 to 1 m wide (game-floorplan-interactables adapter), the furniture room at 1.2 m
  const SIZES: ReadonlyArray<readonly [string, { w?: number; d?: number }]> = [
    ['sink_kitchen', {}], ['sink_kitchen', { w: 0.6, d: 0.55 }], ['sink_kitchen', { w: 0.8, d: 0.6 }], ['sink_kitchen', { w: 1, d: 0.6 }], ['utility_sink', {}],
  ]
  for (const [type, size] of SIZES) {
    it(`${type} ${JSON.stringify(size)}: dirty dishes lie in the bowl, detergent, sponge and a clean glass at hand, each inside its container, on nothing else and off the rack`, () => {
      const b = build(type, size)
      const containers = b.spec.containers ?? []
      const all = containers.flatMap((c) => (c.contents ?? []).map((stack, i) => ({ c, stack, slot: c.slots[i] })).filter((x) => x.stack !== null))
      const types = all.map((x) => x.stack?.type)
      for (const need of ['detergent', 'sponge', 'cup']) expect(types).toContain(need)
      const dirty = all.filter((x) => typeof x.stack?.data?.dirt === 'number' && (x.stack.data.dirt as number) > 0)
      expect(dirty.length).toBeGreaterThanOrEqual(1)
      const basin = b.spec.basins?.[0]
      if (!basin) throw new Error('no basin')
      for (const x of dirty) {
        expect(DISHES).toContain(x.stack?.type)
        const p = x.slot?.pos ?? [0, 0, 0]
        expect(p[0] >= basin.from[0] && p[0] <= basin.to[0] && p[2] >= basin.from[2] && p[2] <= basin.to[2]).toBe(true)
      }
      // every thing within its container's walls, and no two things lying in each other on the same floor
      const placed = all.map((x) => {
        // the slot holds the thing as it was laid (turned or not); its footprint is the catalogue's, either way round
        const [w, , d] = x.slot?.max ?? [0, 0, 0]
        const real = FOOTPRINT[x.stack?.type ?? ''] ?? [0, 0, 0]
        expect([w, d].sort()).toEqual([real[0], real[2]].sort())
        const p = x.slot?.pos ?? [0, 0, 0]
        return { type: x.stack?.type, y: p[1], x0: p[0] - w / 2, x1: p[0] + w / 2, z0: p[2] - d / 2, z1: p[2] + d / 2, c: x.c }
      })
      for (const t of placed) {
        expect(t.x0 >= t.c.volume.center[0] - t.c.volume.half[0] - 1e-6 && t.x1 <= t.c.volume.center[0] + t.c.volume.half[0] + 1e-6, `${type} ${t.type} x`).toBe(true)
        expect(t.z0 >= t.c.volume.center[2] - t.c.volume.half[2] - 1e-6 && t.z1 <= t.c.volume.center[2] + t.c.volume.half[2] + 1e-6, `${type} ${t.type} z`).toBe(true)
      }
      const rack = (b.spec.uses ?? []).flatMap((u) => (u.do === 'wash' ? (u.dishes?.rack ?? []) : []))
      for (const spot of rack) for (const t of placed) expect(spot[0] < t.x0 || spot[0] > t.x1 || spot[2] < t.z0 || spot[2] > t.z1, `${type}: rack spot on ${t.type}`).toBe(true)
      for (const [i, a] of placed.entries()) for (const o of placed.slice(i + 1)) {
        if (Math.abs(a.y - o.y) > 1e-6) continue
        const apart = a.x1 <= o.x0 || o.x1 <= a.x0 || a.z1 <= o.z0 || o.z1 <= a.z0
        expect(apart, `${type}: ${a.type} and ${o.type} overlap`).toBe(true)
      }
    })
  }
})
