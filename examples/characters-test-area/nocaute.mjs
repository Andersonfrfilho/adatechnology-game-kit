// Knockouts in the play mode of the mannequin area (owner, 2026-12-19: "dois NPCs lutando sério até um cair desmaiado"; "o mesmo comportamento com o jogador"), recorded in the browser,
// first and third person and from the side (CLAUDE.md §5): a bout of two bodies about (Shift+L) at its start, an exchange, a fighter tired, the decisive blow, the fall, on the floor and
// getting up, from the side and in a close third person; the player knocking a body out (backwards with a cross, sideways with a hook) in the first and the third person; the player knocked
// out, the screen dark and the view on the floor, and its body down in the third person.
// Prints go to examples/characters-test-area/shots/nocaute/ (or NOCAUTE_OUT), with index.json listing each print and the numbers read at it.
// Run: node build.mjs && node nocaute.mjs. Software GL, file:// with the network blocked.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.NOCAUTE_OUT ?? join(here, 'shots/nocaute')
if (!existsSync(page)) {
  console.log('nocaute: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('nocaute: playwright not found: skipped')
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
  console.log(`nocaute: ${file} — ${note}${numbers ? ` ${JSON.stringify(numbers)}` : ''}`)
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
/** Keeps the player `d` metres in front of body `id`, looking at its face, every frame, until `stopHold()`. @param {string} id @param {number} d */
const holdAt = (id, d) =>
  run(([who, at]) => {
    const w = /** @type {any} */ (window)
    w.__holding = { who, at }
    if (w.__holdLoop) return
    w.__holdLoop = true
    const go = () => {
      const hold = w.__holding
      if (hold && !w.__mannequin.play.playerDown) {
        const body = w.__mannequin.play.others.find((/** @type {any} */ other) => other.id === hold.who && !other.pair)
        const eye = w.__mannequin.play.avatar.eye().y
        if (!w.__testRoom.paused) w.__testRoom.look([body.x + Math.sin(body.yaw) * hold.at, eye, body.z + Math.cos(body.yaw) * hold.at], [body.x, eye - 0.05, body.z])
      }
      requestAnimationFrame(go)
    }
    requestAnimationFrame(go)
  }, [id, d])
const stopHold = () => run(() => void (/** @type {any} */ (window).__holding = null))
/** What body `id` shows: its down phase and its vitals. @param {string} id */
const npcDown = (id) => run((who) => { const n = /** @type {any} */ (window).__mannequin.play.npcOf(who); return { down: n.kick.down, vitals: n.vitals } }, id)

/**
 * The player knocks body `id` out with strike `strike` (its health lowered so this blow does it; a first blow at full health asks its fall's clips), and the prints of the fall, the floor and
 * the getting up. @param {string} id @param {string} strike @param {string} tag
 */
const knockOut = async (id, strike, tag) => {
  const reach = await run((s) => /** @type {any} */ (window).__mannequin.play.strikeReach(s), strike)
  await holdAt(id, reach - 0.04)
  await tab.waitForTimeout(1500)
  // a first blow, at full health: the body's fall clips are asked off the frame
  await run((s) => /** @type {any} */ (window).__mannequin.play.act(s), strike)
  // until the fall's clips are there (asked at the first blow taken or blocked; another blow if it missed)
  for (let i = 0; i < 8; i++) {
    const ready = await tab.waitForFunction((/** @type {string} */ who) => /** @type {any} */ (window).__mannequin.play.npcOf(who).kick.fallReady, id, { timeout: 10000, polling: 500 }).then(() => true, () => false)
    if (ready) break
    await run((s) => /** @type {any} */ (window).__mannequin.play.act(s), strike)
  }
  await tab.waitForTimeout(1500)
  await run((who) => { const v = /** @type {any} */ (window).__mannequin.play.fightVitals(who); v.state.health = 1; v.state.stun = 0 }, id)
  for (let i = 0; i < 6; i++) {
    await run((s) => /** @type {any} */ (window).__mannequin.play.act(s), strike)
    const fell = await tab.waitForFunction((/** @type {string} */ who) => /** @type {any} */ (window).__mannequin.play.npcOf(who).kick.down !== null, id, { timeout: 2500, polling: 'raf' }).then(() => true, () => false)
    if (fell) break
  }
  console.log(`nocaute: ${id} after the blows ${JSON.stringify(await run(([who]) => { const p = /** @type {any} */ (window).__mannequin.play; const n = p.npcOf(who); return { down: n.kick.down, vitals: n.vitals, state: n.state, fight: p.fight.hits, nearest: p.nearest() } }, [id]))}`)
  await stopHold()
  await until((w, who) => w.__mannequin.play.npcOf(who).kick.down === 'fall' && w.__mannequin.play.npcOf(who).vitals.knockedOut, id, 60000)
  await moment(id, `${tag}-1golpe`, `${strike} knocks ${id} out: the start of the fall`, ['side', 'third', 'first'], await npcDown(id))
  await wait(900)
  await moment(id, `${tag}-2queda`, `${id} falling`, ['side', 'third'], await npcDown(id))
  await until((w, who) => w.__mannequin.play.npcOf(who).kick.down === 'lie', id, 40000)
  await wait(2000)
  await moment(id, `${tag}-3chao`, `${id} out on the floor`, ['side', 'third', 'first'], await npcDown(id))
  await until((w, who) => w.__mannequin.play.npcOf(who).kick.down === 'rise', id, 40000)
  await wait(4500)
  await moment(id, `${tag}-4levanta`, `${id} getting up`, ['side', 'third'], await npcDown(id))
  await until((w, who) => w.__mannequin.play.npcOf(who).kick.down === null, id, 60000)
  await wait(300)
  await moment(id, `${tag}-5em-pe`, `${id} on its feet again`, ['side'], await npcDown(id))
}

try {
  await run(() => {
    const w = /** @type {any} */ (window)
    const canvas = document.querySelector('canvas')
    const app = document.getElementById('app')
    if (app) for (const element of app.querySelectorAll('*')) if (element !== canvas && !element.contains(canvas)) /** @type {HTMLElement} */ (element).style.visibility = 'hidden'
    // the dark of a knockout stays: it is what the prints of the player knocked out show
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
  // the scripted view hides the body until the player moves: a short step
  await tab.keyboard.down('KeyW')
  await tab.waitForTimeout(250)
  await tab.keyboard.up('KeyW')
  await tab.waitForTimeout(1500)

  // ---- 1. the bout: Shift+L, two bodies about fight until one is knocked out -----------------------------------------------------------------------------------------------------
  if (!process.env.SKIP_NOCAUTE_BOUT) {
    await tab.keyboard.down('Shift')
    await tab.keyboard.press('KeyL')
    await tab.keyboard.up('Shift')
    await until((w) => w.__mannequin.play.bout?.stage === 'fighting' && w.__mannequin.play.bout.fighters.every((/** @type {any} */ f) => f.phase === 'guard'), null, 120000)
    await wait(4000)
    await boutMoment('1inicio', 'both in guard, facing at the middle')
    await until((w) => w.__mannequin.play.bout.fighters.some((/** @type {any} */ f) => f.count.landed + f.count.blocked >= 2 && f.phase === 'strike'), null, 120000)
    await boutMoment('2troca', 'an exchange: a blow on its way')
    await until((w) => w.__mannequin.play.bout.loser !== null || w.__mannequin.play.bout.fighters.some((/** @type {any} */ f) => f.stamina / f.maxStamina < 0.35), null, 240000)
    const tired = await boutView()
    if (tired.loser === null) await boutMoment('3cansado', 'a fighter tired (its guard lower, its blows slower)', tired.fighters[0].stamina / tired.fighters[0].maxStamina < 0.35 ? 1 : 0)
    await until((w) => w.__mannequin.play.bout.loser !== null, null, 400000)
    const loser = (await boutView()).loser
    await boutMoment('4decisivo', 'the decisive blow: the loser goes', 1 - loser)
    await wait(1000)
    await boutMoment('5queda', 'the knockout fall: knees give, arms limp', 1 - loser)
    await until((w) => w.__mannequin.play.bout.fighters.some((/** @type {any} */ f) => f.down === 'lie'), null, 40000)
    await wait(2500)
    await boutMoment('6chao', 'out on the floor; the winner out of its guard', 1 - loser)
    await until((w) => w.__mannequin.play.bout.fighters.some((/** @type {any} */ f) => f.down === 'rise'), null, 40000)
    await wait(4500)
    await boutMoment('7levanta', 'the loser getting up slowly', 1 - loser)
    await until((w) => w.__mannequin.play.bout.stage === 'over', null, 60000).catch(() => undefined)
    await resume()
    const end = await boutView()
    prints.push({ file: '', note: 'bout over', numbers: { clock: end.clock, knockoutAt: end.knockoutAt, loser: end.loser, log: end.log } })
    await tab.keyboard.down('Shift')
    await tab.keyboard.press('KeyL')
    await tab.keyboard.up('Shift')
    await tab.waitForTimeout(1500)
  }

  // ---- 2. the player knocks a body out: a cross throws it backwards, a hook to the side --------------------------------------------------------------------------------------------
  await run(() => {
    const play = /** @type {any} */ (window).__mannequin.play
    for (const other of play.others) if (!other.pair) play.cast(other.id, 'untrained')
  })
  await camera('first')
  if (!process.env.SKIP_NOCAUTE_NPC) {
    await knockOut('elder_m', 'punch_right', 'jogador-nocauteia-tras')
    await tab.waitForTimeout(2500)
    await knockOut('tall_m', 'hook', 'jogador-nocauteia-lado')
    await tab.waitForTimeout(2500)
  }

  // ---- 3. the player knocked out: a fighter's blows, the player's health lowered; first person (dark, the view on the floor) and third person (its body down) ----------------------------
  await run(() => {
    const play = /** @type {any} */ (window).__mannequin.play
    play.cast('average_f', 'fighter', 'block')
    // a blow first at full health: the player's knockout clips are asked off the frame
  })
  const reach = await run(() => /** @type {any} */ (window).__mannequin.play.strikeReach('jab'))
  await holdAt('average_f', reach - 0.05)
  await run(() => {
    const w = /** @type {any} */ (window)
    // the player jabs at her (she blocks or slips and counters); her own health is kept up, so she does not go down first
    w.__jabs = setInterval(() => {
      const play = w.__mannequin.play
      play.fightVitals('average_f').state.health = play.fightVitals('average_f').maxHealth
      if (play.avatar.fight.state === 'off' && !w.__testRoom.paused && !play.playerDown) play.act('jab')
    }, 450)
  })
  await until((w) => w.__mannequin.play.fight.taken + w.__mannequin.play.fight.guarded > 0, null, 240000)
  await resume()
  await tab.waitForTimeout(5000)
  await run(() => { const v = /** @type {any} */ (window).__mannequin.play.fightVitals('player'); v.state.health = 1 })
  await until((w) => w.__mannequin.play.playerDown === 'fall', null, 240000)
  await run(() => clearInterval(/** @type {any} */ (window).__jabs))
  await stopHold()
  await wait(900)
  await moment('average_f', 'jogador-nocauteado-1queda', 'the player knocked out, falling (the screen darkening)', ['first', 'third', 'side'], await run(() => ({ down: /** @type {any} */ (window).__mannequin.play.playerDown, knock: /** @type {any} */ (window).__testRoom.playerKnockout })), true)
  await until((w) => w.__mannequin.play.playerDown === 'lie', null, 40000)
  await wait(3000)
  await moment('average_f', 'jogador-nocauteado-2chao', 'the player out on the floor (dark, the view on the floor)', ['first', 'third', 'side'], await run(() => ({ down: /** @type {any} */ (window).__mannequin.play.playerDown, knock: /** @type {any} */ (window).__testRoom.playerKnockout })), true)
  await until((w) => w.__mannequin.play.playerDown === 'rise', null, 40000)
  await wait(4500)
  await moment('average_f', 'jogador-nocauteado-3levanta', 'the player getting up', ['first', 'third'], await run(() => ({ down: /** @type {any} */ (window).__mannequin.play.playerDown, knock: /** @type {any} */ (window).__testRoom.playerKnockout })), true)
  await until((w) => w.__mannequin.play.playerDown === null && !w.__testRoom.playerKnockout, null, 60000)
  await moment('average_f', 'jogador-nocauteado-4volta', 'the player up again, the view back', ['first'])

  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`nocaute: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, 'index.json'), `${JSON.stringify({ prints, fight: await run(() => /** @type {any} */ (window).__mannequin.play.fight) }, null, 2)}\n`)
  console.log(`nocaute: ${prints.length} prints in ${out}`)
} finally {
  await opened.browser.close()
}
