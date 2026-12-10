import { KIT_WORLD, createPhysicsLoop } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import { afterAll, afterEach } from 'vitest'

import { installRoomPhysics } from '../../../../test-support/room-physics'

// one wasm engine per test file (setupFiles); each room gets its own world, and none outlives the test that made it (`installRoomPhysics`)
const engine = await createJoltEngine()

export const { roomPhysics, suiteRoomPhysics } = installRoomPhysics({ createWorld: () => engine.createWorld({ ...KIT_WORLD }), loopOf: createPhysicsLoop, afterEach, afterAll })
