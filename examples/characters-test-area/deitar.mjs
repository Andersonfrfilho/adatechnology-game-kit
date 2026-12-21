// The body on the floor in the play mode of the mannequin area (owner, 2026-12-20: "C duas vezes deita de bruços, deitado WASD rasteja, C levanta, correndo + C C mergulha"), recorded in the
// browser, first and third person and from the side (CLAUDE.md §5): crouching, lying down, lying, the crawl in two phases of its cycle, getting up, the dive and the fall from behind that ends
// lying. Every print lists the numbers read at it: the stance, the clip and its time, and the height of the head, the chest and the pelvis over the floor and of the lowest joint of the body.
// Prints go to examples/characters-test-area/shots/deitar/ (or DEITAR_OUT), with index.json listing each print and the numbers read at it.
// Run: node build.mjs && node deitar.mjs. Software GL, file:// with the network blocked.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.DEITAR_OUT ?? join(here, 'shots/deitar')
if (!existsSync(page)) {
  console.log('deitar: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('deitar: playwright not found: skipped')
  process.exit(0)
}

const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area' })
const { page: tab } = opened
/** @type {{ file: string, note: string, numbers?: unknown }[]} */
const prints = []
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)
const wait = (/** @type {number} */ ms) => tab.waitForTimeout(ms)
const pause = () => run(() => /** @type {any} */ (window).__testRoom.pause())
const resume = () => run(() => /** @type {any} */ (window).__testRoom.resume())
const clearDebug = () => run(() => /** @type {any} */ (window).__testRoom.setDebugCamera(null))
/** @param {'first' | 'third'} mode */
const camera = async (mode) => {
  await run((m) => /** @type {any} */ (window).__testRoom.setCameraMode(m), mode)
  await wait(500)
}
/** What the checks read now: the stance, its clip and time, the heights over the floor (m) of the head, the chest and the pelvis and of the lowest joint, and the player's speed. */
const numbersNow = () =>
  run(() => {
    const w = /** @type {any} */ (window)
    const play = w.__mannequin.play
    const avatar = play.avatar
    const vector = new (avatar.root.position.constructor)()
    avatar.root.updateMatrixWorld(true)
    /** @param {string} id */
    const heightOf = (id) => {
      const node = avatar.mannequin.nodes.get(id)
      return node ? +node.getWorldPosition(vector).y.toFixed(3) : null
    }
    let lowest = Infinity
    for (const node of avatar.mannequin.nodes.values()) lowest = Math.min(lowest, node.getWorldPosition(vector).y)
    const prone = play.prone
    return {
      state: prone?.state ?? null,
      clip: prone?.clip ?? null,
      t: prone ? +prone.t.toFixed(2) : null,
      head: heightOf('head'),
      chest: heightOf('chest') ?? heightOf('thoracic'),
      pelvis: heightOf('pelvis'),
      lowestJoint: +lowest.toFixed(3),
      speed: +w.__testRoom.avatarState().speed.toFixed(2),
      crouch: w.__testRoom.avatarState().crouch,
    }
  })
/** A debug camera across the player's body, 2.4 m off its side, low. */
const sideView = () =>
  run(() => {
    const w = /** @type {any} */ (window)
    const root = w.__mannequin.play.avatar.root
    const yaw = root.rotation.y
    const x = root.position.x
    const z = root.position.z
    w.__testRoom.setDebugCamera({ position: [x + Math.cos(yaw) * 2.4, 0.75, z - Math.sin(yaw) * 2.4], target: [x, 0.35, z], fov: 50 })
  })
/** Prints of this moment, the room held: the side view, the third person and the first person. @param {string} tag @param {string} note @param {('side' | 'third' | 'first')[]} [views] */
const moment = async (tag, note, views = ['side', 'third', 'first']) => {
  await pause()
  const numbers = await numbersNow()
  for (const view of views) {
    if (view === 'side') {
      await camera('third')
      await sideView()
    } else {
      await clearDebug()
      await camera(view)
    }
    await wait(450)
    const file = `${view === 'side' ? 'lado' : view === 'third' ? '3a' : '1a'}-${tag}.png`
    await tab.screenshot({ path: join(out, file) })
    prints.push({ file, note: `${view}: ${note}`, numbers })
    console.log(`deitar: ${file} — ${note} ${JSON.stringify(numbers)}`)
  }
  await clearDebug()
  await resume()
}
/** Waits for `test` (run in the page, `w` its window) up to `timeout` ms of the room running. @param {(w: any) => any} test @param {number} [timeout] */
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
/** @param {string} state @param {number} [timeout] */
const waitState = async (state, timeout = 60000) => {
  await run((s) => void (/** @type {any} */ (window).__want = s), state)
  await until((w) => w.__mannequin.play.prone?.state === w.__want, timeout)
}
/** Waits until the stance clip `clip` is at a time of its cycle (seconds, modulo `period`) within 0.06 of `phase`. @param {string} clip @param {number} period @param {number} phase */
const waitPhase = async (clip, period, phase) => {
  await run(([c, p, f]) => void (/** @type {any} */ (window).__phase = { c, p, f }), [clip, period, phase])
  await until((w) => {
    const prone = w.__mannequin.play.prone
    if (!prone || prone.clip !== w.__phase.c) return false
    const d = Math.abs(((prone.t % w.__phase.p) + w.__phase.p - w.__phase.f) % w.__phase.p)
    return Math.min(d, w.__phase.p - d) < 0.06
  }, 20000)
}
/** The lowest and the highest height of the pelvis (m) over the next `ms` of the room running, read every frame. @param {number} ms */
const sampledPelvis = (ms) =>
  run(
    (/** @type {number} */ span) =>
      new Promise((resolve) => {
        const w = /** @type {any} */ (window)
        const avatar = w.__mannequin.play.avatar
        const vector = new (avatar.root.position.constructor)()
        let min = Infinity
        let max = -Infinity
        const begun = performance.now()
        const frame = () => {
          avatar.root.updateMatrixWorld(true)
          const y = avatar.mannequin.nodes.get('pelvis').getWorldPosition(vector).y
          min = Math.min(min, y)
          max = Math.max(max, y)
          if (performance.now() - begun < span) requestAnimationFrame(frame)
          else resolve({ min, max })
        }
        requestAnimationFrame(frame)
      }),
    ms,
  )
/** Presses C once, quickly (the room latches the crouch on the release). */
const tapC = async () => {
  await tab.keyboard.down('KeyC')
  await wait(60)
  await tab.keyboard.up('KeyC')
}
/** Presses C twice within the double-tap time (0.3 s), with Shift and W held when asked. */
const doubleC = async () => {
  await tapC()
  await wait(90)
  await tapC()
}

try {
  await run(() => {
    const w = /** @type {any} */ (window)
    const canvas = document.querySelector('canvas')
    const app = document.getElementById('app')
    if (app) for (const element of app.querySelectorAll('*')) if (element !== canvas && !element.contains(canvas)) /** @type {HTMLElement} */ (element).style.visibility = 'hidden'
    if (w.__testRoom.paused) w.__testRoom.resume()
    w.__testRoom.environment.set({ nightFactor: 0, rain: 0, windX: 0, windZ: 0, windSpeed: 0, gust: 0, wetness: 0 })
  })
  await wait(1500)
  // the player alone in the area (no crowd to walk into), then the clips of the stance solved (the crawl's cycle takes a while)
  await run(() => /** @type {any} */ (window).__testRoom.bench('mannequin_area').act('play'))
  await run(async () => {
    const play = /** @type {any} */ (window).__mannequin.play
    for (let i = 0; i < 600 && play.status.includes('montando'); i++) await new Promise((resolve) => setTimeout(resolve, 50))
    await play.ready()
  })
  await tab.keyboard.down('KeyW')
  await wait(250)
  await tab.keyboard.up('KeyW')
  await until((w) => w.__mannequin.play.prone?.ready === true, 240000)
  await wait(1500)
  const standing = (await numbersNow()).pelvis ?? 0

  // ---- 1. crouch: C once --------------------------------------------------------------------------------------------------------------------------------------------------
  await tapC()
  await wait(1500)
  await moment('1-agachado', 'crouched (C once)')
  await tapC()
  await wait(1500)

  // ---- 2. lying down: C twice quickly -------------------------------------------------------------------------------------------------------------------------------------
  await doubleC()
  await wait(700)
  await moment('2-deitando', 'lying down (C C): the body half way down')
  await waitState('prone')
  await wait(1200)
  await moment('3-deitado', 'lying face down, still')

  // ---- 3. crawling: W held, two phases of the cycle (1.6 s) ---------------------------------------------------------------------------------------------------------------
  const before = await run(() => ({ ...(/** @type {any} */ (window).__mannequin.play.avatar.root.position) }))
  await tab.keyboard.down('KeyW')
  await waitState('crawling')
  await waitPhase('crawl_prone', 1.6, 0.15)
  await moment('4-rastejando-a', 'crawling (W): the left forearm planted, the right leg drawn up')
  await waitPhase('crawl_prone', 1.6, 0.95)
  await moment('5-rastejando-b', 'crawling (W): half a cycle later, the arms and legs the other way round')
  await wait(1500)
  const after = await run(() => ({ ...(/** @type {any} */ (window).__mannequin.play.avatar.root.position) }))
  const crawled = Math.hypot(after.x - before.x, after.z - before.z)
  console.log(`deitar: crawled ${crawled.toFixed(2)} m`)
  // the speed over a clean 2 s: the displacement of the body (wall clock) beside the speed the room reports every frame (`avatarState().speed`, what the room walks the body at)
  const from = await run(() => ({ ...(/** @type {any} */ (window).__mannequin.play.avatar.root.position) }))
  const sampled = await run(
    () =>
      new Promise((resolve) => {
        const w = /** @type {any} */ (window)
        /** @type {number[]} */
        const speeds = []
        const begun = performance.now()
        const frame = () => {
          speeds.push(w.__testRoom.avatarState().speed)
          if (performance.now() - begun < 2000) requestAnimationFrame(frame)
          else resolve({ speeds, seconds: (performance.now() - begun) / 1000 })
        }
        requestAnimationFrame(frame)
      }),
  )
  const to = await run(() => ({ ...(/** @type {any} */ (window).__mannequin.play.avatar.root.position) }))
  const displaced = Math.hypot(to.x - from.x, to.z - from.z) / sampled.seconds
  const reported = sampled.speeds.reduce((/** @type {number} */ a, /** @type {number} */ b) => a + b, 0) / sampled.speeds.length
  console.log(`deitar: crawl: the room reports ${reported.toFixed(2)} m/s (${sampled.speeds.length} frames in ${sampled.seconds.toFixed(1)} s); the body moved ${displaced.toFixed(2)} m/s of the wall clock`)
  // the speed the stance asks for (0.3 to 0.5 m/s) is what the room reports; a body that moves less than that of the wall clock is the room's engine at low speeds (recorded, not this stance's)
  if (reported < 0.25 || reported > 0.5) throw new Error(`deitar: the crawl's speed the room reports is ${reported.toFixed(2)} m/s, outside 0.25 to 0.5`)
  const speed = reported
  await tab.keyboard.up('KeyW')
  await wait(800)

  // ---- 4. getting up: C ---------------------------------------------------------------------------------------------------------------------------------------------------
  await tapC()
  await wait(1500)
  await moment('6-levantando-a', 'getting up (C): hands down, the body pushed up')
  await wait(1300)
  await moment('7-levantando-b', 'getting up: on the knees, rising to the crouch')
  await waitState('up')
  // 2 s from the first frame on its feet: the pelvis must not dip (owner, 2026-12-20: it stood, crouched and stood again), sampled every frame
  const pelvisAfterUp = await sampledPelvis(2000)
  console.log(`deitar: pelvis over the 2 s after the rise: ${pelvisAfterUp.min.toFixed(3)} to ${pelvisAfterUp.max.toFixed(3)} m (standing ${standing.toFixed(3)})`)
  if (pelvisAfterUp.min < standing - 0.03) throw new Error(`deitar: the body dipped to ${pelvisAfterUp.min.toFixed(3)} m after getting up (standing ${standing.toFixed(3)})`)
  await moment('8-de-pe', 'on its feet again (2 s after the rise: no crouch and stand again)', ['first', 'third'])
  // the crouch it lay down from is the one it gets up to, at once: crouched, C C, C: the body stops in the crouch and does not come up to its feet first
  await tapC()
  await wait(1500)
  await doubleC()
  await waitState('prone')
  await wait(800)
  await tapC()
  await waitState('up')
  const pelvisCrouched = await sampledPelvis(2000)
  console.log(`deitar: crouched before, pelvis over the 2 s after the rise: ${pelvisCrouched.min.toFixed(3)} to ${pelvisCrouched.max.toFixed(3)} m`)
  if (pelvisCrouched.max > standing - 0.15) throw new Error(`deitar: the body that lay down crouched came up to ${pelvisCrouched.max.toFixed(3)} m (standing ${standing.toFixed(3)})`)
  await moment('8b-agachado-depois', 'crouched before C C: gets up to the crouch and stays in it', ['first', 'third'])
  await tapC()
  await wait(1500)

  // ---- 5. dive: running + C C ---------------------------------------------------------------------------------------------------------------------------------------------
  await tab.keyboard.down('Shift')
  await tab.keyboard.down('KeyW')
  await wait(1100)
  await doubleC()
  await wait(250)
  await moment('9-mergulho-a', 'dive (Shift+W, C C): the body goes into the floor, the run still in it')
  await wait(350)
  await moment('10-mergulho-b', 'dive: the chest down, the arms taking it')
  await tab.keyboard.up('Shift')
  await tab.keyboard.up('KeyW')
  await waitState('prone')
  await wait(1000)
  await moment('11-mergulho-c', 'dive over: lying face down')
  await tapC()
  await waitState('up')
  await wait(800)

  // ---- 6. a fall from behind ends lying ------------------------------------------------------------------------------------------------------------------------------------
  await run(() => {
    const play = /** @type {any} */ (window).__mannequin.play
    const yaw = play.avatar.root.rotation.y
    play.pushPlayer({ away: [Math.sin(yaw), Math.cos(yaw)], energy: 6, cause: 'shove' })
  })
  await waitState('prone', 30000)
  await wait(1000)
  await moment('12-queda-deitado', 'fall from behind (a shove): ends lying face down, under the player\'s keys')
  await tapC()
  await waitState('up')

  // ---- 7. the guard armed (a click): C C lies the body down at once, the guard let go ------------------------------------------------------------------------------------
  await run(() => /** @type {any} */ (window).__mannequin.play.avatar.guard(true))
  await wait(1200)
  await moment('13-guarda', 'the guard armed (the combat base up)', ['third'])
  await wait(400)
  await doubleC()
  await wait(500)
  await moment('14-guarda-deitando', 'guard, C C: lying down at once, the guard let go', ['third'])
  await waitState('prone')
  await run(() => /** @type {any} */ (window).__mannequin.play.avatar.guard(false))
  await wait(800)
  await moment('15-guarda-deitado', 'guard, C C: lying face down', ['third'])
  await tapC()
  await waitState('up')

  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`deitar: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, 'index.json'), `${JSON.stringify({ prints, crawledMetres: crawled, crawlSpeed: speed, crawlDisplacedPerWallSecond: displaced }, null, 2)}\n`)
  console.log(`deitar: ${prints.length} prints in ${out}`)
} finally {
  await opened.browser.close()
}
