import { describe, expect, it } from 'vitest'

import { KIT_WORLD, createPhysicsLoop } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'

import { makeRoom } from './helpers'

describe('a room whose physics is a world the host steps itself has no swimmer', () => {
  it('says so when it is made: `swim_unavailable` in the log, with a loop there is none', { timeout: 60000 }, async () => {
    const world = (await createJoltEngine()).createWorld({ ...KIT_WORLD })
    const seam = makeRoom({ physics: world })
    const looped = makeRoom({ physics: createPhysicsLoop((await createJoltEngine()).createWorld({ ...KIT_WORLD })) })
    try {
      expect(seam.log.entries({ type: 'swim_unavailable' })).toHaveLength(1)
      expect(looped.log.entries({ type: 'swim_unavailable' })).toHaveLength(0)
    } finally {
      seam.dispose()
      looped.dispose()
      world.dispose()
    }
  })
})
