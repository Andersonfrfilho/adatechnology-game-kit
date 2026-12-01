import { defineConfig } from 'vitest/config'
import { BaseSequencer } from 'vitest/node'
import type { TestSpecification } from 'vitest/node'

import { shardByDuration } from '../../test-support/weighted-sequencer.mjs'
import { MAX_TEST_FORKS } from '../../test-support/max-forks'

// CI's shards are dealt by the seconds each file took there (test-support/weighted-sequencer.mjs), not by the hash of the path
class WeightedSequencer extends BaseSequencer {
  override shard(files: TestSpecification[]): Promise<TestSpecification[]> {
    return Promise.resolve(shardByDuration(files, this.ctx.config))
  }
}

// Forks (processes, never threads: a threaded worker missed its heartbeat while the golden loops held it for seconds with the workspace testing in parallel).
// One fork for every file took ~17 min; MAX_TEST_FORKS (six here) take 5 to 6.
export default defineConfig({
  test: { sequence: { sequencer: WeightedSequencer }, environment: 'node', include: ['tests/**/*.test.ts'], setupFiles: ['../../test-support/yield-between-tests.ts', 'tests/setup.ts', 'tests/setup-physics.ts'], testTimeout: 120000, pool: 'forks', poolOptions: { forks: { maxForks: MAX_TEST_FORKS, minForks: 1 } } },
})
