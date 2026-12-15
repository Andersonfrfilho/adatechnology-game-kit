// The hair cuts of the anatomical mannequin (spec 027), recorded in the browser on the empty stage of the mannequin area: every cut that fits a body, on an adult man, an adult woman and a
// child, from the front, the side and the back in one sheet (a head close, long lens), and the long hair of the woman, the ponytail and the child's pigtails in the toe-touch (the head
// down: the hair falls with gravity). The cuts a body is offered are the ones its selector lists (the `hair` control of the area), read from the bench, not set here. 1600 x 900 per view,
// sheets in shots/mannequin-hair/ (or HAIR_OUT).
// Run: node build.mjs && node mannequin-hair.mjs (test.mjs runs it after the mannequin prints unless SKIP_MANNEQUIN_HAIR=1). Software GL, file:// with the network blocked, like the other captures.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.HAIR_OUT ?? join(here, 'shots/mannequin-hair')
if (!existsSync(page)) {
  console.log('mannequin-hair: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('mannequin-hair: playwright not found: skipped')
  process.exit(0)
}

const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area' })
const { page: tab } = opened
const WIDTH = 1600
const HEIGHT = 900
/** The yaw of each side: the camera looks along -z from +z; the left of the body is +x. */
const VIEWS = /** @type {[string, number][]} */ ([['front', 0], ['side', -Math.PI / 2], ['back', Math.PI]])
/** The bodies of the prints: an adult man, an adult woman and the child. */
const BODIES = ['average_m', 'average_f', 'child']
/** The lens: narrow, from far away, so proportions read like an orthographic view. */
const FOV = 8
/** @type {string[]} */
const written = []
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)
/** @param {number[]} eye @param {number[]} target @param {number} fov */
const look = async (eye, target, fov) => {
  await run(([e, t, f]) => /** @type {any} */ (window).__testRoom.setDebugCamera({ position: e, target: t, fov: f }), [eye, target, fov])
  await tab.waitForTimeout(500)
}
/** The camera at `target`, from the front, far enough that `span` metres of height fill the frame. @param {number[]} target @param {number} span @param {number} fov */
const frame = async (target, span, fov) => {
  const distance = span / 2 / Math.tan((fov * Math.PI) / 360)
  await look([target[0], target[1], target[2] + distance], target, fov)
}
/** The world position of the head of a row body. @param {string} id */
const headOf = (id) => run((who) => { const m = /** @type {any} */ (window).__mannequin; const n = m.row[m.rowIds.indexOf(who)].nodes.get('head'); const p = n.getWorldPosition(new n.position.constructor()); return [p.x, p.y, p.z] }, id)
/** The cuts the area offers the body: the `hair` control after the body is chosen. @param {string} id */
const cutsOf = (id) => run((who) => {
  const bench = /** @type {any} */ (window).__testRoom.bench('mannequin_area')
  bench.set('body', who)
  return bench.controls().find((/** @type {any} */ c) => c.id === 'hair').options.map((/** @type {any} */ o) => o.id)
}, id)
/** Three tiles (front, side, back) of the middle of the frame, side by side, one PNG. @param {string} file @param {number} clipWidth */
const sheet = async (file, clipWidth) => {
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
  // the stage of the area: the room page's own scenery is off for this area, so the floor, the height scale and the bodies are all there is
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

  // every cut of every body: the head and the shoulders, three views in a sheet
  for (const id of process.env.HAIR_ONLY === 'toes' ? [] : BODIES) {
    const cuts = await cutsOf(id)
    await run(() => { const m = /** @type {any} */ (window).__mannequin; m.setStageVisible(false); m.setRowVisible(true) })
    await run((who) => /** @type {any} */ (window).__mannequin.arrange([who], 0.8, false), id)
    const head = await headOf(id)
    // a head and the hair that falls to the shoulders: the frame is a little taller than the head, the clip the width of one view
    await frame([0, head[1] - 0.1, 0], 0.62, FOV)
    for (const cut of cuts) {
      await run(([who, style]) => /** @type {any} */ (window).__mannequin.setRowHair(who, style), [id, cut])
      await sheet(`${id}-${cut}.png`, Math.round(WIDTH * 0.3))
    }
  }

  // the toe-touch, from the side, the head down: long hair (the woman), the ponytail and the child's pigtails fall with gravity
  await run(() => { const m = /** @type {any} */ (window).__mannequin; m.setRowVisible(false); m.setStageVisible(true); m.stage.setLayers({}); m.turn(-Math.PI / 2) })
  for (const [id, cut] of /** @type {[string, string][]} */ ([['average_f', 'long_loose'], ['average_f', 'ponytail'], ['child', 'pigtails']])) {
    await cutsOf(id)
    await run(([who, style]) => {
      const m = /** @type {any} */ (window).__mannequin
      m.setBody(who)
      m.select('touch_toes')
      // the stage's cut is the `hair` control's: it takes only a cut the body may wear
      if (!/** @type {any} */ (window).__testRoom.bench('mannequin_area').set('hair', style)) throw new Error(`the selector refuses ${style} for ${who}`)
      m.seek(3)
    }, [id, cut])
    await tab.waitForTimeout(500)
    await frame([0, 0.55, 0], 1.6, 12)
    await tab.screenshot({ path: join(out, `touch_toes-${id}-${cut}.png`) })
    written.push(`touch_toes-${id}-${cut}.png`)
    // and the head close, where the hair hangs
    const head = await run((who) => { const n = /** @type {any} */ (window).__mannequin.stage.nodes.get('head'); const p = n.getWorldPosition(new n.position.constructor()); return [p.x, p.y, p.z] }, id)
    await frame([head[0], head[1] - 0.1, head[2]], 0.7, FOV)
    await tab.screenshot({ path: join(out, `touch_toes-${id}-${cut}-head.png`) })
    written.push(`touch_toes-${id}-${cut}-head.png`)
  }
  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`mannequin-hair: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, 'index.json'), `${JSON.stringify({ files: written }, null, 2)}\n`)
  console.log(`mannequin-hair: ${written.length} prints in ${out}`)
} finally {
  await opened.browser.close()
}
