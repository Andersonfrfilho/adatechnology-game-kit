// Blows to the body in the play mode of the mannequin area (owner, 2026-12-19: "golpes por baixo"), recorded in the browser, first and third person and from the side (CLAUDE.md §5):
// a fighter reads the player's high guard and digs into the stomach and the ribs; the player's guard held looking down drops to the trunk and stops the blow on the forearm; the player's
// own punches thrown looking down fold a body over the stomach or bend it over the ribs, and a fighter that reads one drops its elbows; the first-person view dips at a blow to the stomach.
// Prints go to examples/characters-test-area/shots/golpes-baixo/ (or GOLPES_OUT), with index.json listing each print and the numbers read at it.
// Run: node build.mjs && node golpes-baixo.mjs. Software GL, file:// with the network blocked.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.GOLPES_OUT ?? join(here, 'shots/golpes-baixo')
if (!existsSync(page)) {
  console.log('golpes-baixo: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('golpes-baixo: playwright not found: skipped')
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
  console.log(`golpes-baixo: ${file} — ${note}${numbers ? ` ${JSON.stringify(numbers)}` : ''}`)
}
const pause = () => run(() => /** @type {any} */ (window).__testRoom.pause())
const resume = () => run(() => /** @type {any} */ (window).__testRoom.resume())
/** @param {'first' | 'third'} mode */
const camera = async (mode) => {
  await run((m) => /** @type {any} */ (window).__testRoom.setCameraMode(m), mode)
  await tab.waitForTimeout(600)
}
/** Stands the player `at` metres in front of body `id`, its eyes at its own eye height, looking at the point of the body `height` metres high (1.4 its chest: the guard high; 0.9 its stomach: low). @param {string} id @param {number} at @param {number} height */
const standAt = (id, at, height) =>
  run(([who, d, h]) => {
    const w = /** @type {any} */ (window)
    const body = w.__mannequin.play.others.find((/** @type {any} */ other) => other.id === who && !other.pair)
    const eye = w.__mannequin.play.avatar.eye().y
    w.__testRoom.look([body.x + Math.sin(body.yaw) * d, eye, body.z + Math.cos(body.yaw) * d], [body.x, h, body.z])
  }, [id, at, height])
/** Keeps the player standing so every frame (the body about may step), until `stop()`. @param {string} id @param {number} at @param {number} height */
const holdAt = (id, at, height) =>
  run(([who, d, h]) => {
    const w = /** @type {any} */ (window)
    w.__holding = { who, d, h }
    if (w.__holdLoop) return
    w.__holdLoop = true
    const go = () => {
      const hold = w.__holding
      if (hold) {
        const body = w.__mannequin.play.others.find((/** @type {any} */ other) => other.id === hold.who && !other.pair)
        const eye = w.__mannequin.play.avatar.eye().y
        if (!w.__testRoom.paused) w.__testRoom.look([body.x + Math.sin(body.yaw) * hold.d, eye, body.z + Math.cos(body.yaw) * hold.d], [body.x, hold.h, body.z])
      }
      requestAnimationFrame(go)
    }
    requestAnimationFrame(go)
  }, [id, at, height])
const stopHold = () => run(() => void (/** @type {any} */ (window).__holding = null))
/**
 * A debug camera on the player and body `id`: `side` across the line between them, on the side with no other body in the way; `front` behind the body, over its shoulder, on the player's
 * front (a bend to the side shows from the front, not in profile); `npcFront` behind the player, on the body's front. @param {string} id @param {'side' | 'front' | 'npcFront'} kind
 */
const debugView = (id, kind) =>
  run(([who, k]) => {
    const w = /** @type {any} */ (window)
    const me = w.__mannequin.play.avatar.root.position
    const body = w.__mannequin.play.others.find((/** @type {any} */ other) => other.id === who && !other.pair)
    const ax = body.x - me.x
    const az = body.z - me.z
    const length = Math.hypot(ax, az) || 1
    const ux = ax / length
    const uz = az / length
    // the side's normal: (-uz, ux); `back` and `out` place the camera from point (bx, bz) back along the line (away from the other) and out to the side
    const mx = (me.x + body.x) / 2
    const mz = (me.z + body.z) / 2
    const from = k === 'side' ? { bx: mx, bz: mz, back: 0 } : k === 'front' ? { bx: body.x, bz: body.z, back: 0.9 } : { bx: me.x, bz: me.z, back: -0.9 }
    const out = k === 'side' ? 2.4 : 1.25
    /** @param {number} s */
    const cameraAt = (s) => ({ x: from.bx + ux * from.back - uz * out * s, z: from.bz + uz * from.back + ux * out * s })
    /** @param {number} s */
    const clearance = (s) => {
      const { x: cx, z: cz } = cameraAt(s)
      let least = Infinity
      for (const other of w.__mannequin.play.others) {
        if (other.id === who || other.pair) continue
        // the nearest point of the segment camera -> middle to the other body
        const dx = mx - cx
        const dz = mz - cz
        const t = Math.max(0, Math.min(1, ((other.x - cx) * dx + (other.z - cz) * dz) / (dx * dx + dz * dz)))
        least = Math.min(least, Math.hypot(cx + dx * t - other.x, cz + dz * t - other.z))
      }
      return least
    }
    // on the side with no other body in the way; the frontal views from behind one of the two and well out to its side (three quarters), looking at the other's chest
    const s = clearance(1) >= clearance(-1) ? 1 : -1
    const at = k === 'side' ? { x: mx, z: mz } : k === 'front' ? me : body
    const { x, z } = cameraAt(s)
    w.__testRoom.setDebugCamera({ position: [x, k === 'side' ? 1.15 : 1.5, z], target: [at.x, 1.0, at.z], fov: 50 })
  }, [id, kind])
const clearDebug = () => run(() => /** @type {any} */ (window).__testRoom.setDebugCamera(null))
/** The file prefix and the caption of each debug view. */
const VIEW_NAMES = { side: ['lado', 'side view'], front: ['frente-jogador', 'the player from the front (behind the body)'], npcFront: ['frente-npc', 'the body from the front (behind the player)'] }
/**
 * Prints of the moment, the room held: the debug views, then the third and first person (as asked); the room goes on afterwards in the camera `then` (when given).
 * @param {string} id @param {string} tag @param {string} note @param {('side' | 'front' | 'npcFront' | 'third' | 'first')[]} views @param {unknown} [numbers] @param {'first' | 'third'} [then]
 */
const moment = async (id, tag, note, views, numbers, then) => {
  await pause()
  for (const view of views) {
    if (view === 'side' || view === 'front' || view === 'npcFront') {
      const [prefix, caption] = VIEW_NAMES[view]
      await camera('third')
      await debugView(id, view)
      await tab.waitForTimeout(700)
      await shot(`${prefix}-${tag}.png`, `${caption}, ${note}`, numbers)
      await clearDebug()
    } else {
      await camera(view)
      await shot(`${view === 'first' ? '1a' : '3a'}-${tag}.png`, `${view} person, ${note}`, numbers)
    }
  }
  if (then) await camera(then)
  await resume()
}
/** Waits until body `id`'s last own blow changes to one at `target` (or any), polled each frame. @param {string} id @param {string | null} target @param {number} [timeout] */
const nextBlowOf = async (id, target, timeout = 60000) => {
  const before = await run((who) => JSON.stringify(/** @type {any} */ (window).__mannequin.play.npcOf(who).lastBlow), id)
  await tab.waitForFunction(
    /** @param {[string, string, string | null]} args */
    ([who, was, t]) => {
      const last = /** @type {any} */ (window).__mannequin.play.npcOf(who).lastBlow
      return last && JSON.stringify(last) !== was && (t === null || last.target === t)
    },
    [id, before, target],
    { timeout, polling: 'raf' },
  )
  await pause()
  return run((who) => /** @type {any} */ (window).__mannequin.play.npcOf(who).lastBlow, id)
}
const fight = () => run(() => /** @type {any} */ (window).__mannequin.play.fight)
/** Waits (in the room's time, not the wall's) until the player's fold is near its height, then returns its state. */
const playerFolded = async () => {
  await tab.waitForFunction(() => (/** @type {any} */ (window).__mannequin.play.avatar.hurt?.weight ?? 0) > 0.85, null, { timeout: 20000, polling: 'raf' })
  return run(() => /** @type {any} */ (window).__mannequin.play.avatar.hurt)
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
  await run(() => /** @type {any} */ (window).__testRoom.bench('mannequin_area').act('play'))
  await run(async () => {
    const play = /** @type {any} */ (window).__mannequin.play
    for (let i = 0; i < 600 && play.status.includes('montando'); i++) await new Promise((resolve) => setTimeout(resolve, 50))
    await play.ready()
  })
  // the scripted view hides the body until the player moves: a short step
  await tab.keyboard.down('KeyW')
  await tab.waitForTimeout(250)
  await tab.keyboard.up('KeyW')
  // nobody but the woman strikes: the others take it
  await run(() => {
    const play = /** @type {any} */ (window).__mannequin.play
    for (const other of play.others) if (!other.pair) play.cast(other.id, other.id === 'average_f' ? 'fighter' : 'untrained', 'block')
  })
  await tab.waitForTimeout(3000)
  const reach = await run(() => /** @type {any} */ (window).__mannequin.play.strikeReach('jab'))
  const near = reach - 0.1
  console.log(`golpes-baixo: the jab reaches ${reach.toFixed(2)} m; the player stands ${near.toFixed(2)} m from the body`)

  // ---- 1. the woman reads the player's high guard: a jab to the stomach; the view dips; the player folds ---------------------------------------------------------------------
  await camera('first')
  await holdAt('average_f', near, 1.4)
  await run(() => /** @type {any} */ (window).__mannequin.play.avatar.guard(true))
  await tab.waitForFunction(() => /** @type {any} */ (window).__mannequin.play.npcOf('average_f').striking?.target === 'stomach', null, { timeout: 60000, polling: 'raf' })
  await pause()
  await shot('1a-antes-do-tranco.png', 'first person, high guard held, her jab to the stomach on its way (before the blow)', await run(() => /** @type {any} */ (window).__mannequin.play.npcOf('average_f').read))
  await resume()
  // held at the contact: the view's jolt plays in real time even with the room held (the player's input and view run on the wall's clock), so the first-person print of the dip comes first
  // (the camera is in first person since the phase began: switching it waits longer than the jolt's 0.29 s)
  const stomach = await nextBlowOf('average_f', 'stomach')
  await tab
    .waitForFunction(() => {
      const room = /** @type {any} */ (window).__testRoom
      return room.playerHits.jolt > 2 && room.playerHits.last?.fold === true
    }, null, { timeout: 5000, polling: 'raf' })
    .catch(() => console.log('golpes-baixo: the jolt was over before the print (the print shows what is left of it)'))
  const jolt = await run(() => { const w = /** @type {any} */ (window); return { jolt: w.__testRoom.playerHits.jolt, last: w.__testRoom.playerHits.last } })
  await shot('1a-tranco-estomago.png', 'first person, the view dipped by the blow to the stomach', jolt)
  await moment('average_f', 'npc-golpe-estomago', 'her jab to the player\'s stomach under its high guard, at the contact', ['side', 'third'], stomach)
  await moment('average_f', 'jogador-reacao-estomago', 'the player folded over its stomach (trunk forward, hips back, hand to the belly)', ['side', 'front', 'third'], await playerFolded())
  const combo = await nextBlowOf('average_f', 'head', 20000)
  await resume()
  console.log(`golpes-baixo: the combination's face blow: ${JSON.stringify(combo)}`)
  await tab.waitForTimeout(3500)

  // ---- 2. a step farther, out of her jab and within her cross (the player keeps that distance even if she steps in): the cross to the ribs --------------------------------------
  const crossReach = await run(() => /** @type {any} */ (window).__mannequin.play.strikeReach('punch_right'))
  const far = crossReach > reach + 0.04 ? (reach + crossReach) / 2 : near
  console.log(`golpes-baixo: the cross reaches ${crossReach.toFixed(2)} m; the player stands ${far.toFixed(2)} m from the body`)
  await holdAt('average_f', far, 1.4)
  const ribs = await nextBlowOf('average_f', 'ribs')
  await resume()
  await moment('average_f', 'npc-golpe-costela', 'her cross to the player\'s ribs under its high guard, at the contact', ['side', 'third', 'first'], ribs)
  await moment('average_f', 'jogador-reacao-costela', 'the player bent over the ribs hit (trunk to that side, the elbow closed over them)', ['side', 'front', 'third'], await playerFolded())
  await tab.waitForTimeout(3500)

  // ---- 3. the low guard: the player sees the body blow coming and looks down; the fist stops on the forearm --------------------------------------------------------------------
  await holdAt('average_f', near, 1.4)
  await tab.waitForFunction(() => (/** @type {any} */ (window).__mannequin.play.npcOf('average_f').striking?.target ?? 'head') !== 'head', null, { timeout: 60000, polling: 'raf' })
  await holdAt('average_f', near, 0.9)
  const low = await nextBlowOf('average_f', null)
  await resume()
  await moment('average_f', 'bloqueio-baixo', 'her body blow stopped on the player\'s low guard (the forearm), at the contact', ['side', 'front', 'third', 'first'], { blow: low, guard: await run(() => { const a = /** @type {any} */ (window).__mannequin.play.avatar; return { level: a.guardLevel, low: a.lowGuard } }) })
  await tab.waitForTimeout(300)
  await moment('average_f', 'guarda-baixa', 'the player\'s low guard held looking down (elbows on the flanks, forearms over the stomach)', ['side', 'front', 'third', 'first'], await run(() => /** @type {any} */ (window).__mannequin.play.npcOf('average_f').read))
  await run(() => /** @type {any} */ (window).__mannequin.play.avatar.guard(false))
  await stopHold()

  // ---- 4. the player's own punches thrown looking down ---------------------------------------------------------------------------------------------------------------------------
  await run(() => /** @type {any} */ (window).__mannequin.play.cast('average_f', 'untrained'))
  await tab.waitForTimeout(3000)
  for (const [strike, tag, note] of /** @type {[string, string, string][]} */ ([['jab', 'npc-reacao-estomago', 'the old man folded over his stomach by the player\'s jab thrown looking down'], ['punch_right', 'npc-reacao-costela', 'the old man bent over his ribs by the player\'s cross thrown looking down']])) {
    await holdAt('elder_m', near, 0.9)
    await tab.waitForTimeout(800)
    const landed = (await fight()).bodyLanded
    await run((s) => /** @type {any} */ (window).__mannequin.play.act(s), strike)
    await tab.waitForFunction(/** @param {number} n */ (n) => /** @type {any} */ (window).__mannequin.play.fight.bodyLanded > n, landed, { timeout: 20000, polling: 'raf' })
    // the fold near its height, in the room's time (held in the frame it shows)
    await tab.waitForFunction(() => {
      const w = /** @type {any} */ (window)
      if (!(w.__mannequin.play.npcOf('elder_m').hurtWeight > 0.85)) return false
      w.__testRoom.pause()
      return true
    }, null, { timeout: 20000, polling: 'raf' })
    const state = await run(() => { const s = /** @type {any} */ (window).__mannequin.play.npcOf('elder_m'); return { state: s.state, hurt: s.hurt, hurtWeight: s.hurtWeight, hurtBody: s.hurtBody, handError: s.handError } })
    await moment('elder_m', tag, note, ['side', 'npcFront', 'third', 'first'], state)
    await tab.waitForTimeout(4000)
  }
  // a fighter reads the body blow and drops its elbows
  await run(() => /** @type {any} */ (window).__mannequin.play.cast('tall_m', 'fighter', 'block'))
  await holdAt('tall_m', 3.4, 1.4)
  await tab.waitForTimeout(600)
  await run(() => /** @type {any} */ (window).__mannequin.play.act('jab'))
  await tab.waitForTimeout(500)
  await holdAt('tall_m', near, 0.9)
  await tab.waitForTimeout(700)
  const stops = (await fight()).lowStops
  await run(() => /** @type {any} */ (window).__mannequin.play.act('jab'))
  await tab.waitForFunction(/** @param {number} n */ (n) => { const p = /** @type {any} */ (window).__mannequin.play; return p.fight.lowStops > n || p.npcOf('tall_m').low > 0.9 }, stops, { timeout: 20000, polling: 'raf' })
  await moment('tall_m', 'npc-bloqueio-baixo', 'the tall man read the player\'s body jab and dropped his elbows: the fist on his forearm', ['side', 'npcFront', 'third', 'first'], { low: await run(() => /** @type {any} */ (window).__mannequin.play.npcOf('tall_m').low), fight: await fight() })
  await stopHold()

  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`golpes-baixo: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, 'index.json'), `${JSON.stringify({ prints, fight: await fight() }, null, 2)}\n`)
  console.log(`golpes-baixo: ${prints.length} prints in ${out}`)
} finally {
  await opened.browser.close()
}
