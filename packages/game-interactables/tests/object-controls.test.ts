import type { ControlledHand, ItemControlsHost } from '@adatechnology/game-contracts'
import { describe, expect, it } from 'vitest'

import { createObjectControls, fitsInVolume } from '../src'
import type { ObjectSpec } from '../src'

/** A host that moves the parts itself: it records what it was asked and answers from what it holds. */
function fakeHost(hand: ControlledHand | null = null) {
  const parts = new Map<string, number>()
  const said: string[] = []
  const placed: Array<readonly number[]> = []
  let held = hand
  const host: ItemControlsHost = {
    hand: () => held,
    placeHand: (point) => {
      placed.push(point)
      held = null
      return true
    },
    pourHand: (litres) => {
      const have = held?.liquid?.litres ?? 0
      const poured = Math.min(have, litres)
      if (held?.liquid) held = { ...held, liquid: { ...held.liquid, litres: have - poured } }
      return poured
    },
    setPart: (part, open) => {
      parts.set(part, open ? 1 : 0)
      return true
    },
    partOpening: (part) => parts.get(part) ?? 0,
    emptyInside: () => 2,
    say: (text) => void said.push(text),
  }
  return { host, parts, said, placed }
}

const TV: ObjectSpec = {
  type: 'tv',
  parts: [{ id: 'power', pivot: [0.4, 0.1, 0], motion: { kind: 'rocker', angle: 0.2 } }],
  devices: [{ id: 'tv', kind: 'screen', watts: 90, socket: 'auto', plug: [0.2, 0.2, -0.05], part: 'power', channels: 6 }],
}

const SINK: ObjectSpec = {
  type: 'sink',
  parts: [{ id: 'handle', pivot: [0, 1, 0], motion: { kind: 'knob', angle: 1.5 } }],
  fixtures: [{ id: 'tap', kind: 'tap', outlet: [0, 1, 0.1], flow: 6, part: 'handle', tank: 'auto' }],
}

const WASHER: ObjectSpec = {
  type: 'washing_machine',
  parts: [{ id: 'door', pivot: [-0.2, 0.4, 0.3], motion: { kind: 'hinge', angle: -1.7 }, label: 'prompt.door' }],
  containers: [{ id: 'drum', access: 'door', volume: { center: [0, 0.4, 0], half: [0.2, 0.2, 0.25] }, slots: [] }],
  fixtures: [{ id: 'inlet', kind: 'hose', outlet: [0, 0.2, -0.3], flow: 12 }],
  devices: [{ id: 'washer', kind: 'appliance', watts: 500, socket: 'auto', plug: [0.1, 0.1, -0.3], fixture: 'inlet' }],
  uses: [
    { id: 'wash', do: 'program', device: 'washer', seconds: 90, label: 'program.wash', access: 'door' },
    { id: 'load', do: 'put_in', container: 'drum', label: 'use.put_in' },
  ],
}

const TOILET: ObjectSpec = {
  type: 'toilet',
  parts: [{ id: 'button', pivot: [0, 0.8, -0.2], motion: { kind: 'rocker', angle: 0.1 } }],
  basins: [{ id: 'bowl', from: [0, 0.2, 0.1], to: [0.3, 0.4, 0.4], shape: 'round', soils: true }],
  fixtures: [{ id: 'flush', kind: 'flush', outlet: [0, 0.35, 0.2], volume: 6, part: 'button', tank: 'auto', cleans: 'bowl' }],
  uses: [
    { id: 'pee', do: 'relieve', basin: 'bowl', kind: 'urine', label: 'use.relieve.urine' },
    { id: 'poo', do: 'relieve', basin: 'bowl', kind: 'feces', label: 'use.relieve.feces' },
  ],
}

const KENNEL: ObjectSpec = {
  type: 'dog_house',
  bowls: [
    { id: 'food', holds: 'food', accepts: ['dog_food'], capacity: 0.3, center: [0.3, 0, 0.5], radius: 0.08, depth: 0.05 },
    { id: 'water', holds: 'water', capacity: 0.8, center: [-0.3, 0, 0.5], radius: 0.08, depth: 0.05 },
  ],
  uses: [
    { id: 'feed', do: 'fill', bowl: 'food', label: 'use.fill' },
    { id: 'water', do: 'fill', bowl: 'water', label: 'use.fill' },
  ],
}

const SHIRT: ControlledHand = { itemId: 'item_tshirt', name: 'Camiseta', kg: 0.2, size: [0.3, 0.05, 0.25] }
const CRATE: ControlledHand = { itemId: 'crate', name: 'Caixote', kg: 6, size: [0.6, 0.4, 0.4] }

describe('object controls', () => {
  it('turns a screen on through its own rocker, then changes its channel, from the mains', () => {
    const controls = createObjectControls({ spec: TV, locale: 'pt-BR' })
    const { host, parts } = fakeHost()
    expect(controls.list(host).map((c) => c.id)).toEqual(['object:device.tv', 'object:channel.tv'])
    expect(controls.list(host).find((c) => c.id === 'object:channel.tv')?.available).toBe(false)
    expect(controls.run('object:device.tv', host).ok).toBe(true)
    expect(parts.get('power')).toBe(1)
    expect(controls.state().screens).toEqual([{ device: 'tv', channel: 0 }])
    controls.run('object:channel.tv', host)
    expect(controls.state().screens[0]?.channel).toBe(1)
  })

  it('opens a tap by turning its handle, and the water comes from the mains', () => {
    const controls = createObjectControls({ spec: SINK, locale: 'pt-BR' })
    const { host, parts } = fakeHost()
    const tap = controls.list(host)[0]
    expect(tap?.label).toMatch(/^Ligar/)
    expect(controls.run(tap?.id ?? '', host).ok).toBe(true)
    expect(parts.get('handle')).toBe(1)
    expect(controls.list(host)[0]?.label).toMatch(/^Desligar/)
  })

  it('runs a program only with the door shut and stops it after its seconds', () => {
    const controls = createObjectControls({ spec: WASHER, locale: 'pt-BR' })
    const { host, parts, said } = fakeHost()
    // the bare device switch is the program's, not a control of its own
    expect(controls.list(host).map((c) => c.id)).toEqual(['use.wash', 'use.load'])
    parts.set('door', 1)
    expect(controls.list(host).find((c) => c.id === 'use.wash')?.available).toBe(false)
    parts.set('door', 0)
    expect(controls.run('use.wash', host).ok).toBe(true)
    expect(controls.state().program?.use).toBe('wash')
    expect(controls.list(host)[0]?.id).toBe('use.stop')
    for (let t = 0; t < 91; t++) controls.update(1, host)
    expect(controls.state().program).toBeNull()
    expect(said).toHaveLength(1)
  })

  it('takes what the hand holds only through an open door and only when it fits the inside', () => {
    const controls = createObjectControls({ spec: WASHER })
    const shirt = fakeHost(SHIRT)
    expect(controls.list(shirt.host).find((c) => c.id === 'use.load')?.available).toBe(false)
    shirt.parts.set('door', 1)
    expect(controls.run('use.load', shirt.host).ok).toBe(true)
    expect(shirt.placed).toEqual([[0, 0.4, 0]])
    const crate = fakeHost(CRATE)
    crate.parts.set('door', 1)
    expect(controls.run('use.load', crate.host).ok).toBe(false)
    expect(crate.placed).toHaveLength(0)
  })

  it('soils the bowl and a flush washes it clean', () => {
    const controls = createObjectControls({ spec: TOILET, locale: 'pt-BR' })
    const { host, parts, said } = fakeHost()
    controls.run('use.poo', host)
    controls.run('use.pee', host)
    expect(controls.state().soil).toEqual({ bowl: 'feces' })
    const flush = controls.list(host).find((c) => c.id === 'object:fixture.flush')
    expect(controls.run(flush?.id ?? '', host).ok).toBe(true)
    expect(parts.get('button')).toBe(1)
    expect(controls.state().soil).toEqual({ bowl: 'clean' })
    expect(said.at(-1)).toMatch(/limpo/)
    for (let t = 0; t < 5; t++) controls.update(1, host)
    expect(parts.get('button')).toBe(0)
  })

  it('fills a food bowl with what it accepts and a water bowl from the water poured', () => {
    const controls = createObjectControls({ spec: KENNEL })
    const empty = fakeHost()
    expect(controls.list(empty.host).every((c) => !c.available)).toBe(true)
    const food = fakeHost({ itemId: 'item_dog_food', name: 'Dog food', kg: 1, size: [0.2, 0.3, 0.08] })
    expect(controls.run('use.feed', food.host).ok).toBe(true)
    expect(controls.run('use.water', food.host).ok).toBe(false)
    const capped = fakeHost({ itemId: 'item_water_bottle', name: 'Water', kg: 1.5, size: [0.09, 0.3, 0.09], liquid: { kind: 'water', litres: 1.5, closed: true } })
    expect(controls.list(capped.host).find((c) => c.id === 'use.water')).toMatchObject({ available: false, reason: 'Open it first' })
    const bottle = fakeHost({ itemId: 'item_water_bottle', name: 'Water', kg: 1.5, size: [0.09, 0.3, 0.09], liquid: { kind: 'water', litres: 1.5 } })
    expect(controls.run('use.water', bottle.host).ok).toBe(true)
    expect(controls.state().bowls).toEqual({ food: 0.3, water: 0.8 })
    expect(bottle.host.hand()?.liquid?.litres).toBeCloseTo(0.7)
    expect(controls.list(bottle.host).find((c) => c.id === 'use.water')?.available).toBe(false)
  })
})

describe('fitsInVolume', () => {
  it('turns the thing to its best fit, longest side against longest side', () => {
    expect(fitsInVolume([0.1, 0.5, 0.2], [0.3, 0.06, 0.12])).toBe(true)
    expect(fitsInVolume([1, 0.68, 0.22], [0.225, 0.16, 0.1])).toBe(false)
  })
})

describe('every control says what the body does (CLAUDE.md §18)', () => {
  it('the TV is pressed at its button, the tap turned at its handle: the gesture and the point come with the control', () => {
    const tv = createObjectControls({ spec: TV, locale: 'pt' })
    const { host } = fakeHost()
    const power = tv.list(host).find((c) => c.id.endsWith('device.tv'))
    expect(power?.gesture).toBe('press')
    expect(power?.at).toBeDefined()
    const sink = createObjectControls({ spec: SINK, locale: 'pt' })
    const tap = sink.list(host).find((c) => c.id.includes('tap'))
    expect(tap?.gesture).toBe('turn')
  })

  it('a program is pressed on the panel and what the hand holds is put inside the drum', () => {
    const washer = createObjectControls({ spec: WASHER, locale: 'pt' })
    const { host } = fakeHost({ itemId: 'shirt', name: 'camisa', kg: 0.2, size: [0.3, 0.05, 0.3] })
    const list = washer.list(host)
    expect(list.find((c) => c.id === 'use.wash')).toMatchObject({ gesture: 'press' })
    expect(list.find((c) => c.id === 'use.load')).toMatchObject({ gesture: 'put_in', at: [0, 0.4, 0] })
  })

  it("a program's button is found from the spec, whatever id its interaction has: the hand presses it, never a program without the hand going", () => {
    // the machine names its own panel button (`panel_start`), not the `device.<id>` the world would give a device without one
    const named: ObjectSpec = { ...WASHER, interactions: [{ id: 'panel_start', pos: [0.15, 0.82, 0.28], action: { do: 'toggle_device', device: 'washer' }, label: 'prompt.start' }] }
    const washer = createObjectControls({ spec: named, locale: 'pt' })
    expect(washer.list(fakeHost().host).find((c) => c.id === 'use.wash')).toMatchObject({ gesture: 'press', at: [0.15, 0.82, 0.28] })
    // a device with only its button part: the hand goes to the part
    const byPart: ObjectSpec = { ...WASHER, parts: [...(WASHER.parts ?? []), { id: 'start', pivot: [0.2, 0.8, 0.3], motion: { kind: 'knob' } }], devices: [{ ...WASHER.devices![0]!, part: 'start' }] }
    expect(createObjectControls({ spec: byPart, locale: 'pt' }).list(fakeHost().host).find((c) => c.id === 'use.wash')).toMatchObject({ gesture: 'press', at: [0.2, 0.8, 0.3] })
  })

  it('no world interaction a host runs from the menu is left without a gesture', () => {
    for (const spec of [TV, SINK, WASHER]) {
      const controls = createObjectControls({ spec, locale: 'pt' })
      for (const control of controls.list(fakeHost().host)) if (!control.id.startsWith('use.')) expect(control.gesture, control.id).toBeDefined()
    }
  })
})

describe('every burner takes the pot in the hand (docs/checklist-ajustes.md §0 grupo C)', () => {
  const STOVE: ObjectSpec = {
    type: 'stove',
    parts: [{ id: 'knob_0', pivot: [-0.1, 0.85, 0.3], motion: { kind: 'knob', angle: 1.5 } }],
    burners: [
      { id: 'b0', pos: [-0.12, 0.9, 0.05], part: 'knob_0', fuel: 'auto', rate: 0.0002 },
      { id: 'b1', pos: [0.12, 0.9, 0.05], fuel: 'auto', rate: 0.0002 },
    ],
  }
  const POT: ControlledHand = { itemId: 'pot', name: 'pot', kg: 1, size: [0.25, 0.15, 0.25], tools: ['cookware'] }
  const BOOK: ControlledHand = { itemId: 'book', name: 'book', kg: 0.5, size: [0.15, 0.03, 0.22] }

  it('offers "put on the burner" for each burner, with the gesture to it, and sets the pot on it', () => {
    const controls = createObjectControls({ spec: STOVE, locale: 'en' })
    const { host, placed } = fakeHost(POT)
    const onBurners = controls.list(host).filter((c) => c.id.includes('put_on_'))
    expect(onBurners.map((c) => [c.id, c.available, c.at])).toEqual([
      ['use.put_on_b0', true, [-0.12, 0.9, 0.05]],
      ['use.put_on_b1', true, [0.12, 0.9, 0.05]],
    ])
    expect(controls.run('use.put_on_b1', host).ok).toBe(true)
    expect(placed).toEqual([[0.12, 0.92, 0.05]])
  })

  it('refuses what does not go on a fire, and says so', () => {
    const controls = createObjectControls({ spec: STOVE, locale: 'en' })
    const { host } = fakeHost(BOOK)
    const entry = controls.list(host).find((c) => c.id === 'use.put_on_b0')
    expect(entry?.available).toBe(false)
    expect(entry?.reason).toBe('book does not go on a burner')
  })
})
