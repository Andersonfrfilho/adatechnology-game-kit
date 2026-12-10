import { describe, expect, it, vi } from 'vitest'
import type { DestructibleSpec } from '@adatechnology/game-destruction'
import { createArsenal } from '@adatechnology/game-weapons'

import type { TestRoomItem } from '../src'
import { buildFromSpec } from '../src/build-from-spec'
import { createWeaponThrow } from '../src/weapon-throw'
import type { WeaponThrowHost } from '../src/weapon-throw'
import { demoItems } from './fixtures/demo-items'
import { makeRoom } from './helpers'

type Room = ReturnType<typeof makeRoom>

const PISTOL_SPEC = (): DestructibleSpec => ({
  name: 'Pistol',
  parts: [
    { id: 'slide', material: 'steel', shape: { kind: 'box', size: [0.19, 0.03, 0.026] }, position: [0, 0.11, 0] },
    { id: 'grip', material: 'plastic', shape: { kind: 'box', size: [0.05, 0.1, 0.03] }, position: [-0.06, 0.05, 0] },
  ],
})
/** The world object of the Glock and of the vz. 61, as the weapons' catalogue gives them: items whose `weapon` is the arsenal id. */
const weaponItem = (id: string, weapon: string): TestRoomItem => ({ id, name: weapon, group: 'Items', build: (T) => buildFromSpec(T, PISTOL_SPEC()), spec: PISTOL_SPEC, movable: true, weapon })

const run = (room: Room, seconds: number): void => {
  for (let i = 0; i < Math.round(seconds * 60); i++) room.update(1 / 60)
}
const roomWith = (): Room => {
  const room = makeRoom({ catalog: demoItems('en', [weaponItem('item_glock', 'glock_17'), weaponItem('item_vz61', 'vz61')]), scenery: { table: null, shelf: null } })
  room.look([0, 1.6, 0], [0, 1.4, -5])
  return room
}
const shoot = (room: Room, times: number, use: () => unknown = () => room.use()): void => {
  for (let shot = 0; shot < times; shot++) {
    run(room, 0.4)
    use()
  }
  run(room, 0.4)
}

describe('G with a weapon of the hotbar in hand (owner, 2026-12-07: G did nothing)', () => {
  it.each(['glock_17', 'vz61'])('throws the %s along the aim as its world object, the hand is free, and picking it up gives back its rounds', (weapon) => {
    const room = roomWith()
    room.setTool(weapon)
    shoot(room, 3)
    const rounds = room.tool.ammo
    expect(rounds).toBeLessThan(room.tool.capacity)
    expect(room.throwHeld()).toBe(true)
    expect(room.tool.def.category).toBe('hand')
    const thrown = room.log.entries({ type: 'throw' })
    expect(thrown).toHaveLength(1)
    expect(thrown[0]!.data).toMatchObject({ weapon, rounds })
    const objectId = thrown[0]!.objectId!
    expect(room.world.has(objectId)).toBe(true)
    const start = room.world.state(objectId)!.position[2]
    run(room, 0.2)
    // it flies ahead, down the aim (-z)
    expect(room.world.state(objectId)!.position[2]).toBeLessThan(start - 0.3)
    run(room, 2)
    // a point on it from above (it lies on its side: its parts are off its origin)
    const at = room.world.state(objectId)!.position
    const spots = [-0.15, -0.1, -0.05, 0, 0.05, 0.1, 0.15].flatMap((dx) => [-0.15, -0.1, -0.05, 0, 0.05, 0.1, 0.15].map((dz) => room.world.raycast([at[0] + dx, 1, at[2] + dz], [0, -1, 0], 2)))
    const top = spots.find((hit) => hit?.object === objectId)!.point
    room.look([top[0], 1.0, top[2] + 0.5], [top[0], top[1], top[2]])
    expect(room.inspect()?.objectId).toBe(objectId)
    expect(room.grab()).toBe(true)
    expect(room.tool.def.id).toBe(weapon)
    expect(room.tool.ammo).toBe(rounds)
  })

  it('with a weapon in each hand the right one goes first, then the left one with its own rounds', () => {
    const room = roomWith()
    room.setTool('glock_17')
    expect(room.setOffTool('glock_17')).toBe(true)
    shoot(room, 2, () => room.useOff())
    const left = room.offTool!.ammo
    const right = room.tool.ammo
    expect(left).toBeLessThan(right)
    expect(room.throwHeld()).toBe(true)
    expect(room.offTool).toBeNull()
    expect(room.tool.def.id).toBe('glock_17')
    expect(room.tool.ammo).toBe(left)
    expect(room.throwHeld()).toBe(true)
    expect(room.tool.def.category).toBe('hand')
    expect(room.log.entries({ type: 'throw' }).map((entry) => entry.data?.rounds)).toEqual([right, left])
    expect(room.throwHeld()).toBe(false)
  })
})

describe('G never fails in silence', () => {
  const host = (overrides: Partial<WeaponThrowHost>): WeaponThrowHost & { said: string[] } => {
    const arsenal = createArsenal()
    const said: string[] = []
    return {
      said,
      world: { state: () => undefined, loadObject: () => undefined, setTransform: () => undefined, has: () => false } as unknown as WeaponThrowHost['world'],
      catalog: [],
      loadout: [],
      tools: new Map(),
      carried: { get: () => null, set: () => undefined },
      hands: () => ({ R: { id: 'hand', state: arsenal.create('hand') }, L: null }),
      free: () => undefined,
      release: () => undefined,
      adopt: () => undefined,
      aim: () => ({ origin: [0, 1.6, 0], direction: [0, 0, -1] }),
      feet: () => ({ x: 0, z: 0, yaw: 0 }),
      groundAt: () => 0,
      spawn: () => 'o1',
      redraw: () => undefined,
      pieceOf: () => undefined,
      impulse: () => undefined,
      handPose: () => null,
      instant: () => true,
      emit: () => undefined,
      sound: () => undefined,
      report: () => undefined,
      say: (key, weapon) => void said.push(`${key}:${weapon ?? ''}`),
      ...overrides,
    }
  }

  it('bare hands: the HUD says there is nothing to throw', () => {
    const h = host({})
    expect(createWeaponThrow(h).throw(9)).toBe(false)
    expect(h.said).toEqual(['hud.throw_nothing:'])
  })

  it('a weapon with no world object in the catalogue: the HUD says why, and it stays in hand', () => {
    const arsenal = createArsenal()
    const free = vi.fn()
    const h = host({ hands: () => ({ R: { id: 'glock_17', state: arsenal.create('glock_17') }, L: null }), free })
    expect(createWeaponThrow(h).throw(9)).toBe(false)
    expect(h.said).toEqual(['hud.throw_no_item:glock_17'])
    expect(free).not.toHaveBeenCalled()
  })

  it('with a body, the hand carries the weapon forward first (the thrown move) and the object leaves at the end of it', () => {
    const arsenal = createArsenal()
    const events: unknown[] = []
    const spawned: string[] = []
    const h = host({ hands: () => ({ R: { id: 'glock_17', state: arsenal.create('glock_17') }, L: null }), catalog: [{ id: 'item_glock', weapon: 'glock_17' }], instant: () => false, emit: (event) => void events.push(event), spawn: (itemId) => (spawned.push(itemId), 'o1') })
    const throws = createWeaponThrow(h)
    expect(throws.throw(9)).toBe(true)
    expect(events[0]).toMatchObject({ type: 'holster', weapon: 'glock_17', slot: 'thrown', on: true })
    expect(spawned).toEqual([])
    throws.update(0.5)
    expect(spawned).toEqual(['item_glock'])
  })
})
