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
  // Heavy 3D geometry suites thrash CPU/GC at full core count and stretch synchronous calls past vitest's 60 s onTaskUpdate RPC timeout.
  test: { sequence: { sequencer: WeightedSequencer }, include: ['tests/**/*.test.ts'], setupFiles: ['../../test-support/yield-between-tests.ts', 'tests/setup.ts', 'tests/support/room-physics.ts'], testTimeout: 120000, poolOptions: { threads: { maxThreads: 4 }, forks: { maxForks: 4 } } },
})
