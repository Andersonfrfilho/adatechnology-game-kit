// Rule 5 for handguns: one pistol and one revolver in the hand, first and third person, as strips of frames of the reload from empty, the shots (revolver: the cylinder and the hammer
// between them), the aim down the sights, the hand weapon put away and drawn again, and standing and walking with the aim high, level and low.
// Prints go to examples/weapons-test-area/shots/handguns (the PNGs are not tracked). Run: node build.mjs && node handguns-test.mjs [weapon,weapon] [scenario,scenario]
// The scenarios: reload, shots, aim, holster, poses. The weapons default to a pistol and a revolver of the catalogue.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'
import { writeStrip } from '../../tools/check-area/phase-zero.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-armas.html')
if (!existsSync(page)) throw new Error('dist/sala-armas.html missing: run node build.mjs (and build examples/test-room first)')
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) throw new Error('playwright not found')

const out = join(here, 'shots/handguns')
mkdirSync(out, { recursive: true })
const [weaponArg, scenarioArg] = process.argv.slice(2)
const weapons = (weaponArg ?? 'fn_five_seven,colt_python').split(',')
const scenarios = (scenarioArg ?? 'reload,shots,aim,holster,poses').split(',')
/** The aim point's rise over 10 m for the scenarios that look at the hands (a gun held at the hip is under the view looking level). */
const LOOK_DOWN = -12
const CELL = 560
/** Steps of the fixed clock between two frames of a strip (a step is 1/60 s). */
const GAP = 12

const opened = await openRoomPage({ chromium, pageFile: page })
const { page: tab, context } = opened

/** Runs in the page: puts `weapon` in the hand in `mode`, steady, the room paused. */
async function holdInPage({ weapon, mode, rise }) {
  const room = /** @type {any} */ (window).__testRoom
  room.setDebugCamera(null)
  if (room.paused) room.resume()
  room.environment.set({ nightFactor: 0, rain: 0, windX: 0, windZ: 0, windSpeed: 0, gust: 0, wetness: 0 })
  room.clear()
  room.setCameraMode(mode)
  room.equip(weapon)
  room.waitUntilReady()
  document.querySelectorAll('.tr-root').forEach((node) => { /** @type {HTMLElement} */ (node).style.display = 'none' })
  room.look([0, 1.7, 6], [0, 1.7 + rise, -4])
  for (let frame = 0; frame < 30; frame++) room.update(1 / 60)
  room.pause()
}

/** Runs in the page: `steps` exact steps of the fixed clock, then the room paused again. */
async function stepInPage(steps) {
  const room = /** @type {any} */ (window).__testRoom
  room.resume()
  for (let frame = 0; frame < steps; frame++) room.update(1 / 60)
  room.pause()
  return { ammo: room.tool.ammo, reloading: room.tool.reloading === true }
}

/** Runs in the page: the keys and the mouse as the player presses them. */
async function pressInPage({ code, button }) {
  const room = /** @type {any} */ (window).__testRoom
  room.resume()
  if (code) window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }))
  if (button !== undefined) room.webgl.domElement.dispatchEvent(new MouseEvent('mousedown', { button, cancelable: true, bubbles: true }))
  room.pause()
}
async function releaseInPage({ code, button }) {
  const room = /** @type {any} */ (window).__testRoom
  room.resume()
  if (code) window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }))
  if (button !== undefined) room.webgl.domElement.dispatchEvent(new MouseEvent('mouseup', { button, cancelable: true, bubbles: true }))
  room.pause()
}

async function fireInPage() {
  const room = /** @type {any} */ (window).__testRoom
  room.resume()
  const status = room.use()
  room.pause()
  return String(status)
}

async function emptyInPage() {
  const room = /** @type {any} */ (window).__testRoom
  room.resume()
  for (let n = 0; room.tool.ammo > 0 && n < 200; n++) {
    room.use()
    for (let frame = 0; frame < 14; frame++) room.update(1 / 60)
  }
  for (let frame = 0; frame < 90; frame++) room.update(1 / 60)
  room.pause()
}

/** The weapon in the hand and the view settled: the area's loading card (it opens again after a clear) gone. */
const hold = async (args) => {
  await tab.evaluate(holdInPage, args)
  await tab.waitForFunction(() => !document.body.innerText.includes('Abrindo'), null, { timeout: 120000 })
  await tab.evaluate(stepInPage, 30)
}
const step = (steps) => tab.evaluate(stepInPage, steps)
/** The part of the 1600 x 900 view that holds the weapon and the hands (first person: below the middle, third: the body in the middle). */
const CLIPS = { first: { x: 350, y: 250, width: 900, height: 650 }, third: { x: 450, y: 150, width: 700, height: 570 } }
let currentMode = 'first'
const shoot = async (label) => {
  await tab.waitForTimeout(250)
  return { png: await tab.screenshot({ clip: CLIPS[currentMode] }), label }
}
const strip = async (file, frames, columns) => {
  const written = await writeStrip({ context, frames, file: join(out, `${file}.png`), columns, cellWidth: CELL })
  console.log(`${file}.png ${written.width}px ${frames.length} frames`)
}

/** `count` frames, `GAP` steps apart, from where the room is now. */
async function frames(count, label, first = true) {
  const list = []
  for (let at = 0; at < count; at++) {
    if (at > 0 || !first) await step(GAP)
    list.push(await shoot(`${label} +${(at * GAP) / 60 + (first ? 0 : GAP / 60)}s`))
  }
  return list
}

for (const weapon of weapons) {
  for (const mode of ['first', 'third']) {
    const name = `${weapon}-${mode}`
    currentMode = mode
    if (scenarios.includes('reload')) {
      await hold({ weapon, mode, rise: LOOK_DOWN })
      await tab.evaluate(emptyInPage)
      await shoot('empty').then((frame) => strip(`${name}-0-empty`, [frame], 1))
      await tab.evaluate(pressInPage, { code: 'KeyR' })
      await strip(`${name}-1-reload`, await frames(12, 'reload', false), 4)
    }
    if (scenarios.includes('shots')) {
      await hold({ weapon, mode, rise: LOOK_DOWN })
      const list = [await shoot('rest')]
      for (let shot = 1; shot <= 4; shot++) {
        await tab.evaluate(fireInPage)
        await step(4)
        list.push(await shoot(`shot ${shot} +4`))
        await step(40)
        list.push(await shoot(`shot ${shot} settled`))
      }
      await strip(`${name}-2-shots`, list, 3)
    }
    if (scenarios.includes('aim')) {
      await hold({ weapon, mode, rise: 0 })
      const list = [await shoot('hip')]
      await tab.evaluate(pressInPage, { button: 2 })
      await step(60)
      list.push(await shoot('aimed'))
      await tab.evaluate(fireInPage)
      await step(3)
      list.push(await shoot('aimed shot +3'))
      await tab.evaluate(releaseInPage, { button: 2 })
      await strip(`${name}-3-aim`, list, 3)
    }
  }
}
writeFileSync(join(out, 'errors.json'), JSON.stringify({ errors: opened.errors, external: opened.external }, null, 2))
await opened.browser.close()
