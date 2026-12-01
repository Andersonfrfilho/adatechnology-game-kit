// What a shower and a washbasin always come with (spec of the hygiene actions): the soap and the shampoo on the shower's shelf, and the soap, the toothbrush and the
// toothpaste on the washbasin's counter. Built by the piece itself as an open container with explicit contents, so every room that builds the piece shows the same
// items; each one fits its slot and stands on something the piece draws (nothing in the air, CLAUDE.md §12).
import { describe, expect, it } from 'vitest'
import { fitsSlot, laidSize } from '@adatechnology/game-interactables'
import type { ContainerSpec, SlotSpec } from '@adatechnology/game-interactables'

import { boxes, build, localPrims, pack } from './helpers'

const CASES: ReadonlyArray<{ type: string; container: string; items: readonly string[] }> = [
  { type: 'shower', container: 'shelf', items: ['soap', 'shampoo'] },
  { type: 'sink_bathroom', container: 'counter', items: ['soap', 'toothbrush', 'toothpaste', 'cup'] },
]

const containerOf = (type: string, id: string, item = {}): ContainerSpec => {
  const found = build(type, item).spec.containers?.find((c) => c.id === id)
  expect(found, `${type}.${id}`).toBeDefined()
  return found as ContainerSpec
}

/** Whether a drawn surface of the piece is right under the slot: a box (base at its y) whose top is the slot's height and covers its point. */
const standsOn = (type: string, slot: SlotSpec): boolean => {
  const b = build(type)
  const [x, y, z] = slot.pos
  const onBox = boxes(localPrims(b)).some((p) => {
    const top = p.y + p.h
    return Math.abs(top - y) < 0.002 && Math.abs(p.x - x) <= p.w / 2 && Math.abs(p.z - z) <= p.d / 2
  })
  return onBox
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

  it('each item on its own patch of the piece, inside its edges: none overlaps another', () => {
    for (const { type, container, items } of CASES) {
      const c = containerOf(type, container)
      const { w, d } = build(type).dims
      const boxes = c.slots.map((slot, index) => {
        const [sx, , sz] = laidSize(pack().items[items[index]!]!.size, slot.lay)
        return { x0: slot.pos[0] - sx / 2, x1: slot.pos[0] + sx / 2, z0: slot.pos[2] - sz / 2, z1: slot.pos[2] + sz / 2 }
      })
      for (const box of boxes) {
        expect(box.x0, type).toBeGreaterThanOrEqual(-w / 2)
        expect(box.x1, type).toBeLessThanOrEqual(w / 2)
        expect(box.z0, type).toBeGreaterThanOrEqual(-d / 2)
        expect(box.z1, type).toBeLessThanOrEqual(d / 2)
      }
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i]!
          const b = boxes[j]!
          const overlap = a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1
          expect(overlap, `${type}: ${items[i]} and ${items[j]}`).toBe(false)
        }
      }
    }
  })
})
