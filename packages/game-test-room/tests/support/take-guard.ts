import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { DestructibleSpec } from '@adatechnology/game-contracts'
import { CARRY_HANDLE_TAG } from '@adatechnology/game-contracts'
import { GOODS_ITEMS } from '@adatechnology/game-items-goods'
import { buildItem } from '@adatechnology/game-items-three'
import { itemsFromArsenal } from '@adatechnology/game-items'
import type { ItemDef } from '@adatechnology/game-items'
import { interactionHandsFor, liftCheckFor, planReach } from '@adatechnology/game-player'
import { createArsenal } from '@adatechnology/game-weapons'

import { buildFromSpec } from '../../src/build-from-spec'
import type { TestRoom, TestRoomItem } from '../../src'
import { demoItems } from '../fixtures/demo-items'
import { makeRoom } from '../helpers'

// The guard of the class "a thing taken off the floor" (owner, 2026-12-10; the map of what can be taken, bugs-prints/mapa-pegar-do-chao.md): EVERY liftable thing of the goods
// catalogue and of the arsenal (ammo boxes, loose magazines and spent casings, firearms, launchers, flamethrowers, torches, extinguishers, throwables) is taken off the floor, in the first person and the third, and the body crouches to the depth the thing needs
// (`planReach`), the hand goes to it and closes (it is in the hand only then), and the body stands back up with no jump. What the lift rules refuse (too heavy, too bulky) is refused
// with its reason and the body stays up. One `it` per item (a short one each, vitest's RPC limit): shard it with `--shard` as any suite.

type Mode = 'first' | 'third'

// the arsenal as the catalogue makes it: a weapon the goods already have an item of (the bows) is not made a second one
export const arsenalItems = itemsFromArsenal(createArsenal(), { weaponsWithItem: new Set(GOODS_ITEMS.flatMap((item) => (item.weapon === undefined ? [] : [item.weapon]))) }).items
export const everyItem: readonly ItemDef[] = [...GOODS_ITEMS, ...arsenalItems]
/** On wheels (`carry.wheels`): taken by the handle and pushed, never lifted from the floor (the cart, the wheelbarrow). */
export const onWheels = (item: ItemDef): boolean => item.carry?.wheels === true
export const lifted = everyItem.filter((item) => !onWheels(item))
export const wheeled = everyItem.filter(onWheels)

export const sizeOf = (item: ItemDef): [number, number, number] => item.size as unknown as [number, number, number]

/**
 * The box of the item's carry handle in its own frame (origin at the bottom centre): the part its model flags with `CARRY_HANDLE_TAG` (a jerrycan's, a bucket's), or null for an
 * item whose model has none. The room takes a thing by that part and carries it hanging, in one hand up to 25 kg (`hands.ts`).
 */
export const handleBoxOf = (item: ItemDef): THREE.Box3 | null => {
  const model = buildItem(THREE, item)
  model.root.updateWorldMatrix(true, true)
  let flagged: THREE.Object3D | null = null
  model.root.traverse((node) => {
    if (node.userData[CARRY_HANDLE_TAG] === true) flagged = node
  })
  return flagged ? new THREE.Box3().setFromObject(flagged) : null
}

/** The item as the room spawns it: one box of the catalogue's size and weight, with its carry handle where its model has one (the take reads the mass, the box and the handle; the rest of the drawing is the goods' own and is not what is guarded). */
export const roomItem = (item: ItemDef, movable?: boolean): TestRoomItem => {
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


/**
 * The guard is split by catalogue section, one test file each (`take-catalogue-<shard>.test.ts`): a file of a thousand tests keeps its worker busy past the 60 s vitest's
 * RPC gives `onTaskUpdate`, and the run dies with "Timeout calling onTaskUpdate" though every test passed. Every category is in exactly one shard (checked in `take-catalogue.test.ts`).
 */
export const SHARDS: Readonly<Record<string, readonly string[]>> = {
  'goods-food-medical': ['food', 'drink', 'medical', 'books', 'keys'],
  'goods-tools-materials': ['tools', 'melee', 'materials'],
  'goods-wear-gear': ['clothing', 'bags', 'electronics', 'fuel', 'outdoors', 'collectibles'],
  'arsenal-firearms': ['firearms'],
  'arsenal-rest': ['ammo', 'casings', 'magazines', 'launchers', 'fire_tools', 'throwables'],
}

const rooms: TestRoom[] = []
/** Disposes the rooms a test made; each test file of the guard calls it once at its top. */
export const cleanRooms = (): void => {
  afterEach(() => {
    for (const room of rooms.splice(0)) room.dispose()
    document.body.replaceChildren()
  })
}

/** A room with a body whose shoulders stand where the avatar's do (1.3 m) and the item on the floor 0.8 m before the player: the box of the item. */
export const roomWith = (item: ItemDef, movable?: boolean): { room: TestRoom; box: THREE.Box3 } => {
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

export const squatOf = (room: TestRoom): number => room.avatarState().squat ?? 0
export const riseOf = (room: TestRoom): number => room.avatarState().rise ?? 0

/** Takes the thing and plays on in `mode` until the hand has it, then until the body stands: each frame's crouch and rise, and the frame the hand had it. */
export const take = (room: TestRoom, mode: Mode): { taken: boolean; crouch: number[]; rise: number[]; heldAt: number; hands: ReturnType<TestRoom['handsHeld']> } => {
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


/** One shard of the guard: every liftable thing of these categories, in both views. */
export const describeLifted = (shard: string): void => {
  const items = lifted.filter((item) => SHARDS[shard]!.includes(item.category))
  describe.each(['first', 'third'] as const)(`every liftable thing off the floor (${shard}), in %s person`, (mode) => {
  it.each(items.map((item) => [item.id, item] as const))('%s', (_id, item) => {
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
}
