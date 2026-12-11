// The anatomical mannequin of the characters area (spec 027 T1.3b/c), recorded in the browser: the row of the extremes from front, side and back, the average bodies
// close, the hands, a strip of 8 frames for each demo sequence and one frame with every reading layer on. Prints go to examples/characters-test-area/shots/mannequin/.
// Run: node build.mjs && node mannequin.mjs (test.mjs runs it at the end unless SKIP_MANNEQUIN=1). Software GL, file:// with the network blocked, like the contact sheets.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = join(here, 'shots/mannequin')
if (!existsSync(page)) {
  console.log('mannequin: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('mannequin: playwright not found: skipped')
  process.exit(0)
}

const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area' })
const { page: tab } = opened
const FRAMES = 8
/** @type {string[]} */
const written = []
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)
/** @param {number[]} eye @param {number[]} target @param {number} [fov] */
const look = async (eye, target, fov = 28) => {
  await run(([e, t, fov]) => /** @type {any} */ (window).__testRoom.setDebugCamera({ position: e, target: t, fov }), [eye, target, fov])
  await tab.waitForTimeout(900)
}
/** @param {string} id @param {number} seconds */
const seek = async (id, seconds) => {
  await run(([s, t]) => { const m = /** @type {any} */ (window).__mannequin; if (s) m.select(s); m.seek(t) }, [id, seconds])
  await tab.waitForTimeout(900)
}
/** @param {string} file */
const shot = async (file) => {
  await tab.screenshot({ path: join(out, file) })
  written.push(file)
}
/** A strip: `FRAMES` screenshots of the middle of the page side by side, written as one PNG, composed in a blank page (no dependency). */
/** @param {string} file @param {string} id @param {number[]} eye @param {number[]} target @param {number} [cropFraction] */
const strip = async (file, id, eye, target, cropFraction = 0.34) => {
  await look(eye, target)
  const duration = await run((s) => { const m = /** @type {any} */ (window).__mannequin; m.select(s); return m.durationOf(s) }, id)
  const tiles = []
  for (let k = 0; k < FRAMES; k++) {
    await seek(null, ((duration || 1) * k) / FRAMES)
    tiles.push((await tab.screenshot()).toString('base64'))
  }
  const composer = await opened.context.newPage()
  const png = await composer.evaluate(async ({ tiles: data, crop }) => {
    const images = await Promise.all(data.map((b64) => new Promise((resolve) => { const image = new Image(); image.onload = () => resolve(image); image.src = `data:image/png;base64,${b64}` })))
    const first = /** @type {HTMLImageElement} */ (images[0])
    const w = Math.round(first.width * crop)
    const canvas = document.createElement('canvas')
    canvas.width = w * images.length
    canvas.height = first.height
    const context = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'))
    images.forEach((image, k) => context.drawImage(/** @type {HTMLImageElement} */ (image), Math.round((first.width - w) / 2), 0, w, first.height, k * w, 0, w, first.height))
    return canvas.toDataURL('image/png').split(',')[1]
  }, { tiles, crop: cropFraction })
  await composer.close()
  writeFileSync(join(out, file), Buffer.from(/** @type {string} */ (png), 'base64'))
  written.push(file)
}

try {
  // the area, with the room's panels hidden and the sky the same as the contact sheets (the same setup as tools/check-area/contact-sheet.mjs)
  await run((id) => {
    const room = /** @type {any} */ (window).__testRoom
    try { room.clear() } catch { /* the room keeps what it cannot clear */ }
    room.openArea(id)
    const canvas = document.querySelector('canvas')
    const app = document.getElementById('app')
    if (app) for (const element of app.querySelectorAll('*')) if (element !== canvas && !element.contains(canvas)) /** @type {HTMLElement} */ (element).style.visibility = 'hidden'
    if (room.paused) room.resume()
    room.environment.set({ nightFactor: 0, rain: 0, windX: 0, windZ: 0, windSpeed: 0, gust: 0, wetness: 0 })
  }, 'mannequin_area')
  await tab.waitForTimeout(2000)
  // the row of the extremes: front, side, back (the bodies turn, the camera stays)
  const FRONT = 0
  const SIDE = -Math.PI / 2
  const BACK = Math.PI
  await seek('walk', 0)
  await run(() => /** @type {any} */ (window).__mannequin.setStageVisible(false))
  const rowEye = [-0.85, 1.15, 10.5]
  const rowTarget = [-0.85, 0.95, 3]
  for (const [name, yaw] of /** @type {[string, number][]} */ ([['front', FRONT], ['side', SIDE], ['back', BACK]])) {
    await run((y) => { for (const m of /** @type {any} */ (window).__mannequin.row) m.root.rotation.y = y }, yaw)
    await look(rowEye, rowTarget, 36)
    await shot(`row-${name}.png`)
    if (process.env.MANNEQUIN_QUICK) break
  }
  await run(() => { for (const m of /** @type {any} */ (window).__mannequin.row) m.root.rotation.y = 0 })
  if (process.env.MANNEQUIN_QUICK) throw new Error('quick check done')
  // the average male and female close, front and side (the row bodies turn; the camera goes to each)
  for (const [index, name] of /** @type {[number, string][]} */ ([[5, 'male'], [6, 'female']])) {
    for (const [view, yaw] of /** @type {[string, number][]} */ ([['front', FRONT], ['side', SIDE]])) {
      await run(([i, y]) => { const m = /** @type {any} */ (window).__mannequin.row[i]; m.root.rotation.y = y }, [index, yaw])
      const x = -4 + index * 1.1
      await look([x, 1.0, 6.2], [x, 0.95, 3])
      await shot(`${name}-${view}.png`)
      await run(([i]) => { /** @type {any} */ (window).__mannequin.row[i].root.rotation.y = 0 }, [index])
    }
  }
  await run(() => /** @type {any} */ (window).__mannequin.setStageVisible(true))
  // hands close: the left wrist of the stage, open and pinching
  for (const [id, t, name] of /** @type {[string, number, string][]} */ ([['fingers_open_close', 0, 'open'], ['fingers_open_close', 1.2, 'closed'], ['fingers_pinch', 1.2, 'pinch']])) {
    await seek(id, t)
    const hand = await run(() => { const n = /** @type {any} */ (window).__mannequin.stage.nodes.get('wristL'); const p = n.getWorldPosition(new n.position.constructor()); return [p.x, p.y, p.z] })
    await look([hand[0] + 0.55, hand[1] + 0.05, hand[2] + 0.3], [hand[0], hand[1] - 0.05, hand[2]])
    await shot(`hand-${name}.png`)
  }
  // the strips of 8 frames
  await run(() => { /** @type {any} */ (window).__mannequin.stage.setLayers({}) })
  const side = [4.8, 0.95, 0]
  const front = [0, 1.0, 4.8]
  const aim = [0, 0.9, 0]
  for (const [id, eye] of /** @type {[string, number[]][]} */ ([['run', side], ['walk', side], ['touch_toes', side], ['trunk_twist', front], ['hip_turn', front], ['arm_sweep', front]])) {
    await strip(`strip-${id}.png`, id, eye, aim, id === 'run' || id === 'walk' ? 0.4 : 0.34)
  }
  await strip('strip-fingers_pinch.png', 'fingers_pinch', [0.9, 0.75, 1.3], [0.2, 0.7, 0.0], 0.5)
  // every reading layer on, one frame in the middle of a stretch
  await seek('touch_toes', 1.6)
  await run(() => { /** @type {any} */ (window).__mannequin.stage.setLayers({ axes: true, centreOfMass: true, support: true, trails: true }) })
  await look(side, aim)
  await shot('layers-all.png')
  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`mannequin: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, 'index.json'), `${JSON.stringify({ files: written }, null, 2)}\n`)
  console.log(`mannequin: ${written.length} prints in ${out}`)
} finally {
  await opened.browser.close()
}
