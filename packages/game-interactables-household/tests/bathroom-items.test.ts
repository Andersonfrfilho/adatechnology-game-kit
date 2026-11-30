// What a shower and a washbasin always come with (spec of the hygiene actions): the soap and the shampoo on the shower's shelf, and the soap, the toothbrush and the
// toothpaste on the washbasin's counter. Built by the piece itself as an open container with explicit contents, so every room that builds the piece shows the same
// items; each one fits its slot and stands on something the piece draws (nothing in the air, CLAUDE.md §12).
import { describe, expect, it } from 'vitest'
import { fitsSlot } from '@adatechnology/game-interactables'
import type { ContainerSpec, SlotSpec } from '@adatechnology/game-interactables'

import { boxes, build, localPrims, pack } from './helpers'

const CASES: ReadonlyArray<{ type: string; container: string; items: readonly string[] }> = [
  { type: 'shower', container: 'shelf', items: ['soap', 'shampoo'] },
  { type: 'sink_bathroom', container: 'counter', items: ['soap', 'toothbrush', 'toothpaste'] },
]

const containerOf = (type: string, id: string, item = {}): ContainerSpec => {
  const found = build(type, item).spec.containers?.find((c) => c.id === id)
  expect(found, `${type}.${id}`).toBeDefined()
  return found as ContainerSpec
}

/** Whether a drawn surface of the piece is right under the slot: a box (base at its y) whose top is the slot's height and covers its point, or the mug's floor. */
const standsOn = (type: string, slot: SlotSpec): boolean => {
  const b = build(type)
  const [x, y, z] = slot.pos
  const onBox = boxes(localPrims(b)).some((p) => {
    const top = p.y + p.h
    return Math.abs(top - y) < 0.002 && Math.abs(p.x - x) <= p.w / 2 && Math.abs(p.z - z) <= p.d / 2
  })
  const onLathe = localPrims(b).some((p) => p.kind === 'lathe' && Math.hypot(p.x - x, p.z - z) < 0.045 && y >= p.y && y <= p.y + 0.01)
  return onBox || onLathe
}

describe('what the shower and the washbasin come with', () => {
  for (const { type, container, items } of CASES) {
    it(`${type}: ${items.join(', ')} on its ${container}, each in a slot it fits and standing on the piece`, () => {
      const c = containerOf(type, container)
      expect(c.access, 'open: seen and taken without opening anything').toBeUndefined()
      expect((c.contents ?? []).map((stack) => stack?.type)).toEqual(items)
      c.slots.forEach((slot, index) => {
        expect(fitsSlot(items[index]!, slot, pack().items), `${items[index]} fits`).toBe(true)
        expect(standsOn(type, slot), `${items[index]} stands on ${type}`).toBe(true)
      })
    })

    it(`${type}: a plan's empty slots keep what the piece comes with, and a plan's stack takes its slot`, () => {
      const empty = containerOf(type, container, { contents: { [container]: items.map(() => null) } })
      expect((empty.contents ?? []).map((stack) => stack?.type)).toEqual(items)
      const given = containerOf(type, container, { contents: { [container]: [{ type: 'painkillers', qty: 1 }] } })
      expect(given.contents?.[0]?.type).toBe('painkillers')
      expect((given.contents ?? []).slice(1).map((stack) => stack?.type)).toEqual(items.slice(1))
    })
  }

  it('the shower shelf is within reach of a person standing in the shower', () => {
    const slot = containerOf('shower', 'shelf').slots[0]!
    expect(slot.pos[1]).toBeGreaterThan(0.7)
    expect(slot.pos[1]).toBeLessThan(1.4)
  })
})
