/**
 * Every finger on the thing held, measured on the real body in the real room (owner's review of 2026-12-06, 10.2 and 10.8): on a bottle and a can only the index, middle and ring
 * fingers touched, and the fingers went through the cheese. Each of the five fingers (the thumb too) lies on the drawn surface, within a few millimetres, and none goes into it,
 * on a family of each grip (drinks held round, a stem, a handle, food in a block), in both hands, on the body's hand (third person; the first-person arms keep the grip's closure).
 */
import { describe, expect, it } from 'vitest'

import { fingerOnThing, fingersOf, handGroupOf, holding, settle } from './support/hand-measure'

/** A finger touches within this of the surface (m), and goes into it no more than this (m). */
const TOUCH = 0.004
const DEPTH = 0.002
const FAMILIES = {
  'bebida segura em volta': ['water_bottle', 'soda_can', 'glass_bottle', 'beer_can', 'cup'],
  'haste': ['wine_glass'],
  'cabo de ferramenta': ['hammer', 'knife', 'screwdriver'],
  'comida em bloco': ['cheese'],
} as const

describe('os cinco dedos encostam no que a mão segura, sem entrar nele', () => {
  for (const [family, ids] of Object.entries(FAMILIES)) {
    for (const id of ids) {
      for (const side of ['R', 'L'] as const) {
        it(`${family}: ${id}, mão ${side}`, async () => {
          const held = holding(id, side, 'third')
          for (let i = 0; i < 3; i++) held.room.update(1 / 60)
          const hand = handGroupOf(held.avatar, side)
          const measured = Object.entries(fingersOf(hand)).map(([finger, bones]) => ({ finger, ...fingerOnThing(bones, held.root) }))
          held.room.dispose()
          await settle()
          for (const { finger, gap, depth } of measured) {
            expect(gap, `${id} ${finger}: folga ${(gap * 1000).toFixed(1)} mm`).toBeLessThan(TOUCH)
            expect(depth, `${id} ${finger}: entra ${(depth * 1000).toFixed(1)} mm`).toBeLessThan(DEPTH)
          }
        })
      }
    }
  }
})
