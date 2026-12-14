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

// forks capped: a stands-still file holds up to 4 GB (a tower), one per core would run the machine out of memory
export default defineConfig({
  test: { sequence: { sequencer: WeightedSequencer }, include: ['tests/**/*.test.ts'], setupFiles: ['../../test-support/yield-between-tests.ts'], testTimeout: 60000, pool: 'forks', poolOptions: { forks: { maxForks: MAX_TEST_FORKS, minForks: 1 } } },
})
