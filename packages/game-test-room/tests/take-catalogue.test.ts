import { describe, expect, it } from 'vitest'
import { LIQUIDS } from '@adatechnology/game-fluids'
import { itemFluid } from '@adatechnology/game-items'
import type { ItemDef } from '@adatechnology/game-items'
import { interactionHandsFor, liftCheckFor } from '@adatechnology/game-player'
import { createArsenal } from '@adatechnology/game-weapons'

import { SHARDS, cleanRooms, everyItem, handleBoxOf, lifted, riseOf, roomWith, sizeOf, squatOf, take, wheeled } from './support/take-guard'

// The guard of the class "a thing taken off the floor" (owner, 2026-12-10): the lifted things are in the `take-catalogue-<shard>.test.ts` files (`support/take-guard.ts`);
// here the rest: what is on wheels, what the rules refuse, the extremes, the liquids, the jerrycan, one item per weapon, and that no category falls out of the shards.
cleanRooms()

describe('the shards of the guard hold every liftable thing once', () => {
  it('every category of a liftable thing is in exactly one shard, and every shard category is in the catalogue', () => {
    const owners = Object.entries(SHARDS).flatMap(([shard, categories]) => categories.map((category) => [category, shard] as const))
    expect(new Set(owners.map(([category]) => category)).size, 'no category in two shards').toBe(owners.length)
    expect(new Set(lifted.map((item) => item.category)), 'no category left out').toEqual(new Set(owners.map(([category]) => category)))
  })
})

describe.each(['first', 'third'] as const)('a thing on wheels is taken by its handle and pushed, never lifted, in %s person', (mode) => {
  it('the catalogue has them (the cart and the wheelbarrow)', () => {
    expect(wheeled.map((item) => item.id).sort()).toEqual(['shopping_cart', 'wheelbarrow'])
  })
  it.each(wheeled.map((item) => [item.id, item] as const))('%s', (_id, item) => {
    const { room } = roomWith(item)
    const id = room.spawned()[0]!.objectId
    const z0 = room.world.state(id)!.position[2]
    const handsBefore = room.handsHeld()
    expect(room.grab(), 'the click starts the push').toBe(true)
    room.setCameraMode(mode)
    expect(room.push.state?.objectId, 'it leans on this one').toBe(id)
    const crouch: number[] = []
    const rise: number[] = []
    for (let k = 0; k < 120; k++) {
      room.update(1 / 60)
      crouch.push(squatOf(room))
      rise.push(riseOf(room))
    }
    expect(room.push.state?.phase, 'the push went on').toBe('push')
    room.push.setWalk([0, -1])
    for (let k = 0; k < 120; k++) room.update(1 / 60)
    room.push.setWalk(null)
    expect(room.world.state(id)!.position[2], 'it rolled along with the player').toBeLessThan(z0 - 0.3)
    room.push.end()
    for (let k = 0; k < 60; k++) room.update(1 / 60)
    expect(room.log.entries({ type: 'grab' }), 'never lifted').toEqual([])
    expect(room.handsHeld(), 'nothing is in the hand: the hands are on the handle of a push').toEqual(handsBefore)
    expect(Math.max(...crouch, ...rise), 'never crouched for it off the floor').toBe(0)
    expect(room.spawned(), 'it is still on the floor').toHaveLength(1)
  })
})

describe('what the rules refuse is refused with the reason, and the body stays up', () => {
  const heavy: ItemDef = { id: 'guard_anvil', category: 'tools', size: [0.3, 0.2, 0.2], weight: 70, stack: 1, rarity: 'common' } as unknown as ItemDef
  const wide: ItemDef = { id: 'guard_sofa', category: 'materials', size: [2, 0.9, 0.85], weight: 45, stack: 1, rarity: 'common' } as unknown as ItemDef
  const awkward: ItemDef = { id: 'guard_slab', category: 'materials', size: [1.5, 1.5, 0.3], weight: 20, stack: 1, rarity: 'common' } as unknown as ItemDef
  describe.each(['first', 'third'] as const)('in %s person', (view) => {
    it.each([
      [heavy.id, heavy, 'too_heavy'],
      [wide.id, wide, 'too_bulky'],
      [awkward.id, awkward, 'too_bulky'],
    ] as const)('%s: %s', (_id, item, reason) => {
      // listed as takeable, so the lift rules answer (a thing over what the room carries is not even offered for taking, the next case)
      const { room } = roomWith(item, true)
      expect(liftCheckFor({ massKg: item.weight, size: sizeOf(item) }).verdict).toBe(reason)
      const { taken, crouch, rise } = take(room, view)
      expect(taken).toBe(false)
      expect(room.log.entries({ type: 'grab_refused' }).at(-1)?.data).toMatchObject({ reason })
      expect(Math.max(...crouch, ...rise), 'never went down for it').toBe(0)
    })

    it('a thing heavier than the room carries is not taken at all, and the body stays up', () => {
      const { room } = roomWith(heavy)
      const { taken, crouch, rise } = take(room, view)
      expect(taken).toBe(false)
      expect(room.log.entries({ type: 'grab' })).toEqual([])
      expect(Math.max(...crouch, ...rise), 'never went down for it').toBe(0)
    })
  })
})

describe('the extremes of the catalogue are among the things taken', () => {
  const side = (item: ItemDef): number => Math.max(...sizeOf(item))
  const thin = (item: ItemDef): number => Math.min(...sizeOf(item))
  const ids = new Set(everyItem.map((item) => item.id))
  const by = (key: (item: ItemDef) => number, pick: 'min' | 'max'): ItemDef => everyItem.reduce((a, b) => ((pick === 'min' ? key(b) < key(a) : key(b) > key(a)) ? b : a))
  it.each([
    ['smallest', by(side, 'min')],
    ['longest', by(side, 'max')],
    ['heaviest that still goes up', by((item) => item.weight, 'max')],
    ['thinnest', by(thin, 'min')],
  ] as const)('%s', (_name, item) => {
    expect(ids.has(item.id)).toBe(true)
  })
  it('round things (a can, a bottle, a roll) are in the list', () => {
    const shapes = new Set(everyItem.map((item) => (item as ItemDef & { shape?: string }).shape))
    for (const shape of ['can', 'bottle', 'roll', 'long_tool']) expect(shapes.has(shape), shape).toBe(true)
  })
})

describe('a bulk liquid is never a floor item on its own: it is its vessel filled, in the list and taken like the rest', () => {
  const ids = new Set(everyItem.map((item) => item.id))
  const bulk = everyItem.filter((item) => item.category === 'fuel' && itemFluid(item) && LIQUIDS.some((liquid) => liquid.id === itemFluid(item)!.liquid))
  it('the fuels and the oil are in the guard', () => {
    expect(bulk.map((item) => item.id).sort()).toEqual(['diesel', 'fuel_jerrycan', 'gasoline', 'kerosene', 'motor_oil'])
    for (const item of bulk) expect(ids.has(item.id), item.id).toBe(true)
  })
  it.each(bulk.map((item) => [item.id, item] as const))('%s weighs its empty vessel plus its liquid, and the vessel holds it', (_id, item) => {
    const fluid = itemFluid(item)!
    expect(item.container?.emptyKg ?? 0, 'the empty vessel has a mass').toBeGreaterThan(0)
    expect(item.container?.capacityLiters ?? 0).toBeGreaterThanOrEqual(fluid.liters)
    expect(item.weight).toBeCloseTo((item.container?.emptyKg ?? 0) + (LIQUIDS.find((liquid) => liquid.id === fluid.liquid)!.density * fluid.liters) / 1000, 2)
  })
  it('the jerrycan, full, is carried hanging by its handle in one hand (it is the weight of the liquid that decides, not the bare liquid)', () => {
    const jerrycan = everyItem.find((item) => item.id === 'fuel_jerrycan')!
    expect(jerrycan.weight).toBeGreaterThan(15)
    expect(interactionHandsFor({ massKg: jerrycan.weight, size: sizeOf(jerrycan), handle: true })).toBe(1)
  })
})

describe('the jerrycan, full, is taken by its handle in one hand, in both views', () => {
  it.each(['first', 'third'] as const)('%s person', (mode) => {
    const jerrycan = everyItem.find((item) => item.id === 'fuel_jerrycan')!
    expect(handleBoxOf(jerrycan), 'its model has a carry handle').not.toBeNull()
    const { room } = roomWith(jerrycan)
    const { taken, hands } = take(room, mode)
    expect(taken).toBe(true)
    expect(hands, 'one hand, by the handle').toEqual({ working: 'R', other: null })
  })
})

describe('one item per weapon, and what lies on the floor is an item', () => {
  const arsenal = createArsenal()
  it('no weapon has two items (the bows are the goods\' own, not also `firearm_<bow>`)', () => {
    const owners = new Map<string, string[]>()
    for (const item of everyItem) if (item.weapon !== undefined) owners.set(item.weapon, [...(owners.get(item.weapon) ?? []), item.id])
    expect([...owners].filter(([, ids]) => ids.length > 1)).toEqual([])
    for (const bow of ['recurve_bow', 'crossbow', 'slingshot']) expect(owners.get(bow), bow).toEqual([bow])
  })
  it('every launcher, flamethrower, torch and extinguisher of the arsenal is an item that goes through the weapon pickup', () => {
    const kinds = ['launcher', 'flame', 'heat', 'extinguisher']
    const weapons = [...arsenal.weapons.values()].filter((def) => kinds.includes(def.action.kind))
    expect(weapons.length).toBeGreaterThanOrEqual(16)
    for (const def of weapons) {
      const item = everyItem.find((candidate) => candidate.weapon === def.id)
      expect(item, def.id).toBeDefined()
      expect(item!.weight, `${def.id} weighs what the arsenal says`).toBe(def.mass)
    }
  })
  it('every calibre with a cartridge has its spent case as an item, one hand, the size of the case', () => {
    for (const caliber of arsenal.calibers.values()) {
      const item = everyItem.find((candidate) => candidate.id === `casing_${caliber.id}`)
      expect(item !== undefined, caliber.id).toBe(caliber.cartridge !== undefined)
      if (!item || !caliber.cartridge) continue
      expect(Math.max(...sizeOf(item)), caliber.id).toBeCloseTo(caliber.cartridge.caseLength / 1000, 5)
      expect(interactionHandsFor({ massKg: item.weight, size: sizeOf(item) }), `${caliber.id}: one hand`).toBe(1)
      expect(item.weight, `${caliber.id}: a hollow case, grams (the biggest, the .50 BMG, is about 0.06 kg)`).toBeLessThan(0.1)
    }
  })
  it('every magazine a firearm takes is an item, loaded, with the box its rounds make', () => {
    for (const def of arsenal.weapons.values()) {
      const action = def.action
      const caliber = action.kind === 'firearm' ? arsenal.calibers.get(action.caliber) : undefined
      if (action.kind !== 'firearm' || !def.mounts?.some((mount) => mount.kind === 'magazine') || caliber?.cartridge === undefined) continue
      const item = everyItem.find((candidate) => candidate.id === `magazine_${action.caliber}_${action.magazine}`)
      expect(item, `${def.id}: ${action.caliber} x ${action.magazine}`).toBeDefined()
      expect(item!.weight, def.id).toBeGreaterThan((action.magazine * caliber.bulletGrams * (caliber.pellets ?? 1)) / 1000)
      expect(Math.max(...sizeOf(item!)), def.id).toBeGreaterThanOrEqual(caliber.cartridge.overallLength / 1000)
    }
  })
})
