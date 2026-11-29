import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { AnimationClipSpec, TestableModule } from '@adatechnology/game-contracts'
import type { ScenarioContext } from '../src'
import { makeRoom } from './helpers'

/** A gate: two posts and a door 1 m wide between them, hinged on the left post, that swings out toward +z. */
const OPEN: AnimationClipSpec = { id: 'open_door', duration: 1, keys: [{ t: 0, parts: { door: { rotation: [0, 0, 0] } } }, { t: 1, parts: { door: { rotation: [0, -1.6, 0] } } }] }
const gate: TestableModule<ScenarioContext> = {
  id: 'gates',
  name: 'Gates',
  group: 'Gates',
  scenarios: () => [],
  items: () => [
    {
      id: 'gate',
      name: 'Gate',
      movable: false,
      animations: [OPEN],
      build: (T) => {
        const three = T as typeof THREE
        const g = new three.Group()
        for (const x of [-0.6, 0.6]) {
          const post = new three.Mesh(new three.BoxGeometry(0.2, 2, 0.2), new three.MeshStandardMaterial())
          post.position.set(x, 1, 0)
          g.add(post)
        }
        const door = new three.Group()
        door.name = 'door'
        door.position.set(-0.5, 1, 0)
        const leaf = new three.Mesh(new three.BoxGeometry(1, 1.9, 0.04), new three.MeshStandardMaterial())
        leaf.position.set(0.5, 0, 0)
        door.add(leaf)
        g.add(door)
        return g
      },
      spec: {
        name: 'gate',
        parts: [
          { id: 'post_l', material: 'steel', mass: 30, shape: { kind: 'box', size: [0.2, 2, 0.2] }, position: [-0.6, 1, 0] },
          { id: 'post_r', material: 'steel', mass: 30, shape: { kind: 'box', size: [0.2, 2, 0.2] }, position: [0.6, 1, 0] },
          { id: 'door', material: 'steel', mass: 15, shape: { kind: 'box', size: [1, 1.9, 0.04] }, position: [-0.5, 1, 0] },
        ],
        joints: [{ id: 'hinge', a: 'post_l', b: 'door', kind: 'hinge' }],
        fixed: true,
      },
    },
  ],
}

/** A doorway with no door: two posts, a low sill on the floor (a shower tray's edge, 7 cm) and a header over the head, all one fixed object. */
const doorway: TestableModule<ScenarioContext> = {
  id: 'doorways',
  name: 'Doorways',
  group: 'Doorways',
  scenarios: () => [],
  items: () => [
    {
      id: 'doorway',
      name: 'Doorway',
      movable: false,
      build: (T) => {
        const three = T as typeof THREE
        const g = new three.Group()
        const box = (w: number, h: number, d: number, x: number, y: number, name: string) => {
          const m = new three.Mesh(new three.BoxGeometry(w, h, d), new three.MeshStandardMaterial())
          m.position.set(x, y, 0)
          m.name = name
          g.add(m)
        }
        box(0.2, 2.1, 0.2, -0.6, 1.05, 'post_l')
        box(0.2, 2.1, 0.2, 0.6, 1.05, 'post_r')
        box(1, 0.07, 0.6, 0, 0.035, 'sill')
        box(1, 0.05, 0.2, 0, 2.075, 'header')
        return g
      },
      spec: {
        name: 'doorway',
        parts: [
          { id: 'post_l', material: 'steel', mass: 30, shape: { kind: 'box', size: [0.2, 2.1, 0.2] }, position: [-0.6, 1.05, 0] },
          { id: 'post_r', material: 'steel', mass: 30, shape: { kind: 'box', size: [0.2, 2.1, 0.2] }, position: [0.6, 1.05, 0] },
          { id: 'sill', material: 'ceramic', mass: 20, shape: { kind: 'box', size: [1, 0.07, 0.6] }, position: [0, 0.035, 0] },
          { id: 'header', material: 'steel', mass: 5, shape: { kind: 'box', size: [1, 0.05, 0.2] }, position: [0, 2.075, 0] },
        ],
        joints: [
          { id: 'a', a: 'post_l', b: 'sill', kind: 'weld' },
          { id: 'b', a: 'post_r', b: 'sill', kind: 'weld' },
          { id: 'c', a: 'post_l', b: 'header', kind: 'weld' },
          { id: 'd', a: 'post_r', b: 'header', kind: 'weld' },
        ],
        fixed: true,
      },
    },
  ],
}

const run = (room: ReturnType<typeof makeRoom>, seconds: number): void => {
  for (let i = 0; i < seconds * 60; i++) room.update(1 / 60)
}

describe('a door of a fixed object collides where it is now', () => {
  it('swung open, it no longer stops the player where it stood closed: the player walks through the doorway', () => {
    const room = makeRoom({ scenery: { table: null, shelf: null } })
    room.loadModule(gate)
    const so = room.spawn('gate', [0, 0, -3], 0)
    room.look([0.1, 1.7, -1.4], [0.1, 1.1, -3])
    room.useLeaf(so.objectId)
    run(room, 4)
    expect(room.leafOpening(so.objectId)).toBe(1)
    room.look([0.1, 1.7, -1.9], [0.1, 1.5, -5])
    room.walk([0.1, 0, -4.2], 3)
    run(room, 4)
    expect(room.playerPosition[2]).toBeLessThan(-3.5)
  })

  it('a low sill and a header over the head make no wall: the player steps over the one and passes under the other', () => {
    const room = makeRoom({ scenery: { table: null, shelf: null } })
    room.loadModule(doorway)
    room.spawn('doorway', [0, 0, -3], 0)
    room.look([0.1, 1.7, -1.9], [0.1, 1.5, -5])
    room.walk([0.1, 0, -4.2], 3)
    run(room, 4)
    expect(room.playerPosition[2]).toBeLessThan(-3.5)
  })
})
