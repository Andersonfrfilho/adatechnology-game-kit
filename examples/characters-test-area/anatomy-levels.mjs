// The levels of the anatomical mannequin (spec 027, niveis-musculos-orgaos.md), recorded in the browser: for each level of the slider and each of three bodies (the medium man, the
// medium woman and the child), one sheet of six frames: front, side and back, standing at rest and in the walk. Each body is framed alone, with a long lens, at 1600 x 900 a frame.
// Prints go to examples/characters-test-area/shots/anatomy/ (or ANATOMY_OUT): `<level>-<body>.png`. ANATOMY_LEVELS and ANATOMY_BODIES (comma lists) narrow the run.
// Run: node build.mjs && node anatomy-levels.mjs. Software GL, file:// with the network blocked, like the contact sheets.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.ANATOMY_OUT ?? join(here, 'shots/anatomy')
if (!existsSync(page)) {
  console.log('anatomy-levels: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('anatomy-levels: playwright not found: skipped')
  process.exit(0)
}

const BODIES = (process.env.ANATOMY_BODIES ?? 'average_m,average_f,child').split(',')
const WIDTH = 1600
const HEIGHT = 900
const FOV = 8
/** The yaw of each side: the camera looks along -z from +z; the left of the body is +x. */
const VIEWS = /** @type {[string, number][]} */ ([['front', 0], ['side', -Math.PI / 2], ['back', Math.PI]])
/**
 * The sequence of the moving tiles and the share of it they are taken at: by default the walk at mid-stance of the left leg, the arms apart. ANATOMY_MOTION and ANATOMY_PHASE
 * take another (the guard, a punch at its reach: the muscles' prints in motion, CLAUDE.md §5); the sheet is then `<level>-<body>-<motion>.png`.
 */
const MOTION = process.env.ANATOMY_MOTION ?? 'walk'
const PHASE = Number(process.env.ANATOMY_PHASE ?? 0.3)

const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area' })
const { page: tab } = opened
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)
/** @type {string[]} */
const written = []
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
  const levels = /** @type {string[]} */ (await run(() => /** @type {any} */ (window).__mannequin.levelIds))
  const wanted = process.env.ANATOMY_LEVELS ? process.env.ANATOMY_LEVELS.split(',') : levels
  for (const [levelIndex, level] of levels.entries()) {
    if (!wanted.includes(level)) continue
    await run(async (k) => {
      const m = /** @type {any} */ (window).__mannequin
      m.setLevel(k)
      await Promise.all([...m.row, ...(m.stage ? [m.stage] : [])].map((/** @type {any} */ body) => body.levelReady()))
    }, levelIndex)
    for (const body of BODIES) {
      await run((id) => { const m = /** @type {any} */ (window).__mannequin; m.setStageVisible(false); m.setRowVisible(true); m.arrange([id], 0.8, false) }, body)
      const stature = /** @type {number} */ (await run((id) => { const m = /** @type {any} */ (window).__mannequin; return m.row[m.rowIds.indexOf(id)].root.children.length ? m.statureOf(id) : 0 }, body))
      // ANATOMY_ZOOM="<share of the stature>,<share of the stature>" frames a part: the height of its centre and its span (default the whole body)
      const [centreShare, spanShare] = (process.env.ANATOMY_ZOOM ?? '0.52,1.25').split(',').map(Number)
      const span = stature * /** @type {number} */ (spanShare)
      const centre = stature * /** @type {number} */ (centreShare)
      const distance = span / 2 / Math.tan((FOV * Math.PI) / 360)
      await run(([e, t, f]) => /** @type {any} */ (window).__testRoom.setDebugCamera({ position: e, target: t, fov: f }), [[0, centre, distance], [0, centre, 0], FOV])
      const clipWidth = Math.min(WIDTH, Math.round((HEIGHT * stature * 0.62) / span))
      const clip = { x: Math.round((WIDTH - clipWidth) / 2), y: 0, width: clipWidth, height: HEIGHT }
      const tiles = []
      for (const walking of [false, true]) {
        await run(async ([walk, phase, motion]) => {
          const m = /** @type {any} */ (window).__mannequin
          m.select(motion)
          // a ground clip's keys are solved off the frame: the bodies play it once they are back
          await m.ready()
          // selecting a sequence rebuilds the stage body, visible: hidden again, so only the framed row body is drawn
          m.setStageVisible(false)
          m.setRowPlays(walk)
          m.seek(walk ? m.durationOf(motion) * phase : 0)
        }, [walking, PHASE, MOTION])
        for (const [, yaw] of VIEWS) {
          await run((y) => /** @type {any} */ (window).__mannequin.turn(y), yaw)
          await tab.waitForTimeout(600)
          tiles.push((await tab.screenshot({ clip })).toString('base64'))
        }
      }
      const composer = await opened.context.newPage()
      const png = await composer.evaluate(async (/** @type {string[]} */ data) => {
        const images = await Promise.all(data.map((/** @type {string} */ b64) => new Promise((resolve) => { const image = new Image(); image.onload = () => resolve(image); image.src = `data:image/png;base64,${b64}` })))
        const first = /** @type {HTMLImageElement} */ (images[0])
        const canvas = document.createElement('canvas')
        canvas.width = first.width * images.length
        canvas.height = first.height
        const context = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'))
        images.forEach((image, k) => context.drawImage(/** @type {HTMLImageElement} */ (image), k * first.width, 0))
        return canvas.toDataURL('image/png').split(',')[1]
      }, tiles)
      await composer.close()
      const file = MOTION === 'walk' ? `${level}-${body}.png` : `${level}-${body}-${MOTION}.png`
      writeFileSync(join(out, file), Buffer.from(/** @type {string} */ (png), 'base64'))
      written.push(file)
    }
  }
  console.log(`anatomy-levels: ${written.length} sheets in ${out} (front, side, back at rest, then the same in ${MOTION} at ${PHASE})`)
} finally {
  await opened.browser.close()
}
