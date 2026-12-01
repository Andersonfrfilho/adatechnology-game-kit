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

// Forks: the golden loops keep a worker busy for seconds, and a threaded worker missed its heartbeat. The two VC3 golden files run in their own
// workers, every test yields one turn of the event loop (test-support/yield-between-tests.ts), and CI shards the package (`SHARDS` in .github/workflows/ci.yml).
export default defineConfig({
  test: { sequence: { sequencer: WeightedSequencer }, environment: 'node', include: ['tests/**/*.test.ts'], setupFiles: ['../../test-support/yield-between-tests.ts'], testTimeout: 120000, pool: 'forks', poolOptions: { forks: { maxForks: MAX_TEST_FORKS, minForks: 1 } } },
})
