// Two walkers slipping past each other with the shoulder turned (owner, 2026-12-22: "virar o ombro para passar"), recorded in the browser (CLAUDE.md §5): the flow's passage (`passing`, the
// capsule as thick as the chest) drawn as the chest's turn (`sidewaysAnglesOf` of game-characters). Staged on a street of two: they come head on 0.3 m apart sideways, distracted (they do not step
// aside by looking ahead), and each asks passage to its own side a moment before they meet; prints from the side (before and while they pass) and from the player's camera (third and first
// person). Prints go to .omc/faixa-estreita/shots (or FAIXA_OUT/shots). Run: node build.mjs && node faixa-estreita.mjs. File:// with the network blocked.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const root = process.env.FAIXA_OUT ?? join(here, '../../.omc/faixa-estreita')
const out = join(root, 'shots')
/** What to print: `side` (the side views), `third`, `first` (the player's camera); all by default (FAIXA_MODES=first: that one alone). */
const modes = new Set((process.env.FAIXA_MODES ?? 'side,third,first').split(','))
if (!existsSync(page)) {
  console.log('faixa-estreita: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('faixa-estreita: playwright not found: skipped')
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
  console.log(`faixa-estreita: ${file} — ${note}${numbers ? ` ${JSON.stringify(numbers)}` : ''}`)
}
const pause = () => run(() => /** @type {any} */ (window).__testRoom.pause())
const resume = () => run(() => /** @type {any} */ (window).__testRoom.resume())
/** Two drawn frames (the room draws while paused: the print must not catch the camera of before). */
const frames = async () => {
  await run(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(undefined)))))
  await tab.waitForTimeout(250)
}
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
/** Waits for `test` (run in the page each frame) and holds the room there. @param {(...args: any[]) => any} test @param {any} [arg] @param {number} [timeout] */
const until = (test, arg, timeout = 30000) =>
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
/** Walker `id` as drawn. @param {number} id */
const walker = (id) => run((i) => /** @type {any} */ (window).__mannequin.street.walker(i), id)
const CENTRE = /** @type {[number, number]} */ ([0, 14])

/** A street of two staged to slip past each other: walker 0 east, walker 1 west, 0.3 m apart sideways; the player `away` m south of it looking at it. */
const stage = async (/** @type {number} */ away) => {
  await run(([c, a]) => {
    const w = /** @type {any} */ (window)
    w.__testRoom.bench('mannequin_area').set('street', '2')
    w.__mannequin.street.start(2, { seed: 1, centre: c })
    w.__testRoom.look([c[0], 1.6, c[1] - a], [c[0], 1.2, c[1]])
  }, [CENTRE, away])
  await run(() => /** @type {any} */ (window).__mannequin.street.ready())
  // the bodies walk in the engine: the flow's `moveBy` walks them to their places (at most 1.8 m a call), asked again until both stand there
  const places = /** @type {[number, number, number][]} */ ([[0, CENTRE[0] - 3, CENTRE[1] + 0.15], [1, CENTRE[0] + 3, CENTRE[1] - 0.15]])
  for (let tries = 0; tries < 40; tries++) {
    const far = await run((ps) => {
      const s = /** @type {any} */ (window).__mannequin.street
      let worst = 0
      for (const [i, x, z] of ps) {
        const one = s.flow.agents[i]
        Object.assign(one, { goal: [x, z], cruise: 0, vx: 0, vz: 0, distracted: 1000, nextRoll: 1000 })
        const d = Math.hypot(x - one.x, z - one.z)
        worst = Math.max(worst, d)
        if (d > 0.03) s.flow.moveBy(i, x - one.x, z - one.z)
      }
      return worst
    }, places)
    if (far < 0.05) break
    await tab.waitForTimeout(400)
  }
  await pause()
  await run((ps) => {
    const s = /** @type {any} */ (window).__mannequin.street
    for (const [i, x, z] of ps) {
      const one = s.flow.agents[i]
      const gx = x < 0 ? x + 12 : x - 12
      const yaw = gx > x ? Math.PI / 2 : -Math.PI / 2
      Object.assign(one, { goal: [gx, z], yaw, cruise: 1.2, vx: Math.sin(yaw) * 1.2, vz: 0, state: 'walking', hold: 0, held: 0, reaction: null, look: 0, lookAt: null, distracted: 1000, nextRoll: 1000, shift: [0, 0], passing: 0 })
    }
  }, places)
  await resume()
  // a moment before they meet each asks passage to its right (both step apart: walker 0 to +z, walker 1 to -z), as a held walker of the flow does
  await until((w) => {
    const [a, b] = w.__mannequin.street.flow.agents
    return Math.abs(a.x - b.x) < 1.6
  })
  await run(() => {
    for (const one of /** @type {any} */ (window).__mannequin.street.flow.agents) Object.assign(one, { passing: 1.2, passSide: -1 })
  })
  await resume()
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
  await tab.waitForTimeout(1500)
  await run(async () => {
    const w = /** @type {any} */ (window)
    w.__testRoom.bench('mannequin_area').act('play')
    const play = w.__mannequin.play
    for (let i = 0; i < 600 && play.status.includes('montando'); i++) await new Promise((resolve) => setTimeout(resolve, 50))
    await play.ready()
  })

  // ---- from the side: before (walking, square shoulders) and while they pass (the chest turned)
  if (modes.has('side')) {
  await camera('third')
  await stage(6)
  await until((w) => Math.abs(w.__mannequin.street.walker(0).sideways) > 0.99 && Math.abs(w.__mannequin.street.walker(1).sideways) > 0.99)
  {
    const a = await walker(0)
    const b = await walker(1)
    const numbers = { a: { x: +a.x.toFixed(2), z: +a.z.toFixed(2), sideways: a.sideways }, b: { x: +b.x.toFixed(2), z: +b.z.toFixed(2), sideways: b.sideways } }
    const mx = (a.x + b.x) / 2
    const mz = (a.z + b.z) / 2
    await debugCamera([mx, 1.3, mz - 3.4], [mx, 1.0, mz])
    await shot('01-passam-lado.png', 'two walkers slip past each other, shoulders turned, from the side', numbers)
    await debugCamera([mx + 2.6, 1.9, mz + 0.4], [mx, 1.0, mz])
    await shot('02-passam-frente.png', 'the same moment along their way: the chests turned to their own sides', numbers)
    await clearDebug()
    await resume()
  }
  await until((w) => Math.abs(w.__mannequin.street.walker(0).sideways) < 0.01 && Math.abs(w.__mannequin.street.walker(0).x - w.__mannequin.street.walker(1).x) > 1.5, null, 20000).catch(() => console.log('faixa-estreita: the turn did not ease back'))
  {
    const a = await walker(0)
    const b = await walker(1)
    const mx = (a.x + b.x) / 2
    await debugCamera([mx, 1.3, (a.z + b.z) / 2 - 3.8], [mx, 1.0, (a.z + b.z) / 2])
    await shot('03-depois-lado.png', 'after: the shoulders square again, walking on', { a: a.sideways, b: b.sideways })
    await clearDebug()
    await resume()
  }

  }

  // ---- the player's camera, standing 3.5 m off: third and first person
  for (const mode of /** @type {const} */ (['third', 'first'])) {
    if (!modes.has(mode)) continue
    await camera(mode)
    await stage(3.5)
    await until((w) => Math.abs(w.__mannequin.street.walker(0).sideways) > 0.99)
    await frames()
    const a = await walker(0)
    await shot(`04-passam-${mode === 'first' ? '1a' : '3a'}.png`, `two walkers slip past each other, ${mode} person`, { sideways: a.sideways })
    await resume()
  }
  await camera('third')
  await run(() => /** @type {any} */ (window).__mannequin.street.stop())
  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`faixa-estreita: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, `index-${[...modes].join('-')}.json`), `${JSON.stringify({ prints }, null, 2)}\n`)
  console.log(`faixa-estreita: ${prints.length} prints in ${out}`)
} finally {
  await opened.browser.close()
}
