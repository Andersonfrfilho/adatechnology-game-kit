// @ts-check
// How the hands of the shooting range's bodies close on every handgun of its menu, solved at build time (`writeGrips` of game-characters): up to 0.7 s a gun the page would stand still for at its first draw. Kept in .grips/ by the
// hash of what solves them. `node range-grips.mjs <sex> <R|L>` solves one body and prints it; the build runs the four side by side.
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const packages = join(here, '../../packages')
const MOST_BYTES = 64 * 1024 * 1024
const BODIES = [['male', 'R'], ['male', 'L'], ['female', 'R'], ['female', 'L']]
const SOLVERS = ['game-characters/dist', 'game-characters-three/dist', 'game-weapons/dist', 'game-weapons-three/dist']

const versionOf = () => {
  const hash = createHash('sha256').update(readFileSync(fileURLToPath(import.meta.url)))
  for (const folder of SOLVERS) for (const file of readdirSync(join(packages, folder)).filter((name) => name.endsWith('.js')).sort()) hash.update(readFileSync(join(packages, folder, file)))
  return hash.digest('hex').slice(0, 16)
}

/** The grips of the four bodies as one text for `readGrips`. */
export async function rangeGrips() {
  const folder = join(here, '.grips')
  const file = join(folder, `${versionOf()}.json`)
  if (existsSync(file)) return readFileSync(file, 'utf8')
  const solved = await Promise.all(BODIES.map((body) => new Promise((/** @type {(text: string) => void} */ resolve, reject) => execFile(process.execPath, [fileURLToPath(import.meta.url), ...body], { maxBuffer: MOST_BYTES }, (error, out) => (error ? reject(error) : resolve(out))))))
  const text = JSON.stringify([...new Map(solved.flatMap((one) => JSON.parse(one)).map((entry) => [entry[0], entry])).values()])
  rmSync(folder, { recursive: true, force: true })
  mkdirSync(folder, { recursive: true })
  writeFileSync(file, text)
  return text
}

/** Each gun of the menu in both holds, alone, one in each hand and beside the shield. */
const solve = async (/** @type {string} */ sex, /** @type {string} */ side) => {
  const load = (/** @type {string} */ file) => import(pathToFileURL(join(packages, file)).href)
  const { createMannequinGunner } = await load('game-characters-three/dist/testing.js')
  const { createBodyGuns, createBodyShields } = await load('game-weapons-three/dist/index.js')
  const THREE = await load('game-weapons-three/node_modules/three/build/three.module.js')
  const { skeleton } = await load('game-characters/dist/index.js')
  const guns = createBodyGuns()
  for (const supportGrip of ['wrap', 'under']) for (const shield of supportGrip === 'wrap' ? ['', 'ballistic_shield'] : ['']) {
    const settings = { sex, holster: 'waist', pouch: 'waist', vest: false, supportGrip, finishes: {}, ...(shield ? { shield } : {}) }
    const addObject = (/** @type {string} */ objectId) => ({ objectId, root: new THREE.Group(), remove: () => undefined })
    const gunner = createMannequinGunner(/** @type {any} */ ({ THREE, camera: new THREE.PerspectiveCamera(), side, settings, guns, shields: createBodyShields(/** @type {any} */ (addObject)), player: () => ({ yaw: 0, position: [0, 0, 0], pitch: 0, cameraMode: 'third' }), solve: () => undefined }))
    for (const { id } of guns.handguns()) {
      gunner.carry({ main: { weapon: id, inHand: true, empty: false } })
      if (supportGrip === 'wrap' && !shield) gunner.carry({ main: { weapon: id, inHand: true, empty: false }, second: { weapon: id, inHand: true, empty: false } })
    }
    gunner.dispose()
  }
  return skeleton.writeGrips()
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [sex = 'male', side = 'R'] = process.argv.slice(2)
  process.stdout.write(await solve(sex, side))
}
