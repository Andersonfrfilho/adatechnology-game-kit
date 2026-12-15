// The face of the anatomical mannequin by sex and age (spec 027), recorded in the browser on the empty stage of the mannequin area: an adult man, an adult woman and the child,
// each from the front, three quarters and the side in one sheet (a head close, long lens), bald (the face and the skull alone) and with the body's default cut, and the jaw open
// (`blink_jaw` at its full opening). 1600 x 900 per view, sheets in shots/mannequin-face/ (or FACE_OUT).
// Run: node build.mjs && node mannequin-face.mjs. Software GL, file:// with the network blocked, like the other captures.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.FACE_OUT ?? join(here, 'shots/mannequin-face')
if (!existsSync(page)) {
  console.log('mannequin-face: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('mannequin-face: playwright not found: skipped')
  process.exit(0)
}

const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area' })
const { page: tab } = opened
const WIDTH = 1600
const HEIGHT = 900
/** The yaw of each view: the camera looks along -z from +z; the left of the body is +x. */
const VIEWS = /** @type {[string, number][]} */ ([['front', 0], ['three-quarter', -Math.PI / 4], ['side', -Math.PI / 2]])
/** The bodies of the prints: an adult man, an adult woman and the child. */
const BODIES = ['average_m', 'average_f', 'child']
/** The lens: narrow, from far away, so proportions read like an orthographic view. */
const FOV = 8
/** The second of `blink_jaw` at which the jaw is fully open (its key at 2.4 s holds to 3.6 s) and the lids are open. */
const JAW_OPEN_AT = 3
/** @type {string[]} */
const written = []
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)
/** @param {number[]} target @param {number} span */
const frame = async (target, span) => {
  const distance = span / 2 / Math.tan((FOV * Math.PI) / 360)
  await run(([e, t, f]) => /** @type {any} */ (window).__testRoom.setDebugCamera({ position: e, target: t, fov: f }), [[target[0], target[1], target[2] + distance], target, FOV])
  await tab.waitForTimeout(500)
}
/** The world position of the head of a row body (`row`) or of the stage's. @param {string} id @param {boolean} row */
const headOf = (id, row) =>
  run(([who, inRow]) => {
    const m = /** @type {any} */ (window).__mannequin
    const n = (inRow ? m.row[m.rowIds.indexOf(who)] : m.stage).nodes.get('head')
    const p = n.getWorldPosition(new n.position.constructor())
    return [p.x, p.y, p.z]
  }, [id, row])
/** The three views side by side, one PNG. @param {string} file */
const sheet = async (file) => {
  const clipWidth = Math.round(WIDTH * 0.3)
  const clip = { x: Math.round((WIDTH - clipWidth) / 2), y: 0, width: clipWidth, height: HEIGHT }
  const tiles = []
  for (const [, yaw] of VIEWS) {
    await run((y) => /** @type {any} */ (window).__mannequin.turn(y), yaw)
    await tab.waitForTimeout(250)
    tiles.push((await tab.screenshot({ clip })).toString('base64'))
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
  writeFileSync(join(out, file), Buffer.from(/** @type {string} */ (png), 'base64'))
  written.push(file)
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

  // each body alone on the row: with its default cut (the row draws it), then bald
  for (const id of BODIES) {
    await run(() => { const m = /** @type {any} */ (window).__mannequin; m.setStageVisible(false); m.setRowVisible(true) })
    await run((who) => /** @type {any} */ (window).__mannequin.arrange([who], 0.8, false), id)
    const head = await headOf(id, true)
    await frame([0, head[1] - 0.04, 0], 0.42)
    await sheet(`${id}-hair.png`)
    await run((who) => /** @type {any} */ (window).__mannequin.setRowHair(who, 'none'), id)
    await sheet(`${id}-bald.png`)
  }

  // the jaw open: the stage body, bald, at the full opening of `blink_jaw`
  await run(() => { const m = /** @type {any} */ (window).__mannequin; m.setRowVisible(false); m.setStageVisible(true); m.stage.setLayers({}) })
  for (const id of BODIES) {
    await run(([who, at]) => {
      const m = /** @type {any} */ (window).__mannequin
      m.setBody(who)
      const room = /** @type {any} */ (window).__testRoom
      room.bench('mannequin_area').set('hair', 'none')
      m.select('blink_jaw')
      m.seek(at)
    }, [id, JAW_OPEN_AT])
    await tab.waitForTimeout(500)
    const head = await headOf(id, false)
    await frame([head[0], head[1] - 0.04, head[2]], 0.42)
    await sheet(`${id}-jaw-open.png`)
  }
  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`mannequin-face: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, 'index.json'), `${JSON.stringify({ files: written }, null, 2)}\n`)
  console.log(`mannequin-face: ${written.length} prints in ${out}`)
} finally {
  await opened.browser.close()
}
