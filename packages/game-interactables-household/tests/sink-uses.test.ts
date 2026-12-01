// Every sink gives water to drink from its tap when a glass is at hand, and the kitchen sink and the laundry tub wash the dirty dishes lying in their bowl; the
// washed dishes go down on a real flat top of the piece (the drainboard, the tub's floor), never in the air, inside a wall or back in the bowl of the kitchen sink.
import { describe, expect, it } from 'vitest'
import type { UseSpec, Vec3, WashUseSpec } from '@adatechnology/game-interactables'
import { DISHES, DRINKING_VESSELS } from '../src/builders/kitchen'
import { boxes, build, localPrims } from './helpers'

const SINKS = ['sink_kitchen', 'sink_bathroom', 'utility_sink'] as const
const WASHERS = ['sink_kitchen', 'utility_sink'] as const
/** A dish set down rests within this of the top it stands on, metres. */
const REST = 0.008

const usesOf = (type: string): UseSpec[] => build(type).spec.uses ?? []
const washOf = (type: string): WashUseSpec | undefined => usesOf(type).find((u): u is WashUseSpec => u.do === 'wash')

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
    it(`${type}: offers water to drink from its tap, with a glass, a mug or a wine glass`, () => {
      const b = build(type)
      const drink = (b.spec.uses ?? []).find((u) => u.do === 'drink')
      expect(drink).toBeDefined()
      if (drink?.do !== 'drink') return
      expect(b.spec.fixtures?.some((f) => f.id === drink.fixture && f.kind === 'tap')).toBe(true)
      expect(drink.needs).toEqual([DRINKING_VESSELS])
      expect([drink.clip, drink.fillClip]).toEqual(['drink', 'fill_cup'])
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
