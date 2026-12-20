import * as THREE from 'three'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import type { PhysicsWorld } from '@adatechnology/game-physics'
import { describe, expect, it } from 'vitest'

import { PieceSystem } from '../src/pieces'

/** What the tests read of the system: the grid's builder and query, and the awake list (private to it). */
interface Inside {
  gridSurfaces(): void
  surfacesAt(x: number, z: number): ReadonlyArray<{ readonly body: { readonly objectId: string } }>
  awake: { items: readonly unknown[] }
}

const newWorld = async (): Promise<PhysicsWorld> => (await createJoltEngine()).createWorld({ fixedStep: 1 / 120, velocityIterations: 20, sleepAfter: 1000, sleepSpeed: 0.08 })

const makeSystem = (world: PhysicsWorld): PieceSystem => new PieceSystem(THREE, { groundAt: () => 0, gravity: 9.81, onHardLanding: () => undefined, scene: new THREE.Scene(), physics: world })

const add = (system: PieceSystem, id: string, x: number, y: number, z: number, half = 0.1): void => {
  const root = new THREE.Object3D()
  root.position.set(x, y, z)
  system.create(id, root, [half, half, half], new THREE.Vector3(), 1)
}

/** Every grid cell's answer, as ordered object ids, over the area the pieces fall in. */
const answers = (inside: Inside): string[] => {
  const out: string[] = []
  for (let x = -1; x < 9; x += 0.25) for (let z = -1; z < 9; z += 0.25) out.push(inside.surfacesAt(x, z).map((s) => s.body.objectId).join(','))
  return out
}

describe('the surface grid is written again only when a surface changes cells', () => {
  it('pieces awake and still in their cells cause no remount of the grid', async () => {
    const world = await newWorld()
    const system = makeSystem(world)
    const inside = system as unknown as Inside
    // centres at the middle of a cell (0.5 m) with a circle that stays inside it: a few millimetres of settling never change cells
    for (let i = 0; i < 30; i++) add(system, `still-${i}`, (i % 6) * 1.5 + 0.25, 0.1, Math.floor(i / 6) * 1.5 + 0.25)
    for (let i = 0; i < 60; i++) system.update(1 / 60)
    expect(inside.awake.items.length).toBe(30)
    let remounts = 0
    const original = (system as unknown as { gridSurfaces: () => void }).gridSurfaces.bind(system)
    ;(system as unknown as { gridSurfaces: () => void }).gridSurfaces = (): void => {
      remounts++
      original()
    }
    for (let i = 0; i < 60; i++) system.update(1 / 60)
    expect(inside.awake.items.length).toBe(30)
    expect(remounts).toBe(0)
    world.dispose()
  }, 60_000)

  it('falling pieces: the grid answers every step as one written from scratch', async () => {
    const world = await newWorld()
    const system = makeSystem(world)
    const inside = system as unknown as Inside
    for (let i = 0; i < 24; i++) add(system, `fall-${i}`, 0.3 + (i % 6) * 1.1 + (i % 5) * 0.13, 0.5 + (i % 7) * 0.4, 0.2 + Math.floor(i / 6) * 1.3 + (i % 3) * 0.17, i % 4 === 0 ? 0.3 : 0.12)
    add(system, 'slab', 4, 3, 4, 2.5)
    for (let step = 0; step < 150; step++) {
      system.update(1 / 60)
      const kept = answers(inside)
      inside.gridSurfaces()
      expect(kept).toEqual(answers(inside))
    }
    world.dispose()
  }, 60_000)
})
