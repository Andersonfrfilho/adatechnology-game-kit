// Every knob of the catalogue a hand turns (a shower's valve, a tap's lever, a stove's burner, a gas bottle's valve) says how it turns as it is worked: the axis it turns
// about and the way it goes now, opening one way and closing the other, so the hand round it turns with it (`ItemControl.turn`, game-player `gestureHandPose`).
import { createObjectControls } from '@adatechnology/game-interactables'
import { describe, expect, it } from 'vitest'

import { build, pack } from './helpers'

type Controls = ReturnType<typeof createObjectControls>
type Host = Parameters<Controls['list']>[0]

const host = {
  hand: () => null,
  placeHand: () => false,
  pourHand: () => 0,
  setPart: () => true,
  partOpening: () => 0,
  emptyInside: () => 0,
  say: () => undefined,
} as unknown as Host

/** The interactions of a kind that turn a knob part (a toggle of a fixture, a burner or a fuel valve whose part is a knob). */
const knobInteractions = (type: string): string[] => {
  const spec = build(type).spec
  const knobs = new Set((spec.parts ?? []).filter((part) => part.motion.kind === 'knob').map((part) => part.id))
  return (spec.interactions ?? [])
    .filter((i) => {
      const a = i.action
      if (a.do === 'toggle_fixture') return knobs.has(spec.fixtures?.find((f) => f.id === a.fixture)?.part ?? '')
      if (a.do === 'toggle_burner') return knobs.has(spec.burners?.find((b) => b.id === a.burner)?.part ?? '')
      if (a.do === 'toggle_fuel') return knobs.has(spec.fuels?.find((f) => f.id === a.fuel)?.valve ?? '')
      return false
    })
    .map((i) => i.id)
}
const knobbed = pack('br').types.map((type) => type.id).filter((id) => knobInteractions(id).length > 0)

describe('a knob says the way it turns, and the hand turns with it', () => {
  it('the catalogue has knobs a hand turns', () => {
    expect(knobbed).toEqual(expect.arrayContaining(['shower']))
  })

  it.each(knobbed)('%s: each knob control turns about its axis, closing the other way from opening', (type) => {
    const spec = build(type).spec
    const controls = createObjectControls({ spec, locale: 'en', strings: pack('br', 'en').strings })
    const ids = knobInteractions(type)
    const turned = controls.list(host).filter((control) => ids.some((id) => control.id.endsWith(`:${id}`)))
    expect(turned.length).toBe(ids.length)
    for (const control of turned) {
      const opening = control.turn
      expect(opening, `${control.id} opening`).toBeDefined()
      const [x, y, z] = opening!.axis
      expect(Math.hypot(x, y, z)).toBeCloseTo(1, 6)
      controls.run(control.id, host)
      for (let k = 0; k < 40; k++) controls.update(0.05, host)
      const closing = controls.list(host).find((c) => c.id === control.id)?.turn
      expect(closing, `${control.id} closing`).toBeDefined()
      expect(Math.sign(closing!.angle)).toBe(-Math.sign(opening!.angle))
      expect(Math.abs(closing!.angle)).toBeCloseTo(Math.abs(opening!.angle), 6)
      expect(closing!.axis).toEqual(opening!.axis)
      // back as it was, for the next control
      controls.run(control.id, host)
      for (let k = 0; k < 40; k++) controls.update(0.05, host)
    }
  })
})
