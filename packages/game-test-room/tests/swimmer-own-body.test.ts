import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { KIT_WORLD, createPhysicsLoop } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'

import { createPlayer } from '../src/player'
import { createSwimming } from '../src/swimming'
import { reachRoomOf } from '../src/reach-room'

const FRAME = 1 / 60
const DEEP = { level: 0, depth: 3 }

describe('the swimmer floats in the world as a body of the player: its own queries leave it out', () => {
  it('a shot down from the eyes of a body afloat does not meet its own float body; the body is the player\'s own while it floats, and only then', { timeout: 60000 }, async () => {
    const world = (await createJoltEngine()).createWorld({ ...KIT_WORLD })
    const loop = createPhysicsLoop(world)
    const player = createPlayer(THREE, {
      camera: new THREE.PerspectiveCamera(),
      dom: document.createElement('div'),
      colliders: [],
      limit: 50,
      start: [0, -1.5, 0],
      hooks: { primaryDown: () => undefined, primaryUp: () => undefined, secondary: () => undefined, key: () => undefined, wheel: () => undefined },
    })
    try {
      const swimming = createSwimming({ player, physics: () => ({ loop, world: loop.world }), waterAt: () => DEEP, floorAt: () => -3 })
      expect(player.ownBodies()).toHaveLength(0)
      for (let i = 0; i < 120; i++) {
        swimming.update(FRAME)
        loop.step(FRAME)
      }
      expect(swimming.step?.mode).toBe('surface')
      const own = player.ownBodies()
      expect(own).toHaveLength(1)
      const eye = [player.position[0], player.position[1] + 1.7, player.position[2]] as const
      // a shot down from the eyes goes through the float body, which lies right under them: it hits it unless the player's own bodies are left out
      expect(world.rayFirst([eye[0], eye[1], eye[2]], [0, -1, 0], 3)?.body).toBe(own[0])
      expect(world.rayFirst([eye[0], eye[1], eye[2]], [0, -1, 0], 3, { ignore: player.ownBodies() })?.body).not.toBe(own[0])
      // the room's own reach query leaves it out too
      expect(reachRoomOf({ physics: world, renderer: { solidsNear: () => [] }, own }).solidAt(eye, 0.1)).toBe(false)
      swimming.release()
      expect(player.ownBodies()).toHaveLength(0)
    } finally {
      world.dispose()
    }
  })
})
