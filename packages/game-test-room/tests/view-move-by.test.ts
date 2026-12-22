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
  /** How far (m) the player goes when a module moves it `step` a frame for `steps` frames (1 cm, a second), as it is right after the last one, a wall `wallAt` metres ahead or a walker of a street standing `walkerAt` metres ahead (none left out). */
  const push = async (from: number, wallAt?: number, walkerAt?: number, { steps = 60, step = 0.01 } = {}): Promise<number> => {
    const world = (await createJoltEngine()).createWorld({ ...KIT_WORLD })
    const room = makeRoom({ physics: createPhysicsLoop(world) })
    try {
      if (wallAt !== undefined) expect(room.loadModule(wallModule(from + wallAt)).problems).toEqual([])
      room.look([from, 1.6, 0], [from, 1.6, -3])
      room.update(1 / 60)
      if (walkerAt !== undefined) world.createCharacter({ position: [from + walkerAt, 0, 0], radius: 0.25, halfHeight: 0.6, mass: 75, strength: 400, shadow: 'character' })
      for (let f = 0; f < steps; f++) {
        if (f > 0) room.update(1 / 60)
        room.viewControl.moveBy(step, 0)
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

  it('stops at a walker of the street, never put inside it; already against one it still goes away', async () => {
    // the shoulders touch at 0.8 - 0.25 - 0.3 m; one long step (a slow frame) is not mended by the engine's own sweep of the frames after it
    for (const long of [{ steps: 1, step: 0.4 }, { steps: 60, step: 0.01 }]) {
      const stopped = await push(0, undefined, 0.8, long)
      expect(stopped).toBeGreaterThan(0.15)
      expect(stopped).toBeLessThan(0.26)
    }
    expect(await push(0, undefined, -0.4)).toBeGreaterThan(0.55)
  }, 60_000)
})
