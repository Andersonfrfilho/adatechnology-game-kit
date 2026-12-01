import { describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import type { Vec3 } from '@adatechnology/game-contracts'
import type { Piece } from '@adatechnology/game-destruction-three'
import { createFluids } from '@adatechnology/game-fluids'
import type { FluidEvent } from '@adatechnology/game-fluids'
import { HAND_USES } from '@adatechnology/game-items'
import { createObjectRegistry } from '@adatechnology/game-kit-defaults/world'

import { CONTENTS_ID_PREFIX, DRINKING_VESSEL_LITRES, createRoomItems } from '../src/controls-items'
import type { RoomItemsDeps } from '../src/controls-items'
import { bodyFoamOf, catalogIdOf, holdsThings, matchItemId, pickReached } from '../src/controls-items-pick'
import type { Entry } from '../src/room-entry'
import type { TestRoomItem } from '../src/types'

const CUP_SPEC = { capacity: 0.3, temperature: 20, shape: { kind: 'cylinder' as const, radius: 0.04, height: 0.1 }, opening: 0.04 }

const itemOf = (id: string, extra: Partial<TestRoomItem> = {}): TestRoomItem => ({ id, name: id, group: 'test', build: () => new THREE.Group(), ...extra })

/** A mesh box `size` wide with its base at the origin, so a box of the drawing has volume. */
const boxMesh = (size: number): THREE.Mesh => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, size, size))
  mesh.position.y = size / 2
  return mesh
}

interface Fixture {
  readonly deps: RoomItemsDeps
  readonly entries: ReturnType<typeof createObjectRegistry<Entry>>
  readonly scene: THREE.Scene
  readonly fluids: ReturnType<typeof createFluids>
  held: string | null
  add(id: string, at: Vec3, item?: TestRoomItem, options?: { loose?: boolean; size?: number }): Entry
}

function fixture(): Fixture {
  const scene = new THREE.Scene()
  const entries = createObjectRegistry<Entry>()
  const fluids = createFluids()
  const pieces = new Map<string, Piece>()
  const catalog = new Map<string, TestRoomItem>()
  let spawned = 0
  const state: Fixture = {
    entries,
    scene,
    fluids,
    held: null,
    add(id, at, item, options = {}) {
      const root = new THREE.Group()
      root.add(boxMesh(options.size ?? 0.1))
      root.position.set(at[0], at[1], at[2])
      scene.add(root)
      root.updateMatrixWorld(true)
      const loose = options.loose ?? true
      const piece: Piece | null = loose ? { objectId: id, root, velocity: [0, 0, 0], angularVelocity: [0, 0, 0], halfExtents: [0.05, 0.05, 0.05], localCenter: [0, 0, 0], mass: 0.3, sleeping: false, held: false } : null
      if (piece) pieces.set(id, piece)
      const e: Entry = { so: { objectId: id, itemId: item?.id ?? id, root, movable: loose }, ...(item ? { item } : {}), name: item?.name ?? id, arena: false, fluidOffset: [0, 0, 0], uses: [], piece, last: [0, 0, 0], velocity: [0, 0, 0] }
      if (item?.fluid) {
        e.containerId = fluids.addContainer(item.fluid.container, { id: `${id}_fluid` })
        e.fluidStart = item.fluid.container.liters ?? 0
        e.fluidUsed = 0
      }
      if (item) catalog.set(item.id, item)
      entries.set(id, e)
      return e
    },
    deps: {
      THREE,
      entries,
      fluids,
      handUses: HAND_USES,
      pieces,
      world: { setTransform: vi.fn() },
      catalog,
      heldId: () => state.held,
      eye: () => [0, 1.6, 0],
      eyeFrame: (point) => [point[0], point[1] - 1.6, point[2]],
      quench: vi.fn((_liquid: string, litres: number) => litres),
      handsFree: () => state.held === null,
      stepToward: vi.fn(() => true),
      drawnOf: (root) => root,
      spawn: (catalogId, position) => {
        const id = `${catalogId}_${++spawned}`
        state.add(id, position, catalog.get(catalogId))
        return id
      },
      grab: vi.fn((objectId: string) => {
        state.held = objectId
        return true
      }),
      placeHeld: vi.fn(() => {
        state.held = null
        return true
      }),
      playPose: vi.fn(() => ({})),
    },
  }
  return state
}

describe('controls-items pick helpers', () => {
  it('matches a catalogue id with or without the area prefix', () => {
    expect(matchItemId(catalogIdOf('item_cup', { catalogId: 'cup' }), ['plate', 'cup'])).toBe('cup')
    expect(matchItemId(catalogIdOf('cup'), ['cup'])).toBe('cup')
    // never guessed from the end of a name: other items whose names end the same are not that item
    expect(matchItemId(catalogIdOf('coffee_cup'), ['cup'])).toBeUndefined()
    expect(matchItemId(catalogIdOf('target_steel_plate'), ['plate'])).toBeUndefined()
    expect(matchItemId('teacup', ['cup'])).toBeUndefined()
  })

  it('offers the hand first, then a clean one before a dirty one, then the nearest', () => {
    const hand = { where: 'hand' as const, dirt: 1, distance: 9 }
    const dirtyNear = { where: 'reach' as const, dirt: 0.5, distance: 0.2 }
    const cleanFar = { where: 'reach' as const, dirt: 0, distance: 2 }
    const cleanNear = { where: 'reach' as const, dirt: 0, distance: 1 }
    expect(pickReached([dirtyNear, cleanFar, hand])).toBe(hand)
    expect(pickReached([dirtyNear, cleanFar])).toBe(cleanFar)
    expect(pickReached([cleanFar, dirtyNear, cleanNear])).toBe(cleanNear)
    expect(pickReached([])).toBeUndefined()
  })

  it('tells a vessel with something standing in it', () => {
    const mug = { min: [0, 0, 0] as Vec3, max: [0.1, 0.1, 0.1] as Vec3 }
    expect(holdsThings(mug, [[0.05, 0.02, 0.05]])).toBe(true)
    expect(holdsThings(mug, [[0.3, 0.02, 0.05]])).toBe(false)
    expect(holdsThings(mug, [])).toBe(false)
  })

  it('draws body foam on the torso and the arms', () => {
    const foam = bodyFoamOf((surface) => ({ hands: 0.1, hair: 0.2, body: 0.3, mouth: 0.4 })[surface])
    expect(foam).toEqual({ hands: 0.1, hair: 0.2, mouth: 0.4, torso: 0.3, arms: 0.3 })
  })
})

describe('createRoomItems', () => {
  it('lends the item in the hand first, else the nearest clean one in reach', () => {
    const f = fixture()
    f.add('sink', [0, 0, -1], itemOf('sink'), { loose: false })
    f.add('kitchen_cup_1', [0.5, 1, -1], itemOf('kitchen_cup', { catalogId: 'cup' }))
    f.add('kitchen_cup_2', [0.2, 1, -0.5], itemOf('kitchen_cup', { catalogId: 'cup' }))
    f.add('kitchen_cup_far', [0, 1, -9], itemOf('kitchen_cup', { catalogId: 'cup' }))
    const items = createRoomItems(f.deps)
    const host = items.hostFor('sink')
    expect(host.itemAt(['cup'])?.objectId).toBe('kitchen_cup_2')
    host.setDirt('kitchen_cup_2', 0.8)
    expect(host.itemAt(['cup'])?.objectId).toBe('kitchen_cup_1')
    f.held = 'kitchen_cup_2'
    const reached = host.itemAt(['cup'])
    expect(reached).toMatchObject({ objectId: 'kitchen_cup_2', itemId: 'cup', where: 'hand', dirt: 0.8 })
    expect(reached?.at?.[2]).toBeCloseTo(0.5)
    expect(host.itemAt(['sponge'])).toBeNull()
  })

  it('lists the items inside a box of the object, loose and drawn, with the drawn dirt', () => {
    const f = fixture()
    const sink = f.add('sink', [0, 0, -1], itemOf('sink'), { loose: false })
    f.add('plate_in', [0, 0.85, -1], itemOf('plate'))
    f.add('plate_out', [1, 0.85, -1], itemOf('plate'))
    const drawn = boxMesh(0.2)
    drawn.position.set(0.1, 0.8, 0)
    drawn.userData.contents = { object: 'sink', container: 'basin', slot: 0, item: 'pot', qty: 1, data: { dirt: 0.6 } }
    sink.so.root.add(drawn)
    const host = createRoomItems(f.deps).hostFor('sink')
    const inside = host.itemsInside(['plate', 'pot'], [-0.3, 0.7, -0.3], [0.3, 1, 0.3])
    expect(inside.map((item) => item.objectId).sort()).toEqual(['contents:sink/basin/0', 'plate_in'])
    expect(inside.every((item) => item.where === 'inside')).toBe(true)
    expect(inside.find((item) => item.itemId === 'pot')?.dirt).toBe(0.6)
  })

  it('keeps the dirt and draws it through the item hook', () => {
    const f = fixture()
    const dirtHook = vi.fn()
    const plate = f.add('plate', [0, 1, -1], itemOf('plate', { wash: { dirt: dirtHook } }))
    const items = createRoomItems(f.deps)
    items.setDirt('plate', 0.7)
    expect(dirtHook).toHaveBeenCalledWith(plate.so.root, 0.7)
    items.hostFor('plate').setDirt('plate', 2)
    expect(dirtHook).toHaveBeenLastCalledWith(plate.so.root, 1)
    expect(items.hostFor('plate').itemAt(['plate'])?.dirt).toBe(1)
  })

  it('lathers and rinses an item and each part of the body', () => {
    const f = fixture()
    const foamHook = vi.fn()
    f.add('plate', [0, 1, -1], itemOf('plate', { wash: { foam: foamHook } }))
    const items = createRoomItems(f.deps)
    const host = items.hostFor('plate')
    expect(host.lather('plate', 0.6)).toBeCloseTo(0.6)
    expect(foamHook).toHaveBeenLastCalledWith(expect.anything(), 0.6)
    expect(host.lather('plate', 0.6)).toBe(1)
    expect(host.rinse('plate', 0.1, 5)).toBeCloseTo(0.5)
    expect(host.rinse('plate', 0.1, 10)).toBe(0)
    expect(host.lather('hair', 0.4)).toBeCloseTo(0.4)
    expect(host.lather('body', 0.5)).toBeCloseTo(0.5)
    expect(items.bodyFoam()).toMatchObject({ hair: 0.4, torso: 0.5, arms: 0.5, hands: 0 })
    expect(host.rinse('body', 1, 1)).toBe(0)
    expect(items.bodyFoam().torso).toBe(0)
  })

  it('takes doses out of a consumable and none out of a sponge', () => {
    const f = fixture()
    f.add('detergent', [0, 1, -1], itemOf('dish_soap', { consumable: { form: 'liquid', unit: 'ml', amount: 10, dose: 4, emptyKg: 0.03 } }))
    f.add('sponge', [0.1, 1, -1], itemOf('sponge'))
    const host = createRoomItems(f.deps).hostFor('detergent')
    expect(host.takeDose('detergent')).toEqual({ taken: 4, short: false, empty: false })
    expect(host.itemAt(['dish_soap'])?.remaining).toBeCloseTo(0.6)
    host.takeDose('detergent')
    expect(host.takeDose('detergent')).toEqual({ taken: 2, short: true, empty: false })
    expect(host.takeDose('detergent')).toEqual({ taken: 0, short: true, empty: true })
    expect(host.takeDose('sponge')).toEqual({ taken: 1, short: false, empty: false })
  })

  it('fills a cup at the tap and drinks it through the fluids world', () => {
    const f = fixture()
    const cup = f.add('cup', [0, 1, -1], itemOf('cup', { fluid: { container: CUP_SPEC } }))
    const drinks: FluidEvent[] = []
    f.fluids.on('drink', (event) => drinks.push(event))
    const host = createRoomItems(f.deps).hostFor('cup')
    expect(host.fillItem('cup', 'water', 0.2)).toBeCloseTo(0.2)
    expect(host.itemAt(['cup'])?.liquid).toMatchObject({ kind: 'water', litres: 0.2, capacity: 0.3 })
    expect(host.drinkItem('cup', 0.15)).toBeCloseTo(0.15)
    expect(drinks).toHaveLength(1)
    expect(cup.fluidUsed).toBeCloseTo(0.15)
    expect(host.fillItem('nothing', 'water', 1)).toBe(0)
  })

  it('drinks from the cupped hands what the use paces, and plays a use with nothing in the hands', () => {
    const f = fixture()
    const host = createRoomItems(f.deps).hostFor('sink')
    expect(host.drinkFromHands('water', 0.03)).toBeCloseTo(0.03)
    expect(host.drinkFromHands('water', -1)).toBe(0)
    expect(vi.mocked(f.deps.quench).mock.calls).toEqual([['water', 0.03], ['water', 0]])
    expect(host.handsFree()).toBe(true)
    expect(host.playUse('wash_dishes')).toBe(true)
    expect(host.playUse('no_such_clip')).toBe(false)
  })

  it('knows a vessel by its open container that fits a hand, whatever its name: a coffee cup is one, a closed bottle or a bucket is not', () => {
    const f = fixture()
    f.add('sink', [0, 0, -1], itemOf('sink'), { loose: false })
    f.add('bottle', [0.1, 1, -1], itemOf('water_bottle', { fluid: { container: { ...CUP_SPEC, closed: true } } }))
    f.add('bucket', [0.2, 1, -1], itemOf('bucket', { fluid: { container: { ...CUP_SPEC, capacity: 10 } } }))
    const host = createRoomItems(f.deps).hostFor('sink')
    expect(host.vesselAt()).toBeNull()
    f.add('coffee', [0.3, 1, -1], itemOf('coffee_cup', { fluid: { container: CUP_SPEC } }))
    expect(host.vesselAt()).toMatchObject({ objectId: 'coffee', where: 'reach', liquid: { capacity: CUP_SPEC.capacity } })
    f.held = 'coffee'
    expect(host.vesselAt()?.where).toBe('hand')
    expect(host.handsFree()).toBe(false)
    expect(CUP_SPEC.capacity).toBeLessThanOrEqual(DRINKING_VESSEL_LITRES)
  })

  it("gives the next step of a routine the body (fill the glass, then drink it), and never takes it from another use", () => {
    const f = fixture()
    const playing: { by: object | null } = { by: null }
    // a body that plays one use at a time: busy until the one playing gives way
    vi.mocked(f.deps.playPose).mockImplementation((_def, _root, over) => {
      if (playing.by !== null && playing.by !== over) return null
      playing.by = {}
      return playing.by
    })
    const host = createRoomItems(f.deps).hostFor('sink')
    expect(host.playUse('fill_cup')).toBe(true)
    expect(host.playUse('drink')).toBe(true)
    playing.by = {}
    expect(host.playUse('wash_dishes')).toBe(false)
  })

  it('brings the hands to where the use reaches: the glass held under the stream of the tap', () => {
    const f = fixture()
    f.add('sink', [0, 0, -0.3], itemOf('sink'), { loose: false })
    const cup = f.add('cup', [0.2, 0.9, -0.3], itemOf('cup', { fluid: { container: CUP_SPEC } }))
    const host = createRoomItems(f.deps).hostFor('sink')
    expect(host.playUse('fill_cup', 'cup', [0, 1.2, 0.1])).toBe(true)
    const played = vi.mocked(f.deps.playPose).mock.calls.at(-1)?.[0]
    const reaching = played?.keys.filter((key) => key.reach) ?? []
    expect(reaching.length).toBeGreaterThan(0)
    // the first key that reaches is at the point under the tap, in the eye's frame: the sink at z -0.3, the point 0.1 in front of it, 1.2 m up
    expect(reaching[0]?.position[0]).toBeCloseTo(0, 3)
    expect(reaching[0]?.position[1]).toBeCloseTo(1.2 - 1.6, 3)
    expect(reaching[0]?.position[2]).toBeCloseTo(-0.2, 3)
    // and it plays on the glass itself, the one the hand holds under the stream
    expect(vi.mocked(f.deps.playPose).mock.calls.at(-1)?.[1]).toBe(cup.so.root)
  })

  it('makes a drawn content an object of the world the first time a use acts on it, and keeps acting on that one', () => {
    const f = fixture()
    const dirtHook = vi.fn()
    const sink = f.add('sink', [0, 0, -1], itemOf('sink'), { loose: false })
    f.add('catalog_plate', [9, 0, 9], itemOf('kitchen_plate', { catalogId: 'plate', wash: { dirt: dirtHook } }))
    const drawn = boxMesh(0.2)
    drawn.position.set(0, 0.8, 0)
    drawn.userData.contents = { object: 'sink', container: 'basin', slot: 1, item: 'plate', qty: 1, data: { dirt: 0.9 } }
    sink.so.root.add(drawn)
    const host = createRoomItems(f.deps).hostFor('sink')
    const key = `${CONTENTS_ID_PREFIX}sink/basin/1`
    expect(host.holdItem(key)).toBe(true)
    expect(drawn.parent).toBeNull()
    const made = f.held
    expect(made).toMatch(/^kitchen_plate_/)
    expect(dirtHook).toHaveBeenCalledWith(expect.anything(), 0.9)
    expect(f.entries.get(made ?? '')?.so.root.position.y).toBeCloseTo(0.7)
    expect(host.playUse('wash_dishes', key)).toBe(true)
    expect(f.deps.playPose).toHaveBeenCalledWith(expect.objectContaining({ id: 'wash_dishes' }), f.entries.get(made ?? '')?.so.root, null)
    expect(host.placeItem(key, [0.5, 0.9, 0])).toBe(true)
    expect(f.deps.placeHeld).toHaveBeenCalledWith([0.5, 0.9, -1])
    expect(host.playUse('no_such_use')).toBe(false)
  })

  it('puts a loose item still at a point of the asking object', () => {
    const f = fixture()
    f.add('sink', [1, 0, -1], itemOf('sink'), { loose: false })
    const cup = f.add('cup', [0, 1, -1], itemOf('cup'))
    const host = createRoomItems(f.deps).hostFor('sink')
    expect(host.placeItem('cup', [0, 0.9, 0.2])).toBe(true)
    expect(cup.so.root.position.toArray()).toEqual([1, 0.9, -0.8])
    expect(cup.piece?.sleeping).toBe(true)
    expect(f.deps.world.setTransform).toHaveBeenCalled()
  })

  it('does not offer a mug with things standing in it as a cup', () => {
    const f = fixture()
    const mug = f.add('mug', [0, 1, -0.5], itemOf('mug', { fluid: { container: CUP_SPEC } }), { size: 0.12 })
    const brush = boxMesh(0.01)
    brush.position.set(0, 0.02, 0)
    brush.userData.contents = { object: 'mug', container: 'inside', slot: 0, item: 'toothbrush', qty: 1 }
    mug.so.root.add(brush)
    f.add('cup', [0, 1, -1.5], itemOf('cup', { fluid: { container: CUP_SPEC } }))
    const host = createRoomItems(f.deps).hostFor('cup')
    expect(host.itemAt(['mug', 'cup'])?.objectId).toBe('cup')
    brush.removeFromParent()
    expect(host.itemAt(['mug', 'cup'])?.objectId).toBe('mug')
  })

  it('forgets what it kept of an item that left the room', () => {
    const f = fixture()
    f.add('plate', [0, 1, -1], itemOf('plate'))
    const items = createRoomItems(f.deps)
    items.setDirt('plate', 0.5)
    f.entries.delete('plate')
    f.add('plate', [0, 1, -1], itemOf('plate'))
    expect(items.hostFor('plate').itemAt(['plate'])?.dirt).toBe(0)
  })
})
