// Shoves in the play mode of the mannequin area (owner, 2026-12-20: "ele tomando o empurrao tbm nao esta legal"; "tecla nova de empurrar"), recorded in the browser (CLAUDE.md §5): a weak shove (the
// stumble and its recovery, frames at 0, 0.2, 0.5 and 1 s), a strong one (the fall with the hands out, the floor, the getting up), a lateral one, a guard that resists, and a fighter shoving
// the player (first and third person, a stumble and a fall). Adult bodies only. Prints go to .omc/empurrao/shots (or EMPURRAO_OUT), index.json lists each with its numbers.
// Run: node build.mjs && node empurrao.mjs. Software GL, file:// with the network blocked.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.EMPURRAO_OUT ?? join(here, '../../.omc/empurrao/shots')
if (!existsSync(page)) {
  console.log('empurrao: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('empurrao: playwright not found: skipped')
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
  console.log(`empurrao: ${file} — ${note}${numbers ? ` ${JSON.stringify(numbers)}` : ''}`)
}
const pause = () => run(() => /** @type {any} */ (window).__testRoom.pause())
const resume = () => run(() => /** @type {any} */ (window).__testRoom.resume())
/** @param {'first' | 'third'} mode */
const camera = async (mode) => {
  await run((m) => /** @type {any} */ (window).__testRoom.setCameraMode(m), mode)
  await tab.waitForTimeout(600)
}
/** Lets the room run `ms` (it is held by `until`): software GL runs the game at about a third of real time. @param {number} ms */
const wait = async (ms) => {
  await resume()
  await tab.waitForTimeout(ms)
}
const clearDebug = () => run(() => /** @type {any} */ (window).__testRoom.setDebugCamera(null))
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
/** The bout's two fighters, where they stand. */
const boutView = () => run(() => /** @type {any} */ (window).__mannequin.play.bout)
/** A debug camera across the line between the fighters, 3 m out, on the side with fewer bodies in the way. */
const boutSide = () =>
  run(() => {
    const w = /** @type {any} */ (window)
    const play = w.__mannequin.play
    const [a, b] = play.bout.fighters.map((/** @type {any} */ f) => f.place)
    const ids = new Set(play.bout.fighters.map((/** @type {any} */ f) => f.id))
    const ax = b.x - a.x
    const az = b.z - a.z
    const length = Math.hypot(ax, az) || 1
    const mx = (a.x + b.x) / 2
    const mz = (a.z + b.z) / 2
    const me = play.avatar.root.position
    const bodies = play.others.filter((/** @type {any} */ o) => !ids.has(o.id) && Number.isFinite(o.x)).concat([{ x: me.x, z: me.z }])
    /** @param {{ x: number, z: number }} c */
    const inside = (c) => bodies.some((/** @type {any} */ o) => Math.hypot(o.x - c.x, o.z - c.z) < 0.55)
    /** @param {number} s */
    const at = (s) => ({ x: mx - (az / length) * 3 * s, z: mz + (ax / length) * 3 * s })
    /** @param {number} s */
    const clearance = (s) => {
      const c = at(s)
      let least = Infinity
      for (const o of bodies) {
        const dx = mx - c.x
        const dz = mz - c.z
        const t = Math.max(0, Math.min(1, ((o.x - c.x) * dx + (o.z - c.z) * dz) / (dx * dx + dz * dz)))
        least = Math.min(least, Math.hypot(c.x + dx * t - o.x, c.z + dz * t - o.z))
      }
      return least
    }
    const score = (/** @type {number} */ s) => (inside(at(s)) ? -1 : clearance(s))
    const c = at(score(1) >= score(-1) ? 1 : -1)
    w.__testRoom.setDebugCamera({ position: [c.x, 1.1, c.z], target: [mx, 0.8, mz], fov: 50 })
  })
/** A debug camera across the line from the player to body `id`, 2.6 m out, on the side with fewer bodies in the way. @param {string} id */
const sideOf = (id) =>
  run((who) => {
    const w = /** @type {any} */ (window)
    const me = w.__mannequin.play.avatar.root.position
    const body = w.__mannequin.play.others.find((/** @type {any} */ other) => other.id === who && !other.pair)
    const ax = body.x - me.x
    const az = body.z - me.z
    const length = Math.hypot(ax, az) || 1
    const mx = (me.x + body.x) / 2
    const mz = (me.z + body.z) / 2
    /** @param {number} s */
    const at = (s) => ({ x: mx - (az / length) * 2.6 * s, z: mz + (ax / length) * 2.6 * s })
    /** @param {number} s */
    const clearance = (s) => {
      const c = at(s)
      let least = Infinity
      for (const other of w.__mannequin.play.others) {
        if (other.id === who || !Number.isFinite(other.x)) continue
        const dx = mx - c.x
        const dz = mz - c.z
        const t = Math.max(0, Math.min(1, ((other.x - c.x) * dx + (other.z - c.z) * dz) / (dx * dx + dz * dz)))
        least = Math.min(least, Math.hypot(c.x + dx * t - other.x, c.z + dz * t - other.z))
      }
      return least
    }
    const c = at(clearance(1) >= clearance(-1) ? 1 : -1)
    w.__testRoom.setDebugCamera({ position: [c.x, 1.1, c.z], target: [mx, 0.7, mz], fov: 55 })
  }, id)
/**
 * A close camera (1.9 m) on the bodies `ids` (`player` the player's body, `bout0`/`bout1` the fighters), from the side of them with nothing in between: tried around them every 30 degrees, the
 * one whose line to them passes farthest from every other body. @param {string[]} ids @param {number} [height]
 */
const closeOn = (ids, height = 1.45) =>
  run(([wanted, h]) => {
    const w = /** @type {any} */ (window)
    const play = w.__mannequin.play
    const me = play.avatar.root.position
    /** @param {string} id */
    const placeOf = (id) => (id === 'player' ? { x: me.x, z: me.z } : id.startsWith('bout') ? play.bout.fighters[Number(id.slice(4))].place : play.others.find((/** @type {any} */ o) => o.id === id && !o.pair))
    const subjects = wanted.map(placeOf)
    const ignore = new Set(wanted.filter((/** @type {string} */ id) => id.startsWith('bout')).map((/** @type {string} */ id) => play.bout.fighters[Number(id.slice(4))].id).concat(wanted))
    const mx = subjects.reduce((/** @type {number} */ a, /** @type {any} */ p) => a + p.x, 0) / subjects.length
    const mz = subjects.reduce((/** @type {number} */ a, /** @type {any} */ p) => a + p.z, 0) / subjects.length
    const bodies = play.others.filter((/** @type {any} */ o) => !ignore.has(o.id) && Number.isFinite(o.x))
    if (!wanted.includes('player')) bodies.push({ x: me.x, z: me.z })
    let best = { x: mx, z: mz + 1.9 }
    let bestClear = -Infinity
    for (let k = 0; k < 12; k++) {
      const a = (k * Math.PI) / 6
      const cx = mx + Math.sin(a) * 1.9
      const cz = mz + Math.cos(a) * 1.9
      // never inside a body (the subjects too)
      if (bodies.concat(subjects).some((/** @type {any} */ o) => Math.hypot(o.x - cx, o.z - cz) < 0.55)) continue
      let least = Infinity
      for (const o of bodies) {
        const dx = mx - cx
        const dz = mz - cz
        const t = Math.max(0, Math.min(1, ((o.x - cx) * dx + (o.z - cz) * dz) / (dx * dx + dz * dz)))
        least = Math.min(least, Math.hypot(cx + dx * t - o.x, cz + dz * t - o.z))
      }
      if (least > bestClear) {
        bestClear = least
        best = { x: cx, z: cz }
      }
    }
    w.__testRoom.setDebugCamera({ position: [best.x, h, best.z], target: [mx, 0.75, mz], fov: 55 })
  }, [ids, height])
/** Prints of the bout's moment from the side and close, the room held. @param {string} tag @param {string} note @param {number} [who] */
const boutMoment = async (tag, note, who = 0) => {
  await pause()
  const numbers = await boutView()
  const brief = { clock: +numbers.clock.toFixed(2), stage: numbers.stage, fighters: numbers.fighters.map((/** @type {any} */ f) => ({ id: f.id, phase: f.phase, health: +f.health.toFixed(1), stamina: +f.stamina.toFixed(1), stun: +f.stun.toFixed(2), down: f.down, clip: f.downClip })) }
  await camera('third')
  await boutSide()
  await tab.waitForTimeout(700)
  await shot(`luta-lado-${tag}.png`, `bout from the side, ${note}`, brief)
  void who
  await closeOn(['bout0', 'bout1'])
  await tab.waitForTimeout(700)
  await shot(`luta-perto-${tag}.png`, `bout in a close third person, ${note}`, brief)
  await clearDebug()
  await resume()
}
/** Prints of a moment of the player and body `id` (`views`: the side, the third and the first person), the room held. @param {string} id @param {string} tag @param {string} note @param {('side' | 'third' | 'first')[]} views @param {unknown} [numbers] @param {boolean} [alone] */
const moment = async (id, tag, note, views, numbers, alone = false) => {
  await pause()
  for (const view of views) {
    if (view === 'side') {
      await camera('third')
      await sideOf(id)
      await tab.waitForTimeout(700)
      await shot(`lado-${tag}.png`, `side view, ${note}`, numbers)
      await clearDebug()
    } else if (view === 'third') {
      // a close third person: on the player's body and the body it fights (or the player alone, `id` null), nothing in between
      await camera('third')
      await closeOn(alone ? ['player'] : ['player', id])
      await tab.waitForTimeout(700)
      await shot(`3a-${tag}.png`, `close third person, ${note}`, numbers)
      await clearDebug()
    } else {
      await camera(view)
      await shot(`1a-${tag}.png`, `${view} person, ${note}`, numbers)
    }
  }
  await resume()
}
/** Keeps the player `d` metres from body `id`, `turn` radians round from its front, looking at it, every frame, until `stopHold()`. @param {string} id @param {number} d @param {number} [turn] */
const holdAt = (id, d, turn = 0) =>
  run(([who, at, round]) => {
    const w = /** @type {any} */ (window)
    w.__holding = { who, at, round }
    if (w.__holdLoop) return
    w.__holdLoop = true
    const go = () => {
      const hold = w.__holding
      if (hold && !w.__mannequin.play.playerDown) {
        const body = w.__mannequin.play.others.find((/** @type {any} */ other) => other.id === hold.who && !other.pair)
        const eye = w.__mannequin.play.avatar.eye().y
        if (!w.__testRoom.paused) w.__testRoom.look([body.x + Math.sin(body.yaw + hold.round) * hold.at, eye, body.z + Math.cos(body.yaw + hold.round) * hold.at], [body.x, eye - 0.05, body.z])
      }
      requestAnimationFrame(go)
    }
    requestAnimationFrame(go)
  }, [id, d, turn])
const stopHold = () => run(() => void (/** @type {any} */ (window).__holding = null))
/** Body `id`'s shove state and down phase. @param {string} id */
const state = (id) => run((who) => { const p = /** @type {any} */ (window).__mannequin.play; return { shoved: p.shovedOf(who), down: p.npcOf(who).kick.down, shoves: p.shoves } }, id)
/** The player's state. */
const mine = () => run(() => { const p = /** @type {any} */ (window).__mannequin.play; return { stumble: p.playerStumble, down: p.playerDown, shoves: p.shoves } })

/** Gets body `id`'s fall clips asked (a touch of a shove) and waits for them. @param {string} id */
const warm = async (id) => {
  await holdAt(id, 0.8)
  await tab.waitForTimeout(1200)
  await run((who) => { const p = /** @type {any} */ (window); p.__mannequin.play.shove({ impulse: 1 }) }, id)
  await tab.waitForFunction((/** @type {string} */ who) => /** @type {any} */ (window).__mannequin.play.npcOf(who).kick.fallReady, id, { timeout: 90000, polling: 500 }).catch(() => undefined)
  await wait(2500)
}
/** Waits until the player's body faces body `id` (its yaw follows the view with a delay) and stands within reach. @param {string} id */
const aligned = async (id) => {
  await resume()
  await tab.waitForFunction((/** @type {string} */ who) => {
    const play = /** @type {any} */ (window).__mannequin.play
    const body = play.others.find((/** @type {any} */ o) => o.id === who && !o.pair)
    const me = play.avatar.root.position
    const want = Math.atan2(body.x - me.x, body.z - me.z)
    let d = play.avatar.root.rotation.y - want
    d = Math.atan2(Math.sin(d), Math.cos(d))
    return Math.abs(d) < 0.12 && Math.hypot(body.x - me.x, body.z - me.z) < 0.95
  }, id, { timeout: 30000, polling: 250 }).catch(() => console.log(`empurrao: the player did not face ${id}`))
  await tab.waitForTimeout(400)
}
/** A weak or strong shove of the player on body `id` from `turn` radians round its front, and the prints at the game seconds `at` of the stumble. @param {string} id @param {number} impulse @param {string} tag @param {number[]} at @param {number} [turn] */
const shoveAndShoot = async (id, impulse, tag, at, turn = 0) => {
  await holdAt(id, 0.8, turn)
  await aligned(id)
  await run(() => /** @type {any} */ (window).__mannequin.play.setKickRoll(null))
  await run((n) => /** @type {any} */ (window).__mannequin.play.shove({ impulse: n }), impulse)
  await stopHold()
  for (const t of at) {
    await until((w, [who, s]) => { const x = w.__mannequin.play.shovedOf(who); return x ? x.seconds >= s : w.__mannequin.play.npcOf(who).kick.down !== null }, [id, t], 40000).catch(() => undefined)
    await moment(id, `${tag}-${String(t).replace('.', '_')}s`, `shove of ${impulse} N s on ${id}, ${t} s after`, ['side', 'third'], await state(id))
    await wait(30)
  }
}

try {
  await run(() => {
    const w = /** @type {any} */ (window)
    const canvas = document.querySelector('canvas')
    const app = document.getElementById('app')
    if (app) for (const element of app.querySelectorAll('*')) if (element !== canvas && !element.contains(canvas)) /** @type {HTMLElement} */ (element).style.visibility = 'hidden'
    for (const element of document.querySelectorAll('.tr-black')) /** @type {HTMLElement} */ (element).style.visibility = 'visible'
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
  await tab.keyboard.down('KeyW')
  await tab.waitForTimeout(250)
  await tab.keyboard.up('KeyW')
  await tab.waitForTimeout(1500)
  await run(() => {
    const play = /** @type {any} */ (window).__mannequin.play
    for (const other of play.others) if (!other.pair) play.cast(other.id, 'untrained')
  })
  await camera('third')

  // ---- 1. a weak shove: the stumble in steps, the arms open, the trunk coming back; a lateral one --------------------------------------------------------------------------------------
  await warm('elder_m')
  await shoveAndShoot('elder_m', 40, 'fraco', [0, 0.2, 0.5, 1.0])
  await until((w) => w.__mannequin.play.shovedOf('elder_m') === null && w.__mannequin.play.npcOf('elder_m').kick.down === null, null, 60000).catch(() => undefined)
  await shoveAndShoot('elder_m', 32, 'lateral', [0.3, 0.8], Math.PI / 2)
  await until((w) => w.__mannequin.play.shovedOf('elder_m') === null && w.__mannequin.play.npcOf('elder_m').kick.down === null, null, 60000).catch(() => undefined)

  // ---- 2. a strong shove: the fall with the hands out, the floor, the getting up ---------------------------------------------------------------------------------------------------
  await shoveAndShoot('elder_m', 120, 'forte', [0.15, 0.45])
  await until((w) => w.__mannequin.play.npcOf('elder_m').kick.down === 'lie', null, 40000)
  await wait(900)
  await moment('elder_m', 'forte-chao', 'sitting/lying after the fall', ['side', 'third'], await state('elder_m'))
  await until((w) => w.__mannequin.play.npcOf('elder_m').kick.down === 'rise', null, 40000)
  await wait(1800)
  await moment('elder_m', 'forte-levanta', 'getting up', ['side', 'third'], await state('elder_m'))
  await until((w) => w.__mannequin.play.npcOf('elder_m').kick.down === null, null, 60000)

  // ---- 3. a guard resists --------------------------------------------------------------------------------------------------------------------------------------------------------------
  await run(() => /** @type {any} */ (window).__mannequin.play.cast('tall_m', 'fighter', 'block'))
  await wait(1000)
  await shoveAndShoot('tall_m', 18, 'guarda-resiste', [0.3])

  // ---- 4. a fighter shoves the player: a stumble and a fall, third and first person ----------------------------------------------------------------------------------------------
  await run(() => /** @type {any} */ (window).__mannequin.play.cast('average_f', 'fighter', 'block'))
  await holdAt('average_f', 0.5)
  await tab.waitForTimeout(1500)
  await run(() => /** @type {any} */ (window).__mannequin.play.shoveFrom('average_f', 1))
  await tab.waitForTimeout(5000)
  for (const [mode, impulse, tag] of /** @type {const} */ ([['third', 45, 'jogador-tropeca-3a'], ['first', 45, 'jogador-tropeca-1a'], ['third', 130, 'jogador-cai-3a'], ['first', 130, 'jogador-cai-1a']])) {
    await camera(mode)
    await holdAt('average_f', 0.5)
    await tab.waitForTimeout(2500)
    await run((n) => /** @type {any} */ (window).__mannequin.play.shoveFrom('average_f', n), impulse)
    await stopHold()
    await tab.waitForTimeout(100)
    for (const t of [0.2, 0.6]) {
      await wait(t * 1000 * 2)
      await pause()
      await moment('average_f', `${tag}-${t}`, `the player shoved by a fighter (${impulse} N s), ${mode} person`, [mode === 'first' ? 'first' : 'third'], await mine())
    }
    await until((w) => !w.__mannequin.play.playerDown && !w.__mannequin.play.playerStumble, null, 60000).catch(() => undefined)
    await wait(2500)
  }

  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`empurrao: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, 'index.json'), `${JSON.stringify({ prints, shoves: await run(() => /** @type {any} */ (window).__mannequin.play.shoves) }, null, 2)}\n`)
  console.log(`empurrao: ${prints.length} prints in ${out}`)
} finally {
  await opened.browser.close()
}
