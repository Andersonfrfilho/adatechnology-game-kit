// @ts-check
import { readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

/**
 * Seconds each test file took on CI, by package and by path from the package's folder (`node tools/ci/weights.mjs --update <run-id> ...` rewrites it from the job logs).
 * A file not listed weighs `UNKNOWN_SECONDS`.
 */
const DURATIONS = new URL('./test-durations.json', import.meta.url)
const UNKNOWN_SECONDS = 5

/** @param {string} root @returns {Record<string, number>} */
const durationsOf = (root) => {
  /** @type {{ name: string }} */
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  /** @type {Record<string, Record<string, number>>} */
  const durations = JSON.parse(readFileSync(DURATIONS, 'utf8'))
  return durations[pkg.name] ?? {}
}

/**
 * Deals the files out to `count` shards by the time each took on CI: the slowest first, each into the shard with the least time so far (ties by path, so every job of
 * the matrix, which runs this on the same checkout, deals the same hands). Vitest's own `--shard` sorts the files by the hash of their path and cuts them into blocks of
 * the same number of files, whatever they cost: three of the heaviest files of game-floorplan-three fell in one block (11 min) while the next took 1.
 * @param {readonly string[]} files
 * @param {Readonly<Record<string, number>>} seconds
 * @param {number} count
 * @returns {string[][]}
 */
export function dealByDuration(files, seconds, count) {
  /** @type {{ total: number, files: string[] }[]} */
  const shards = Array.from({ length: count }, () => ({ total: 0, files: [] }))
  const weighed = files.map((file) => ({ file, cost: seconds[file] ?? UNKNOWN_SECONDS })).sort((a, b) => b.cost - a.cost || a.file.localeCompare(b.file))
  for (const { file, cost } of weighed) {
    const lightest = shards.reduce((low, shard) => (shard.total < low.total ? shard : low))
    lightest.files.push(file)
    lightest.total += cost
  }
  return shards.map((shard) => shard.files)
}

/**
 * The files of shard `index` of `count` (vitest's `--shard=index/count`), dealt by recorded duration: what a package's sequencer answers from `shard` (its
 * `vitest.config.ts`, a `BaseSequencer` whose order inside a shard stays vitest's, slowest and failed first).
 * @template {{ readonly moduleId: string }} Spec
 * @param {readonly Spec[]} files
 * @param {{ readonly root: string, readonly shard?: { readonly index: number, readonly count: number } | undefined }} config
 * @returns {Spec[]}
 */
export function shardByDuration(files, config) {
  const shard = config.shard
  if (!shard) return [...files]
  /** @param {Spec} spec */
  const pathOf = (spec) => relative(config.root, spec.moduleId).split('\\').join('/')
  const mine = new Set(dealByDuration(files.map(pathOf), durationsOf(config.root), shard.count)[shard.index - 1])
  return files.filter((spec) => mine.has(pathOf(spec)))
}
