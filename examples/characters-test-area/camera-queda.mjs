// The first-person view of the player felled (shove from behind, from the front, from the side, a sweep): the view follows the body's eye, never snaps to the sky (CLAUDE.md §5).
// Every frame of the fall is read from the room's camera: the pitch and the yaw (degrees), the eye's height, and the turn since the frame before, normalised to 60 frames a second
// (a software-GL machine draws far slower than that). With PRINTS=1 it also prints the first-person view of each fall as it is drawn, never pausing the room: every 0.1 s for the first 1.2 s, then every 0.2 s
// until the player is on its feet (a fall that ends face down gets up on C). ONLY=<case,case> runs some of the falls.
// Out: CAMERA_QUEDA_OUT (default examples/characters-test-area/shots/camera-queda): <case>.json with the frames, summary.json with the largest turn per frame and the largest pitch.
// Run: node build.mjs && node camera-queda.mjs. Software GL, file:// with the network blocked.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.CAMERA_QUEDA_OUT ?? join(here, 'shots/camera-queda')
if (!existsSync(page)) {
  console.log('camera-queda: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('camera-queda: playwright not found: skipped')
  process.exit(0)
}
const prints = process.env.PRINTS === '1'
const only = process.env.ONLY ? process.env.ONLY.split(',') : null

/** The falls: the way each is thrown in the body's frame (x its left, z its front). `tool` arms the player in the room's rules only: this page loads no weapon module, so no weapon is drawn. */
const CASES = /** @type {const} */ ([
  { id: 'empurrao-costas', cause: 'shove', direction: [0, 1] },
  { id: 'empurrao-frente', cause: 'shove', direction: [0, -1] },
  { id: 'empurrao-lado', cause: 'shove', direction: [1, 0] },
  { id: 'rasteira', cause: 'sweep', direction: [0, -1] },
  { id: 'nocaute', cause: 'knockout', direction: [0, -1] },
  { id: 'rasteira-agachado', cause: 'sweep', direction: [0, -1], crouched: true },
  { id: 'rasteira-armado', cause: 'sweep', direction: [0, -1], tool: 'ak_47' },
])
/** The prints: seconds between two up to `dense`, seconds between two after it, and the size they are kept at. */
const PRINT = { dense: 1.2, every: 0.1, after: 0.2, width: 800, height: 450 }
/** The longest a fall is printed for, seconds (a knockout lies over 4 and gets up in 5). */
const PRINT_SECONDS = 16
/** The view's limits in a fall, degrees; how short of the head's (limited) elevation it may stop (it turns at a limited rate, and a slow machine draws few frames); the least any of these falls turns it. */
const VIEW = { up: 25, down: -60, short: 15, least: 15 }
const withinView = (/** @type {number} */ degrees) => Math.max(VIEW.down, Math.min(VIEW.up, degrees))
/** Seconds of the fall read (the fall, the lie and the start of the rise). */
const SECONDS = 4

const open = () => openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area' })
let opened = /** @type {Awaited<ReturnType<typeof open>> | null} */ (null)
/** @type {Awaited<ReturnType<typeof open>>['page']} */
let tab
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)
const wait = (/** @type {number} */ ms) => tab.waitForTimeout(ms)
/** Waits for `test` (run in the page, `w` its window) up to `timeout` ms. @param {(w: any) => any} test @param {number} [timeout] */
const until = (test, timeout = 60000) =>
  tab.waitForFunction(
    (/** @type {string} */ source) => {
      const w = /** @type {any} */ (window)
      // eslint-disable-next-line no-new-func
      return new Function('w', `return (${source})(w)`)(w)
    },
    test.toString(),
    { timeout, polling: 'raf' },
  )

/** @type {Record<string, { frames: number, maxTurn60: number, maxTurnRaw: number, maxPitch: number, minPitch: number, endPitch: number, headLow: number, headHigh: number }>} */
const summary = {}
try {
  for (const fall of CASES) {
    if (only && !only.includes(fall.id)) continue
    // each fall on a fresh page: a fall that ends face down leaves the player lying
    opened = await open()
    tab = opened.page
    await run((/** @type {typeof PRINT} */ print) => {
      const w = /** @type {any} */ (window)
      const canvas = document.querySelector('canvas')
      const app = document.getElementById('app')
      if (app) for (const element of app.querySelectorAll('*')) if (element !== canvas && !element.contains(canvas)) /** @type {HTMLElement} */ (element).style.visibility = 'hidden'
      if (w.__testRoom.paused) w.__testRoom.resume()
      w.__testRoom.environment.set({ nightFactor: 0, rain: 0, windX: 0, windZ: 0, windSpeed: 0, gust: 0, wetness: 0 })
      const clock = { t: 0, last: performance.now(), frames: 0 }
      w.__roomClock = clock
      // what the first-person camera did each frame: time (s of room time), pitch and yaw (degrees, YXZ), eye height, the quaternion
      /** @type {{ phase: string | null, t: number, pitch: number, yaw: number, y: number, knock: number[] | null, prone: string | null, head: number, q: number[] }[]} */
      const frames = []
      w.__frames = frames
      w.__recording = false
      const tick = () => {
        const at = performance.now()
        if (!w.__testRoom.paused) clock.t += Math.min(0.05, (at - clock.last) / 1000)
        clock.last = at
        clock.frames++
        requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
      // what is drawn: the camera the scene is rendered with, read as each frame is drawn (the first pass of a frame is the main view)
      let drawn = -1
      // the prints: the canvas copied once the frame is drawn (a microtask, before the browser clears it), so no print holds the room
      const small = document.createElement('canvas')
      small.width = print.width
      small.height = print.height
      w.__prints = []
      w.__printing = null
      const copy = () => {
        const at = clock.t - w.__printing.start
        if (at < w.__printing.next) return
        w.__printing.next = at + (at < print.dense ? print.every : print.after) - 0.01
        small.getContext('2d')?.drawImage(/** @type {HTMLCanvasElement} */ (canvas), 0, 0, print.width, print.height)
        w.__prints.push({ t: +at.toFixed(2), phase: w.__mannequin.play.playerDown ?? w.__mannequin.play.prone?.state ?? 'up', image: small.toDataURL('image/png') })
      }
      w.__testRoom.scene.onBeforeRender = (/** @type {unknown} */ _renderer, /** @type {unknown} */ _scene, /** @type {any} */ cam) => {
        if (!w.__recording || drawn === clock.frames) return
        drawn = clock.frames
        if (w.__printing) queueMicrotask(copy)
        const q = cam.getWorldQuaternion(cam.quaternion.clone())
        const pos = cam.getWorldPosition(cam.position.clone())
        const e = new (cam.rotation.constructor)().setFromQuaternion(q, 'YXZ')
        frames.push({ phase: w.__mannequin.play.playerDown, t: clock.t, pitch: (e.x * 180) / Math.PI, yaw: (e.y * 180) / Math.PI, y: pos.y, knock: w.__testRoom.playerKnock ? [+w.__testRoom.playerKnock.lying.toFixed(2), +w.__testRoom.playerKnock.lieLeft.toFixed(2)] : null, prone: w.__mannequin.play.prone?.state ?? null, head: (w.__testRoom.avatar?.headElevation?.() ?? 0) * 180 / Math.PI, q: [q.x, q.y, q.z, q.w] })
      }
    }, PRINT)
    await wait(1500)
    await run(() => /** @type {any} */ (window).__testRoom.bench('mannequin_area').act('play'))
    await run(async () => {
      const play = /** @type {any} */ (window).__mannequin.play
      for (let i = 0; i < 600 && play.status.includes('montando'); i++) await new Promise((resolve) => setTimeout(resolve, 50))
      await play.ready()
    })
    await run(() => /** @type {any} */ (window).__testRoom.setCameraMode('first'))
    // a first step: the room's controller lays the first-person view by the body only once it has taken input
    // held until the camera left the view the area opened on (a slow machine may draw no step within a fixed wait)
    const openedAt = await run(() => /** @type {any} */ (window).__testRoom.camera.position.y)
    await tab.keyboard.down('KeyW')
    await tab.waitForFunction((/** @type {number} */ y) => Math.abs(/** @type {any} */ (window).__testRoom.camera.position.y - y) > 0.02, openedAt, { timeout: 60000, polling: 'raf' })
    await tab.keyboard.up('KeyW')
    if ('tool' in fall) await run((id) => /** @type {any} */ (window).__testRoom.setTool(id), fall.tool)
    if ('crouched' in fall) await tab.keyboard.down('KeyC')
    await wait(800)
    await run(() => {
      const w = /** @type {any} */ (window)
      w.__frames.length = 0
      w.__recording = true
    })
    /** @type {boolean} */
    let felled = false
    for (let i = 0; i < 100 && !felled; i++) {
      felled = await run((f) => /** @type {any} */ (window).__mannequin.play.fallPlayer({ cause: f.cause, direction: f.direction, energy: 1.2, outcome: 'complete' }), fall)
      if (!felled) await wait(200)
    }
    if (!felled) throw new Error(`camera-queda: ${fall.id} never felled the player`)
    const start = await run(() => /** @type {any} */ (window).__roomClock.t)
    console.log(`camera-queda: ${fall.id} felled; mode ${await run(() => /** @type {any} */ (window).__testRoom.cameraMode)}, paused ${await run(() => /** @type {any} */ (window).__testRoom.paused)}`)
    if ('crouched' in fall) await tab.keyboard.up('KeyC')
    if (prints) await run((from) => void (/** @type {any} */ (window).__printing = { start: from, next: 0 }), start)
    await run((target) => void (/** @type {any} */ (window).__target = target), start + SECONDS)
    await until((w) => w.__roomClock.t >= w.__target, 90000)
    /** @type {{ phase: string | null, t: number, pitch: number, yaw: number, y: number, knock: number[] | null, prone: string | null, head: number, q: number[] }[]} */
    const frames = await run(() => {
      const w = /** @type {any} */ (window)
      const read = w.__frames.slice()
      // the prints go on by the same reading of the frames drawn
      w.__recording = w.__printing !== null
      return read
    })
    if (prints) {
      await run((target) => void (/** @type {any} */ (window).__target = target), start + PRINT_SECONDS)
      await until((w) => w.__mannequin.play.playerDown === null || w.__roomClock.t >= w.__target, 300000)
      if (await run(() => /** @type {any} */ (window).__mannequin.play.prone?.state === 'prone')) {
        await tab.keyboard.press('KeyC', { delay: 200 })
        await until((w) => w.__mannequin.play.prone?.state !== 'prone' || w.__roomClock.t >= w.__target, 60000)
      }
      await until((w) => (w.__mannequin.play.playerDown === null && (w.__mannequin.play.prone?.state ?? 'up') === 'up') || w.__roomClock.t >= w.__target, 300000)
      await wait(500)
      /** @type {{ t: number, phase: string, image: string }[]} */
      const taken = await run(() => {
        const w = /** @type {any} */ (window)
        w.__recording = false
        w.__printing = null
        return w.__prints
      })
      for (const shot of taken) writeFileSync(join(out, `1a-${fall.id}-${shot.t.toFixed(2).padStart(5, '0')}-${shot.phase}.png`), Buffer.from(shot.image.split(',')[1] ?? '', 'base64'))
      console.log(`camera-queda: ${fall.id}: ${taken.length} prints, the last at ${taken[taken.length - 1]?.t} s`)
    }
    let maxTurn60 = 0
    let maxTurnRaw = 0
    const rows = frames.map((f, i) => {
      const before = frames[i - 1]
      let turn = 0
      let turn60 = 0
      if (before && f.t > before.t + 1e-6) {
        const dot = Math.min(1, Math.abs(f.q[0] * before.q[0] + f.q[1] * before.q[1] + f.q[2] * before.q[2] + f.q[3] * before.q[3]))
        turn = (2 * Math.acos(dot) * 180) / Math.PI
        turn60 = (turn * (1 / 60)) / (f.t - before.t)
      }
      maxTurnRaw = Math.max(maxTurnRaw, turn)
      maxTurn60 = Math.max(maxTurn60, turn60)
      return { phase: f.phase, t: +(f.t - start).toFixed(3), pitch: +f.pitch.toFixed(2), yaw: +f.yaw.toFixed(2), eye: +f.y.toFixed(3), head: +f.head.toFixed(1), knock: f.knock, prone: f.prone, turn: +turn.toFixed(2), turn60: +turn60.toFixed(2) }
    })
    const pitches = rows.map((r) => r.pitch)
    const heads = rows.filter((r) => r.phase !== null).map((r) => r.head)
    summary[fall.id] = { frames: rows.length, maxTurn60: +maxTurn60.toFixed(2), maxTurnRaw: +maxTurnRaw.toFixed(2), maxPitch: Math.max(...pitches), minPitch: Math.min(...pitches), endPitch: pitches[pitches.length - 1] ?? 0, headLow: Math.min(0, ...heads), headHigh: Math.max(0, ...heads) }
    writeFileSync(join(out, `${fall.id}.json`), `${JSON.stringify(rows)}\n`)
    console.log(`camera-queda: ${fall.id} ${JSON.stringify(summary[fall.id])}`)
    if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
    await opened.browser.close()
  }
  writeFileSync(join(out, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`)
  // the guard: no turn past 8 degrees a frame (at 60 a second), no view past 25 degrees up (the horizon stays on the screen) or 60 down (a little over for the roll in the reading),
  // and the view goes where the head does: a view left level while the body falls fails
  const broken = Object.entries(summary).filter(
    ([, read]) =>
      read.maxTurn60 >= 8 ||
      read.maxPitch > VIEW.up + 2 ||
      read.minPitch < VIEW.down - 1 ||
      Math.max(read.maxPitch, -read.minPitch) < VIEW.least ||
      read.minPitch > withinView(read.headLow) + VIEW.short ||
      read.maxPitch < withinView(read.headHigh) - VIEW.short,
  )
  if (broken.length) throw new Error(`camera-queda: the view snapped, turned too far or did not follow the fall: ${JSON.stringify(broken)}`)
} finally {
  await opened?.browser.close()
}
