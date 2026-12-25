import { defineConfig } from 'vitest/config'
import { BaseSequencer } from 'vitest/node'
import type { TestSpecification } from 'vitest/node'

import { shardByDuration } from '../../test-support/weighted-sequencer.mjs'

// CI's shards are dealt by the seconds each file took there (test-support/weighted-sequencer.mjs), not by the hash of the path
class WeightedSequencer extends BaseSequencer {
  override shard(files: TestSpecification[]): Promise<TestSpecification[]> {
    return Promise.resolve(shardByDuration(files, this.ctx.config))
  }
}

export default defineConfig({
  test: {
    sequence: { sequencer: WeightedSequencer },
    environment: 'happy-dom',
    include: ['tests/**/*.test.ts'],
    // the scene and audio goldens build whole weapons: 5 s is too little on a loaded machine
    testTimeout: 30000,
    // yields to the event loop after each test so the worker keeps talking to vitest (see the files: the reply to a long test comes after a 100 ms throttle, so one turn of the loop is not enough)
    setupFiles: ['../../test-support/yield-between-tests.ts', 'tests/support/yield-after-test.ts', '../../test-support/canvas-2d.ts', 'tests/support/room-physics.ts'],
  },
})
