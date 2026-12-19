// The body groups of the mannequin area (heights, ages, fat, muscle, and the current row), recorded in the browser: each group's row from the front and from the side, playing the walk
// (a stride, mid stance) and the touch-toes stretch (the middle of the bend), 1600 x 900 each, long lens, the bodies turn and the camera stays.
// Prints go to examples/characters-test-area/shots/mannequin/variacoes/ (or VARIACOES_OUT). Run: node build.mjs && node variacoes.mjs (test.mjs runs it after the mannequin unless SKIP_VARIACOES=1).
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.VARIACOES_OUT ?? join(here, 'shots/mannequin/variacoes')
if (!existsSync(page)) {
  console.log('variacoes: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return undefined } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('variacoes: playwright not found: skipped')
  process.exit(0)
}

const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area' })
const { page: tab } = opened
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)
const FOV = 14
/** The yaw of each side: the camera looks along -z from +z; the left of the body is +x. */
const VIEWS = /** @type {[string, number][]} */ ([['frente', 0], ['lado', -Math.PI / 2]])
/** @type {[string, number][]} the animation and the share of its duration that is printed */
const POSES = [['walk', 0.25], ['touch_toes', 0.5]]
const GROUPS = ['current', 'heights', 'ages', 'fat', 'muscle']
/** @type {string[]} */
const written = []
try {
  await run(() => {
    const room = /** @type {any} */ (window).__testRoom
    room.clear()
    room.openArea('mannequin_area')
    const canvas = document.querySelector('canvas')
    const app = document.getElementById('app')
    if (app) for (const element of app.querySelectorAll('*')) if (element !== canvas && !element.contains(canvas)) /** @type {HTMLElement} */ (element).style.visibility = 'hidden'
    if (room.paused) room.resume()
    room.environment.set({ nightFactor: 0, rain: 0, windX: 0, windZ: 0, windSpeed: 0, gust: 0, wetness: 0 })
  })
  await tab.waitForTimeout(2000)
  for (const group of GROUPS) {
    const count = await run((g) => { const m = /** @type {any} */ (window).__mannequin; m.setGroup(g); m.setStageVisible(false); m.setRowVisible(true); m.setRowPlays(true); m.arrange(m.rowIds, 1.1); return m.row.length }, group)
    // bodies side by side, 1.1 m apart, the camera far enough that the row fills the frame (16:9)
    const spacing = 1.1
    const span = Math.max(3.4, ((count * spacing + 0.6) * 9) / 16)
    for (const [animation, share] of POSES) {
      await run(async ([a, s]) => { const m = /** @type {any} */ (window).__mannequin; m.select(a); await m.ready(); m.setStageVisible(false); m.seek(m.durationOf(a) * s) }, [animation, share])
      for (const [view, yaw] of VIEWS) {
        await run(([y]) => { const m = /** @type {any} */ (window).__mannequin; m.turn(y) }, [yaw])
        const distance = span / 2 / Math.tan((FOV * Math.PI) / 360)
        await run(([d]) => /** @type {any} */ (window).__testRoom.setDebugCamera({ position: [0, 1.05, d], target: [0, 1.05, 0], fov: 14 }), [distance])
        await tab.waitForTimeout(900)
        const file = `${group}-${animation}-${view}.png`
        await tab.screenshot({ path: join(out, file) })
        written.push(file)
      }
    }
  }
  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`variacoes: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, 'index.json'), `${JSON.stringify({ files: written }, null, 2)}\n`)
  console.log(`variacoes: ${written.length} prints in ${out}`)
} finally {
  await opened.browser.close()
}
