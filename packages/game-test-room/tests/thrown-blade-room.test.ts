import { afterEach, describe, expect, it } from 'vitest'
import { THROW_CHARGE, throwSpeedOf } from '@adatechnology/game-weapons'

import type { DestructibleSpec } from '@adatechnology/game-destruction'

import type { TestRoom, TestRoomItem } from '../src'
import { buildFromSpec } from '../src/build-from-spec'
import { demoItems } from './fixtures/demo-items'
import { makeRoom } from './helpers'

// The axe thrown with G in the room (owner, 2026-12-08): it turns end over end and meets the shelf a turn away edge first, bites into its wood and stays there.

/** An axe as a world object: a wooden handle along x and a steel head at +x. */
const AXE_SPEC = (): DestructibleSpec => ({
  name: 'Axe',
  parts: [
    { id: 'handle', material: 'wood_hard', shape: { kind: 'box', size: [0.7, 0.035, 0.035] }, position: [0, 0.02, 0] },
    { id: 'head', material: 'steel', shape: { kind: 'box', size: [0.06, 0.02, 0.16] }, position: [0.32, 0.02, 0.03] },
  ],
})
const AXE_ITEM: TestRoomItem = { id: 'item_axe', name: 'axe', group: 'Items', build: (T) => buildFromSpec(T, AXE_SPEC()), spec: AXE_SPEC, movable: true, weapon: 'axe' }

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
})

describe('an axe thrown at a wooden shelf', () => {
  it('meets it, and bites in when a turn away, edge first', () => {
    const room = makeRoom({ catalog: demoItems('en', [AXE_ITEM]), scenery: { table: null, shelf: null } })
    rooms.push(room)
    const oneTurn = 2 * Math.PI * THROW_CHARGE.armLength
    const shelf = room.spawn('shelf', [0, 0, -oneTurn - 0.4], 0)
    room.look([0, 1.5, 0], [0, 1.2, -oneTurn])
    room.setTool('axe')
    for (let frame = 0; frame < 30; frame++) room.update(1 / 60)
    expect(room.throwHeld(throwSpeedOf(room.tool.mass, 1))).toBe(true)
    for (let frame = 0; frame < 120; frame++) room.update(1 / 60)
    const impacts = room.log.entries({ type: 'impact' }).map((entry) => entry.data?.['target'])
    const lodged = room.log.entries({ type: 'blade_lodged' })
    expect(lodged.length, `the blade bit into the shelf (it struck ${JSON.stringify(impacts)})`).toBe(1)
    expect(lodged[0]!.objectId).toBe(shelf.objectId)
    const axe = room.log.entries({ type: 'throw' })[0]!.objectId!
    const at = [...room.world.state(axe)!.position]
    for (let frame = 0; frame < 60; frame++) room.update(1 / 60)
    const still = room.world.state(axe)!.position
    expect(Math.hypot(still[0] - at[0]!, still[1] - at[1]!, still[2] - at[2]!), 'it stays where it bit in').toBeLessThan(1e-3)
    expect(at[2], 'at the shelf, not on the floor before it').toBeLessThan(-oneTurn + 0.6)
  }, 60000)
})
