// @ts-check
// How CI deals a sharded package's test files to its jobs (test-support/weighted-sequencer.mjs): by the seconds each took there, not by the hash of the path.
import { strict as assert } from 'node:assert'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

import { dealByDuration } from '../../../test-support/weighted-sequencer.mjs'

const ROOT = new URL('../../../', import.meta.url)
/** @type {Record<string, Record<string, number>>} */
const durations = JSON.parse(readFileSync(new URL('test-support/test-durations.json', ROOT), 'utf8'))
const workflow = readFileSync(new URL('.github/workflows/ci.yml', ROOT), 'utf8')
/** @type {Record<string, number>} */
const shards = JSON.parse(workflow.match(/^\s*SHARDS: '([^']*)'$/m)?.[1] ?? '{}')

/** @param {string} pkg @returns {string[]} */
const testFiles = (pkg) =>
  readdirSync(new URL(`packages/${pkg.replace('@adatechnology/', '')}/tests/`, ROOT), { recursive: true })
    .map(String)
    .filter((file) => file.endsWith('.test.ts'))
    .map((file) => `tests/${file.split('\\').join('/')}`)

test('every file goes to exactly one shard, and every job deals the same hands', () => {
  const files = ['tests/a.test.ts', 'tests/b.test.ts', 'tests/c.test.ts', 'tests/d.test.ts', 'tests/e.test.ts']
  const seconds = { 'tests/a.test.ts': 300, 'tests/b.test.ts': 290, 'tests/c.test.ts': 280, 'tests/d.test.ts': 10 }
  const dealt = dealByDuration(files, seconds, 3)
  assert.deepEqual(dealt.flat().sort(), files)
  assert.deepEqual(dealByDuration([...files].reverse(), seconds, 3), dealt)
  // the three heavy files in three shards: the hash blocks of vitest put neighbours together whatever they cost
  assert.deepEqual(dealt.map((shard) => shard.filter((file) => (seconds[/** @type {keyof typeof seconds} */ (file)] ?? 0) > 100).length), [1, 1, 1])
})

test('each sharded package of ci.yml has its files timed, and no shard is over its share by more than its heaviest file', () => {
  assert.ok(Object.keys(shards).length >= 5, 'SHARDS lists the sharded packages')
  for (const [pkg, count] of Object.entries(shards)) {
    const seconds = durations[pkg]
    assert.ok(seconds, `${pkg} is in SHARDS but test-support/test-durations.json has no times for it: node tools/ci/weights.mjs --update <run-id> ...`)
    const files = testFiles(pkg)
    const cost = (/** @type {string} */ file) => seconds[file] ?? 5
    const total = files.reduce((sum, file) => sum + cost(file), 0)
    const heaviest = Math.max(...files.map(cost))
    for (const shard of dealByDuration(files, seconds, count)) {
      const time = shard.reduce((sum, file) => sum + cost(file), 0)
      assert.ok(time <= Math.max(heaviest, total / count + heaviest), `${pkg}: a shard of ${Math.round(time)} s for a share of ${Math.round(total / count)} s`)
    }
  }
})
