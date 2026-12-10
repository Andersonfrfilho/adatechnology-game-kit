// A seat behind a door (the bench of a sauna, reached through its doorway): the hand opens the door before the body goes through, and the body waits on its feet
// until it is open. Before, the seat's way in went straight through the closed leaf ("Sauna: a ação de sentar atravessa a porta em vez de abri-la").
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { AnimationClipSpec, ItemSeat, TestableModule } from '@adatechnology/game-contracts'
import type { DestructibleSpec } from '@adatechnology/game-destruction'
import type { ScenarioContext } from '../src'
import { makeRoom } from './helpers'

const OPEN = 1.4
const DOOR_Z = 0.6
const open: AnimationClipSpec = { id: 'open_door', duration: 1, keys: [{ t: 0, parts: { door: { rotation: [0, 0, 0] } } }, { t: 1, parts: { door: { rotation: [0, -OPEN, 0] } } }] }
/** A cabin 1.2 m deep with its door on the front (+z) and a bench at the back; the way in is the doorway. */
const spec: DestructibleSpec = {
  name: 'cabin',
  parts: [
    { id: 'bench', material: 'mdf', mass: 20, shape: { kind: 'box', size: [1, 0.45, 0.4] }, position: [0, 0.225, -0.4] },
    { id: 'door', material: 'mdf', mass: 12, shape: { kind: 'box', size: [0.7, 1.9, 0.04] }, position: [0, 0.95, DOOR_Z] },
  ],
  joints: [{ id: 'hinge', a: 'bench', b: 'door', kind: 'hinge' }],
}
const seats: ItemSeat[] = [{ id: 'bench', pose: 'sit', pos: [0, 0.45, -0.35], ry: 0, entry: [0, 0, 1.1], exit: [0, 0, 1.1] }]
const cabin: TestableModule<ScenarioContext> = {
  id: 'cabins',
  name: 'Cabins',
  group: 'Cabins',
  items: () => [
    {
      id: 'cabin',
      name: 'Cabin',
      build: (T) => {
        const three = T as typeof THREE
        const g = new three.Group()
        const bench = new three.Mesh(new three.BoxGeometry(1, 0.45, 0.4), new three.MeshStandardMaterial())
        bench.name = 'bench'
        bench.position.set(0, 0.225, -0.4)
        g.add(bench)
        // the door's origin is its hinge, on its left edge
        const door = new three.Group()
        door.name = 'door'
        door.position.set(-0.35, 0.95, DOOR_Z)
        const leaf = new three.Mesh(new three.BoxGeometry(0.7, 1.9, 0.04), new three.MeshStandardMaterial())
        leaf.position.set(0.35, 0, 0)
        door.add(leaf)
        g.add(door)
        return g
      },
      spec,
      movable: false,
      seats,
      animations: [open],
    },
  ],
  scenarios: () => [],
}

describe('a seat behind a door', () => {
  it('the hand opens the door first, and the eye never passes the door while it is closed', () => {
    const room = makeRoom({ scenery: { table: null, shelf: null } })
    room.loadModule(cabin)
    const so = room.spawn('cabin', [0, 0, -4], 0)
    room.look([0, 1.7, -1.8], [0, 1, -4])
    expect(room.sit(so.objectId)).not.toBeNull()
    const doorPlane = -4 + DOOR_Z
    let passedShut = false
    for (let i = 0; i < 6 * 60; i++) {
      room.update(1 / 60)
      if (room.camera.position.z < doorPlane && room.leafOpening(so.objectId, 'door') < 0.9) passedShut = true
    }
    expect(room.leafOpening(so.objectId, 'door')).toBeGreaterThanOrEqual(0.9)
    expect(passedShut, 'the eye went through the closed door').toBe(false)
    // seated on the bench, inside
    expect(room.seat?.seatId).toBe('bench')
    expect(room.camera.position.z).toBeLessThan(doorPlane)
  })
})
