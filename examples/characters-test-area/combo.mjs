// The player's combo from clicks in a row (owner, 2026-12-21: "estou clicando com o mouse várias vezes com o golpe e ele não parte para o combo"), recorded in the browser, first and third
// person (CLAUDE.md §5): the room's punch (`room.use()`, what the left click does with bare hands) pressed during each blow chains jab, cross, hook and uppercut; each next blow starts in the
// window of the one before (`createStrikeChain` of game-player: at its contact), from its drive, never back on the guard. Close frames around each seam (3 frames before, at it, 3 and 6 after), the
// right-handed player and the left-handed one (Shift+H), against an adult body in its guard (defensive: it blocks). The third person is a debug camera over the player's shoulder (the
// room's own third-person camera stands far back in this area) and one across the two; the first person is the room's. The room is stepped by hand (`update(1/60)` in one task, then held), so the frames are exact.
// CB_URL opens a page served here; prints go to CB_OUT (default .omc/combo-jogador/shots), index.json beside them. Run: node build.mjs && node combo.mjs (file://, the network blocked).
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

/** @typedef {{ id: string, x: number, z: number, yaw: number, pair: boolean }} Other */
/** @typedef {{ time: number, times: { start: number, contact: number, end: number } }} Timeline */
/**
 * The part of `window.__mannequin` this script drives.
 * @typedef {{
 *   others: Other[], status: string, ready(): Promise<void>, act(id: string): boolean, setHandedness(hand: string): void, cast(id: string, temperament: string, style?: string, hand?: string): boolean,
 *   strikeReach(id: string): number, fight: { hits: number, landed: number, blocked: number, dodged: number },
 *   avatar: { root: { position: { x: number, z: number } }, eye(): { y: number }, lead(): string, fight: { started: number, contacts: number, strike: string | null, timeline: Timeline | null, fistOf(id: string): { hand: string } | null } },
 * }} Play
 */
/** @typedef {{ paused: boolean, resume(): void, pause(): void, update(dt: number): void, use(): string, setTool(id: string): void, look(from: number[], to: number[]): void, setDebugCamera(view: unknown): void, setCameraMode(mode: string): void, readonly strikeCombo: boolean | null, environment: { set(values: Record<string, number>): void }, bench(id: string): { act(id: string): void } | null }} Room */
/** @typedef {Window & { __testRoom: Room, __mannequin: { play: Play } }} RoomWindow */

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.CB_OUT ?? join(here, '../../.omc/combo-jogador/shots')
const url = process.env.CB_URL
if (url === undefined && !existsSync(page)) {
  console.log('combo: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return undefined } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('combo: playwright not found: skipped')
  process.exit(0)
}

const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area', ...(url ? { url } : {}) })
const { page: tab } = opened
/** The adult body the player punches: defensive, in its guard (`block`), it blocks what it can and takes the rest. */
const WHO = 'tall_m'
/** The share of a blow's way back the next one may start in (`STRIKE_CHAIN_DEFAULTS.window` of game-player: 1, from its contact). */
const WINDOW = 1
/** @type {{ file: string, note: string, numbers?: unknown }[]} */
const prints = []
/** @template A, R @param {(arg: A) => R | Promise<R>} fn @param {A} [arg] @returns {Promise<R>} */
const run = (fn, arg) => tab.evaluate(fn, /** @type {A} */ (arg))
/** @param {string} file @param {string} note @param {unknown} [numbers] */
const shot = async (file, note, numbers) => {
  await tab.screenshot({ path: join(out, file) })
  prints.push({ file, note, numbers })
  console.log(`combo: ${file} — ${note}${numbers ? ` ${JSON.stringify(numbers)}` : ''}`)
}
/** @param {'first' | 'third'} mode */
const camera = async (mode) => {
  await run((m) => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.setCameraMode(m), mode)
  await tab.waitForTimeout(500)
}
/** Steps the room `count` frames of 1/60 s in one task (the room held before and after). @param {number} count */
const frames = (count) =>
  run((n) => {
    const room = /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom
    room.resume()
    for (let i = 0; i < n; i++) room.update(1 / 60)
    room.pause()
  }, count)
/** The room's punch, as the left click with bare hands throws it (held again after). */
const click = () =>
  run(() => {
    const room = /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom
    room.resume()
    const status = room.use()
    room.pause()
    return status
  })
/** Steps frame by frame until the blow playing is `lead` frames short of its window (the next one starts there), at most `limit` frames; answers the frames stepped. @param {number} lead @param {number} limit */
const toWindow = (lead, limit) =>
  run(
    (/** @type {[number, number, number]} */ [ahead, share, max]) => {
      const w = /** @type {RoomWindow} */ (/** @type {unknown} */ (window))
      const room = w.__testRoom
      const fight = w.__mannequin.play.avatar.fight
      room.resume()
      let n = 0
      const short = () => {
        const line = fight.timeline
        if (!line) return true
        const contact = line.times.contact - line.times.start
        const opens = contact + (line.times.end - line.times.start - contact) * (1 - share)
        return opens - line.time <= ahead / 60 + 1e-6
      }
      while (n < max && !short()) {
        room.update(1 / 60)
        n++
      }
      room.pause()
      return n
    },
    [lead, WINDOW, limit],
  )
/** What the fight layer and the room say now. */
const state = () =>
  run(() => {
    const w = /** @type {RoomWindow} */ (/** @type {unknown} */ (window))
    const fight = w.__mannequin.play.avatar.fight
    const line = fight.timeline
    const { hits, landed, blocked, dodged } = w.__mannequin.play.fight
    return { strike: fight.strike, started: fight.started, contacts: fight.contacts, time: line ? Number(line.time.toFixed(3)) : null, toGuard: line ? Number((line.times.end - line.times.start - line.time).toFixed(3)) : null, hits, landed, blocked, dodged }
  })
/** The hand the player's strike `id` is thrown with (`Fight.fistOf`). @param {string} id */
const handOf = (id) => run((who) => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.avatar.fight.fistOf(who)?.hand, id)
/** The player `d` metres in front of the body, looking at the point of it `height` metres high. @param {number} d @param {number} height */
const standAt = (d, height) =>
  run(
    (/** @type {[string, number, number]} */ [who, dist, h]) => {
      const w = /** @type {RoomWindow} */ (/** @type {unknown} */ (window))
      const body = w.__mannequin.play.others.find((other) => other.id === who && !other.pair)
      if (!body) throw new Error(`no body ${who}`)
      const eye = w.__mannequin.play.avatar.eye().y
      w.__testRoom.look([body.x + Math.sin(body.yaw) * dist, eye, body.z + Math.cos(body.yaw) * dist], [body.x, h, body.z])
    },
    [WHO, d, height],
  )
/** A debug camera on the player and the body: `side` across the line between them, `shoulder` behind the player over its shoulder, on the body's front. @param {'side' | 'shoulder'} kind */
const debugView = (kind) =>
  run((/** @type {[string, string]} */ [who, k]) => {
    const w = /** @type {RoomWindow} */ (/** @type {unknown} */ (window))
    const me = w.__mannequin.play.avatar.root.position
    const body = w.__mannequin.play.others.find((other) => other.id === who && !other.pair)
    if (!body) throw new Error(`no body ${who}`)
    const ax = body.x - me.x
    const az = body.z - me.z
    const length = Math.hypot(ax, az) || 1
    const mx = (me.x + body.x) / 2
    const mz = (me.z + body.z) / 2
    const ux = ax / length
    const uz = az / length
    w.__testRoom.setDebugCamera(
      k === 'side'
        ? { position: [mx - uz * 2.4, 1.2, mz + ux * 2.4], target: [mx, 1.05, mz], fov: 50 }
        : { position: [me.x - ux * 0.9 - uz * 0.7, 1.75, me.z - uz * 0.9 + ux * 0.7], target: [body.x, 1.2, body.z], fov: 55 },
    )
  }, [WHO, kind])
const clearDebug = () => run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.setDebugCamera(null))
/** Writes `text` on the print. @param {string} text */
const caption = (text) =>
  run((t) => {
    let label = document.getElementById('combo-label')
    if (!label) {
      label = document.createElement('div')
      label.id = 'combo-label'
      label.style.cssText = 'position:fixed;left:12px;top:12px;padding:6px 12px;background:rgba(0,0,0,.75);color:#fff;font:600 22px monospace;z-index:99999;visibility:visible'
      document.body.appendChild(label)
    }
    label.textContent = t
  }, text)
/**
 * Prints of the frame the room is held on: the side view and the third person, and the first person when `firstToo`.
 * @param {string} tag @param {string} note @param {boolean} firstToo
 */
const moment = async (tag, note, firstToo) => {
  const numbers = await state()
  await caption(`${note} | ${numbers.strike} t=${numbers.time}s, guarda em ${numbers.toGuard}s`)
  await camera('third')
  await debugView('side')
  await tab.waitForTimeout(700)
  // set again: under load the camera switch of the line above can land after the first one
  await debugView('side')
  await tab.waitForTimeout(200)
  await shot(`lado-${tag}.png`, `side view, ${note}`, numbers)
  await debugView('shoulder')
  await tab.waitForTimeout(700)
  // set again: under load the camera switch of the line above can land after the first one
  await debugView('shoulder')
  await tab.waitForTimeout(200)
  await shot(`3a-${tag}.png`, `third person over the shoulder, ${note}`, numbers)
  await clearDebug()
  if (firstToo) {
    await camera('first')
    await tab.waitForTimeout(300)
    await shot(`1a-${tag}.png`, `first person, ${note}`, numbers)
  }
}
const NAMES = /** @type {const} */ ({ right: 'destro', left: 'canhoto' })

try {
  await run(() => {
    const w = /** @type {RoomWindow} */ (/** @type {unknown} */ (window))
    const canvas = document.querySelector('canvas')
    for (const element of document.body.querySelectorAll('*')) if (canvas && element !== canvas && !element.contains(canvas)) /** @type {HTMLElement} */ (element).style.visibility = 'hidden'
    if (w.__testRoom.paused) w.__testRoom.resume()
    w.__testRoom.environment.set({ nightFactor: 0, rain: 0, windX: 0, windZ: 0, windSpeed: 0, gust: 0, wetness: 0 })
  })
  await tab.waitForTimeout(1500)
  if ((await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.strikeCombo)) !== true) throw new Error('the page does not start with the punch combo on')
  await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.bench('mannequin_area')?.act('play'))
  await run(async () => {
    const play = /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play
    for (let i = 0; i < 600 && play.status.includes('montando'); i++) await new Promise((resolve) => setTimeout(resolve, 50))
    await play.ready()
  })
  await tab.keyboard.down('KeyW')
  await tab.waitForTimeout(250)
  await tab.keyboard.up('KeyW')
  // nobody fights back: the body in front holds its guard and takes the blows, the others stay out of it
  await run((who) => {
    const play = /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play
    for (const other of play.others) if (!other.pair) play.cast(other.id, other.id === who ? 'defensive' : 'untrained', 'block')
  }, WHO)
  await frames(600)
  const reach = await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.strikeReach('jab'))
  const near = reach - 0.1
  console.log(`combo: the jab reaches ${reach.toFixed(2)} m; the player stands ${near.toFixed(2)} m from ${WHO}`)

  for (const player of /** @type {const} */ (['right', 'left'])) {
    const name = NAMES[player]
    await run((p) => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.setHandedness(p), player)
    await frames(240)
    await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.ready())
    await standAt(near + 0.1, 1.45)
    await frames(90)
    // let go of the scripted view (a lowered eye hides the own body): one frame of W
    await tab.keyboard.down('KeyW')
    await frames(1)
    await tab.keyboard.up('KeyW')
    await frames(30)
    const lead = await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.avatar.lead())
    /** @type {{ strike: string | null, hand: string | undefined, status: string, frame: number }[]} */
    const thrown = []
    let frame = 0
    // the first click, and the second 10 frames into the jab (kept, not lost)
    const first = await click()
    thrown.push({ ...(await state()), hand: await handOf('jab'), status: first, frame })
    await frames(10)
    frame += 10
    const kept = await click()
    console.log(`combo ${name}: second click 10 frames into the jab: ${kept}`)
    for (let seam = 1; seam <= 3; seam++) {
      const before = (await state()).started
      frame += await toWindow(3, 120)
      await moment(`${name}-emenda${seam}-a-3`, `${name}: 3 frames before seam ${seam}`, false)
      // step to the frame the next one starts
      for (let k = 0; k < 6 && (await state()).started === before; k++) {
        await frames(1)
        frame++
      }
      const now = await state()
      const entry = { ...now, hand: await handOf(now.strike ?? ''), status: 'kept', frame }
      thrown.push(entry)
      await moment(`${name}-emenda${seam}-0`, `${name}: seam ${seam}, ${now.strike} starts`, true)
      await frames(3)
      frame += 3
      await moment(`${name}-emenda${seam}-d3`, `${name}: 3 frames after seam ${seam}`, false)
      await frames(3)
      frame += 3
      await moment(`${name}-emenda${seam}-d6`, `${name}: 6 frames after seam ${seam}`, true)
      // the next click, during this blow: kept for its window
      if (seam < 3) entry.status = `kept, then clicked: ${await click()}`
    }
    // the last blow at its contact
    await run(() => {
      const w = /** @type {RoomWindow} */ (/** @type {unknown} */ (window))
      const fight = w.__mannequin.play.avatar.fight
      w.__testRoom.resume()
      for (let n = 0; n < 60 && fight.timeline && fight.timeline.time < fight.timeline.times.contact - fight.timeline.times.start; n++) w.__testRoom.update(1 / 60)
      w.__testRoom.pause()
    })
    await moment(`${name}-uppercut-contato`, `${name}: the uppercut, the last blow of the chain, near its contact`, true)
    console.log(`combo ${name} (lead ${lead}): ${thrown.map((entry) => `${entry.strike}(${entry.hand ?? '-'})@${entry.frame}`).join(' -> ')}`)
    prints.push({ file: '', note: `${name}: the chain thrown, lead ${lead}`, numbers: thrown })
    await frames(240)
  }

  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`combo: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, 'index.json'), JSON.stringify(prints, null, 2))
  console.log(`combo: ${prints.filter((entry) => entry.file).length} prints in ${out}`)
} finally {
  await opened.browser.close()
}
