import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { HANDS_TIMING, REACH_POSTURE_SECONDS } from '@adatechnology/game-player'
import type { HostTakenItem, ModuleHost, Vec3 } from '@adatechnology/game-contracts'

import { makeRoom } from './helpers'

/** The longest the body takes to get there first: the longest walk up to it (1.5 s) and the deepest squat. */
const REACH_BODY_SECONDS = 1.5 + REACH_POSTURE_SECONDS.down

const AT: Vec3 = [-2, 1.1, -1]

/** A pair of jeans folded on a shelf, as the houses hand it over (`ModuleHost.takeInHand`). */
const jeans = (position: Vec3 = AT): HostTakenItem => ({
  itemId: 'jeans',
  name: 'Calça jeans',
  position,
  hands: 1,
  physical: { weightKg: 0.6, size: [0.3, 0.06, 0.25] },
  build: (T) => {
    const three = T as typeof THREE
    const root = new three.Group()
    root.add(new three.Mesh(new three.BoxGeometry(0.3, 0.06, 0.25), new three.MeshStandardMaterial()))
    return root
  },
})

/** A room with a module that keeps the host it is lent, as the houses' module does. */
function roomWithHost(maxCarryKg?: number): { room: ReturnType<typeof makeRoom>; host: ModuleHost } {
  const room = makeRoom(maxCarryKg === undefined ? {} : { maxCarryKg })
  let lent: ModuleHost | null = null
  room.loadModule({ id: 'shelf', name: 'Shelf', group: 'Test', items: () => [], attach: (host) => {
      lent = host
      return () => undefined
    },
  })
  if (!lent) throw new Error('the module was not attached')
  return { room, host: lent }
}

describe('an item a module hands over goes to the hand', () => {
  it('the hand closes on it with one hand and the weapon stays in the other', () => {
    const { room, host } = roomWithHost()
    room.setTool('pistol_9mm')
    room.look([AT[0], AT[1] + 0.4, AT[2] + 1], AT)

    expect(host.takeInHand?.(jeans())).toBe(true)
    for (let frame = 0; frame < 5; frame++) room.update(1 / 60)

    const grabs = room.log.entries({ type: 'grab' })
    expect(grabs).toHaveLength(1)
    expect(grabs[0]?.text).toContain('Calça jeans')
    expect(grabs[0]?.data).toMatchObject({ hands: 1 })
    // one hand: nothing put away, nothing dropped, the pistol still in hand
    expect(room.log.entries({ type: 'hands_holster' })).toEqual([])
    expect(room.log.entries({ type: 'hands_drop' })).toEqual([])
    expect(room.tool.def.id).toBe('pistol_9mm')
    // it is held: it can be thrown
    expect(room.throwHeld()).toBe(true)
  })

  it('the hand goes to it first: it is held only once the hand got there and closed on it (CLAUDE.md §18: taking from a drawer or a shelf is seen)', () => {
    const take = (): { room: ReturnType<typeof makeRoom>; host: ModuleHost } => {
      const made = roomWithHost()
      // a body with shoulders, as the room's player has: without one the hands do everything at once (a room with no body to show)
      made.room.setAvatar({ root: new THREE.Group(), update: () => undefined, hand: () => new THREE.Object3D(), shoulder: (side) => new THREE.Object3D().translateX(side === 'R' ? -0.2 : 0.2).translateY(1.4) })
      made.room.look([AT[0], AT[1] + 0.4, AT[2] + 0.9], AT)
      expect(made.host.takeInHand?.(jeans())).toBe(true)
      return made
    }
    // at once, the hand is on its way: nothing is held yet, nothing to throw
    expect(take().room.throwHeld()).toBe(false)
    // once the body stepped up and bent for it (game-player createReachBody, owner 2026-12-08) and the hand has reached it and closed on it (createHeldHands: reach, then close), it is in the hand
    const { room } = take()
    for (let t = 0; t < REACH_BODY_SECONDS + HANDS_TIMING.reach + HANDS_TIMING.close + 0.1; t += 1 / 60) room.update(1 / 60)
    expect(room.throwHeld()).toBe(true)
  })

  it('a second one of the same item is another object of the one catalogue entry', () => {
    const { room, host } = roomWithHost()
    room.look([AT[0], AT[1] + 0.4, AT[2] + 1], AT)
    expect(host.takeInHand?.(jeans())).toBe(true)
    expect(room.throwHeld()).toBe(true)
    expect(host.takeInHand?.(jeans([AT[0] + 0.4, AT[1], AT[2]]))).toBe(true)
    const spawned = room.log.entries({ type: 'spawn' })
    expect(new Set(spawned.map((e) => e.itemId))).toEqual(new Set(['taken_jeans']))
    expect(new Set(spawned.map((e) => e.objectId)).size).toBe(2)
  })

  it('an item a loaded module has in its catalogue is taken as that item, with its liquid, not as a copy of its drawing', () => {
    const room = makeRoom()
    let lent: ModuleHost | null = null
    const cupBox = (T: unknown): unknown => new (T as typeof THREE).Group().add(new (T as typeof THREE).Mesh(new (T as typeof THREE).BoxGeometry(0.08, 0.09, 0.08), new (T as typeof THREE).MeshStandardMaterial()))
    const container = { capacity: 0.3, shape: { kind: 'cylinder' as const, radius: 0.036, height: 0.08 }, opening: 0.036 }
    room.loadModule({
      id: 'goods', name: 'Goods', group: 'Test',
      // the room's own coffee cup and a steel target whose names end the same are other items; the goods cup comes with the liquid it holds
      items: () => [
        { id: 'target_steel_plate', name: 'Chapa', build: cupBox, movable: true },
        { id: 'item_cup', catalogId: 'cup', name: 'Copo', build: cupBox, movable: true, fluid: { container, uses: ['drink'] } },
      ],
      attach: (host) => {
        lent = host
        return () => undefined
      },
    })
    const host = lent as ModuleHost | null
    if (!host) throw new Error('the module was not attached')
    room.look([AT[0], AT[1] + 0.4, AT[2] + 1], AT)
    expect(host.takeInHand?.({ ...jeans(), itemId: 'cup', name: 'Copo' })).toBe(true)
    const spawned = room.log.entries({ type: 'spawn' })
    expect(spawned.map((e) => e.itemId)).toEqual(['item_cup'])
    expect(room.fluids.containers().some((c) => c.capacity === 0.3)).toBe(true)
    })

  it('an item the hand cannot close on is never left lying by the furniture: no object of it stays in the room', () => {
    // a hand that carries next to nothing: the egg carton is too heavy for it
    const { room, host } = roomWithHost(0.001)
    room.look([AT[0], AT[1] + 0.4, AT[2] + 1], AT)
    const heavy: HostTakenItem = { ...jeans(), itemId: 'eggs', name: 'Dúzia de ovos', physical: { weightKg: 0.7, size: [0.3, 0.07, 0.11] } }

    expect(host.takeInHand?.(heavy)).toBe(false)
    for (let frame = 0; frame < 60; frame++) room.update(1 / 60)

    expect(room.log.entries({ type: 'grab' })).toEqual([])
    const spawned = room.log.entries({ type: 'spawn' }).map((e) => e.objectId)
    expect(spawned).toHaveLength(1)
    expect(room.spawned().map((o) => o.objectId)).not.toContain(spawned[0])
  })

  it('taking a second item puts the one in hand away: it is never left hanging in the air where the hand was', () => {
    const { room, host } = roomWithHost()
    room.look([AT[0], AT[1] + 0.4, AT[2] + 1], AT)
    expect(host.takeInHand?.(jeans())).toBe(true)
    const first = room.log.entries({ type: 'spawn' })[0]?.objectId
    expect(host.takeInHand?.(jeans([AT[0] + 0.2, AT[1], AT[2]]))).toBe(true)
    for (let frame = 0; frame < 60; frame++) room.update(1 / 60)

    expect(room.log.entries({ type: 'grab' })).toHaveLength(2)
    // into the bag: out of the world
    expect(room.spawned().map((o) => o.objectId)).not.toContain(first)
  })
})
