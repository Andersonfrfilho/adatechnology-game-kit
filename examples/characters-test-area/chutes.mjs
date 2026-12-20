// Kicks in the play mode of the mannequin area (owner, 2026-12-19: "chutes, com as duas pernas"; "rasteira"), recorded in the browser, first and third person and from the side (CLAUDE.md §5):
// the player's front kick (K), side kick (K K), roundhouse (Shift+K) and sweep (J), with the rear leg and the lead leg (Alt), each armed, extended and recoiled; a fighter meeting a kick on the
// forearm, on the raised shin, with a step back and a step aside; a body kicked in the trunk, the ribs and the thigh; the sweep that trips a body and the one that takes it down, and the body
// getting up; a fighter's kick at the player and the first-person view's jolt.
// Prints go to examples/characters-test-area/shots/chutes/ (or CHUTES_OUT), with index.json listing each print and the numbers read at it.
// Run: node build.mjs && node chutes.mjs. Software GL, file:// with the network blocked.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.CHUTES_OUT ?? join(here, 'shots/chutes')
if (!existsSync(page)) {
  console.log('chutes: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('chutes: playwright not found: skipped')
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
  console.log(`chutes: ${file} — ${note}${numbers ? ` ${JSON.stringify(numbers)}` : ''}`)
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
    /** @param {number} s @param {number} out */
    const cameraAt = (s, out) => ({ x: from.bx + ux * from.back - uz * out * s, z: from.bz + uz * from.back + ux * out * s })
    /** @param {number} s @param {number} out */
    const clearance = (s, out) => {
      const { x: cx, z: cz } = cameraAt(s, out)
      let least = Infinity
      for (const other of w.__mannequin.play.others) {
        // every other body counts, the paired ones too (they stand in the way as well)
        if (other.id === who || !Number.isFinite(other.x) || !Number.isFinite(other.z)) continue
        // the nearest point of the segment camera -> middle to the other body
        const dx = mx - cx
        const dz = mz - cz
        const t = Math.max(0, Math.min(1, ((other.x - cx) * dx + (other.z - cz) * dz) / (dx * dx + dz * dz)))
        least = Math.min(least, Math.hypot(cx + dx * t - other.x, cz + dz * t - other.z))
      }
      return least
    }
    // on the side with no other body in the way; the frontal views from behind one of the two and well out to its side (three quarters), looking at the other's chest
    // tried in order: the first well clear of every body, else the clearest
    const tries = (k === 'side' ? [2.4, 3.2, 1.8] : [1.25, 1.8, 0.9]).flatMap((out) => [[1, out], [-1, out]])
    const pick = tries.find(([s, out]) => clearance(s, out) > 0.6) ?? tries.reduce((a, b) => (clearance(b[0], b[1]) > clearance(a[0], a[1]) ? b : a))
    const at = k === 'side' ? { x: mx, z: mz } : k === 'front' ? me : body
    const { x, z } = cameraAt(pick[0], pick[1])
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
const fight = () => run(() => /** @type {any} */ (window).__mannequin.play.fight)
/** What body `id` shows of the kicks now. @param {string} id */
const kickState = (id) => run((who) => /** @type {any} */ (window).__mannequin.play.npcOf(who).kick, id)
/** Waits until the player's kick playing reaches `phase` (`strike`: the knee armed, `impact`: the leg out, `recover`: the knee armed again), the room held there. @param {'strike' | 'impact' | 'recover'} phase */
const kickAt = (phase) =>
  tab.waitForFunction(
    (/** @type {string} */ ph) => {
      const w = /** @type {any} */ (window)
      const avatar = w.__mannequin.play.avatar
      const timeline = avatar.fight.timeline
      if (!timeline || !avatar.fight.strike?.startsWith('kick_')) return false
      const phases = avatar.strikePhases(avatar.fight.strike)
      if (timeline.time < phases[ph]) return false
      w.__testRoom.pause()
      return true
    },
    phase,
    { timeout: 15000, polling: 'raf' },
  )
/** Waits for `test` (run in the page each frame) and holds the room there. @param {(...args: any[]) => any} test @param {any} [arg] @param {number} [timeout] */
const until = (test, arg, timeout = 20000) =>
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
/** Presses a key (with Shift or Alt held when asked). @param {string} code @param {{ shift?: boolean, alt?: boolean }} [mods] */
const press = async (code, mods = {}) => {
  if (mods.shift) await tab.keyboard.down('Shift')
  if (mods.alt) await tab.keyboard.down('Alt')
  await tab.keyboard.press(code)
  if (mods.alt) await tab.keyboard.up('Alt')
  if (mods.shift) await tab.keyboard.up('Shift')
}
const roll = (/** @type {number | null} */ value) => run((v) => /** @type {any} */ (window).__mannequin.play.setKickRoll(v === null ? null : () => v), value)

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
  // the old man takes every kick (the poses of the player's kicks are on him); the tall man fights
  await run(() => {
    const play = /** @type {any} */ (window).__mannequin.play
    for (const other of play.others) if (!other.pair) play.cast(other.id, other.id === 'tall_m' || other.id === 'average_f' ? 'fighter' : 'untrained', 'block')
  })
  await run(async () => await /** @type {any} */ (window).__mannequin.play.ready())
  await tab.waitForTimeout(3000)

  // ---- 1. the player's kicks, both legs: armed, extended, recoiled -----------------------------------------------------------------------------------------------------------
  await roll(0.01)
  /** @type {[string, string, { shift?: boolean, alt?: boolean }, boolean][]} */
  const kicks = [
    ['frontal', 'KeyK', {}, false],
    ['lateral', 'KeyK', {}, true],
    ['circular', 'KeyK', { shift: true }, false],
    ['rasteira', 'KeyJ', {}, false],
  ]
  for (const [name, code, mods, twice] of kicks) {
    for (const lead of [false, true]) {
      const leg = lead ? 'frente' : 'tras'
      await holdAt('elder_m', name === 'rasteira' ? 0.75 : 0.95, name === 'rasteira' ? 0.4 : 1.05)
      await tab.waitForTimeout(1800)
      await press(code, { ...mods, alt: lead })
      if (twice) {
        await tab.waitForTimeout(90)
        await press(code, { alt: lead })
      }
      const tag = `${name}-${leg}`
      const strike = await run(() => /** @type {any} */ (window).__mannequin.play.fight.strike)
      await kickAt('strike')
      await moment('elder_m', `${tag}-1armado`, `${name} kick (${lead ? 'lead' : 'rear'} leg, ${strike}), the knee armed`, ['side'])
      await kickAt('impact')
      await moment('elder_m', `${tag}-2estendido`, `${name} kick (${lead ? 'lead' : 'rear'} leg), the leg out at the contact`, ['side', 'third', 'first'], await run(() => { const p = /** @type {any} */ (window).__mannequin.play; return { aimed: p.avatar.aimed, kicks: p.fight.kicks } }))
      await kickAt('recover')
      await moment('elder_m', `${tag}-3recolhido`, `${name} kick (${lead ? 'lead' : 'rear'} leg), the knee armed again on the way back`, ['side'])
      await stopHold()
      await tab.waitForTimeout(2500)
    }
  }

  // ---- 2. the reactions: a kick taken on the trunk, the ribs, the thigh --------------------------------------------------------------------------------------------------------
  /** @type {[string, string, { shift?: boolean }, number, string][]} */
  const reactions = [
    ['tronco', 'KeyK', {}, 1.05, 'the old man kicked in the trunk: pushed back and folded'],
    ['costela', 'KeyK', { shift: true }, 1.05, 'the old man kicked in the ribs by the roundhouse: bent over them'],
    ['coxa', 'KeyK', {}, 0.35, 'the old man kicked in the thigh (the player looking down): the leg gives'],
  ]
  for (const [tag, code, mods, height, note] of reactions) {
    await holdAt('elder_m', 0.95, height)
    await tab.waitForTimeout(2500)
    await press(code, mods)
    await until((w) => w.__mannequin.play.npcOf('elder_m').kick.kicked !== null && w.__mannequin.play.npcOf('elder_m').hurtWeight + 1 > 0, null)
    await resume()
    await tab.waitForTimeout(180)
    await pause()
    await moment('elder_m', `reacao-${tag}`, note, ['side', 'npcFront'], await kickState('elder_m'))
    await stopHold()
    await tab.waitForTimeout(3000)
  }

  // ---- 3. the sweep: a trip, then a fall and the getting up ------------------------------------------------------------------------------------------------------------------
  await holdAt('elder_m', 0.75, 0.4)
  await tab.waitForTimeout(2500)
  await roll(0.01)
  await press('KeyJ')
  await until((w) => (w.__mannequin.play.npcOf('elder_m').kick.kicked ?? '').startsWith('foot'), null)
  await resume()
  await tab.waitForTimeout(200)
  await pause()
  await moment('elder_m', 'rasteira-tropeco', 'the sweep tripped the old man (lucky): the swept leg carried out, the other knee bent', ['side', 'npcFront'], await kickState('elder_m'))
  await stopHold()
  await tab.waitForTimeout(3000)
  await holdAt('elder_m', 0.75, 0.4)
  await tab.waitForTimeout(2500)
  await roll(0.99)
  await press('KeyJ')
  await until((w) => w.__mannequin.play.npcOf('elder_m').kick.down === 'fall', null)
  await resume()
  // held halfway down: the pelvis under 70% of its standing height (frames run slow in software GL, a wall-clock wait misses the fall)
  await until((w) => {
    const pelvis = w.__testRoom.scene?.getObjectByName('play-elder_m')?.getObjectByName('pelvis')
    if (!pelvis) return true
    w.__standingPelvis ??= 0.92
    return pelvis.getWorldPosition(new w.__THREE.Vector3()).y < 0.7 * w.__standingPelvis
  }, null, 20000)
  await moment('elder_m', 'rasteira-queda', 'the sweep took the old man down: falling', ['side', 'third'], await kickState('elder_m'))
  await stopHold()
  await until((w) => w.__mannequin.play.npcOf('elder_m').kick.down === 'lie', null)
  await moment('elder_m', 'rasteira-no-chao', 'the old man on the floor', ['side', 'third'])
  await until((w) => w.__mannequin.play.npcOf('elder_m').kick.down === 'rise', null, 120000)
  await resume()
  await tab.waitForTimeout(3000)
  await pause()
  await moment('elder_m', 'rasteira-levantando', 'the old man getting up (the ground clips: on all fours, kneeling, crouching)', ['side', 'third'])
  await until((w) => w.__mannequin.play.npcOf('elder_m').kick.down === null, null, 120000)
  await resume()
  await tab.waitForTimeout(500)
  await pause()
  await moment('elder_m', 'rasteira-de-pe', 'the old man up again', ['side'])
  await roll(null)

  // ---- 4. a fighter meets the kick: forearm, shin, step back, step aside -------------------------------------------------------------------------------------------------------
  for (const [defence, value] of /** @type {[string, number][]} */ ([['antebraco', 0.35], ['canela', 0.6], ['passo-atras', 0.8], ['passo-lado', 0.95]])) {
    await roll(value)
    await holdAt('tall_m', 1.0, 1.1)
    await run(() => /** @type {any} */ (window).__mannequin.play.avatar.guard(true))
    await tab.waitForTimeout(1500)
    await run(() => /** @type {any} */ (window).__mannequin.play.avatar.guard(false))
    await tab.waitForTimeout(150)
    await press('KeyK')
    await kickAt('impact')
    await moment('tall_m', `defesa-${defence}`, `the tall man meets the front kick: ${defence}`, ['side', 'npcFront'], await kickState('tall_m'))
    await stopHold()
    await tab.waitForTimeout(3500)
  }
  await roll(null)

  // ---- 5. a fighter kicks the player: from where her punches do not reach; the first-person view jolts ----------------------------------------------------------------------------
  const reach = await run(() => /** @type {any} */ (window).__mannequin.play.strikeReach('jab'))
  await run(() => { const p = /** @type {any} */ (window).__mannequin.play; for (const other of p.others) if (!other.pair && other.id !== 'average_f') p.cast(other.id, 'untrained') })
  await camera('first')
  await holdAt('average_f', reach + 0.35, 1.1)
  const before = await run(() => JSON.stringify(/** @type {any} */ (window).__mannequin.play.npcOf('average_f').kick.last))
  await run(() => {
    const w = /** @type {any} */ (window)
    // the player in guard (a jab in the air now and then keeps it): she leads
    w.__jabs = setInterval(() => { if (w.__mannequin.play.avatar.fight.state === 'off' && !w.__testRoom.paused) w.__mannequin.play.act('jab') }, 400)
  })
  await until((w, was) => JSON.stringify(w.__mannequin.play.npcOf('average_f').kick.last) !== was, before, 60000)
  await run(() => clearInterval(/** @type {any} */ (window).__jabs))
  const last = await kickState('average_f')
  await shot('1a-chute-no-jogador.png', 'first person, her kick landed on the player (the view jolted)', { last: last.last, jolt: await run(() => /** @type {any} */ (window).__testRoom.playerHits.jolt) })
  await moment('average_f', 'chute-no-jogador', 'her kick at the player, at the contact', ['side', 'third'], last)
  await stopHold()

  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`chutes: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, 'index.json'), `${JSON.stringify({ prints, fight: await fight() }, null, 2)}\n`)
  console.log(`chutes: ${prints.length} prints in ${out}`)
} finally {
  await opened.browser.close()
}
