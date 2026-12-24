import { KIT_WORLD, createPhysicsLoop } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import type { TestableModule } from '@adatechnology/game-contracts'
import { describe, expect, it } from 'vitest'

import type { ScenarioContext } from '../src'
import { makeRoom } from './helpers'

/** `viewControl.moveBy` (a body getting up takes the player to where its hips went): over the floor, stopped by what is in the way, inside the arena or in an area laid beyond it. */
const wallModule = (from: number): TestableModule<ScenarioContext> => ({
  id: 'wall_probe',
  name: 'Wall probe',
  group: 'Probe',
  items: () => [],
  attach: (host) => host.addBlocker?.((x, _z, radius) => x + radius > from) ?? (() => undefined),
})

describe('a module moves the player over the floor', () => {
  /** How far (m) the player goes when a module moves it 1 cm a frame for a second, a wall `wallAt` metres ahead (none left out). */
  const push = async (from: number, wallAt?: number): Promise<number> => {
    const world = (await createJoltEngine()).createWorld({ ...KIT_WORLD })
    const room = makeRoom({ physics: createPhysicsLoop(world) })
    try {
      if (wallAt !== undefined) expect(room.loadModule(wallModule(from + wallAt)).problems).toEqual([])
      room.look([from, 1.6, 0], [from, 1.6, -3])
      room.update(1 / 60)
      for (let f = 0; f < 60; f++) {
        const [px, , pz] = room.playerPosition
        const way = room.viewControl.wayOf([px, pz], 0.01, 0)
        expect(room.playerPosition[0]).toBe(px)
        room.viewControl.moveBy(0.01, 0)
        // (the engine keeps places in 32 bits: 40 m out they step by 4 micrometres)
        expect(room.playerPosition[0]).toBeCloseTo(way[0], 5)
        room.update(1 / 60)
      }
      return room.playerPosition[0] - from
    } finally {
      room.dispose()
      world.dispose()
    }
  }

  it.each([['inside the arena', 0], ['beyond its edge', 40]] as const)('%s: all the way on a free floor, up to the wall when there is one', async (_, from) => {
    expect(await push(from)).toBeCloseTo(0.6, 2)
    const stopped = await push(from, 0.6)
    expect(stopped).toBeGreaterThan(0.2)
    expect(stopped).toBeLessThan(0.31)
  }, 60_000)
})
