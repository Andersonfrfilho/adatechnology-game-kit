import type { ItemControlsHost, ReachedItem } from '@adatechnology/game-contracts'
import { describe, expect, it } from 'vitest'

import { DRINK_HANDS_LITRES, DRINK_LITRES, FILL_SHARE, createObjectControls, fixtureFlowLps } from '../src'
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
  /** The liquid in it (water unless said). */
  liquid?: string
}

/** What the fake room's body can do and what the hands hold beyond the things (a weapon). */
interface RoomOptions {
  readonly weapon?: boolean
  /** The body has no hand uses (a host that cannot animate). */
  readonly noBody?: boolean
  /** The body is busy with another use: every hand use is refused. */
  readonly busy?: boolean
}

const RINSE_LITRES = 1

/** A room with loose things and a hand: it answers the uses from what it holds and records the hand uses the body plays. */
function fakeRoom(things: Thing[], holding: string | null = null, options: RoomOptions = {}) {
  const parts = new Map<string, number>()
  const said: string[] = []
  const clips: string[] = []
  const foam = new Map<string, number>()
  let held: string | null = holding
  let drunk = 0
  let fromHands = 0
  const reached = (thing: Thing, where: ReachedItem['where']): ReachedItem => ({
    objectId: thing.objectId,
    itemId: thing.itemId,
    name: thing.itemId,
    where,
    at: thing.at,
    dirt: thing.dirt,
    remaining: thing.remaining,
    liquid: { kind: thing.liquid ?? 'water', litres: thing.litres, capacity: thing.capacity },
  })
  const find = (id: string): Thing => things.find((thing) => thing.objectId === id) as Thing
  const inside = (p: Box, from: Box, to: Box): boolean => p.every((v, i) => v >= (from[i] ?? 0) && v <= (to[i] ?? 0))
  const host: ItemControlsHost = {
    hand: () => {
      const thing = things.find((t) => t.objectId === held)
      return thing ? { itemId: thing.itemId, name: thing.itemId, kg: 0.25, size: [0.08, 0.09, 0.08] } : null
    },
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
    // a vessel is whatever holds liquid (a capacity), whatever its id: the one in the hand first
    vesselAt: () => {
      const vessels = things.filter((t) => t.capacity > 0)
      const inHand = vessels.find((t) => t.objectId === held)
      const any = inHand ?? vessels[0]
      return any ? reached(any, any.objectId === held ? 'hand' : 'reach') : null
    },
    handsFree: () => held === null && !options.weapon,
    drinkFromHands: (_liquid, litres) => {
      fromHands += litres
      return litres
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
  const { playUse, ...rest } = host
  const busyHost: ItemControlsHost = {
    ...rest,
    playUse: (clip) => {
      clips.push(clip)
      return false
    },
  }
  return { host: options.noBody ? rest : options.busy ? busyHost : host, parts, said, clips, foam, drunk: () => drunk, fromHands: () => fromHands, held: () => held, playUse }
}

const thing = (objectId: string, itemId: string, at: Box, extra: Partial<Thing> = {}): Thing => ({ objectId, itemId, at, dirt: 0, litres: 0, capacity: 0, remaining: 1, ...extra })
/** A glass of the fake catalogue: 0.3 l. */
const glass = (objectId: string, itemId: string, at: Box, extra: Partial<Thing> = {}): Thing => thing(objectId, itemId, at, { capacity: 0.3, ...extra })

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
const DRINK: NonNullable<ObjectSpec['uses']>[number] = { id: 'drink', do: 'drink', from: 'vessel', fixture: 'tap', clip: 'drink', label: 'use.drink_water' }
const DRINK_HANDS: NonNullable<ObjectSpec['uses']>[number] = { id: 'drink_hands', do: 'drink', from: 'hands', fixture: 'tap', clip: 'drink_cupped_hands', label: 'use.drink_from_hands' }
const KITCHEN_SINK: ObjectSpec = {
  type: 'sink_kitchen',
  parts: [{ id: 'tap_handle', pivot: [0, 1, -0.2], motion: { kind: 'knob', angle: 0.9 } }],
  fixtures: [{ id: 'tap', kind: 'tap', outlet: [0, 1.08, -0.1], flow: 7, part: 'tap_handle', tank: 'auto' }],
  basins: [{ id: 'basin', from: [-0.3, 0.7, -0.2], to: [0.2, 0.9, 0.2] }],
  uses: [WASH_DISHES, DRINK, DRINK_HANDS],
}
const BATHROOM_SINK: ObjectSpec = { ...KITCHEN_SINK, type: 'sink_bathroom', uses: [DRINK, DRINK_HANDS] }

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

  it('holds each dish under the running tap through the rinse: its rinse use plays from the end of the scrub, again each time it ends, until the dish is clean', () => {
    const RINSE = { clip: 'rinse_dish', seconds: 3 }
    const spec: ObjectSpec = { ...KITCHEN_SINK, uses: [{ ...WASH_DISHES, rinse: RINSE }, DRINK, DRINK_HANDS] }
    const room = fakeRoom([thing('d', 'detergent', [0.5, 0.92, 0]), thing('s', 'sponge', [0.5, 0.92, 0.1]), thing('p', 'plate', [0, 0.75, 0], { dirt: 0.5 })])
    const controls = createObjectControls({ spec })
    controls.run('use.wash_dishes', room.host)
    let rinsing = 0
    while (controls.state().routine && rinsing < 60) {
      const foamed = (room.foam.get('p') ?? 0) > 0 && room.clips.includes('rinse_dish')
      controls.update(0.1, room.host)
      if (foamed) rinsing += 0.1
    }
    const rinses = room.clips.filter((clip) => clip === 'rinse_dish').length
    // scrubbed once, then held under the water for every stretch of the rinse
    expect(room.clips.slice(0, 2)).toEqual(['wash_dishes', 'rinse_dish'])
    expect(rinses).toBeGreaterThanOrEqual(Math.floor(rinsing / RINSE.seconds))
    expect(rinses).toBeGreaterThanOrEqual(1)
    expect(room.foam.get('p')).toBe(0)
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

  it('offers water from the vessel only with it in the hand, and from the hands only with both hands free, at every sink', () => {
    for (const spec of [KITCHEN_SINK, BATHROOM_SINK]) {
      const controls = createObjectControls({ spec, locale: 'pt-BR' })
      const offer = (host: ItemControlsHost, id: string) => controls.list(host).find((c) => c.id === id)
      const nothing = fakeRoom([]).host
      expect(offer(nothing, 'use.drink')?.reason).toBe('Precisa de um copo')
      expect(offer(nothing, 'use.drink_hands')?.available).toBe(true)
      expect(offer(nothing, 'use.drink_hands')?.label).toBe('Beber água com a mão')
      const onCounter = fakeRoom([glass('c', 'wine_glass', [0.4, 0.92, 0])]).host
      expect(offer(onCounter, 'use.drink')?.reason).toBe('Pegue wine_glass antes')
      expect(offer(onCounter, 'use.drink_hands')?.available).toBe(true)
      const inHand = fakeRoom([glass('c', 'cup', [0.4, 0.92, 0])], 'c').host
      expect(offer(inHand, 'use.drink')?.available).toBe(true)
      expect(offer(inHand, 'use.drink')?.label).toBe('Beber água no copo')
      expect(offer(inHand, 'use.drink_hands')?.reason).toBe('Você está com um copo na mão: beba nele')
    }
  })

  it('knows a vessel by what it holds, not by its name: a coffee cup in the hand is drunk from, a plate is not a glass', () => {
    const controls = createObjectControls({ spec: BATHROOM_SINK, locale: 'pt-BR' })
    const offer = (host: ItemControlsHost, id: string) => controls.list(host).find((c) => c.id === id)
    const coffeeCup = fakeRoom([glass('k', 'coffee_cup', [0.4, 0.92, 0])], 'k').host
    expect(offer(coffeeCup, 'use.drink')?.available).toBe(true)
    expect(offer(coffeeCup, 'use.drink_hands')?.reason).toBe('Você está com um copo na mão: beba nele')
    const plate = fakeRoom([thing('p', 'plate', [0.4, 0.92, 0])], 'p').host
    expect(offer(plate, 'use.drink')?.reason).toBe('Precisa de um copo')
    expect(offer(plate, 'use.drink_hands')?.reason).toBe('Precisa das mãos livres')
  })

  it('does not drink from the hands with a weapon in them, nor from a glass that holds something else', () => {
    const controls = createObjectControls({ spec: BATHROOM_SINK, locale: 'pt-BR' })
    const offer = (host: ItemControlsHost, id: string) => controls.list(host).find((c) => c.id === id)
    expect(offer(fakeRoom([], null, { weapon: true }).host, 'use.drink_hands')?.reason).toBe('Precisa das mãos livres')
    const milk = fakeRoom([glass('c', 'cup', [0.4, 0.92, 0], { liquid: 'milk', litres: 0.2 })], 'c').host
    expect(offer(milk, 'use.drink')?.reason).toBe('Esvazie cup antes')
  })

  it('offers nothing a host cannot show the body doing (CLAUDE.md §18), and ends a use whose hand use is refused without doing it', () => {
    const controls = createObjectControls({ spec: KITCHEN_SINK, locale: 'pt-BR' })
    const things = [thing('d', 'detergent', [0.5, 0.92, 0]), thing('s', 'sponge', [0.5, 0.92, 0.1]), thing('p', 'plate', [0, 0.75, 0], { dirt: 0.8 }), glass('c', 'cup', [0.4, 0.92, 0])]
    const noBody = fakeRoom(things, 'c', { noBody: true }).host
    for (const id of ['use.wash_dishes', 'use.drink', 'use.drink_hands']) expect(controls.list(noBody).find((c) => c.id === id)?.reason).toBe('Não dá para fazer isso aqui: o corpo não tem o movimento')
    const plate = things[2] as Thing
    const busy = fakeRoom(things, null, { busy: true })
    expect(controls.run('use.wash_dishes', busy.host).ok).toBe(true)
    run(controls, busy.host, 10)
    expect(controls.state().routine).toBeNull()
    expect(busy.said.at(-1)).toBe('As mãos estão ocupadas')
    expect(plate.dirt).toBe(0.8)
    expect(busy.foam.get('p')).toBeUndefined()
  })

  it('fills the glass in the hand under the running tap, closes the tap, then drinks it', () => {
    const cup = glass('c', 'cup', [0.4, 0.92, 0])
    const room = fakeRoom([cup], 'c')
    const controls = createObjectControls({ spec: BATHROOM_SINK, locale: 'pt-BR' })
    expect(controls.run('use.drink', room.host).ok).toBe(true)
    const full = Math.min(DRINK_LITRES, 0.3 * FILL_SHARE)
    let filled = 0
    let tapOpenWhileFull = false
    let drankWithTapOpen = false
    for (let t = 0; t < 30 && controls.state().routine; t += 0.1) {
      controls.update(0.1, room.host)
      filled = Math.max(filled, cup.litres)
      if (cup.litres >= full - 1e-6 && room.parts.get('tap_handle') === 1) tapOpenWhileFull = true
      if (room.drunk() > 0 && room.parts.get('tap_handle') === 1) drankWithTapOpen = true
    }
    expect(filled).toBeCloseTo(full, 3)
    expect(tapOpenWhileFull).toBe(true)
    expect(drankWithTapOpen).toBe(false)
    expect(room.parts.get('tap_handle')).toBe(0)
    expect(room.drunk()).toBeCloseTo(filled, 3)
    expect(cup.litres).toBeCloseTo(0, 3)
    expect(room.held()).toBe('c')
    expect(room.clips).toEqual(['fill_cup', 'drink'])
    expect(room.said.at(-1)).toMatch(/^Você bebeu 0\.2/)
  })

  it('drinks from the cupped hands while the tap runs, and closes it', () => {
    const room = fakeRoom([])
    const controls = createObjectControls({ spec: KITCHEN_SINK, locale: 'pt-BR' })
    expect(controls.run('use.drink_hands', room.host).ok).toBe(true)
    let drankWithTapShut = false
    for (let t = 0; t < 20 && controls.state().routine; t += 0.1) {
      const before = room.fromHands()
      controls.update(0.1, room.host)
      if (room.fromHands() > before && room.parts.get('tap_handle') !== 1) drankWithTapShut = true
    }
    expect(controls.state().routine).toBeNull()
    expect(room.fromHands()).toBeCloseTo(DRINK_HANDS_LITRES, 3)
    expect(drankWithTapShut).toBe(false)
    expect(room.parts.get('tap_handle')).toBe(0)
    expect(room.clips).toEqual(['drink_cupped_hands'])
    expect(room.said.at(-1)).toBe('Você bebeu 0.12 l de água com a mão')
  })

  it('says there is no water when the tap runs dry, and stops', () => {
    const cup = glass('c', 'cup', [0.4, 0.92, 0])
    const room = fakeRoom([cup], 'c')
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

describe('every use at the water needs the body to show it and free hands (the reasons the hygiene uses share)', () => {
  const HYGIENE: ObjectSpec = {
    type: 'sink_bathroom',
    parts: [{ id: 'tap_handle', pivot: [0, 1, -0.2], motion: { kind: 'knob', angle: 0.9 } }],
    fixtures: [{ id: 'tap', kind: 'tap', outlet: [0, 1.08, -0.1], flow: 7, part: 'tap_handle', tank: 'auto' }],
    uses: [
      { id: 'wash_hands', do: 'wash', fixture: 'tap', surface: 'hands', clip: 'wash_hands', label: 'use.wash_dishes', needs: ['soap'], dose: { need: 0 } },
      { id: 'brush_teeth', do: 'wash', fixture: 'tap', surface: 'mouth', clip: 'brush_teeth', label: 'use.wash_dishes', needs: ['toothbrush', 'toothpaste'], dose: { need: 1 } },
      { id: 'lather_body', do: 'wash', fixture: 'tap', surface: 'body', clip: 'lather_body', label: 'use.wash_dishes', needs: ['soap'], opensFixture: false },
    ],
  }
  const things = (): Thing[] => [
    thing('soap', 'soap', [0.3, 0.82, 0]), thing('brush', 'toothbrush', [0.3, 0.82, 0.05]), thing('paste', 'toothpaste', [0.3, 0.82, 0.1]),
    thing('d', 'detergent', [0.5, 0.92, 0]), thing('s', 'sponge', [0.5, 0.92, 0.1]), thing('p', 'plate', [0, 0.75, 0], { dirt: 0.8 }), glass('c', 'cup', [0.4, 0.92, 0]),
  ]
  const CASES: ReadonlyArray<readonly [ObjectSpec, string]> = [
    [HYGIENE, 'use.wash_hands'], [HYGIENE, 'use.brush_teeth'], [HYGIENE, 'use.lather_body'],
    [KITCHEN_SINK, 'use.wash_dishes'], [KITCHEN_SINK, 'use.drink'], [KITCHEN_SINK, 'use.drink_hands'],
  ]
  for (const [spec, id] of CASES) {
    it(`${spec.type} ${id}: no_animation without the body's hand uses, needs_free_hand with a weapon in the hands`, () => {
      const controls = createObjectControls({ spec, locale: 'pt-BR' })
      const reason = (host: ItemControlsHost) => controls.list(host).find((c) => c.id === id)?.reason
      expect(reason(fakeRoom(things(), id === 'use.drink' ? 'c' : null, { noBody: true }).host)).toBe('Não dá para fazer isso aqui: o corpo não tem o movimento')
      if (id === 'use.drink') return // drinking from a glass needs the glass in the hand, not free hands
      expect(reason(fakeRoom(things(), null, { weapon: true }).host)).toBe('Precisa das mãos livres')
      // what the use needs in the hand does not count against it
      if (id === 'use.wash_hands') expect(controls.list(fakeRoom(things(), 'soap').host).find((c) => c.id === id)?.available).toBe(true)
    })
  }
})
