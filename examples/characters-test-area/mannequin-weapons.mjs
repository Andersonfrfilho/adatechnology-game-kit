// The melee weapons and tools in the hands of the anatomical mannequin (PR 4 of the animation plan), recorded in the browser: for each weapon and blow of the mannequin room, the stage body
// at the moment its blow lands, from the front and from the side (one hand, right-handed then left-handed; WEAPONS_RIGHT_ONLY=1 skips the left), one PNG per weapon, one catalogue sheet. Prints go to shots/mannequin-weapons/ (or WEAPONS_OUT).
// Run: node build.mjs && node mannequin-weapons.mjs. Software GL, file:// with the network blocked, like mannequin.mjs. The room has one camera, a debug one: the first and third person are not separate views here.
// (from mannequin.mjs: The anatomical mannequin of the characters area (spec 027 T1.3b/c), recorded in the browser on an empty stage (the floor, a height scale behind and the mannequins): the row of the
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
const out = process.env.WEAPONS_OUT ?? join(here, 'shots/mannequin-weapons')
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
// the row plays the selected sequence with the stage by default; every print of the row below is of bodies at rest
await tab.evaluate(() => /** @type {any} */ (window).__mannequin.setRowPlays(false))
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
/** @param {string | null} id the sequence to select first, or null to keep the selected one @param {number} seconds */
const seek = async (id, seconds) => {
  await run(([s, t]) => { const m = /** @type {any} */ (window).__mannequin; if (s) m.select(s); m.seek(t) }, [id, seconds])
  await tab.waitForTimeout(500)
}
/** @param {string} file */
const shot = async (file) => {
  await tab.screenshot({ path: join(out, file) })
  written.push(file)
}
/** Where the stage body stands along z: in front of the row, past the farthest the row bodies go (it follows the body on the stage). */
const stageZ = () => run(() => /** @type {any} */ (window).__mannequin.stageZ)
/** The world position of a joint of the stage body. @param {string} joint */
const where = (joint) => run((id) => { const n = /** @type {any} */ (window).__mannequin.stage.nodes.get(id); const p = n.getWorldPosition(new n.position.constructor()); return [p.x, p.y, p.z] }, joint)
/** A strip: `FRAMES` clips of the middle of the frame side by side (at the given phases of the sequence, by default evenly), one PNG. @param {string} file @param {string} id @param {number} clipMetres @param {number} span @param {number[]} [phases] @param {(() => Promise<void>) | null} [follow] */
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


/** @param {string} id the weapon @param {string} clip the animation @param {string} blow the blow @param {'R' | 'L'} handed */
const views = async (id, clip, blow, handed) => {
  await run(([c, w, b, h]) => { const m = /** @type {any} */ (window).__mannequin; m.select(c); m.setTool({ weapon: w, blow: b, hands: 1, handed: h }) }, [clip, id, blow, handed])
  const impact = await run((c) => /** @type {any} */ (window).__mannequin.impactOf(c), clip)
  const z = await stageZ()
  const tiles = []
  for (const yaw of [FRONT, SIDE]) {
    await run((y) => /** @type {any} */ (window).__mannequin.turn(y), yaw)
    await seek(null, impact)
    await frame([0, 1.0, z], 2.4, 12)
    tiles.push((await tab.screenshot({ clip: { x: 400, y: 0, width: 800, height: HEIGHT } })).toString('base64'))
  }
  return tiles
}
/** Tiles side by side, `columns` to a line, one PNG. @param {string} file @param {string[]} tiles @param {number} columns @param {number} scale */
const sheet = async (file, tiles, columns, scale) => {
  const composer = await opened.context.newPage()
  const png = await composer.evaluate(async (/** @type {[string[], number, number]} */ [data, cols, k]) => {
    const images = await Promise.all(data.map((/** @type {string} */ b64) => new Promise((resolve) => { const image = new Image(); image.onload = () => resolve(image); image.src = `data:image/png;base64,${b64}` })))
    const first = /** @type {HTMLImageElement} */ (images[0])
    const w = Math.round(first.width * k)
    const h = Math.round(first.height * k)
    const canvas = document.createElement('canvas')
    canvas.width = w * Math.min(cols, images.length)
    canvas.height = h * Math.ceil(images.length / cols)
    const context = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'))
    images.forEach((image, i) => context.drawImage(/** @type {HTMLImageElement} */ (image), (i % cols) * w, Math.floor(i / cols) * h, w, h))
    return canvas.toDataURL('image/png').split(',')[1]
  }, [tiles, columns, scale])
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
  await run(() => { const m = /** @type {any} */ (window).__mannequin; m.setRowVisible(false); m.setStageVisible(true, false); m.stage.setLayers({}) })
  const clips = ['knife_slash', 'knife_stab', 'bat_swing', 'shovel_swing', 'shovel_dig']
  /** @type {string[]} */
  const all = []
  /** @type {string[]} */
  const allLeft = []
  const only = process.env.WEAPONS_ONLY
  for (const clip of clips) {
    const choices = await run((c) => /** @type {any} */ (window).__mannequin.toolsIn(c), clip)
    for (const choice of choices) {
      if (only && choice.id !== only) continue
      for (const blow of choice.blows) {
        const right = await views(choice.id, clip, blow.id, 'R')
        const left = process.env.WEAPONS_RIGHT_ONLY ? [] : await views(choice.id, clip, blow.id, 'L')
        const file = `${clip}-${choice.id}-${blow.id}.png`
        await sheet(file, [...right, ...left], 2, 0.6)
        all.push(...right)
        allLeft.push(...left)
      }
    }
  }
  await sheet('catalogue.png', all, 6, 0.3)
  if (allLeft.length) await sheet('catalogue-canhoto.png', allLeft, 6, 0.3)
  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`mannequin-weapons: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, 'index.json'), `${JSON.stringify({ files: written }, null, 2)}\n`)
  console.log(`mannequin-weapons: ${written.length} prints in ${out}`)
} finally {
  await opened.browser.close()
}
