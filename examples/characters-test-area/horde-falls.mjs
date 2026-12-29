// @ts-check
// The falls, the crawl and the lying of the mission's dead solved at build time (`solveHordeFalls` of game-characters-three), one process for each kind of body, a few at a time. Kept in
// .falls-horde/ by the hash of what solves them. `node horde-falls.mjs <n>` solves the n-th look and prints it.
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const packages = join(here, '../../packages')
const AT_ONCE = 4
const MOST_BYTES = 64 * 1024 * 1024
// the same as src/zombie-room.js
const LOOKS = 10
const LOOKS_SEED = 84

const looksOf = async () => {
  const { drawUndeadLooks, drawUndeadOutfits } = await import(pathToFileURL(join(packages, 'game-characters-undead/dist/index.js')).href)
  return [...drawUndeadLooks(LOOKS_SEED).slice(0, LOOKS), ...drawUndeadOutfits(LOOKS_SEED)]
}
/** What of a look the falls are solved from: its body. Its colours, its wounds and its clothes change without solving again. */
const bodyOf = (/** @type {Record<string, unknown>} */ { sex, stature, build, age, muscularity }) => ({ sex, stature, build, age, muscularity })
const versionOf = () => {
  const hash = createHash('sha256')
  const dist = join(packages, 'game-characters/dist')
  for (const file of readdirSync(dist).filter((name) => name.endsWith('.js')).sort()) hash.update(readFileSync(join(dist, file)))
  for (const file of ['test-area/horde-falls.ts', 'runtime/player-mannequin.ts']) hash.update(readFileSync(join(packages, 'game-characters-three/src', file)))
  return hash.digest('hex').slice(0, 16)
}

/** @returns {Promise<string>} what every look needs, as the text `readRangeFalls` reads. */
export async function hordeFalls() {
  const version = versionOf()
  const folder = join(here, '.falls-horde', version)
  if (!existsSync(folder)) rmSync(join(here, '.falls-horde'), { recursive: true, force: true })
  mkdirSync(folder, { recursive: true })
  const looks = await looksOf()
  const fileOf = (/** @type {number} */ n) => join(folder, `${createHash('sha256').update(JSON.stringify(bodyOf(looks[n]))).digest('hex').slice(0, 12)}.json`)
  const missing = looks.map((/** @type {unknown} */ _, /** @type {number} */ n) => n).filter((/** @type {number} */ n) => !existsSync(fileOf(n)))
  const worker = async () => {
    for (let n = missing.shift(); n !== undefined; n = missing.shift()) {
      const text = await new Promise((/** @type {(text: string) => void} */ resolve, reject) => execFile(process.execPath, [fileURLToPath(import.meta.url), String(n)], { maxBuffer: MOST_BYTES }, (error, out) => (error ? reject(error) : resolve(out))))
      writeFileSync(fileOf(n), text)
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, worker))
  return JSON.stringify(Object.assign({}, ...looks.map((/** @type {unknown} */ _, /** @type {number} */ n) => JSON.parse(readFileSync(fileOf(n), 'utf8')))))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { solveHordeFalls } = await import(pathToFileURL(join(packages, 'game-characters-three/dist/testing.js')).href)
  process.stdout.write(solveHordeFalls((await looksOf())[Number(process.argv[2])]))
}
