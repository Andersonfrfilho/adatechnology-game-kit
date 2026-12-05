import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { demoItems } from './fixtures/demo-items'
import { makeRoom } from './helpers'
import { householdArea, runFor } from './support/household-room'
import { roomPhysics } from './support/room-physics'

/**
 * CLAUDE.md §8: what leaves the scene is released. Pieces taken in the hand and thrown lay ground tiles along their path (three bodies each); the world holds 8192 bodies, and the
 * whole-house trials (`?area=house_complete`) ran into the limit when every light piece went through the hands. What a piece lays while it lives goes while it is idle
 * (packages/game-destruction-three/tests/engine-piece-ground-released.test.ts); here the room as a whole gives back every body it made.
 */
const IDLE_SECONDS = 20

describe('the bodies of the world come back to where they were', () => {
  it('pieces taken in the hand and thrown leave nothing behind once the room is cleared', async () => {
    const physics = roomPhysics()
    const room = makeRoom({ physics, scenery: { table: null, shelf: null }, catalog: demoItems('en') })
    const area = await householdArea()
    room.loadModule(area)
    const world = physics.world
    runFor(room, 1)
    const baseline = world.bodyCount
    for (let round = 0; round < 6; round++) {
      const piece = room.spawn('nightstand', [round * 3, 0, -3], 0)
      runFor(room, 0.3)
      room.setTool('hand')
      const centre = new THREE.Box3().setFromObject(piece.root).getCenter(new THREE.Vector3())
      room.look([centre.x, centre.y + 0.5, centre.z + 1.2], [centre.x, centre.y, centre.z])
      runFor(room, 0.1)
      expect(room.grab()).toBe(true)
      runFor(room, 2)
      room.throwHeld(25)
      runFor(room, 2)
    }
    const flying = world.bodyCount
    expect(flying).toBeGreaterThan(baseline)
    room.clear()
    runFor(room, IDLE_SECONDS)
    expect(world.bodyCount).toBeLessThanOrEqual(baseline + 10)
  })

  it('opening an area again does not add bodies', async () => {
    const physics = roomPhysics()
    const room = makeRoom({ physics, scenery: { table: null, shelf: null }, catalog: demoItems('en') })
    const area = await householdArea()
    room.loadModule(area)
    const world = physics.world
    room.openArea(area.id)
    runFor(room, 2)
    const first = world.bodyCount
    room.openArea(area.id)
    runFor(room, 2)
    expect(world.bodyCount).toBe(first)
  })
})
