// @ts-check
// The falls, the legs of the walking clips (solveRangeClips) and the armed ground clips of the shooting range's bodies solved at build time (solveRangeFalls of game-characters-three): a minute of a processor the page would spend at every opening. Kept in .falls/ by the hash of
// what solves them, so a build that did not change it reads the file. `node range-falls.mjs <sex>` solves one body and prints it; the build runs the two side by side.
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const packages = join(here, '../../packages')
const SOLVER = join(packages, 'game-characters-three/dist/testing.js')
const MOST_BYTES = 64 * 1024 * 1024
const BODIES = ['male', 'female']

/** Everything of the pure package and the list of clips: whatever may change an answer. */
const versionOf = () => {
  const hash = createHash('sha256')
  const dist = join(packages, 'game-characters/dist')
  for (const file of readdirSync(dist).filter((name) => name.endsWith('.js')).sort()) hash.update(readFileSync(join(dist, file)))
  for (const file of ['test-area/mannequin-range-falls.ts', 'test-area/mannequin-avatar.ts', 'runtime/player-mannequin.ts']) hash.update(readFileSync(join(packages, 'game-characters-three/src', file)))
  return hash.digest('hex').slice(0, 16)
}

/** What both bodies need, as the texts of `MannequinRangeOptions.falls` and `clips`.
 * @returns {Promise<{ falls: string; clips: string }>} */
export async function rangeClips() {
  const folder = join(here, '.falls')
  const file = join(folder, `${versionOf()}.json`)
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'))
  const solved = await Promise.all(
    BODIES.map((sex) => new Promise((/** @type {(text: string) => void} */ resolve, reject) => execFile(process.execPath, [fileURLToPath(import.meta.url), sex], { maxBuffer: MOST_BYTES }, (error, out) => (error ? reject(error) : resolve(out))))),
  )
  const bodies = solved.map((one) => JSON.parse(one))
  const texts = { falls: JSON.stringify(Object.assign({}, ...bodies.map(({ falls }) => falls))), clips: JSON.stringify(bodies.flatMap(({ clips }) => clips)) }
  rmSync(folder, { recursive: true, force: true })
  mkdirSync(folder, { recursive: true })
  writeFileSync(file, JSON.stringify(texts))
  return texts
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { solveRangeClips, solveRangeFalls } = await import(pathToFileURL(SOLVER).href)
  const sex = process.argv[2]
  process.stdout.write(`{"falls":${solveRangeFalls(sex)},"clips":${solveRangeClips(sex)}}`)
}
