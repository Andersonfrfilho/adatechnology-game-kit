// A walker pressed into a wall is not standing on it (docs/checklist-ajustes.md 10.18): Jolt calls the wall's foot "steep ground" and the walker took that for
// support, so gravity stopped while it pushed into the wall, and a jump held for a few frames was given again on every frame: the body shot up the face and hung there.
import { describe, expect, it } from 'vitest'

import { KIT_WORLD } from '@adatechnology/game-physics'
import type { PhysicsWorld } from '@adatechnology/game-physics'
import { createJoltEngine } from '../src/index'
import { WALKER, ground } from './scenes'

const H = 1 / 60
const JUMP_SPEED = 3.99

const makeWorld = async (): Promise<PhysicsWorld> => {
  const world = (await createJoltEngine()).createWorld(KIT_WORLD)
  ground(world)
  // a wall 2.7 m high whose face is at x = 0.5, standing on a 2 cm baseboard step at its foot
  world.createBody({ shape: { kind: 'box', half: [0.1, 1.35, 3] }, motion: 'static', position: [0.6, 1.35, 0], user: -1 })
  world.createBody({ shape: { kind: 'box', half: [0.01, 0.05, 3] }, motion: 'static', position: [0.49, 0.05, 0], user: -1 })
  return world
}

describe('a walker pressed into a wall', () => {
  it('is not held up by it: a jump held into the wall rises one jump and falls back to the floor', async () => {
    const world = await makeWorld()
    const walker = world.createCharacter({ ...WALKER, position: [-0.5, 0, 0] })
    const feet = new Float64Array(3)
    let highest = 0
    for (let i = 0; i < 180; i++) {
      // Space held from 0.5 s for six frames, as a key is: the jump is asked on each of them while the walker stands
      if (i >= 30 && i < 36 && world.characterSupported(walker)) world.pushCharacter(walker, [0, WALKER.mass * JUMP_SPEED, 0])
      world.moveCharacter(walker, 3, 0, H)
      world.stepFixed(H)
      world.readCharacter(walker, feet, 0)
      highest = Math.max(highest, feet[1] as number)
    }
    // one jump rises 3.99² / (2 g) = 0.81 m, and the walker is back on the floor, pressed into the wall
    expect(highest).toBeLessThan(0.9)
    expect(feet[1]).toBeLessThan(0.12)
    world.dispose()
  })
})
