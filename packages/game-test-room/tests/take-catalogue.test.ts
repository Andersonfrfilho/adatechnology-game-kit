import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { DestructibleSpec } from '@adatechnology/game-contracts'
import { CARRY_HANDLE_TAG } from '@adatechnology/game-contracts'
import { LIQUIDS } from '@adatechnology/game-fluids'
import { GOODS_ITEMS } from '@adatechnology/game-items-goods'
import { buildItem } from '@adatechnology/game-items-three'
import { itemFluid, itemsFromArsenal } from '@adatechnology/game-items'
import type { ItemDef } from '@adatechnology/game-items'
import { interactionHandsFor, liftCheckFor, planReach } from '@adatechnology/game-player'
import { createArsenal } from '@adatechnology/game-weapons'

import { buildFromSpec } from '../src/build-from-spec'
import type { TestRoom, TestRoomItem } from '../src'
import { demoItems } from './fixtures/demo-items'
import { makeRoom } from './helpers'

// The guard of the class "a thing taken off the floor" (owner, 2026-12-10; the map of what can be taken, bugs-prints/mapa-pegar-do-chao.md): EVERY liftable thing of the goods
// catalogue and of the arsenal (ammo boxes, loose magazines and spent casings, firearms, launchers, flamethrowers, torches, extinguishers, throwables) is taken off the floor, in the first person and the third, and the body crouches to the depth the thing needs
// (`planReach`), the hand goes to it and closes (it is in the hand only then), and the body stands back up with no jump. What the lift rules refuse (too heavy, too bulky) is refused
// with its reason and the body stays up. One `it` per item (a short one each, vitest's RPC limit): shard it with `--shard` as any suite.

type Mode = 'first' | 'third'

// the arsenal as the catalogue makes it: a weapon the goods already have an item of (the bows) is not made a second one
const arsenalItems = itemsFromArsenal(createArsenal(), { weaponsWithItem: new Set(GOODS_ITEMS.flatMap((item) => (item.weapon === undefined ? [] : [item.weapon]))) }).items
const everyItem: readonly ItemDef[] = [...GOODS_ITEMS, ...arsenalItems]
/** On wheels (`carry.wheels`): taken by the handle and pushed, never lifted from the floor (the cart, the wheelbarrow). */
const onWheels = (item: ItemDef): boolean => item.carry?.wheels === true
const lifted = everyItem.filter((item) => !onWheels(item))
const wheeled = everyItem.filter(onWheels)

const sizeOf = (item: ItemDef): [number, number, number] => item.size as unknown as [number, number, number]

/**
 * The box of the item's carry handle in its own frame (origin at the bottom centre): the part its model flags with `CARRY_HANDLE_TAG` (a jerrycan's, a bucket's), or null for an
 * item whose model has none. The room takes a thing by that part and carries it hanging, in one hand up to 25 kg (`hands.ts`).
 */
const handleBoxOf = (item: ItemDef): THREE.Box3 | null => {
  const model = buildItem(THREE, item)
  model.root.updateWorldMatrix(true, true)
  let flagged: THREE.Object3D | null = null
  model.root.traverse((node) => {
    if (node.userData[CARRY_HANDLE_TAG] === true) flagged = node
  })
  return flagged ? new THREE.Box3().setFromObject(flagged) : null
}

/** The item as the room spawns it: one box of the catalogue's size and weight, with its carry handle where its model has one (the take reads the mass, the box and the handle; the rest of the drawing is the goods' own and is not what is guarded). */
const roomItem = (item: ItemDef, movable?: boolean): TestRoomItem => {
  const spec: DestructibleSpec = { name: item.id, parts: [{ id: 'body', material: 'wood_soft', shape: { kind: 'box', size: sizeOf(item) }, position: [0, sizeOf(item)[1] / 2, 0], mass: item.weight }], joints: [] }
  const handle = handleBoxOf(item)
  const build: TestRoomItem['build'] = (T) => {
    const group = buildFromSpec(T as typeof THREE, spec)
    if (handle) {
      const size = handle.getSize(new THREE.Vector3())
      const part = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), new THREE.MeshBasicMaterial())
      part.position.copy(handle.getCenter(new THREE.Vector3()))
      part.userData[CARRY_HANDLE_TAG] = true
      group.add(part)
    }
    return group
  }
  return { id: item.id, name: item.id, group: 'guard', build, spec: () => spec, physical: { weightKg: item.weight, size: sizeOf(item) }, ...(movable === undefined ? {} : { movable }), ...(onWheels(item) ? { wheeled: true } : {}), ...(item.weapon ? { weapon: item.weapon } : {}) }
}

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

/** A room with a body whose shoulders stand where the avatar's do (1.3 m) and the item on the floor 0.8 m before the player: the box of the item. */
const roomWith = (item: ItemDef, movable?: boolean): { room: TestRoom; box: THREE.Box3 } => {
  const room = makeRoom({ scenery: { table: null, shelf: null }, catalog: [...demoItems('en'), roomItem(item, movable)] })
  rooms.push(room)
  const body = new THREE.Group()
  const shoulders = { R: new THREE.Object3D(), L: new THREE.Object3D() }
  shoulders.R.position.set(0.2, 1.3, 0)
  shoulders.L.position.set(-0.2, 1.3, 0)
  body.add(shoulders.R, shoulders.L)
  room.setAvatar({ root: body, update: () => undefined, hand: () => new THREE.Object3D(), shoulder: (side) => shoulders[side], setView: () => undefined })
  room.spawn(item.id, [0, 0.005, -0.8], 0)
  for (let k = 0; k < 40; k++) room.update(1 / 60)
  const box = new THREE.Box3().setFromObject(room.spawned()[0]!.root)
  const middle = box.getCenter(new THREE.Vector3())
  room.look([middle.x, 1.7, middle.z + 0.8], [middle.x, middle.y, middle.z])
  return { room, box }
}

const squatOf = (room: TestRoom): number => room.avatarState().squat ?? 0
const riseOf = (room: TestRoom): number => room.avatarState().rise ?? 0

/** Takes the thing and plays on in `mode` until the hand has it, then until the body stands: each frame's crouch and rise, and the frame the hand had it. */
const take = (room: TestRoom, mode: Mode): { taken: boolean; crouch: number[]; rise: number[]; heldAt: number; hands: ReturnType<TestRoom['handsHeld']> } => {
  const taken = room.grab()
  room.setCameraMode(mode)
  const crouch: number[] = []
  const rise: number[] = []
  let heldAt = -1
  for (let k = 0; k < 480; k++) {
    room.update(1 / 60)
    crouch.push(squatOf(room))
    rise.push(riseOf(room))
    // a thing is in the hand when the take logs it; a weapon, when the arsenal's pickup does (`pickUpTool`)
    if (heldAt < 0 && room.log.entries().some((entry) => entry.type === 'grab' || entry.type === 'pickup_tool')) heldAt = k
  }
  return { taken, crouch, rise, heldAt, hands: room.handsHeld() }
}

describe.each(['first', 'third'] as const)('every liftable thing off the floor, in %s person', (mode) => {
  it.each(lifted.map((item) => [item.id, item] as const))('%s', (_id, item) => {
    const { room, box } = roomWith(item)
    expect(liftCheckFor({ massKg: item.weight, size: sizeOf(item) }).verdict, 'the lift rules let it go up').toBe('ok')
    const top = box.max.y
    const plan = planReach({ shoulder: [0.2, 1.3, 0], at: [0, top, -0.8] })
    const { taken, crouch, rise, heldAt, hands } = take(room, mode)
    expect(taken, 'the click takes it').toBe(true)
    // the hand got there and closed on it: held only then (not at the click), and after the body went down for it
    expect(heldAt, 'it ends in the hand, after the hand went to it').toBeGreaterThan(0)
    if (item.weapon) {
      // a weapon goes through the arsenal's pickup: it is the tool in hand, the object left the floor, and the hands are the weapon's own
      expect(room.log.entries({ type: 'pickup_tool' }), 'the arsenal picked it up').toHaveLength(1)
      expect(room.tool.def.id).toBe(item.weapon)
      expect(room.spawned(), 'off the floor').toHaveLength(0)
    } else {
      expect(room.log.entries({ type: 'grab' })).toHaveLength(1)
      // one hand or two, by the rule of hands.ts (more than 4 kg, or longer than 0.7 m, takes two)
      expect(hands, 'the hands that hold it').toEqual({ working: interactionHandsFor({ massKg: item.weight, size: sizeOf(item), handle: handleBoxOf(item) !== null }) === 2 ? 'both' : 'R', other: null })
    }
    expect(Math.max(...crouch), `crouched to the depth ${plan.crouch.toFixed(2)} its top at ${top.toFixed(2)} m asks`).toBeGreaterThanOrEqual(plan.crouch - 0.1)
    expect(Math.max(...crouch), 'not deeper than the squat there is').toBeLessThanOrEqual(1.001)
    expect(Math.max(...rise), 'on its toes only for one high').toBeGreaterThanOrEqual(plan.rise > 0 ? 0.05 : 0)
    const peak = crouch.indexOf(Math.max(...crouch))
    expect(peak, 'the body was down before the hand had it').toBeLessThanOrEqual(heldAt + 1)
    for (let k = 1; k < crouch.length; k++) expect(Math.abs(crouch[k]! - crouch[k - 1]!), `no jump frame at ${k}`).toBeLessThan(0.08)
    expect(crouch.at(-1), 'standing again').toBeLessThan(0.01)
    expect(rise.at(-1), 'flat on its feet again').toBeLessThan(0.01)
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
