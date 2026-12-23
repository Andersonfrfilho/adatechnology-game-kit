// The opponent takes a blow (owner, 2026-12-22: "os golpes sempre têm ação e reação, mesmo em defesa e esquiva"), recorded in the browser frame by frame: the elder stops a jab on his guard, takes a
// clean cross to the face and a cross to the body. Six frames of each (just before the contact to half a second after), from the side, in the third person and in the first (CLAUDE.md §5).
// Prints go to examples/characters-test-area/shots/reacao-golpes/ (or REACAO_OUT), with index.json. Run: node build.mjs && node reacao-golpes.mjs. Software GL, file:// with the network blocked.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.REACAO_OUT ?? join(here, 'shots/reacao-golpes')
if (!existsSync(page)) {
  console.log('reacao-golpes: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('reacao-golpes: playwright not found: skipped')
  process.exit(0)
}

/** The elder about: the one who blocks, the one who does not. */
const WHO = 'elder_m'
const NEAR = 0.75
/** The frames printed, counted from the contact (1/60 s). */
const AT = [-1, 3, 6, 10, 18, 30]
/** The frame of the print before the contact, from the throw (the jab touches after some 33 frames, the cross after 30). @type {Record<string, number>} */
const CONTACT_BEFORE = { jab: 28, punch_right: 25 }
const CASES = /** @type {const} */ ([
  { name: 'jab-bloqueado', strike: 'jab', temperament: 'defensive', region: 'head' },
  { name: 'direto-limpo', strike: 'punch_right', temperament: 'untrained', region: 'head' },
  { name: 'direto-no-corpo', strike: 'punch_right', temperament: 'defensive', region: 'body' },
])

const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area' })
const { page: tab } = opened
await tab.setViewportSize({ width: 800, height: 600 })
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)
/** Steps of 1/60 s, the room held between them; until the blow touches the body when `until`. Answers the frames run. @param {number} count @param {boolean} [until] @returns {Promise<number>} */
const step = (count, until = false) =>
  run(([n, stop, who]) => {
    const w = /** @type {any} */ (window)
    const play = w.__mannequin.play
    const touched = () => play.fight.hits + play.fight.blocked
    const was = touched()
    w.__testRoom.resume()
    let k = 0
    while (k < n && !(stop && touched() > was)) {
      play.fightVitals(who)?.reset()
      w.__testRoom.update(1 / 60)
      k++
    }
    w.__testRoom.pause()
    return stop && touched() === was ? -1 : k
  }, [count, until, WHO])
/** @param {number} at @param {'head' | 'body'} region */
const stand = (at, region) =>
  run(([who, d, part]) => {
    const w = /** @type {any} */ (window)
    const { play } = w.__mannequin
    const body = play.others.find((/** @type {any} */ other) => other.id === who && !other.pair)
    const { measures } = play.npcOf(who).skeleton
    const { underbust, waist } = measures.sections.torso
    const height = part === 'head' ? measures.eyeHeight - 0.03 : underbust.height + 0.4 * (waist.height - underbust.height)
    w.__testRoom.look([body.x + Math.sin(body.yaw) * d, play.avatar.eye().y, body.z + Math.cos(body.yaw) * d], [body.x, height, body.z])
  }, [WHO, at, region])
/** The debug camera square on the two bodies, from the side with nobody else in the way; null takes it away. @param {boolean} on */
const sideView = (on) =>
  run(([who, show]) => {
    const w = /** @type {any} */ (window)
    if (!show) return w.__testRoom.setDebugCamera(null)
    const { play } = w.__mannequin
    const me = play.avatar.root.position
    const body = play.others.find((/** @type {any} */ other) => other.id === who && !other.pair)
    const length = Math.hypot(body.x - me.x, body.z - me.z) || 1
    const [ux, uz] = [(body.x - me.x) / length, (body.z - me.z) / length]
    const [mx, mz] = [(me.x + body.x) / 2, (me.z + body.z) / 2]
    /** @param {number} s */
    const clear = (s) => Math.min(...play.others.filter((/** @type {any} */ other) => other.id !== who).map((/** @type {any} */ other) => Math.hypot(mx - uz * 1.4 * s - other.x, mz + ux * 1.4 * s - other.z)))
    const s = clear(1) >= clear(-1) ? 1 : -1
    w.__testRoom.setDebugCamera({ position: [mx - uz * 2.1 * s, 1.3, mz + ux * 2.1 * s], target: [mx, 1.1, mz], fov: 50 })
  }, [WHO, on])

/** @type {{ file: string, note: string }[]} */
const prints = []
try {
  await run(() => {
    const w = /** @type {any} */ (window)
    const canvas = document.querySelector('canvas')
    for (const element of document.body.querySelectorAll('*')) if (element !== canvas && !element.contains(canvas)) /** @type {HTMLElement} */ (element).style.visibility = 'hidden'
    if (w.__testRoom.paused) w.__testRoom.resume()
    w.__testRoom.environment.set({ nightFactor: 0, rain: 0, windX: 0, windZ: 0, windSpeed: 0, gust: 0, wetness: 0 })
    w.__testRoom.bench('mannequin_area').act('play')
  })
  await run(async () => {
    const play = /** @type {any} */ (window).__mannequin.play
    for (let i = 0; i < 1200 && play.status.includes('montando'); i++) await new Promise((resolve) => setTimeout(resolve, 50))
    await play.ready()
  })
  // the scripted view hides the body until the player moves: a short step
  await tab.keyboard.down('KeyW')
  await tab.waitForTimeout(250)
  await tab.keyboard.up('KeyW')
  for (const camera of /** @type {const} */ (['third', 'first'])) {
    await run(() => { const room = /** @type {any} */ (window).__testRoom; if (room.paused) room.resume() })
    await run((mode) => /** @type {any} */ (window).__testRoom.setCameraMode(mode), camera)
    await tab.waitForTimeout(800)
    for (const { name, strike, temperament, region } of CASES) {
      await run(([who, how]) => /** @type {any} */ (window).__mannequin.play.cast(who, how, 'block'), [WHO, temperament])
      await stand(3.4, 'head')
      await step(560)
      await stand(NEAR, region)
      await step(2)
      await stand(NEAR, region)
      await step(1)
      const before = await run(() => { const { fight } = /** @type {any} */ (window).__mannequin.play; return { blocked: fight.blocked, landed: fight.landed } })
      if (!(await run((id) => /** @type {any} */ (window).__mannequin.play.act(id), strike))) throw new Error(`reacao-golpes: ${name}: the blow was not thrown`)
      /** @param {number} frame */
      const print = async (frame) => {
        for (const view of camera === 'third' ? ['lado', '3a'] : ['1a']) {
          await sideView(view === 'lado')
          await tab.waitForTimeout(350)
          const file = `${view}-${name}-${String(AT.indexOf(frame))}.png`
          await tab.screenshot({ path: join(out, file) })
          prints.push({ file, note: `${name}, ${frame} frames from the contact` })
        }
        await sideView(false)
      }
      // the guard and the blow on their way
      let waited = 0
      for (let touched = -1; touched < 0; waited++) {
        if (waited > 90) throw new Error(`reacao-golpes: ${name}: no contact`)
        if (waited === CONTACT_BEFORE[strike]) await print(-1)
        touched = await step(1, true)
      }
      let at = 1
      for (const frame of AT.slice(1)) {
        await step(frame - at)
        at = frame
        await print(frame)
      }
      const after = await run(() => { const { fight } = /** @type {any} */ (window).__mannequin.play; return { blocked: fight.blocked, landed: fight.landed } })
      console.log(`reacao-golpes: ${camera} ${name}: contact after ${waited} frames, blocked ${after.blocked - before.blocked}, landed ${after.landed - before.landed}`)
    }
  }
  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`reacao-golpes: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, 'index.json'), `${JSON.stringify({ prints }, null, 2)}\n`)
  console.log(`reacao-golpes: ${prints.length} prints in ${out}`)
} finally {
  await opened.browser.close()
}
