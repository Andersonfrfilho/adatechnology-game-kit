// The washing the shower and the washbasin offer (`ObjectSpec.uses`, `do: 'wash'`): soaping and shampooing under the running shower with what is on its shelf, and
// washing the hands and brushing the teeth at the washbasin's tap with what is on its counter. Run through the object's own controls with a host that lends the items,
// as every room does.
import { createObjectControls } from '@adatechnology/game-interactables'
import { HAND_USES, handUseOf } from '@adatechnology/game-items'
import { GOODS_ITEMS } from '@adatechnology/game-items-goods'
import { describe, expect, it } from 'vitest'

import { HAND_WASH_SOAP_GRAMS } from '../src/builders/kitchen'
import { build, pack } from './helpers'

type Controls = ReturnType<typeof createObjectControls>
type Host = Parameters<Controls['list']>[0]

interface Thing {
  readonly objectId: string
  readonly itemId: string
  remaining: number
}

/** A room that lends the things at hand and keeps the foam on each part of the body. */
function fakeRoom(things: Thing[]) {
  const parts = new Map<string, number>()
  const said: string[] = []
  const clips: string[] = []
  /** What the hand held for each use it played, and where things were put down. */
  const inHand: Array<string | undefined> = []
  const placed: Array<{ objectId: string; at: readonly number[] }> = []
  const foam = new Map<string, number>()
  let maxFoam = new Map<string, number>()
  const host: Host = {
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
      const thing = things.find((t) => ids.includes(t.itemId))
      return thing ? { objectId: thing.objectId, itemId: thing.itemId, name: thing.itemId, where: 'reach', at: [0.2, 0.85, 0.1], remaining: thing.remaining } : null
    },
    takeDose: (objectId, dose) => {
      const thing = things.find((t) => t.objectId === objectId)!
      const taken = Math.min(thing.remaining, dose ?? 0.1)
      thing.remaining -= taken
      return { taken, short: taken < (dose ?? 0.1), empty: thing.remaining <= 0 }
    },
    // the body plays only the hand uses it has
    placeItem: (objectId, at) => {
      placed.push({ objectId, at })
      return true
    },
    playUse: (clip, objectId) => {
      clips.push(clip)
      inHand.push(objectId)
      return handUseOf(clip) !== undefined
    },
    lather: (target, amount) => {
      foam.set(target, Math.min(1, (foam.get(target) ?? 0) + amount))
      maxFoam.set(target, Math.max(maxFoam.get(target) ?? 0, foam.get(target)!))
      return foam.get(target)!
    },
    rinse: (target, flowLps, dt) => {
      foam.set(target, Math.max(0, (foam.get(target) ?? 0) - flowLps * dt))
      return foam.get(target)!
    },
  }
  return { host, parts, said, clips, inHand, placed, foam, maxFoam: () => maxFoam, reset: () => (maxFoam = new Map()) }
}

const controlsOf = (type: string, dry = false): Controls =>
  createObjectControls({ spec: build(type).spec, locale: 'pt-BR', strings: pack('br', 'pt-BR').strings, ...(dry ? { mains: { water: false } } : {}) })
const entry = (controls: Controls, host: Host, id: string) => controls.list(host).find((c) => c.id === `use.${id}`)
const runOut = (controls: Controls, host: Host): number => {
  let seconds = 0
  while (controls.state().routine && seconds < 60) {
    controls.update(0.1, host)
    seconds += 0.1
  }
  return seconds
}

describe('washing in the shower', () => {
  it('offers soaping and shampooing only under the running shower, with the soap and the shampoo, and says what is missing or spent', () => {
    const shower = controlsOf('shower')
    const stocked = fakeRoom([{ objectId: 'b', itemId: 'soap', remaining: 1 }, { objectId: 's', itemId: 'shampoo', remaining: 1 }])
    expect(entry(shower, stocked.host, 'lather_body')).toMatchObject({ available: false, label: 'Ensaboar-se', reason: 'Abra a água primeiro' })
    expect(shower.run('object:use_shower', stocked.host).ok).toBe(true)
    expect(entry(shower, stocked.host, 'lather_body')?.available).toBe(true)
    expect(entry(shower, stocked.host, 'shampoo_hair')).toMatchObject({ available: true, label: 'Passar shampoo' })
    const none = fakeRoom([])
    expect(entry(shower, none.host, 'lather_body')?.reason).toBe('Precisa de Sabonete')
    expect(entry(shower, none.host, 'shampoo_hair')?.reason).toBe('Precisa de Shampoo')
    const empty = fakeRoom([{ objectId: 's', itemId: 'shampoo', remaining: 0 }])
    expect(entry(shower, empty.host, 'shampoo_hair')).toMatchObject({ available: false, reason: 'shampoo acabou' })
  })

  for (const [use, surface, item] of [['lather_body', 'body', 'soap'], ['shampoo_hair', 'hair', 'shampoo']] as const) {
    it(`${use}: a dose of ${item}, foam on the ${surface} that the shower's water rinses off`, () => {
      const shower = controlsOf('shower')
      const bottle = { objectId: 'x', itemId: item, remaining: 1 }
      const room = fakeRoom([bottle])
      // the player turned the shower on: washing does not turn it off
      expect(shower.run('object:use_shower', room.host).ok).toBe(true)
      const onLabel = shower.list(room.host).find((c) => c.id === 'object:use_shower')?.label
      expect(onLabel).not.toBe('Ligar o chuveiro')
      expect(shower.run(`use.${use}`, room.host).ok).toBe(true)
      runOut(shower, room.host)
      expect(room.clips).toEqual([use])
      expect(bottle.remaining).toBeLessThan(1)
      expect(room.maxFoam().get(surface)).toBeGreaterThan(0.9)
      expect(room.foam.get(surface)).toBe(0)
      expect(room.said.at(-1)).toBe('Lavado e enxaguado')
      // the shower runs on as the player left it
      expect(shower.list(room.host).find((c) => c.id === 'object:use_shower')?.label).toBe(onLabel)
    })
  }
})

describe('washing at the washbasin', () => {
  it('offers washing the hands with soap and brushing the teeth with a toothbrush and toothpaste', () => {
    const sink = controlsOf('sink_bathroom')
    const none = fakeRoom([])
    expect(entry(sink, none.host, 'wash_hands')).toMatchObject({ available: false, label: 'Lavar as mãos', reason: 'Precisa de Sabonete' })
    expect(entry(sink, none.host, 'brush_teeth')).toMatchObject({ available: false, label: 'Escovar os dentes' })
    expect(entry(sink, none.host, 'brush_teeth')?.reason).toMatch(/^Precisa de escova/i)
    const brushOnly = fakeRoom([{ objectId: 'b', itemId: 'toothbrush', remaining: 1 }])
    expect(entry(sink, brushOnly.host, 'brush_teeth')?.reason).toMatch(/^Precisa de (creme|pasta)/i)
    const emptyTube = fakeRoom([{ objectId: 'b', itemId: 'toothbrush', remaining: 1 }, { objectId: 't', itemId: 'toothpaste', remaining: 0 }])
    expect(entry(sink, emptyTube.host, 'brush_teeth')?.reason).toBe('toothpaste acabou')
  })

  for (const [use, surface, needs] of [['wash_hands', 'hands', ['soap']], ['brush_teeth', 'mouth', ['toothbrush', 'toothpaste']]] as const) {
    it(`${use}: the tap opened, a dose taken, foam on the ${surface} rinsed off, the tap closed`, () => {
      const sink = controlsOf('sink_bathroom')
      const things = needs.map((itemId, index) => ({ objectId: `t${index}`, itemId, remaining: 1 }))
      const room = fakeRoom(things)
      expect(sink.run(`use.${use}`, room.host).ok).toBe(true)
      for (let t = 0; t < 1.5; t += 0.1) sink.update(0.1, room.host)
      expect(room.parts.get('tap_handle')).toBe(1)
      runOut(sink, room.host)
      expect(room.clips).toEqual([use])
      expect(things.at(-1)!.remaining).toBeLessThan(1)
      if (use === 'brush_teeth') expect(things[0]!.remaining).toBe(1)
      expect(room.maxFoam().get(surface)).toBeGreaterThan(0.9)
      expect(room.foam.get(surface)).toBe(0)
      expect(room.parts.get('tap_handle')).toBe(0)
    })
  }
})

describe('washing follows the body and the catalogue', () => {
  const washUses = () => pack('br', 'pt-BR').types.flatMap((type) => (build(type.id).spec.uses ?? []).filter((use) => use.do === 'wash').map((use) => ({ type: type.id, use })))

  it('plays only hand uses the body has, and scrubs for as long as each one lasts', () => {
    const uses = washUses()
    expect(uses.map(({ use }) => use.id)).toEqual(expect.arrayContaining(['wash_hands', 'brush_teeth', 'lather_body', 'shampoo_hair']))
    for (const { type, use } of uses) {
      expect(HAND_USES.map((hand) => hand.id), `${type} ${use.id}`).toContain(use.clip)
      if (use.do === 'wash' && !use.dishes) expect(use.scrubSeconds, `${type} ${use.id}`).toBe(handUseOf(use.clip)?.duration)
    }
  })

  it('takes the catalogue dose of a bar for the whole body and a smaller one for the hands', () => {
    const soap = GOODS_ITEMS.find((item) => item.id === 'soap')?.consumable
    const uses = washUses().map(({ use }) => use)
    expect(uses.find((use) => use.id === 'lather_body')?.dose?.amount).toBeUndefined()
    expect(uses.find((use) => use.id === 'wash_hands')?.dose?.amount).toBe(HAND_WASH_SOAP_GRAMS)
    expect(HAND_WASH_SOAP_GRAMS).toBeLessThan(soap?.dose ?? 0)
  })

  it('spends no soap and leaves no foam when the tap runs dry', () => {
    const sink = controlsOf('sink_bathroom', true)
    const soap = { objectId: 's', itemId: 'soap', remaining: 1 }
    const room = fakeRoom([soap])
    expect(sink.run('use.wash_hands', room.host).ok).toBe(true)
    runOut(sink, room.host)
    expect(soap.remaining).toBe(1)
    expect(room.maxFoam().get('hands') ?? 0).toBe(0)
    expect(room.said.at(-1)).toBe('Sem água')
    expect(room.parts.get('tap_handle')).toBe(0)
  })
})

describe('washing needs the body to show it and the hands to do it', () => {
  const stocked = () => fakeRoom([{ objectId: 'b', itemId: 'soap', remaining: 1 }, { objectId: 's', itemId: 'shampoo', remaining: 1 }, { objectId: 'e', itemId: 'toothbrush', remaining: 1 }, { objectId: 't', itemId: 'toothpaste', remaining: 1 }])
  const hygiene = [['shower', 'lather_body'], ['shower', 'shampoo_hair'], ['sink_bathroom', 'wash_hands'], ['sink_bathroom', 'brush_teeth']] as const

  it('offers no washing to a body that cannot play it (no hand uses): the action would end with nothing moving', () => {
    for (const [type, use] of hygiene) {
      const controls = controlsOf(type)
      const room = stocked()
      if (type === 'shower') expect(controls.run('object:use_shower', room.host).ok).toBe(true)
      const { playUse: _, ...withoutBody } = room.host
      expect(entry(controls, withoutBody, use), `${type} ${use}`).toMatchObject({ available: false, reason: 'Não dá para fazer isso aqui: o corpo não tem o movimento' })
    }
  })

  it('asks for free hands while a weapon is in them', () => {
    for (const [type, use] of hygiene) {
      const controls = controlsOf(type)
      const room = stocked()
      if (type === 'shower') expect(controls.run('object:use_shower', room.host).ok).toBe(true)
      const armed: Host = { ...room.host, hand: () => ({ id: 'pistol_1', name: 'pistola' }) as unknown as ReturnType<Host['hand']>, handsFree: () => false }
      expect(entry(controls, armed, use), `${type} ${use}`).toMatchObject({ available: false, reason: 'Precisa das mãos livres' })
      expect(entry(controls, room.host, use)?.available, `${type} ${use}`).toBe(true)
    }
  })
})

describe('washing the body with the thing in the hand', () => {
  for (const [type, use, needs] of [['shower', 'lather_body', ['soap']], ['shower', 'shampoo_hair', ['shampoo']], ['sink_bathroom', 'wash_hands', ['soap']], ['sink_bathroom', 'brush_teeth', ['toothbrush', 'toothpaste']]] as const) {
    it(`${use}: the hand takes the ${needs[0]} from where it lies for the use, and puts it back there at the end`, () => {
      const controls = controlsOf(type)
      const things = needs.map((itemId, index) => ({ objectId: `t${index}`, itemId, remaining: 1 }))
      const room = fakeRoom(things)
      if (type === 'shower') expect(controls.run('object:use_shower', room.host).ok).toBe(true)
      expect(controls.run(`use.${use}`, room.host).ok).toBe(true)
      runOut(controls, room.host)
      expect(room.clips).toEqual([use])
      expect(room.inHand).toEqual(['t0'])
      expect(room.placed).toEqual([{ objectId: 't0', at: [0.2, 0.85, 0.1] }])
    })
  }
})

