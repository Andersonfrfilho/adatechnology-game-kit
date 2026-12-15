// The ground clips of the mannequin area (crouch, kneel, sit: game-characters `skeleton.ground`), recorded in the browser like mannequin.mjs: the man, the woman and the child of the
// grid side by side, each posture in the middle of its hold, from the front, the side and three quarters (CLAUDE.md §5). The room has one camera, a debug one: there is no first
// person in this area. Prints go to examples/characters-test-area/shots/ground/ (or GROUND_OUT).
// Run: node build.mjs && node ground.mjs (test.mjs runs it at the end unless SKIP_MANNEQUIN=1 or SKIP_GROUND=1). Software GL, file:// with the network blocked.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.GROUND_OUT ?? join(here, 'shots/ground')
if (!existsSync(page)) {
  console.log('ground: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('ground: playwright not found: skipped')
  process.exit(0)
}

/** The middle of each clip's hold, seconds, for a body under 50 (no time scaling): the stand's 0.6 s, the moves down, then half the hold (`GROUND_CLIPS`). */
const HOLDS = /** @type {[string, number][]} */ ([
  ['crouch_half', 0.6 + 0.9 + 1],
  ['squat_full', 0.6 + 1.2 + 1],
  ['kneel_one', 0.6 + 1.3 + 1],
  ['kneel_both', 0.6 + 1.3 + 0.9 + 1],
  ['sit_cross', 0.6 + 1.2 + 1.2 + 1.5],
  ['sit_long', 0.6 + 1.2 + 1.3 + 1.5],
])
/** The yaw of each view: the camera looks along -z from +z; the bodies turn, the camera stays. */
const VIEWS = /** @type {[string, number][]} */ ([['front', 0], ['side', -Math.PI / 2], ['three-quarter', -Math.PI / 4]])
const BODIES = ['average_m', 'average_f', 'child']

const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area' })
const { page: tab } = opened
/** @type {string[]} */
const written = []
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)
/** The camera at `target`, looking along -z, far enough that `span` metres of height fill the frame at `fov` degrees. @param {number[]} target @param {number} span @param {number} fov */
const frame = async (target, span, fov) => {
  const distance = span / 2 / Math.tan((fov * Math.PI) / 360)
  await run(([e, t, f]) => /** @type {any} */ (window).__testRoom.setDebugCamera({ position: e, target: t, fov: f }), [[target[0], target[1], target[2] + distance], target, fov])
  await tab.waitForTimeout(700)
}

try {
  await run((id) => {
    const room = /** @type {any} */ (window).__testRoom
    room.clear()
    room.openArea(id)
    const canvas = document.querySelector('canvas')
    const app = document.getElementById('app')
    if (app) for (const element of app.querySelectorAll('*')) if (element !== canvas && !element.contains(canvas)) /** @type {HTMLElement} */ (element).style.visibility = 'hidden'
    if (room.paused) room.resume()
    room.environment.set({ nightFactor: 0, rain: 0, windX: 0, windZ: 0, windSpeed: 0, gust: 0, wetness: 0 })
  }, 'mannequin_area')
  await tab.waitForTimeout(2000)
  // the three bodies in the row, playing the clip with the stage (which stays hidden)
  await run((ids) => { const m = /** @type {any} */ (window).__mannequin; m.setStageVisible(false); m.setRowVisible(true); m.setRowPlays(true); m.arrange(ids, 1.3) }, BODIES)
  for (const [id, seconds] of HOLDS) {
    await run(([s, t]) => { const m = /** @type {any} */ (window).__mannequin; m.select(s); m.seek(t) }, [id, seconds])
    await tab.waitForTimeout(500)
    for (const [view, yaw] of VIEWS) {
      await run((y) => /** @type {any} */ (window).__mannequin.turn(y), yaw)
      await frame([0, 0.55, 0], 1.6, 14)
      const file = `${id}-${view}.png`
      await tab.screenshot({ path: join(out, file) })
      written.push(file)
    }
  }
  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`ground: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, 'index.json'), `${JSON.stringify({ files: written }, null, 2)}\n`)
  console.log(`ground: ${written.length} prints in ${out}`)
} finally {
  await opened.browser.close()
}
