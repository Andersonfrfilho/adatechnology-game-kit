// Every burner of the catalogue lights from the controls a room gives the piece standing on its own: the stove, the oven and the camp stove draw gas from the mains (a piece
// alone in a test room is piped like it is plugged in), the fires burn their own wood and charcoal. "Camp stove: does not light" came from the controls having no gas to
// give a burner that takes `auto` fuel, so every burner of that kind said "no gas".
import { createObjectControls } from '@adatechnology/game-interactables'
import type { BurnerSpec, ObjectSpec } from '@adatechnology/game-interactables'
import { describe, expect, it } from 'vitest'

import { build, pack } from './helpers'

type Controls = ReturnType<typeof createObjectControls>
type Host = Parameters<Controls['list']>[0]

const burnerTypes = (): Array<{ type: string; spec: ObjectSpec }> =>
  pack()
    .types.map((t) => ({ type: t.id, spec: build(t.id).spec }))
    .filter(({ spec }) => (spec.burners ?? []).length > 0)

const host = (said: string[]): Host => {
  const parts = new Map<string, number>()
  return {
    hand: () => null,
    placeHand: () => false,
    pourHand: () => 0,
    setPart: (part, open) => (parts.set(part, open ? 1 : 0), true),
    partOpening: (part) => parts.get(part) ?? 0,
    emptyInside: () => 0,
    say: (text) => void said.push(text),
  }
}

/** The interaction of the spec that lights `burner`: the one that strikes it when it needs a flame, else the one that turns it on. */
const lighting = (spec: ObjectSpec, burner: BurnerSpec): string | undefined => {
  const mine = (spec.interactions ?? []).filter((i) => 'burner' in i.action && i.action.burner === burner.id)
  const pick = burner.needsIgnition ? mine.find((i) => i.action.do === 'ignite') : mine.find((i) => i.action.do === 'toggle_burner')
  return pick ? `object:${pick.id}` : undefined
}

describe('every burner lights, from the controls of a piece standing on its own', () => {
  const types = burnerTypes()

  it('there are burners in the catalogue to check, a gas one among them', () => {
    expect(types.length).toBeGreaterThan(3)
    expect(types.flatMap(({ spec }) => spec.burners ?? []).some((burner) => burner.fuel === 'auto')).toBe(true)
  })

  for (const { type, spec } of types) {
    it(`${type}: each burner lights and its flame is drawn`, () => {
      for (const burner of spec.burners ?? []) {
        const controls = createObjectControls({ spec, locale: 'en' })
        const said: string[] = []
        const lent = host(said)
        const id = lighting(spec, burner)
        expect(id, `${type}.${burner.id} has no interaction that lights it`).toBeDefined()
        const listed = controls.list(lent).find((control) => control.id === id)
        expect(listed?.available, `${type}.${burner.id} control`).toBe(true)
        // CLAUDE.md §18: the hand goes to the knob or the fire and does the gesture
        expect(listed?.gesture, `${type}.${burner.id} has no body gesture`).toBeDefined()
        const result = controls.run(id!, lent)
        controls.update(0.5, lent)
        expect(result.ok, `${type}.${burner.id}: ${said.join(' ')}`).toBe(true)
        expect(controls.state().emitters.length, `${type}.${burner.id} shows no flame`).toBeGreaterThan(0)
        controls.dispose()
      }
    })
  }
})
