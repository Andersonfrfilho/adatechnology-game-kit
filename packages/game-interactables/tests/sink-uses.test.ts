import type { ItemControlsHost, ReachedItem } from '@adatechnology/game-contracts'
import { describe, expect, it } from 'vitest'

import { DRINK_LITRES, FILL_SHARE, createObjectControls, fixtureFlowLps } from '../src'
import type { ObjectSpec } from '../src'

type Box = readonly [number, number, number]

/** A loose thing of the fake room: where it lies, how dirty it is, what it holds. */
interface Thing {
  readonly objectId: string
  readonly itemId: string
  at: Box
  dirt: number
  litres: number
  readonly capacity: number
  remaining: number
}

const RINSE_LITRES = 1

/** A room with loose things and a hand: it answers the uses from what it holds and records the hand uses the body plays. */
function fakeRoom(things: Thing[]) {
  const parts = new Map<string, number>()
  const said: string[] = []
  const clips: string[] = []
  const foam = new Map<string, number>()
  let held: string | null = null
  let drunk = 0
  const reached = (thing: Thing, where: ReachedItem['where']): ReachedItem => ({
    objectId: thing.objectId,
    itemId: thing.itemId,
    name: thing.itemId,
    where,
    at: thing.at,
    dirt: thing.dirt,
    remaining: thing.remaining,
    liquid: { kind: 'water', litres: thing.litres, capacity: thing.capacity },
  })
  const find = (id: string): Thing => things.find((thing) => thing.objectId === id) as Thing
  const inside = (p: Box, from: Box, to: Box): boolean => p.every((v, i) => v >= (from[i] ?? 0) && v <= (to[i] ?? 0))
  const host: ItemControlsHost = {
    hand: () => null,
    placeHand: () => false,
    pourHand: () => 0,
    setPart: (part, open) => {
      parts.set(part, open ? 1 : 0)
      return true
    },
    partOpening: (part) => parts.get(part) ?? 0,
    emptyInside: () => 0,
    say: (text) => void said.push(text),
    itemAt: (ids) => {
      const thing = things.find((t) => ids.includes(t.itemId) && t.objectId === held) ?? things.find((t) => ids.includes(t.itemId))
      return thing ? reached(thing, thing.objectId === held ? 'hand' : 'reach') : null
    },
    itemsInside: (ids, from, to) => things.filter((t) => ids.includes(t.itemId) && inside(t.at, from, to)).map((t) => reached(t, 'inside')),
    takeDose: (objectId) => {
      const thing = find(objectId)
      const taken = Math.min(thing.remaining, 0.1)
      thing.remaining -= taken
      return { taken, short: taken < 0.1, empty: thing.remaining <= 0 }
    },
    playUse: (clip) => {
      clips.push(clip)
      return true
    },
    holdItem: (objectId) => {
      held = objectId
      return true
    },
    placeItem: (objectId, point) => {
      find(objectId).at = point
      if (held === objectId) held = null
      return true
    },
    setDirt: (objectId, dirt) => {
      find(objectId).dirt = dirt
    },
    fillItem: (objectId, _liquid, litres) => {
      const thing = find(objectId)
      const took = Math.min(litres, thing.capacity - thing.litres)
      thing.litres += took
      return took
    },
    drinkItem: (objectId, litres) => {
      const thing = find(objectId)
      const sip = Math.min(litres, thing.litres)
      thing.litres -= sip
      drunk += sip
      return sip
    },
    lather: (target, amount) => {
      foam.set(target, Math.min(1, (foam.get(target) ?? 0) + amount))
      return foam.get(target) ?? 0
    },
    rinse: (target, flowLps, dt) => {
      foam.set(target, Math.max(0, (foam.get(target) ?? 0) - (flowLps * dt) / RINSE_LITRES))
      return foam.get(target) ?? 0
    },
  }
  return { host, parts, said, clips, foam, drunk: () => drunk, held: () => held }
}

const thing = (objectId: string, itemId: string, at: Box, extra: Partial<Thing> = {}): Thing => ({ objectId, itemId, at, dirt: 0, litres: 0, capacity: 0.3, remaining: 1, ...extra })

const RACK: Box = [0.4, 0.92, 0]
const WASH_DISHES: NonNullable<ObjectSpec['uses']>[number] = {
  id: 'wash_dishes',
  do: 'wash',
  fixture: 'tap',
  surface: 'dishes',
  clip: 'wash_dishes',
  label: 'use.wash_dishes',
  needs: ['detergent', 'sponge'],
  dose: { need: 0 },
  dishes: { ids: ['plate', 'cup', 'pot'], basin: 'basin', rack: [[RACK[0], RACK[1], RACK[2]]] },
}
const DRINK: NonNullable<ObjectSpec['uses']>[number] = { id: 'drink', do: 'drink', fixture: 'tap', needs: [['cup', 'wine_glass']], clip: 'drink', label: 'use.drink_water' }
const KITCHEN_SINK: ObjectSpec = {
  type: 'sink_kitchen',
  parts: [{ id: 'tap_handle', pivot: [0, 1, -0.2], motion: { kind: 'knob', angle: 0.9 } }],
  fixtures: [{ id: 'tap', kind: 'tap', outlet: [0, 1.08, -0.1], flow: 7, part: 'tap_handle', tank: 'auto' }],
  basins: [{ id: 'basin', from: [-0.3, 0.7, -0.2], to: [0.2, 0.9, 0.2] }],
  uses: [WASH_DISHES, DRINK],
}
const BATHROOM_SINK: ObjectSpec = { ...KITCHEN_SINK, type: 'sink_bathroom', uses: [DRINK] }

const run = (controls: ReturnType<typeof createObjectControls>, host: ItemControlsHost, seconds: number): void => {
  for (let t = 0; t < seconds; t += 0.1) controls.update(0.1, host)
}

describe('sink uses: wash the dishes and drink water', () => {
  it('offers washing only with dirty dishes in the basin and detergent and a sponge at hand', () => {
    const controls = createObjectControls({ spec: KITCHEN_SINK, locale: 'pt-BR' })
    const wash = (host: ItemControlsHost) => controls.list(host).find((c) => c.id === 'use.wash_dishes')
    const empty = fakeRoom([])
    expect(wash(empty.host)?.available).toBe(false)
    expect(wash(empty.host)?.reason).toBe('Precisa de detergent')
    const clean = fakeRoom([thing('d', 'detergent', [0.5, 0.92, 0]), thing('s', 'sponge', [0.5, 0.92, 0.1]), thing('p', 'plate', [0, 0.75, 0])])
    expect(wash(clean.host)?.reason).toBe('Não há louça suja na pia')
    const spent = fakeRoom([thing('d', 'detergent', [0.5, 0.92, 0], { remaining: 0 }), thing('s', 'sponge', [0.5, 0.92, 0.1]), thing('p', 'plate', [0, 0.75, 0], { dirt: 0.8 })])
    expect(wash(spent.host)?.reason).toBe('detergent acabou')
    const dirty = fakeRoom([thing('d', 'detergent', [0.5, 0.92, 0]), thing('s', 'sponge', [0.5, 0.92, 0.1]), thing('p', 'plate', [0, 0.75, 0], { dirt: 0.8 })])
    expect(wash(dirty.host)?.available).toBe(true)
    expect(wash(dirty.host)?.label).toBe('Lavar a louça')
  })

  it('washes each dirty dish clean: water opened, detergent dosed, foam scrubbed and rinsed off, dish on the rack, water closed', () => {
    const plate = thing('p', 'plate', [0, 0.75, 0], { dirt: 0.8 })
    const pot = thing('k', 'pot', [-0.1, 0.78, 0.05], { dirt: 1 })
    const detergent = thing('d', 'detergent', [0.5, 0.92, 0])
    const room = fakeRoom([detergent, thing('s', 'sponge', [0.5, 0.92, 0.1]), plate, pot])
    const controls = createObjectControls({ spec: KITCHEN_SINK, locale: 'pt-BR' })
    expect(controls.run('use.wash_dishes', room.host).ok).toBe(true)
    expect(controls.state().routine).toBe('wash_dishes')
    run(controls, room.host, 2)
    expect(room.parts.get('tap_handle')).toBe(1)
    expect(detergent.remaining).toBeLessThan(1)
    expect(room.foam.get('p') ?? 0).toBeGreaterThan(0)
    expect(plate.dirt).toBeLessThan(0.8)
    run(controls, room.host, 40)
    expect(controls.state().routine).toBeNull()
    expect([plate.dirt, pot.dirt]).toEqual([0, 0])
    expect([room.foam.get('p'), room.foam.get('k')]).toEqual([0, 0])
    expect(plate.at).toEqual(RACK)
    expect(room.parts.get('tap_handle')).toBe(0)
    expect(room.clips.filter((c) => c === 'wash_dishes')).toHaveLength(2)
    expect(room.said.at(-1)).toBe('Louça lavada: 2 no escorredor')
  })

  it('rinses as fast as the tap runs: about a litre of water per foamed dish', () => {
    const room = fakeRoom([thing('d', 'detergent', [0.5, 0.92, 0]), thing('s', 'sponge', [0.5, 0.92, 0.1]), thing('p', 'plate', [0, 0.75, 0], { dirt: 0.5 })])
    const controls = createObjectControls({ spec: KITCHEN_SINK })
    controls.run('use.wash_dishes', room.host)
    let seconds = 0
    while (controls.state().routine && seconds < 60) {
      controls.update(0.1, room.host)
      seconds += 0.1
    }
    const flow = fixtureFlowLps(KITCHEN_SINK.fixtures?.[0])
    expect(seconds).toBeGreaterThan(RINSE_LITRES / flow)
    expect(seconds).toBeLessThan(RINSE_LITRES / flow + 6)
  })

  it('offers water only with a cup at hand, at every sink', () => {
    for (const spec of [KITCHEN_SINK, BATHROOM_SINK]) {
      const controls = createObjectControls({ spec, locale: 'pt-BR' })
      const drink = (host: ItemControlsHost) => controls.list(host).find((c) => c.id === 'use.drink')
      expect(drink(fakeRoom([]).host)?.available).toBe(false)
      expect(drink(fakeRoom([]).host)?.reason).toBe('Precisa de cup')
      expect(drink(fakeRoom([thing('c', 'wine_glass', [0.4, 0.92, 0])]).host)?.available).toBe(true)
    }
  })

  it('takes the cup, fills it under the running tap, closes the tap, drinks it and puts it back', () => {
    const cup = thing('c', 'cup', [0.4, 0.92, 0], { capacity: 0.3 })
    const room = fakeRoom([cup])
    const controls = createObjectControls({ spec: BATHROOM_SINK, locale: 'pt-BR' })
    expect(controls.run('use.drink', room.host).ok).toBe(true)
    controls.update(0.1, room.host)
    expect(room.held()).toBe('c')
    const full = Math.min(DRINK_LITRES, 0.3 * FILL_SHARE)
    let filled = 0
    let tapOpenWhileFull = false
    for (let t = 0; t < 30 && controls.state().routine; t += 0.1) {
      controls.update(0.1, room.host)
      filled = Math.max(filled, cup.litres)
      if (cup.litres >= full - 1e-6 && room.parts.get('tap_handle') === 1) tapOpenWhileFull = true
    }
    expect(filled).toBeCloseTo(full, 3)
    expect(tapOpenWhileFull).toBe(true)
    expect(room.parts.get('tap_handle')).toBe(0)
    expect(room.drunk()).toBeCloseTo(filled, 3)
    expect(cup.litres).toBeCloseTo(0, 3)
    expect(cup.at).toEqual([0.4, 0.92, 0])
    expect(room.held()).toBeNull()
    expect(room.clips).toEqual(['fill_cup', 'drink'])
    expect(room.said.at(-1)).toMatch(/^Você bebeu 0\.2/)
  })

  it('says there is no water when the tap runs dry, and stops', () => {
    const cup = thing('c', 'cup', [0.4, 0.92, 0])
    const room = fakeRoom([cup])
    const controls = createObjectControls({ spec: BATHROOM_SINK, locale: 'pt-BR', mains: { water: false } })
    controls.run('use.drink', room.host)
    run(controls, room.host, 5)
    expect(controls.state().routine).toBeNull()
    expect(room.said.at(-1)).toBe('Sem água')
    expect(cup.litres).toBe(0)
  })
})

describe('sink uses: washing under water the player runs (a shower)', () => {
  const SHOWER: ObjectSpec = {
    type: 'shower',
    parts: [{ id: 'valve', pivot: [0, 1.1, -0.4], motion: { kind: 'knob', angle: 1.5 } }],
    fixtures: [{ id: 'head', kind: 'shower', outlet: [0, 2, -0.3], flow: 8, part: 'valve', tank: 'auto' }],
    uses: [{ id: 'wash_hair', do: 'wash', fixture: 'head', surface: 'hair', clip: 'shampoo_hair', label: 'use.wash_dishes', opensFixture: false, requiresFlowing: true }],
  }

  it('is offered only while the water runs, and leaves it running at the end', () => {
    const controls = createObjectControls({ spec: SHOWER, locale: 'pt-BR' })
    const room = fakeRoom([])
    const wash = () => controls.list(room.host).find((c) => c.id === 'use.wash_hair')
    expect(wash()?.available).toBe(false)
    expect(wash()?.reason).toBe('Abra a água primeiro')
    const valve = controls.list(room.host).find((c) => c.id.includes('head'))
    expect(controls.run(valve?.id ?? '', room.host).ok).toBe(true)
    controls.update(0.1, room.host)
    expect(wash()?.available).toBe(true)
    expect(controls.run('use.wash_hair', room.host).ok).toBe(true)
    run(controls, room.host, 20)
    expect(controls.state().routine).toBeNull()
    expect(room.foam.get('hair')).toBe(0)
    expect(room.clips).toEqual(['shampoo_hair'])
    expect(room.parts.get('valve')).toBe(1)
    expect(room.said.at(-1)).toBe('Lavado e enxaguado')
  })
})
