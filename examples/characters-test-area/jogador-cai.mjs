// The player pushed from behind falls on the FIRST push (fix/jogador-nao-cai: after #987 its first fall waited for the one-leg rises and turned into a stumble): the play mode entered
// and its `ready()` awaited only, then one shove from behind (`pushPlayer`), printed as it falls and lies in third person (a debug camera 3 m off its right side) and in the room's own
// first-person camera (CLAUDE.md §5), the room held at each moment. Every print lists what was read at it: the push's outcome, the phase, the heights of the head and the pelvis, the falls
// that got up firm (`firmRises`).
// Prints go to examples/characters-test-area/shots/jogador-cai/ (or JOGADOR_CAI_OUT), with index.json listing each print and the numbers read at it.
// Run: node build.mjs && node jogador-cai.mjs. Software GL, file:// with the network blocked.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.JOGADOR_CAI_OUT ?? join(here, 'shots/jogador-cai')
if (!existsSync(page)) {
  console.log('jogador-cai: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('jogador-cai: playwright not found: skipped')
  process.exit(0)
}

/** Seconds after the push to print at: on the way down, at the floor, lying. */
const MOMENTS = [0.15, 0.35, 0.6, 1.2]

const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area' })
const { page: tab } = opened
/** @type {{ file: string, note: string, numbers?: unknown }[]} */
const prints = []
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
/** What is read now: the phase, the heights over the floor (m) of the head and the pelvis, the falls that got up firm. */
const numbersNow = () =>
  run(() => {
    const play = /** @type {any} */ (window).__mannequin.play
    const avatar = play.avatar
    const vector = new (avatar.root.position.constructor)()
    avatar.root.updateMatrixWorld(true)
    /** @param {string} id */
    const heightOf = (id) => {
      const node = avatar.mannequin.nodes.get(id)
      return node ? +node.getWorldPosition(vector).y.toFixed(3) : null
    }
    /** @type {{ down: unknown, prone: unknown, head: number | null, pelvis: number | null, firmRises: number, eye?: number }} */
    const read = { down: play.playerDown, prone: play.prone?.state ?? null, head: heightOf('head'), pelvis: heightOf('pelvis'), firmRises: play.firmRises }
    return read
  })
/** @type {{ x: number, z: number, yaw: number }} */
let anchor = { x: 0, z: 0, yaw: 0 }
/** Prints of this moment, the room held: third person from the right side, then the room's own first-person camera. @param {string} tag @param {string} note */
const moment = async (tag, note) => {
  await run(() => /** @type {any} */ (window).__testRoom.pause())
  const numbers = await numbersNow()
  for (const view of /** @type {const} */ (['third', 'first'])) {
    if (view === 'third') {
      await run(() => /** @type {any} */ (window).__testRoom.setCameraMode('third'))
      await run((a) => {
        /** @type {any} */ (window).__testRoom.setDebugCamera({ position: [a.x - Math.cos(a.yaw) * 3, 1.0, a.z + Math.sin(a.yaw) * 3], target: [a.x, 0.55, a.z], fov: 50 })
      }, anchor)
    } else {
      await run(() => /** @type {any} */ (window).__testRoom.setDebugCamera(null))
      await run(() => /** @type {any} */ (window).__testRoom.setCameraMode('first'))
    }
    // three frames drawn with this camera (a loaded machine draws slower than any fixed wait)
    await run(() => void (/** @type {any} */ (window).__framesAt = /** @type {any} */ (window).__roomClock.frames + 3))
    await until((w) => w.__roomClock.frames >= w.__framesAt, 30000)
    await wait(100)
    if (view === 'first') numbers.eye = await run(() => +(/** @type {any} */ (window).__testRoom.camera.position.y).toFixed(3))
    const file = `${view === 'third' ? '3a' : '1a'}-${tag}.png`
    await tab.screenshot({ path: join(out, file) })
    prints.push({ file, note: `${view}: ${note}`, numbers })
  }
  console.log(`jogador-cai: ${tag} — ${note} ${JSON.stringify(numbers)}`)
  await run(() => /** @type {any} */ (window).__testRoom.setDebugCamera(null))
  await run(() => /** @type {any} */ (window).__testRoom.setCameraMode('third'))
  await run(() => /** @type {any} */ (window).__testRoom.resume())
}

try {
  await run(() => {
    const w = /** @type {any} */ (window)
    const canvas = document.querySelector('canvas')
    const app = document.getElementById('app')
    if (app) for (const element of app.querySelectorAll('*')) if (element !== canvas && !element.contains(canvas)) /** @type {HTMLElement} */ (element).style.visibility = 'hidden'
    if (w.__testRoom.paused) w.__testRoom.resume()
    w.__testRoom.environment.set({ nightFactor: 0, rain: 0, windX: 0, windZ: 0, windSpeed: 0, gust: 0, wetness: 0 })
    const clock = { t: 0, last: performance.now(), frames: 0 }
    w.__roomClock = clock
    const tick = () => {
      const at = performance.now()
      if (!w.__testRoom.paused) clock.t += Math.min(0.1, (at - clock.last) / 1000)
      clock.last = at
      clock.frames++
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  await wait(1500)
  await run(() => /** @type {any} */ (window).__testRoom.bench('mannequin_area').act('play'))
  // only what the room waits for (`ready()`): the first push is the first fall, its one-leg rises may still be on the way
  await run(async () => {
    const play = /** @type {any} */ (window).__mannequin.play
    for (let i = 0; i < 600 && play.status.includes('montando'); i++) await new Promise((resolve) => setTimeout(resolve, 50))
    await play.ready()
  })
  // a first step: the room's controller lays the first-person view by the body only once it has taken input (without it the view stays where the room opened)
  await tab.keyboard.down('KeyW')
  await wait(250)
  await tab.keyboard.up('KeyW')
  await wait(800)
  anchor = await run(() => {
    const root = /** @type {any} */ (window).__mannequin.play.avatar.root
    return { x: root.position.x, z: root.position.z, yaw: root.rotation.y }
  })
  // a hard shove from behind: thrown the way its body faces
  const kind = await run((a) => /** @type {any} */ (window).__mannequin.play.pushPlayer({ away: [Math.sin(a.yaw), Math.cos(a.yaw)], energy: 1.6, cause: 'shove' }), anchor)
  const start = await run(() => /** @type {any} */ (window).__roomClock.t)
  console.log(`jogador-cai: the first push from behind: ${kind}`)
  for (const [i, seconds] of MOMENTS.entries()) {
    await run((target) => void (/** @type {any} */ (window).__target = target), start + seconds)
    await until((w) => {
      if (w.__roomClock.t < w.__target) return false
      w.__testRoom.pause()
      return true
    }, 60000)
    await moment(`empurrao-costas-${i + 1}`, `first push from behind (${kind}), ${seconds} s`)
  }
  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`jogador-cai: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, 'index.json'), `${JSON.stringify({ kind, prints }, null, 2)}\n`)
  console.log(`jogador-cai: ${prints.length} prints in ${out}`)
} finally {
  await opened.browser.close()
}
