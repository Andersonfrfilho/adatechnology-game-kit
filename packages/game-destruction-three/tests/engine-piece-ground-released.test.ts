import * as THREE from 'three'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import { describe, expect, it } from 'vitest'

import { IDLE_UPDATES } from '../src/engine-ground-follow'
import type { PieceBody } from '../src/internal'
import { PieceSystem } from '../src/pieces'

/**
 * CLAUDE.md §8: what leaves the scene is released. The ground a piece lays under its path (three bodies a tile) was kept for good once only pieces had asked for it: a hand that
 * carried a few dozen pieces through a house filled the world's 8192 bodies. A tile nobody asks for goes, one with a piece lying on it stays.
 */
interface Engine {
  readonly tiles: ReadonlyMap<number, unknown>
}

const labOf = async () => {
  const engine = await createJoltEngine()
  const world = engine.createWorld({ fixedStep: 1 / 120, velocityIterations: 20, sleepAfter: 0.5, sleepSpeed: 0.08 })
  const system = new PieceSystem(THREE, { groundAt: () => 0, gravity: 9.81, onHardLanding: () => undefined, scene: new THREE.Scene(), physics: world })
  const tiles = (system as unknown as { engine: Engine }).engine.tiles
  const step = (frames: number): void => {
    for (let i = 0; i < frames; i++) system.update(1 / 60)
  }
  return { world, system, tiles, step }
}

describe('the ground a piece laid is released with the piece', () => {
  it('a piece that flew 60 m and was removed leaves no tile and no body behind', async () => {
    const { world, system, tiles, step } = await labOf()
    const root = new THREE.Object3D()
    root.position.set(0, 1, 0)
    system.create('flier', root, [0.1, 0.1, 0.1], new THREE.Vector3(), 1, [30, 4, 0])
    step(120)
    expect(tiles.size).toBeGreaterThan(10)
    expect(world.bodyCount).toBeGreaterThan(10)
    system.remove('flier')
    step(IDLE_UPDATES + 120)
    expect(tiles.size).toBe(0)
    expect(world.bodyCount).toBe(0)
    world.dispose()
  })

  it('a removed piece written to by a handle still held (a push letting go after a clear) gets no body again (§12: nothing invisible collides)', async () => {
    const { world, system, step } = await labOf()
    const made = (): PieceBody => system.create('held', new THREE.Object3D(), [0.1, 0.1, 0.1], new THREE.Vector3(), 1)
    for (const take of [() => system.remove('held'), () => system.clear()]) {
      const piece = made()
      step(2)
      take()
      piece.held = true
      piece.held = false
      piece.sleeping = false
      step(IDLE_UPDATES + 120)
      expect(world.bodyCount).toBe(0)
    }
    world.dispose()
  })

  it('a piece lying on a tile keeps its ground, and the rest of its path goes', async () => {
    const { world, system, tiles, step } = await labOf()
    const root = new THREE.Object3D()
    root.position.set(0, 1, 0)
    const piece = system.create('flier', root, [0.1, 0.1, 0.1], new THREE.Vector3(), 1, [30, 4, 0])
    step(120)
    const laid = tiles.size
    for (let i = 0; i < 60 && !piece.sleeping; i++) step(60)
    expect(piece.sleeping).toBe(true)
    step(IDLE_UPDATES + 120)
    expect(tiles.size).toBeGreaterThanOrEqual(1)
    expect(tiles.size).toBeLessThan(laid)
    world.dispose()
  })
})
