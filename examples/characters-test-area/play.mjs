// The play mode of the mannequin area, recorded in the browser: the player walks as a mannequin (the room's own camera, first and third person: CLAUDE.md §5) among bodies
// standing about and a pair that talks and spars, and acts on the body in front (the strikes, the handshake, the conversation), or lets it act on the player. Every press is
// measured the first time (its staging solved off the frame) and the second (from the cache): the worst gap between frames and the long tasks while it plays.
// Prints go to examples/characters-test-area/shots/play/ (or PLAY_OUT), with index.json listing each print and the measures.
// Run: node build.mjs && node play.mjs. Software GL, file:// with the network blocked.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.PLAY_OUT ?? join(here, 'shots/play')
if (!existsSync(page)) {
  console.log('play: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('play: playwright not found: skipped')
  process.exit(0)
}

const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area' })
const { page: tab } = opened
/** @type {{ file: string, note: string }[]} */
const prints = []
/** @type {Record<string, unknown>[]} */
const measures = []
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)
/** @param {string} file @param {string} note */
const shot = async (file, note) => {
  await tab.screenshot({ path: join(out, file) })
  prints.push({ file, note })
  console.log(`play: ${file} — ${note}`)
}
/** The worst gap between two frames and the long tasks since the last call (installed in the page below). */
const lap = () => run(() => /** @type {any} */ (window).__lap())
/** Stands the player `distance` metres from the body `id`, on its side away from the other bodies (none between), looking at its chest. @param {string} id @param {number} distance */
const faceBody = (id, distance) =>
  run(([who, d]) => {
    const w = /** @type {any} */ (window)
    const all = w.__mannequin.play.others
    const body = all.find((/** @type {any} */ other) => other.id === who && !other.pair)
    const rest = all.filter((/** @type {any} */ other) => other !== body)
    const cx = rest.reduce((/** @type {number} */ sum, /** @type {any} */ other) => sum + other.x, 0) / rest.length
    const cz = rest.reduce((/** @type {number} */ sum, /** @type {any} */ other) => sum + other.z, 0) / rest.length
    const dx = body.x - cx
    const dz = body.z - cz
    const length = Math.hypot(dx, dz) || 1
    // the view at the height of the body's own eyes: a scripted view the eyes are not at keeps the camera there and the body out of it (the room's `inBody`)
    const eye = w.__mannequin.play.avatar.eye().y
    w.__testRoom.look([body.x + (dx / length) * d, eye, body.z + (dz / length) * d], [body.x, Math.min(1.3, eye), body.z])
  }, [id, distance])
/** @param {'first' | 'third'} mode */
const camera = async (mode) => {
  await run((m) => /** @type {any} */ (window).__testRoom.setCameraMode(m), mode)
  await tab.waitForTimeout(600)
}
/** Waits until the action is `seconds` into its own clock, holds the room there (paused) for the print, and lets it go after. @param {number} seconds @param {() => Promise<void>} print */
const atMoment = async (seconds, print) => {
  await tab.waitForFunction((/** @type {number} */ t) => {
    const action = /** @type {any} */ (window).__mannequin.play.action
    return action && (action.phase === 'play' || action.phase === 'out') && action.local >= t
  }, seconds, { timeout: 120000, polling: 'raf' })
  await run(() => /** @type {any} */ (window).__testRoom.pause())
  await tab.waitForTimeout(700)
  await print()
  await run(() => /** @type {any} */ (window).__testRoom.resume())
}
const untilIdle = () => tab.waitForFunction(() => /** @type {any} */ (window).__mannequin.play.action === null, null, { timeout: 120000, polling: 50 })
/** Presses an action and measures it to its end. @param {string} id @param {boolean} theyAct @param {string} label */
const press = async (id, theyAct, label) => {
  await lap()
  const started = Date.now()
  await run(([a, t]) => /** @type {any} */ (window).__mannequin.play.act(a, { theyAct: t }), [id, theyAct])
  await tab.waitForFunction(() => /** @type {any} */ (window).__mannequin.play.action !== null, null, { timeout: 180000, polling: 16 })
  const waited = Date.now() - started
  return { label, waited }
}

try {
  await run(() => {
    const w = /** @type {any} */ (window)
    const canvas = document.querySelector('canvas')
    const app = document.getElementById('app')
    if (app) for (const element of app.querySelectorAll('*')) if (element !== canvas && !element.contains(canvas)) /** @type {HTMLElement} */ (element).style.visibility = 'hidden'
    if (w.__testRoom.paused) w.__testRoom.resume()
    w.__testRoom.environment.set({ nightFactor: 0, rain: 0, windX: 0, windZ: 0, windSpeed: 0, gust: 0, wetness: 0 })
    // the frame gaps and the long tasks, read by laps
    const state = { last: performance.now(), worst: 0, long: /** @type {number[]} */ ([]) }
    const tick = () => {
      const now = performance.now()
      state.worst = Math.max(state.worst, now - state.last)
      state.last = now
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
    try {
      new PerformanceObserver((list) => list.getEntries().forEach((entry) => state.long.push(entry.duration))).observe({ type: 'longtask', buffered: false })
    } catch {}
    w.__lap = () => {
      const result = { worstGapMs: Math.round(state.worst), longTasks: state.long.length, longestTaskMs: Math.round(Math.max(0, ...state.long)) }
      state.worst = 0
      state.long = []
      return result
    }
  })
  await tab.waitForTimeout(1500)
  await lap()
  // ---- entering the play mode ----------------------------------------------------------------------------------------------------------------------------------------
  const entering = Date.now()
  await run(() => /** @type {any} */ (window).__testRoom.bench('mannequin_area').act('play'))
  await run(async () => {
    const play = /** @type {any} */ (window).__mannequin.play
    for (let i = 0; i < 600 && play.status.includes('montando'); i++) await new Promise((resolve) => setTimeout(resolve, 50))
    await play.ready()
  })
  measures.push({ step: 'enter play (bodies laid, player clips compiled)', ms: Date.now() - entering, ...(await lap()) })
  const others = await run(() => /** @type {any} */ (window).__mannequin.play.others)
  console.log(`play: bodies ${others.map((/** @type {any} */ other) => other.id).join(', ')}`)

  // ---- standing, both cameras ----------------------------------------------------------------------------------------------------------------------------------------
  await faceBody('average_f', 1.6)
  await tab.waitForTimeout(800)
  for (const mode of /** @type {const} */ (['first', 'third'])) {
    await camera(mode)
    await shot(`${mode}-standing-facing.png`, `${mode} person, standing 1.6 m from the woman, facing her (ring and name on her)`)
  }
  // first person looking down at the own body: the head is not drawn for the eye, the chest, arms and feet are
  await camera('first')
  await run(() => {
    const w = /** @type {any} */ (window)
    const at = w.__testRoom.playerPosition
    const body = w.__mannequin.play.others.find((/** @type {any} */ other) => other.id === 'average_f')
    const dx = body.x - at[0]
    const dz = body.z - at[2]
    const length = Math.hypot(dx, dz)
    w.__testRoom.look([at[0], w.__mannequin.play.avatar.eye().y, at[2]], [at[0] + (dx / length) * 0.5, 0, at[2] + (dz / length) * 0.5])
  })
  await tab.waitForTimeout(800)
  await shot('first-looking-down.png', 'first person, standing, looking down at the own body (head hidden from the eye)')
  await faceBody('average_f', 1.6)
  const status = await run(() => /** @type {any} */ (window).__mannequin.play.status)
  console.log(`play: status — ${status}`)
  // ---- walking: the room's own walk (W, 3.4 m/s) and a scripted 1.1 m/s walk ----------------------------------------------------------------------------------------
  for (const mode of /** @type {const} */ (['third', 'first'])) {
    await faceBody('elder_m', 6)
    await camera(mode)
    await tab.keyboard.down('KeyW')
    await tab.waitForTimeout(700)
    const clip = await run(() => /** @type {any} */ (window).__mannequin.play.avatar.locomotion)
    await shot(`${mode}-walking-room-speed.png`, `${mode} person, walking with W at the room's walk speed (3.4 m/s): clip ${clip.id} at rate ${clip.rate.toFixed(2)}`)
    await tab.keyboard.up('KeyW')
    await tab.waitForTimeout(500)
  }
  for (const mode of /** @type {const} */ (['third', 'first'])) {
    await faceBody('tall_m', 5)
    await camera(mode)
    // the player moved at 1.1 m/s straight to the body, a step a frame
    await run(() => {
      const w = /** @type {any} */ (window)
      const start = w.__testRoom.playerPosition.slice()
      const body = w.__mannequin.play.others.find((/** @type {any} */ other) => other.id === 'tall_m')
      const dx = start[0] - body.x
      const dz = start[2] - body.z
      const length = Math.hypot(dx, dz)
      const t0 = performance.now()
      w.__walking = true
      const go = () => {
        const s = ((performance.now() - t0) / 1000) * 1.1
        const x = start[0] - (dx / length) * s
        const z = start[2] - (dz / length) * s
        w.__testRoom.look([x, w.__mannequin.play.avatar.eye().y, z], [body.x, 1.3, body.z])
        if (w.__walking) requestAnimationFrame(go)
      }
      requestAnimationFrame(go)
    })
    await tab.waitForTimeout(1200)
    const clip = await run(() => /** @type {any} */ (window).__mannequin.play.avatar.locomotion)
    await shot(`${mode}-walking-1.1ms.png`, `${mode} person, walking to the tall man at 1.1 m/s (scripted): clip ${clip.id} at rate ${clip.rate.toFixed(2)}`)
    await run(() => void (/** @type {any} */ (window).__walking = false))
    await tab.waitForTimeout(400)
  }
  // ---- crouched ------------------------------------------------------------------------------------------------------------------------------------------------------------
  await faceBody('child', 1.8)
  await run(() => /** @type {any} */ (window).__testRoom.setAvatarState({ crouch: true }))
  await tab.waitForTimeout(1800)
  // the view again at the crouched body's eyes
  await faceBody('child', 1.8)
  await tab.waitForTimeout(600)
  for (const mode of /** @type {const} */ (['third', 'first'])) {
    await camera(mode)
    const clip = await run(() => /** @type {any} */ (window).__mannequin.play.avatar.locomotion)
    await shot(`${mode}-crouched.png`, `${mode} person, crouched still in front of the child: clip ${clip.id}`)
  }
  await run(() => /** @type {any} */ (window).__testRoom.setAvatarState({ crouch: false }))
  await tab.waitForTimeout(1500)

  // ---- the actions: each pressed twice (the first solves the staging, the second comes from the cache) ---------------------------------------------------------------
  /** @param {string} id @param {boolean} theyAct @param {string} body @param {number} at seconds into the interaction for the print @param {string} tag */
  const action = async (id, theyAct, body, at, tag) => {
    for (const round of ['first', 'second']) {
      await faceBody(body, 1.4)
      await camera('third')
      await tab.waitForTimeout(400)
      const pressed = await press(id, theyAct, `${tag} (${round} press)`)
      if (round === 'first')
        await atMoment(at, async () => {
          await shot(`third-${tag}.png`, `third person, ${tag}, ${at} s into the interaction`)
          // and from the side (the room's debug camera, the player's own left untouched): the two bodies' hands between them
          await run(() => {
            const w = /** @type {any} */ (window)
            const play = w.__mannequin.play
            const other = play.others.find((/** @type {any} */ entry) => entry.id === play.action.other && !entry.pair)
            const me = play.avatar.root.position
            const mx = (me.x + other.x) / 2
            const mz = (me.z + other.z) / 2
            const ax = other.x - me.x
            const az = other.z - me.z
            const length = Math.hypot(ax, az) || 1
            w.__testRoom.setDebugCamera({ position: [mx - (az / length) * 2.6, 1.3, mz + (ax / length) * 2.6], target: [mx, 1.1, mz], fov: 50 })
          })
          await tab.waitForTimeout(700)
          await shot(`side-${tag}.png`, `side view (debug camera), ${tag}, ${at} s into the interaction`)
          await run(() => /** @type {any} */ (window).__testRoom.setDebugCamera(null))
        })
      await untilIdle()
      measures.push({ step: pressed.label, waitedForStagingMs: pressed.waited, ...(await lap()) })
      if (round === 'second' && (id === 'jab')) {
        // the same press in first person, at the same moment
        await faceBody(body, 1.4)
        await camera('first')
        await tab.waitForTimeout(400)
        await press(id, theyAct, 'first-person print')
        await atMoment(at, () => shot(`first-${tag}.png`, `first person, ${tag}, ${at} s into the interaction`))
        await untilIdle()
        await camera('third')
      }
    }
  }
  // the handshake holds from 1.15 to 2.75 s
  await action('handshake', false, 'elder_m', 1.9, 'handshake')
  await action('conversation', false, 'tall_m', 2.5, 'conversation')
  // the wave, measured (no print)
  for (const round of ['first', 'second']) {
    await faceBody('average_f', 1.4)
    await tab.waitForTimeout(300)
    const pressed = await press('wave', false, `wave (${round} press)`)
    await untilIdle()
    measures.push({ step: pressed.label, waitedForStagingMs: pressed.waited, ...(await lap()) })
  }

  // ---- the strikes (keys 1-5): thrown at once in the air, the guard after them, a combo, a jab that lands --------------------------------------------------------------
  /** @param {string} label @param {string} id */
  const strike = async (label, id) => {
    await lap()
    await run((a) => /** @type {any} */ (window).__mannequin.play.act(a), id)
    measures.push({ step: label, ...(await lap()) })
  }
  /** Holds the room paused for the prints of both cameras (and the side view when asked) and lets it go. @param {string} tag @param {string} note @param {boolean} side */
  const both = async (tag, note, side) => {
    await run(() => /** @type {any} */ (window).__testRoom.pause())
    for (const mode of /** @type {const} */ (['third', 'first'])) {
      await run((m) => /** @type {any} */ (window).__testRoom.setCameraMode(m), mode)
      await tab.waitForTimeout(600)
      await shot(`${mode}-${tag}.png`, `${mode} person, ${note}`)
    }
    if (side) {
      await run((m) => /** @type {any} */ (window).__testRoom.setCameraMode(m), 'third')
      await run(() => {
        const w = /** @type {any} */ (window)
        const me = w.__mannequin.play.avatar.root.position
        // from the player's right side, level with the fist
        const yaw = w.__mannequin.play.avatar.root.rotation.y
        w.__testRoom.setDebugCamera({ position: [me.x + Math.cos(yaw) * -2.4 + Math.sin(yaw) * 0.4, 1.3, me.z + Math.sin(yaw) * 2.4 + Math.cos(yaw) * 0.4], target: [me.x + Math.sin(yaw) * 0.5, 1.2, me.z + Math.cos(yaw) * 0.5], fov: 50 })
      })
      await tab.waitForTimeout(700)
      await shot(`side-${tag}.png`, `side view (debug camera), ${note}`)
      await run(() => /** @type {any} */ (window).__testRoom.setDebugCamera(null))
    }
    await run(() => /** @type {any} */ (window).__testRoom.resume())
  }
  const fightState = () => run(() => /** @type {any} */ (window).__mannequin.play.fight)
  // facing away from every body: the blow is in the air
  await run(() => {
    const w = /** @type {any} */ (window)
    const at = w.__testRoom.playerPosition
    w.__testRoom.look([at[0], w.__mannequin.play.avatar.eye().y, at[2]], [at[0], 1.4, at[2] + 5])
  })
  await tab.waitForTimeout(800)
  await strike('jab in the air (press to the next frame)', 'jab')
  const early = await fightState()
  console.log(`play: right after the press the fight is ${JSON.stringify(early)}`)
  // the software renderer runs the game slower than the clock: wait for the state, not for seconds
  await tab.waitForFunction(() => /** @type {any} */ (window).__mannequin.play.fight.state === 'guard', null, { timeout: 20000, polling: 'raf' })
  await tab.waitForTimeout(300)
  await both('guard-after-strike', 'in the fighting guard after a jab in the air (nobody in front)', true)
  const hold = await fightState()
  console.log(`play: guard check ${JSON.stringify(hold)}`)
  await tab.waitForFunction(() => /** @type {any} */ (window).__mannequin.play.fight.state === 'off', null, { timeout: 60000, polling: 100 })
  console.log(`play: after the hold ${JSON.stringify(await fightState())}`)
  // a combo: jab, cross, hook mashed, printed in the second strike
  await strike('combo jab', 'jab')
  await tab.waitForFunction(() => /** @type {any} */ (window).__mannequin.play.fight.state === 'strike', null, { timeout: 5000, polling: 'raf' })
  await strike('combo punch_right', 'punch_right')
  await tab.waitForFunction(() => /** @type {any} */ (window).__mannequin.play.fight.started >= 2 && /** @type {any} */ (window).__mannequin.play.fight.strike === 'punch_right', null, { timeout: 5000, polling: 'raf' })
  await tab.waitForTimeout(60)
  await both('combo-mid', 'in the middle of a mashed combo (jab, then the cross, the hook pressed next)', true)
  await strike('combo hook', 'hook')
  await tab.waitForTimeout(3000)
  // a jab that lands on the woman: the first press asks for the staging, the second reacts
  const reach = await run(() => /** @type {any} */ (window).__mannequin.play.strikeReach('jab'))
  measures.push({ step: 'jab reach from the feet, metres', reach })
  for (const round of ['first', 'second']) {
    await faceBody('average_f', reach - 0.1)
    await tab.waitForTimeout(1200)
    await strike(`jab on the woman (${round} press)`, 'jab')
    if (round === 'first') {
      await tab.waitForTimeout(2500)
      continue
    }
    await tab.waitForFunction(() => /** @type {any} */ (window).__mannequin.play.fight.reacting.includes('average_f'), null, { timeout: 5000, polling: 'raf' })
    await tab.waitForTimeout(200)
    console.log(`play: the hit ${JSON.stringify(await fightState())}`)
    await both('jab-lands', 'a jab landing on the woman, 0.2 s after its contact (she reacts where she stands)', true)
  }
  await tab.waitForTimeout(3000)
  // the remaining strikes, measured (no print)
  for (const id of ['punch_right', 'uppercut', 'shove_two_hands']) {
    await strike(`${id} in the air`, id)
    await tab.waitForTimeout(1200)
  }
  const status2 = await run(() => /** @type {any} */ (window).__mannequin.play.status)
  console.log(`play: status after the strikes — ${status2}`)

  // ---- the pair, seen from 3 m -------------------------------------------------------------------------------------------------------------------------------------------
  await run(() => {
    const w = /** @type {any} */ (window)
    const pair = w.__mannequin.play.others.filter((/** @type {any} */ other) => other.pair)
    const cx = (pair[0].x + pair[1].x) / 2
    const cz = (pair[0].z + pair[1].z) / 2
    const ax = pair[1].x - pair[0].x
    const az = pair[1].z - pair[0].z
    const length = Math.hypot(ax, az)
    // across their axis, 3.2 m off
    w.__testRoom.look([cx - (az / length) * 3.2, w.__mannequin.play.avatar.eye().y, cz + (ax / length) * 3.2], [cx, 1.1, cz])
  })
  await camera('first')
  for (const wait of [1500, 4000, 4000]) {
    await tab.waitForTimeout(wait)
    const n = prints.filter((entry) => entry.file.startsWith('pair')).length
    await shot(`pair-${n + 1}.png`, `first person, the pair on its own (conversation, then a jab each way), ${n + 1}`)
  }

  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`play: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, 'index.json'), `${JSON.stringify({ prints, measures, status }, null, 2)}\n`)
  console.log(JSON.stringify(measures, null, 1))
  console.log(`play: ${prints.length} prints in ${out}`)
} finally {
  await opened.browser.close()
}
