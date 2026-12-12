// The anatomical mannequin of the characters area (spec 027 T1.3b/c), recorded in the browser on an empty stage (the floor, a height scale behind and the mannequins): the row of the
// catalogue's extremes from front, side and back, one body at a time from three sides, the head, the hands, a strip of 8 frames for each demo sequence and one frame with every
// reading layer on. 1600 x 900 each, framed on what the name says, with a long lens (a narrow field of view from far away) so proportions read like an orthographic view. The camera
// never moves sideways: the bodies turn. Prints go to examples/characters-test-area/shots/mannequin/ (or MANNEQUIN_OUT).
// Run: node build.mjs && node mannequin.mjs (test.mjs runs it at the end unless SKIP_MANNEQUIN=1). Software GL, file:// with the network blocked, like the contact sheets.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.MANNEQUIN_OUT ?? join(here, 'shots/mannequin')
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
const WIDTH = 1600
const HEIGHT = 900
/** The yaw of each side: the camera looks along -z from +z; the left of the body is +x. */
const FRONT = 0
const SIDE = -Math.PI / 2
const BACK = Math.PI
/** @type {string[]} */
const written = []
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)
/** @param {number[]} eye @param {number[]} target @param {number} fov */
const look = async (eye, target, fov) => {
  await run(([e, t, f]) => /** @type {any} */ (window).__testRoom.setDebugCamera({ position: e, target: t, fov: f }), [eye, target, fov])
  await tab.waitForTimeout(700)
}
/** The camera at `target`, looking along -`direction`, far enough that `span` metres of height fill the frame at `fov` degrees. */
/** @param {number[]} target @param {number} span @param {number} fov @param {number[]} [direction] */
const frame = async (target, span, fov, direction = [0, 0, 1]) => {
  const distance = span / 2 / Math.tan((fov * Math.PI) / 360)
  const length = Math.hypot(...direction)
  await look(target.map((v, k) => v + (direction[k] / length) * distance), target, fov)
}
/** @param {string} id @param {number} seconds */
const seek = async (id, seconds) => {
  await run(([s, t]) => { const m = /** @type {any} */ (window).__mannequin; if (s) m.select(s); m.seek(t) }, [id, seconds])
  await tab.waitForTimeout(500)
}
/** @param {string} file */
const shot = async (file) => {
  await tab.screenshot({ path: join(out, file) })
  written.push(file)
}
/** The world position of a joint of the stage body. @param {string} joint */
const where = (joint) => run((id) => { const n = /** @type {any} */ (window).__mannequin.stage.nodes.get(id); const p = n.getWorldPosition(new n.position.constructor()); return [p.x, p.y, p.z] }, joint)
/** A strip: `FRAMES` clips of the middle of the frame side by side (at the given phases of the sequence, by default evenly), one PNG. @param {string} file @param {string} id @param {number} clipMetres @param {number} span @param {number[]} [phases] */
const strip = async (file, id, clipMetres, span, phases = Array.from({ length: FRAMES }, (_, k) => k / FRAMES), follow = null) => {
  const duration = await run((s) => { const m = /** @type {any} */ (window).__mannequin; m.select(s); return m.durationOf(s) }, id)
  const clipWidth = Math.round((WIDTH * clipMetres) / ((span * 16) / 9))
  const clip = { x: Math.round((WIDTH - clipWidth) / 2), y: 0, width: clipWidth, height: HEIGHT }
  const tiles = []
  for (const phase of phases) {
    await seek(null, (duration || 1) * phase)
    if (follow) await follow()
    tiles.push((await tab.screenshot({ clip })).toString('base64'))
  }
  const composer = await opened.context.newPage()
  const png = await composer.evaluate(async (data) => {
    const images = await Promise.all(data.map((b64) => new Promise((resolve) => { const image = new Image(); image.onload = () => resolve(image); image.src = `data:image/png;base64,${b64}` })))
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
  // the stage of the area: the room page's own scenery is off for this area (examples/test-room/src/main.js), so the floor, the height scale and the bodies are all there is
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
  const stray = await run(() => /** @type {any} */ (window).__testRoom.scene.children.filter((/** @type {any} */ c) => c.visible && !c.isLight && !c.isCamera).map((/** @type {any} */ c) => c.name || c.type))
  console.log(`mannequin: scene groups: ${stray.join(', ')}`)

  // the foot, side view, 8 frames through one walk stance of the left foot (phase 0 heel strike to 0.62 toe-off); the camera follows the ankle so the foot stays in the frame
  const footStrip = async () => {
    await run(() => { const m = /** @type {any} */ (window).__mannequin; m.setRowVisible(false); m.setStageVisible(true); m.stage.setLayers({}) })
    await run((y) => /** @type {any} */ (window).__mannequin.turn(y), SIDE)
    await seek('walk', 0)
    const follow = async () => { const ankle = await where('ankleL'); await frame([ankle[0], 0.1, ankle[2]], 0.36, 12) }
    await strip('strip-foot.png', 'walk', 0.3, 0.36, [0, 0.09, 0.18, 0.27, 0.36, 0.45, 0.54, 0.62], follow)
  }
  // the wrist strip: the camera follows the wrist (the arm is held out a little in this sequence, so the hand leaves a fixed frame)
  const wristStrip = async () => {
    await run(() => { const m = /** @type {any} */ (window).__mannequin; m.setRowVisible(false); m.setStageVisible(true); m.stage.setLayers({}) })
    await run((y) => /** @type {any} */ (window).__mannequin.turn(y), FRONT)
    await seek('wrists', 0)
    const follow = async () => { const wrist = await where('wristL'); await frame([wrist[0], wrist[1] - 0.06, wrist[2]], 0.34, 6, [0.55, 0.05, 0.83]) }
    await strip('strip-wrist.png', 'wrists', 0.22, 0.34, undefined, follow)
  }
  if (process.env.MANNEQUIN_ONLY === 'wrist') {
    await wristStrip()
    console.log(`mannequin: ${written.length} prints in ${out}`)
    await opened.browser.close()
    process.exit(0)
  }
  if (process.env.MANNEQUIN_ONLY === 'foot') {
    await footStrip()
    console.log(`mannequin: ${written.length} prints in ${out}`)
    await opened.browser.close()
    process.exit(0)
  }

  // the row of the catalogue's extremes: front, side, back (the bodies turn, the camera stays)
  await seek('arm_sweep', 0)
  await run(() => { const m = /** @type {any} */ (window).__mannequin; m.setStageVisible(false); m.setRowVisible(true) })
  for (const [name, yaw] of /** @type {[string, number][]} */ ([['front', FRONT], ['side', SIDE], ['back', BACK]])) {
    await run((y) => /** @type {any} */ (window).__mannequin.turn(y), yaw)
    await frame([0, 1.15, 0], 4.0, 16)
    await shot(`row-${name}.png`)
  }

  // the female bodies of the row only, front and side
  await run(() => {
    const m = /** @type {any} */ (window).__mannequin
    m.setRowVisible(true)
    m.row.forEach((/** @type {any} */ body, /** @type {number} */ i) => { const keep = [1, 2, 3].includes(i); body.root.visible = keep; m.rowLabels[i].visible = keep })
  })
  const womenX = await run(() => { const rows = /** @type {any} */ (window).__mannequin.row; return [1, 2, 3].reduce((sum, i) => sum + rows[i].root.position.x, 0) / 3 })
  for (const [name, yaw] of /** @type {[string, number][]} */ ([['front', FRONT], ['side', SIDE]])) {
    await run((y) => /** @type {any} */ (window).__mannequin.turn(y), yaw)
    await frame([womenX, 1.0, 0], 2.2, 12)
    await shot(`row-female-${name}.png`)
  }

  // one body at a time: the medium male and female, orthographic-like
  await run(() => { const m = /** @type {any} */ (window).__mannequin; m.setRowVisible(false); m.setStageVisible(true, false) })
  for (const [id, name, views] of /** @type {[string, string, [string, number][]][]} */ ([
    ['average_m', 'male', [['front', FRONT], ['side', SIDE], ['back', BACK]]],
    ['average_f', 'female', [['front', FRONT], ['side', SIDE], ['back', BACK]]],
  ])) {
    await run((b) => /** @type {any} */ (window).__mannequin.setBody(b), id)
    await seek('arm_sweep', 0)
    for (const [view, yaw] of views) {
      await run((y) => /** @type {any} */ (window).__mannequin.turn(y), yaw)
      await frame([0, 1.0, 0], 2.5, 12)
      await shot(`${name}-${view}.png`)
    }
  }

  // the pelvis and the neck close, the medium male: the basin and its hips from the front, the neck piece and the head on it from the side
  await run((b) => /** @type {any} */ (window).__mannequin.setBody(b), 'average_m')
  await seek('arm_sweep', 0)
  const pelvis = await where('pelvis')
  await run((y) => /** @type {any} */ (window).__mannequin.turn(y), FRONT)
  await frame([pelvis[0], pelvis[1] + 0.02, pelvis[2]], 0.55, 6)
  await shot('pelvis-front.png')
  const neck = await where('neck')
  await run((y) => /** @type {any} */ (window).__mannequin.turn(y), SIDE)
  await frame([neck[0], neck[1] + 0.05, neck[2]], 0.45, 6)
  await shot('neck-side.png')

  // the head close: front, side, and the jaw open (side)
  await run((b) => /** @type {any} */ (window).__mannequin.setBody(b), 'average_m')
  await seek('blink_jaw', 0.9)
  const head = await where('head')
  for (const [name, yaw, t] of /** @type {[string, number, number][]] */ ([['front', FRONT, 0.9], ['side', SIDE, 0.9], ['jaw-open', SIDE, 2.4]])) {
    await run((y) => /** @type {any} */ (window).__mannequin.turn(y), yaw)
    await seek('blink_jaw', t)
    await frame([head[0], head[1] + 0.01, head[2]], 0.5, 6)
    await shot(`head-${name}.png`)
  }

  // the hand close: the left hand, open, closed and pinching, seen from the front and outside
  await run((y) => /** @type {any} */ (window).__mannequin.turn(y), FRONT)
  for (const [id, t, name] of /** @type {[string, number, string][]} */ ([['fingers_open_close', 0, 'open'], ['fingers_open_close', 1.2, 'closed'], ['fingers_pinch', 1.2, 'pinch']])) {
    await seek(id, t)
    const hand = await where('middleMCPL')
    await frame([hand[0], hand[1] - 0.04, hand[2]], 0.34, 6, [0.55, 0.05, 0.83])
    await shot(`hand-${name}.png`)
  }

  // the hand strips: 8 frames of the left hand from the front and outside, the camera fixed on where the hand rests
  await run((y) => /** @type {any} */ (window).__mannequin.turn(y), FRONT)
  await seek('fingers_open_close', 0)
  const resting = await where('middleMCPL')
  await frame([resting[0], resting[1] - 0.04, resting[2]], 0.34, 6, [0.55, 0.05, 0.83])
  await strip('strip-fingers.png', 'fingers_open_close', 0.22, 0.34)
  await wristStrip()

  await footStrip()

  // the strips of 8 frames: one body, the side camera fixed
  await run((y) => { const m = /** @type {any} */ (window).__mannequin; m.turn(y); m.stage.setLayers({}) }, SIDE)
  await frame([0, 0.95, 0], 2.4, 12)
  for (const [id, clip] of /** @type {[string, number][]} */ ([['walk', 1.5], ['run', 1.5], ['touch_toes', 1.5], ['trunk_twist', 1.1], ['hip_turn', 1.1], ['arm_sweep', 1.5]])) {
    await strip(`strip-${id}.png`, id, clip, 2.4)
  }
  // every reading layer on, one frame in the middle of a stretch
  await seek('touch_toes', 1.6)
  await run(() => { /** @type {any} */ (window).__mannequin.stage.setLayers({ axes: true, centreOfMass: true, support: true, trails: true }) })
  await frame([0, 0.95, 0], 2.4, 12)
  await shot('layers-all.png')
  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`mannequin: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, 'index.json'), `${JSON.stringify({ files: written }, null, 2)}\n`)
  console.log(`mannequin: ${written.length} prints in ${out}`)
} finally {
  await opened.browser.close()
}
