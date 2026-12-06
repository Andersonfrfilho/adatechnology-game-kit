/**
 * Every finger on the thing held, measured on the real body in the real room (owner's review of 2026-12-06, 10.2 and 10.8): on a bottle and a can only the index, middle and ring
 * fingers touched, and the fingers went through the cheese. Each of the five fingers (the thumb too) lies on the drawn surface, within a few millimetres, and none goes into it,
 * on a family of each grip (drinks held round, a stem, a handle, food in a block), in both hands and both views (the first-person arms close their fingers the same way since
 * round 2 of the review: before, they kept the grip's closure and went through the cheese). On a block the fingers lie on its broad face and curl round its edge (10.8): the
 * last bone of each finger bent at least `CURL` from the first.
 */
import { describe, expect, it } from 'vitest'

import { fingerOnThing, fingersOf, firstPersonHandOf, handGroupOf, holding, settle } from './support/hand-measure'

/** A finger touches within this of the surface (m), and goes into it no more than this (m). */
const TOUCH = 0.004
const DEPTH = 0.002
/** The bend of a finger curled round a block's edge (radians, between its first and its last bone). */
const CURL = 0.8
const FAMILIES = {
  'bebida segura em volta': ['water_bottle', 'soda_can', 'glass_bottle', 'beer_can', 'cup'],
  'haste': ['wine_glass'],
  'cabo de ferramenta': ['hammer', 'knife', 'screwdriver'],
  'comida em bloco': ['cheese'],
} as const

describe('os cinco dedos encostam no que a mão segura, sem entrar nele', () => {
  for (const mode of ['third', 'first'] as const) {
    for (const [family, ids] of Object.entries(FAMILIES)) {
      for (const id of ids) {
        for (const side of ['R', 'L'] as const) {
          it(`${mode}, ${family}: ${id}, mão ${side}`, async () => {
            const held = holding(id, side, mode, [], mode === 'first')
            for (let i = 0; i < 3; i++) held.room.update(1 / 60)
            const hand = mode === 'first' ? firstPersonHandOf(held.arms!, side) : handGroupOf(held.avatar, side)
            const measured = Object.entries(fingersOf(hand)).map(([finger, bones]) => ({
              finger,
              ...fingerOnThing(bones, held.root),
              bend: bones[0]!.b.clone().sub(bones[0]!.a).normalize().angleTo(bones.at(-1)!.b.clone().sub(bones.at(-1)!.a).normalize()),
            }))
            held.room.dispose()
            await settle()
            for (const { finger, gap, depth, bend } of measured) {
              expect(gap, `${id} ${finger}: folga ${(gap * 1000).toFixed(1)} mm`).toBeLessThan(TOUCH)
              expect(depth, `${id} ${finger}: entra ${(depth * 1000).toFixed(1)} mm`).toBeLessThan(DEPTH)
              if (family === 'comida em bloco' && finger !== 'thumb') expect(bend, `${id} ${finger}: dobra ${bend.toFixed(2)} rad na borda`).toBeGreaterThan(CURL)
            }
          })
        }
      }
    }
  }
})
