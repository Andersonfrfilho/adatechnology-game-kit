// The player's blows on the walkers of the street (owner, 2026-12-21: "estou batendo neles e nada está acontecendo"), recorded in the browser (CLAUDE.md §5): a punch, a kick and a shove on an adult
// walker of "Rua: pedestres (esbarrões)", first and third person, close frames from the impact; each asserts the reaction happened (the walker leaves the walk, reacts as a bump does, the street draws
// it) and that the walker is back in the flow afterwards; a blow that misses (out of reach) does nothing.
// Prints go to .omc/golpes-rua/shots (or GOLPES_RUA_OUT/shots), shots/index.json lists them. Run: node build.mjs && node golpes-rua.mjs. File:// with the network blocked.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const root = process.env.GOLPES_RUA_OUT ?? join(here, '../../.omc/golpes-rua')
const out = join(root, 'shots')
if (!existsSync(page)) {
  console.log('golpes-rua: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('golpes-rua: playwright not found: skipped')
  process.exit(0)
}

const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area' })
const { page: tab } = opened
/** @type {{ file: string, note: string, numbers?: unknown }[]} */
const prints = []
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)
/** @param {string} file @param {string} note @param {unknown} [numbers] */
const shot = async (file, note, numbers) => {
  await tab.screenshot({ path: join(out, file) })
  prints.push({ file, note, numbers })
  console.log(`golpes-rua: ${file} — ${note}${numbers ? ` ${JSON.stringify(numbers)}` : ''}`)
}
/** @param {boolean} ok @param {string} what */
const check = (ok, what) => {
  if (!ok) throw new Error(`golpes-rua: ${what}`)
  console.log(`golpes-rua: ok — ${what}`)
}
const pause = () => run(() => /** @type {any} */ (window).__testRoom.pause())
const resume = () => run(() => /** @type {any} */ (window).__testRoom.resume())
/** @param {'first' | 'third'} mode */
const camera = async (mode) => {
  await run((m) => /** @type {any} */ (window).__testRoom.setCameraMode(m), mode)
  await tab.waitForTimeout(500)
}
const clearDebug = () => run(() => /** @type {any} */ (window).__testRoom.setDebugCamera(null))
/** @param {[number, number, number]} position @param {[number, number, number]} target @param {number} [fov] */
const debugCamera = async (position, target, fov = 50) => {
  await run(([p, t, f]) => /** @type {any} */ (window).__testRoom.setDebugCamera({ position: p, target: t, fov: f }), [position, target, fov])
  await frames()
}
/** Two drawn frames (the room draws while paused: the print must not catch the camera of before). */
const frames = async () => {
  await run(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(undefined)))))
  await tab.waitForTimeout(250)
}
/** Waits for `test` (run in the page each frame) and holds the room there. @param {(...args: any[]) => any} test @param {any} [arg] @param {number} [timeout] */
const until = (test, arg, timeout = 60000) =>
  tab.waitForFunction(
    (/** @type {[string, unknown]} */ [source, a]) => {
      const w = /** @type {any} */ (window)
      // eslint-disable-next-line no-new-func
      if (!new Function('w', 'a', `return (${source})(w, a)`)(w, a)) return false
      w.__testRoom.pause()
      return true
    },
    [test.toString(), arg],
    { timeout, polling: 'raf' },
  )
const flowTime = () => run(() => /** @type {any} */ (window).__mannequin.street.stats.time)
/** The walker's flow state and reaction now. */
const walker = () => run(() => { const w = /** @type {any} */ (window); const one = w.__mannequin.street.walker(0); const agent = w.__mannequin.street.flow.agents[0]; return { x: one.x, z: one.z, state: agent.state, reaction: agent.reaction?.outcome.kind ?? null, drawn: one.reaction, down: one.down, drawnState: one.state, lookAt: agent.lookAt, after: agent.after?.kind ?? null } })
const CENTRE = /** @type {[number, number]} */ ([0, 14])
/** How far the player stands from the walker (m): within every blow's reach. */
const NEAR = 0.8

/**
 * One adult walker standing at the centre of the street facing the player, who stands `away` metres south of it looking at it: held every frame until `release`.
 * @param {number} seed @param {number} [away]
 */
const stage = async (seed, away = NEAR) => {
  await run(([n, c, a, s]) => {
    const w = /** @type {any} */ (window)
    w.__testRoom.bench('mannequin_area').set('street', String(n))
    w.__mannequin.street.start(n, { seed: s, centre: c })
    w.__testRoom.look([c[0], 1.6, c[1] - 3.5 - a], [c[0], 1.2, c[1]])
  }, [1, CENTRE, 3, seed])
  await run(() => /** @type {any} */ (window).__mannequin.street.ready())
  await resume()
  // it walks to the centre by the flow's own way (`moveBy`, swept in the engine), asked again until it is there
  await tab.waitForFunction(
    (/** @type {[[number, number]]} */ [c]) => {
      const flow = /** @type {any} */ (window).__mannequin.street.flow
      const one = flow.agents[0]
      const dx = c[0] - one.x
      const dz = c[1] - one.z
      if (Math.hypot(dx, dz) < 0.04) return true
      flow.moveBy(0, dx, dz)
      return false
    },
    [CENTRE],
    { timeout: 60000, polling: 'raf' },
  )
  await run(([c, a]) => {
    const w = /** @type {any} */ (window)
    const flow = w.__mannequin.street.flow
    const one = flow.agents[0]
    // it stands where it is, facing the player (south: its front is (sin yaw, cos yaw))
    Object.assign(one, { goal: [c[0], c[1]], yaw: Math.PI, cruise: 0, vx: 0, vz: 0, state: 'walking', hold: 0, held: 0, reaction: null, look: 0, lookAt: null, distracted: 1000, nextRoll: 1000, shift: [0, 0], pending: null, after: null })
    w.__held = { x: c[0], z: c[1], away: a }
    if (!w.__holdLoop) {
      w.__holdLoop = true
      const go = () => {
        const hold = w.__held
        if (hold && !w.__mannequin.play.playerDown && !w.__testRoom.paused) {
          const eye = w.__mannequin.play.avatar.eye().y
          w.__testRoom.look([hold.x, eye, hold.z - hold.away], [hold.x, eye - 0.05, hold.z])
        }
        requestAnimationFrame(go)
      }
      requestAnimationFrame(go)
    }
  }, [CENTRE, away])
  await resume()
  // the player's body faces it and stands within reach
  await tab.waitForFunction(
    (/** @type {[number, number, number]} */ [cx, cz, d]) => {
      const me = /** @type {any} */ (window).__mannequin.play.avatar.root
      const want = Math.atan2(cx - me.position.x, cz - me.position.z)
      let delta = me.rotation.y - want
      delta = Math.atan2(Math.sin(delta), Math.cos(delta))
      return Math.abs(delta) < 0.12 && Math.hypot(cx - me.position.x, cz - me.position.z) < d + 0.15
    },
    [CENTRE[0], CENTRE[1], away],
    { timeout: 30000, polling: 250 },
  ).catch(() => console.log('golpes-rua: the player did not face the walker'))
  await tab.waitForTimeout(400)
}
const release = () => run(() => void (/** @type {any} */ (window).__held = null))

/** The blows: how each is thrown (retried while its clips are not solved) and what it must do to the walker. */
const BLOWS = /** @type {const} */ ([
  { tag: 'soco', note: 'a cross to the head', throw: () => /** @type {any} */ (window).__mannequin.play.act('punch_right'), reactions: ['stagger', 'fall'] },
  { tag: 'chute', note: 'a front kick to the trunk', throw: () => /** @type {any} */ (window).__mannequin.play.kick('front'), reactions: ['stagger', 'fall'] },
  { tag: 'rasteira', note: 'a sweep to the foot', throw: () => /** @type {any} */ (window).__mannequin.play.kick('sweep'), reactions: ['fall'] },
  { tag: 'empurrao', note: 'a firm shove', throw: () => /** @type {any} */ (window).__mannequin.play.shove({ impulse: 90 }), reactions: ['stagger', 'fall'] },
])
const report = /** @type {Record<string, unknown>} */ ({})
try {
  await run(() => {
    const w = /** @type {any} */ (window)
    const canvas = document.querySelector('canvas')
    const app = document.getElementById('app')
    if (app) for (const element of app.querySelectorAll('*')) if (element !== canvas && !element.contains(canvas)) /** @type {HTMLElement} */ (element).style.visibility = 'hidden'
    if (w.__testRoom.paused) w.__testRoom.resume()
    w.__testRoom.environment.set({ nightFactor: 0, rain: 0, windX: 0, windZ: 0, windSpeed: 0, gust: 0, wetness: 0 })
  })
  await tab.waitForTimeout(1500)
  await run(async () => {
    const w = /** @type {any} */ (window)
    w.__testRoom.bench('mannequin_area').act('play')
    const play = w.__mannequin.play
    for (let i = 0; i < 600 && play.status.includes('montando'); i++) await new Promise((resolve) => setTimeout(resolve, 50))
    await play.ready()
  })

  // ---- a blow that misses: the walker 2.5 m away is out of every reach ------------------------------------------------------------------------------------------------------------------
  await camera('third')
  await stage(21, 2.5)
  await run(() => /** @type {any} */ (window).__mannequin.play.act('punch_right'))
  await tab.waitForTimeout(1500)
  const missed = await walker()
  check(missed.state === 'walking' && missed.reaction === null, `a punch at a walker out of reach does nothing (${missed.state}, ${missed.reaction})`)
  await release()

  // ---- the blows, third and first person ------------------------------------------------------------------------------------------------------------------------------------------
  let seed = 30
  for (const mode of /** @type {const} */ (['third', 'first']).filter((m) => !process.env.GOLPES_MODE || m === process.env.GOLPES_MODE)) {
    await camera(mode)
    for (const blow of BLOWS.filter((b) => !process.env.GOLPES_ONLY || b.tag === process.env.GOLPES_ONLY)) {
      await stage(seed++)
      const suffix = mode === 'first' ? '1a' : '3a'
      // thrown until it is thrown (the kick's clips are solved off the frame): a blow that is not thrown yet answers false
      const thrown = await run(async (source) => {
        // eslint-disable-next-line no-new-func
        const throwIt = new Function(`return (${source})()`)
        for (let i = 0; i < 180; i++) {
          if (throwIt()) return true
          await new Promise((resolve) => setTimeout(resolve, 500))
        }
        return false
      }, blow.throw.toString())
      check(thrown, `${blow.tag}: ${blow.note} was thrown (${mode} person)`)
      await until((w) => w.__mannequin.street.flow.agents[0].reaction !== null, null, 20000)
      const t0 = await flowTime()
      const first = await walker()
      check(first.state !== 'walking' && blow.reactions.includes(first.reaction ?? ''), `${blow.tag}: the walker reacts (${first.reaction}, state ${first.state}) (${mode} person)`)
      for (const [name, at] of /** @type {const} */ ([['impacto', 0], ['reage', 0.25], ['recupera', 0.9], ['depois', 1.8]])) {
        await until((w, t) => w.__mannequin.street.stats.time >= t, t0 + at, 30000).catch(() => undefined)
        const one = await walker()
        const numbers = { time: +((await flowTime()) - t0).toFixed(2), state: one.state, reaction: one.reaction, drawn: one.drawn, down: one.down, drawnState: one.drawnState, after: one.after }
        if (mode === 'third') await debugCamera([one.x + 3, 1.3, one.z - NEAR / 2], [one.x, 0.95, one.z - NEAR / 2], 50)
        else await frames()
        await shot(`${blow.tag}-${name}-${suffix}.png`, `${blow.note} on a walker of the street, ${name}, ${mode} person`, numbers)
        await clearDebug()
        await resume()
      }
      // it goes back to the flow: walking again (the one down gets up first)
      await release()
      await until((w) => w.__mannequin.street.flow.agents[0].state === 'walking', null, 90000).catch(() => undefined)
      const after = await walker()
      check(after.state === 'walking' && after.reaction === null, `${blow.tag}: the walker is back in the flow (${mode} person)`)
      await resume()
    }
  }
  await run(() => /** @type {any} */ (window).__mannequin.street.stop())
  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`golpes-rua: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, 'index.json'), `${JSON.stringify({ prints, ...report }, null, 2)}\n`)
  console.log(`golpes-rua: ${prints.length} prints in ${out}`)
} finally {
  await opened.browser.close()
}
