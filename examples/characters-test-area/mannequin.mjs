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
// the row plays the selected sequence with the stage by default; every print of the row below is of bodies at rest
await tab.evaluate(() => /** @type {any} */ (window).__mannequin.setRowPlays(false))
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
/** @param {string | null} id the sequence to select first, or null to keep the selected one @param {number} seconds */
const seek = async (id, seconds) => {
  await run(async ([s, t]) => { const m = /** @type {any} */ (window).__mannequin; if (s) m.select(s); await m.ready(); m.seek(t) }, [id, seconds])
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
  const duration = await run(async (s) => { const m = /** @type {any} */ (window).__mannequin; m.select(s); await m.ready(); return m.durationOf(s) }, id)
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

  // the pelvis and the neck close: the medium man and woman side by side (no tables, no labels), the pelvis from the side, the back and the front, the neck from the side
  const closeups = async () => {
    await run(() => { const m = /** @type {any} */ (window).__mannequin; m.setStageVisible(false); m.setRowVisible(true) })
    await run(() => window.__mannequin.arrange(['average_m', 'average_f'], 0.8, false))
    for (const [name, yaw] of /** @type {[string, number][]} */ ([['side', SIDE], ['back', BACK], ['front', FRONT]])) {
      await run((y) => window.__mannequin.turn(y), yaw)
      await frame([0, 0.88, 0], 0.8, 8)
      await shot(`pelvis-${name}.png`)
    }
    // the lower trunk bent at the hips: both thighs flexed 90 degrees (side and front) and abducted 30 degrees (front)
    for (const [file, flexion, abduction, yaw] of /** @type {[string, number, number, number][]} */ ([['pelvis-flex90-side.png', 90, 0, SIDE], ['pelvis-flex90-front.png', 90, 0, FRONT], ['pelvis-abduct-front.png', 0, 30, FRONT]])) {
      await run(([f, a]) => window.__mannequin.poseRowHips(f, a), [flexion, abduction])
      await run((y) => window.__mannequin.turn(y), yaw)
      await frame([0, 0.88, 0], 0.8, 8)
      await shot(file)
    }
    await run(() => window.__mannequin.poseRowHips(0, 0))
    // the child's pelvis close, front and back: in the row and the one-body views the child is too small to read the side of the hip and the gluteal fold
    await run(() => window.__mannequin.arrange(['child'], 0.8, false))
    // the stage's body is only read for the child's pelvis height, and is hidden again (setBody shows it)
    await run((b) => /** @type {any} */ (window).__mannequin.setBody(b), 'child')
    const childPelvis = await where('pelvis')
    await run(() => window.__mannequin.setStageVisible(false))
    for (const [name, yaw] of /** @type {[string, number][]} */ ([['front', FRONT], ['back', BACK]])) {
      await run((y) => window.__mannequin.turn(y), yaw)
      await frame([0, childPelvis[1] - 0.04, 0], 0.5, 8)
      await shot(`pelvis-child-${name}.png`)
    }
    await run(() => window.__mannequin.arrange(['average_m', 'average_f'], 0.45, false))
    await run((y) => window.__mannequin.turn(y), SIDE)
    await frame([0, 1.5, 0], 0.55, 6)
    await shot('neck-side.png')
    await run((y) => window.__mannequin.turn(y), FRONT)
    await frame([0, 1.5, 0], 0.55, 6)
    await shot('neck-front.png')
    // the grazing light (the area's reading layers): the medium woman and the fullest man from the front, the light from the left side and then from above; a surface that turns fast shows as a line
    await run(() => window.__mannequin.arrange(['average_f', 'full_m'], 0.8, false))
    await frame([0, 0.88, 0], 0.8, 8)
    for (const [layer, file] of /** @type {[string, string][]} */ ([['grazing_side', 'normais-luz-lateral-esq.png'], ['grazing_top', 'normais-luz-lateral-cima.png']])) {
      await run((id) => { const bench = window.__testRoom.bench('mannequin_area'); if (!bench) throw new Error('mannequin: the room has no mannequin bench'); bench.setLayer(id, true) }, layer)
      await tab.waitForTimeout(700)
      await shot(file)
      await run((id) => { const bench = window.__testRoom.bench('mannequin_area'); if (!bench) throw new Error('mannequin: the room has no mannequin bench'); bench.setLayer(id, false) }, layer)
    }
  }
  if (process.env.MANNEQUIN_ONLY === 'close') {
    await closeups()
    console.log(`mannequin: ${written.length} prints in ${out}`)
    await opened.browser.close()
    process.exit(0)
  }
  const VIEWS = /** @type {[string, number][]} */ ([['front', FRONT], ['side', SIDE], ['back', BACK]])
  /** The table beside a body, drawn over the page at the screen x it is given (the camera looks at x = 0 with `ppm` pixels per metre; the labels hang under the feet, so the tables stand at the sides): the ranked ratios, model | sourced. @param {{ x: number, title: string, rows: { name: string, model: number, sourced: number }[] }[]} tables @param {number} ppm */
  const overlay = (tables, ppm) => run(([list, scale]) => {
    document.getElementById('mq-tables')?.remove()
    const host = document.createElement('div')
    host.id = 'mq-tables'
    host.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;font:14px monospace;color:#fff'
    for (const t of list) {
      const box = document.createElement('div')
      box.style.cssText = `position:absolute;top:300px;width:400px;left:${Math.round(window.innerWidth / 2 + t.x * scale - 200)}px;background:rgba(20,20,20,0.85);padding:4px 8px;box-sizing:border-box`
      box.innerHTML = `<b>${t.title}</b> (model | sourced)<br>${t.rows.map((/** @type {{ name: string, model: number, sourced: number }} */ r) => `${r.name.padEnd(24, ' ').replace(/ /g, '&nbsp;')}${r.model.toFixed(3)} | ${r.sourced.toFixed(3)}`).join('<br>')}`
      host.appendChild(box)
    }
    document.body.appendChild(host)
  }, [tables, ppm])
  const clearOverlay = () => run(() => document.getElementById('mq-tables')?.remove())
  // the rows of the catalogue: the child and the four women, the child and the four men (the bodies turn, the camera stays)
  await seek('arm_sweep', 0)
  await run(() => { window.__mannequin.setStageVisible(false); window.__mannequin.setRowVisible(true) })
  for (const [name, ids] of /** @type {[string, string[]][]} */ ([['f', ['child', 'thin_f', 'average_f', 'full_f', 'strong_f']], ['m', ['child', 'thin_m', 'average_m', 'full_m', 'strong_m']]])) {
    await run((a) => window.__mannequin.arrange(a, 1.1), ids)
    for (const [view, yaw] of VIEWS) {
      await run((y) => window.__mannequin.turn(y), yaw)
      await frame([0, 1.05, 0], 3.5, 14)
      await shot(`row-${name}-${view}.png`)
    }
  }
  // the pairs: the medium man and woman (then thin, full, strong) side by side, large, with the ranked ratios under each; and the medium pair without head or labels
  const PPM = HEIGHT / 2.7
  /** @param {string} file @param {string[]} ids @param {number} yaw @param {boolean} tables */
  const pairShot = async (file, ids, yaw, tables) => {
    await run(([a, labels]) => window.__mannequin.arrange(a, 1.1, labels), [ids, tables])
    await run((y) => window.__mannequin.turn(y), yaw)
    await frame([0, 0.62, 0], 2.7, 12)
    if (tables) await overlay(await Promise.all(ids.map(async (id, k) => ({ x: (k === 0 ? -1 : 1) * 1.75, title: id, rows: await run((i) => window.__mannequin.ratiosOf(i), id) }))), PPM)
    await shot(file)
    await clearOverlay()
  }
  // the front of the chest: the rows and the medium pair from the front, the pair without heads from three sides, then the chest close on one body at a time (front and side)
  // and the arms raised forward, sideways and crossed over it
  if (process.env.MANNEQUIN_ONLY === 'chest') {
    await seek('arm_sweep', 0)
    await run(() => { window.__mannequin.setStageVisible(false); window.__mannequin.setRowVisible(true) })
    for (const [name, ids] of /** @type {[string, string[]][]} */ ([['f', ['child', 'thin_f', 'average_f', 'full_f', 'strong_f']], ['m', ['child', 'thin_m', 'average_m', 'full_m', 'strong_m']]])) {
      await run((a) => window.__mannequin.arrange(a, 1.1), ids)
      await run((y) => window.__mannequin.turn(y), FRONT)
      await frame([0, 1.05, 0], 3.5, 14)
      await shot(`row-${name}-front.png`)
    }
    await run(() => window.__mannequin.setHeadsVisible(false))
    for (const [view, yaw] of VIEWS) await pairShot(`pair-noface-${view}.png`, ['average_m', 'average_f'], yaw, false)
    await run(() => window.__mannequin.setHeadsVisible(true))
    await run(() => { const m = /** @type {any} */ (window).__mannequin; m.setRowVisible(false); m.setStageVisible(true, false) })
    for (const id of ['average_f', 'full_f', 'average_m', 'child']) {
      await run((b) => /** @type {any} */ (window).__mannequin.setBody(b), id)
      await seek('arm_sweep', 0)
      const thoracic = await where('thoracic')
      for (const [view, yaw] of /** @type {[string, number][]} */ ([['front', FRONT], ['side', SIDE]])) {
        await run((y) => /** @type {any} */ (window).__mannequin.turn(y), yaw)
        await frame([0, thoracic[1] + 0.12, await stageZ()], 0.55, 6)
        await shot(`chest-${id}-${view}.png`)
      }
    }
    for (const id of ['average_f', 'average_m']) {
      await run((b) => /** @type {any} */ (window).__mannequin.setBody(b), id)
      for (const [name, t, yaw] of /** @type {[string, number, number][]} */ ([['raised-sideways-front', 3, FRONT], ['raised-forward-side', 1.5, SIDE], ['crossed-front', 4.5, FRONT]])) {
        await seek('arms', t)
        await run((y) => /** @type {any} */ (window).__mannequin.turn(y), yaw)
        const thoracic = await where('thoracic')
        await frame([0, thoracic[1] + 0.2, await stageZ()], 1.0, 8)
        await shot(`arms-${id}-${name}.png`)
      }
    }
    writeFileSync(join(out, 'index.json'), `${JSON.stringify({ files: written }, null, 2)}\n`)
    console.log(`mannequin: ${written.length} prints in ${out}`)
    await opened.browser.close()
    process.exit(0)
  }
  for (const [name, ids, views] of /** @type {[string, string[], [string, number][]][]} */ ([
    ['pair', ['average_m', 'average_f'], VIEWS],
    ['pair-thin', ['thin_m', 'thin_f'], VIEWS.slice(0, 2)],
    ['pair-full', ['full_m', 'full_f'], VIEWS.slice(0, 2)],
    ['pair-strong', ['strong_m', 'strong_f'], VIEWS.slice(0, 2)],
  ])) for (const [view, yaw] of views) await pairShot(`${name}-${view}.png`, ids, yaw, true)
  await run(() => window.__mannequin.setHeadsVisible(false))
  for (const [view, yaw] of VIEWS) await pairShot(`pair-noface-${view}.png`, ['average_m', 'average_f'], yaw, false)
  await run(() => window.__mannequin.setHeadsVisible(true))

  // one body at a time: the medium male and female, orthographic-like
  await run(() => { const m = /** @type {any} */ (window).__mannequin; m.setRowVisible(false); m.setStageVisible(true, false) })
  for (const [id, name, views] of /** @type {[string, string, [string, number][]][]} */ ([
    ['average_m', 'male', [['front', FRONT], ['side', SIDE], ['back', BACK]]],
    ['average_f', 'female', [['front', FRONT], ['side', SIDE], ['back', BACK]]],
    ['child', 'child', [['front', FRONT], ['side', SIDE], ['back', BACK]]],
  ])) {
    await run((b) => /** @type {any} */ (window).__mannequin.setBody(b), id)
    await seek('arm_sweep', 0)
    for (const [view, yaw] of views) {
      await run((y) => /** @type {any} */ (window).__mannequin.turn(y), yaw)
      await frame([0, 1.0, await stageZ()], 2.5, 12)
      await shot(`${name}-${view}.png`)
    }
  }

  await closeups()
  await run(() => { const m = /** @type {any} */ (window).__mannequin; m.setRowVisible(false); m.setStageVisible(true, false) })

  // the head close: front, side, and the jaw open (side)
  await run((b) => /** @type {any} */ (window).__mannequin.setBody(b), 'average_m')
  await seek('blink_jaw', 0.9)
  const head = await where('head')
  for (const [name, yaw, t] of /** @type {[string, number, number][]} */ ([['front', FRONT, 0.9], ['side', SIDE, 0.9], ['jaw-open', SIDE, 2.4]])) {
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
  await frame([0, 0.95, await stageZ()], 2.4, 12)
  for (const [id, clip] of /** @type {[string, number][]} */ ([['walk', 1.5], ['run', 1.5], ['touch_toes', 1.5], ['trunk_twist', 1.1], ['hip_turn', 1.1], ['arm_sweep', 1.5]])) {
    await strip(`strip-${id}.png`, id, clip, 2.4)
  }
  // every reading layer on, one frame in the middle of a stretch
  await seek('touch_toes', 1.6)
  await run(() => { /** @type {any} */ (window).__mannequin.stage.setLayers({ axes: true, centreOfMass: true, support: true, trails: true }) })
  await frame([0, 0.95, await stageZ()], 2.4, 12)
  await shot('layers-all.png')
  // the whole area at once: the stage in front and the row behind it, all of them playing the same sequence, the layers off
  await run(() => { const m = /** @type {any} */ (window).__mannequin; m.setStageVisible(true, false); m.resetRow(); m.setRowVisible(true); m.setRowPlays(true); m.turn(0); m.stage.setLayers({}); m.select('arms') })
  const reaches = await run(() => /** @type {any} */ (window).__mannequin.rowReaches)
  const wholeWidth = 2 * reaches.reduce((/** @type {number} */ sum, /** @type {number} */ r) => sum + r, 0)
  await seek('arms', 3.5)
  await frame([0, 0.9, (await stageZ()) / 2], (wholeWidth * 9) / 16, 12)
  await shot('all-moving.png')
  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`mannequin: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, 'index.json'), `${JSON.stringify({ files: written }, null, 2)}\n`)
  console.log(`mannequin: ${written.length} prints in ${out}`)
} finally {
  await opened.browser.close()
}
