// The shoulder bump and what comes after (owner, 2026-12-20: "ombros e torcendo, empurrando"): two walkers brushing shoulders light and medium in a sequence of frames (close third person), the player
// bumping a walker, walking and running, and a walker into the player's back (first and third person), and the three reactions after (stop and complain, complain walking on, follow). The reactions' poses are staged on the flow's own fields (the decision is unit tested).
// OMBRO_ONLY=player runs only the player's prints (OMBRO_ONLY=costas only its bump from behind), OMBRO_ONLY=reacoes only the three reactions and the player's, OMBRO_ONLY=fila only the dense flow round a player at the kerb, OMBRO_ONLY=cadeia only the chain (the player runs into a cluster of 15: OMBRO_SPACING, OMBRO_SEED), OMBRO_ONLY=densa only the pressed crowd (the room's `dense` street of 36, 4.6 people/m2: the player runs into it; OMBRO_SEED). Prints go to .omc/esbarrao-ombro/shots (or OMBRO_OUT/shots). Run: node build.mjs && node esbarrao-ombro.mjs.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const root = process.env.OMBRO_OUT ?? join(here, '../../.omc/esbarrao-ombro')
const out = join(root, 'shots')
// `shots` is `top`, `shoulder` and `player` (each one alone too)
if (!existsSync(page)) {
  console.log('esbarrao-ombro: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('esbarrao-ombro: playwright not found: skipped')
  process.exit(0)
}

/** @typedef {{ x: number, z: number, yaw: number, head: number, state: string }} Drawn A walker as the street draws it. */
/** @typedef {{ x: number, z: number, cruise: number, goal: number[], [field: string]: unknown }} Flowing A body of the flow (the staging writes its fields). */
/** @typedef {{ time: number, built: number, clipsDone: number, clipsAsked: number, bumps: { a: number, b: number | 'player', kinds: string[], energies: number[], closing: number, chain: number, time: number }[], flow: { playerBumps: number, chainDepth: number } }} StreetStats */
/** @typedef {{ pause(): void, resume(): void, paused: boolean, setCameraMode(mode: string): void, setDebugCamera(camera: { position: number[], target: number[], fov: number } | null): void, look(from: number[], to: number[]): void, playerPosition: number[], environment: { set(values: Record<string, number>): void }, bench(id: string): { set(key: string, value: string): void, act(action: string): void } | null }} Room */
/** @typedef {{ start(count: number, options: { seed: number, centre: number[], pressed?: boolean }): void, ready(): Promise<void>, stop(): void, stats: StreetStats, walker(id: number): Drawn, flow: { agents: Flowing[], moveBy(id: number, dx: number, dz: number): void } }} Street */
/** @typedef {Window & { __testRoom: Room, __mannequin: { street: Street, play: { status: string, ready(): Promise<void> } }, __chase: number | null, __chaseLoop?: boolean, __drive?: { crossing: boolean, meet: number, speed: number, last: number[][], going: boolean, v: number, pace: number } | null, __driveLoop?: boolean }} Page The test page's own handles. */

const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area' })
const { page: tab } = opened
/** @type {{ file: string, note: string, numbers?: unknown }[]} */
const prints = []
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)
/** @param {string} file @param {string} note @param {unknown} [numbers] */
const shot = async (file, note, numbers) => {
  await tab.screenshot({ path: join(out, file), timeout: 120000 })
  prints.push({ file, note, numbers })
  console.log(`esbarrao-ombro: ${file} — ${note}${numbers ? ` ${JSON.stringify(numbers)}` : ''}`)
}
const pause = () => run(() => /** @type {Page} */ (/** @type {unknown} */ (window)).__testRoom.pause())
const resume = () => run(() => /** @type {Page} */ (/** @type {unknown} */ (window)).__testRoom.resume())
/** @param {'first' | 'third'} mode */
const camera = async (mode) => {
  await run((m) => /** @type {Page} */ (/** @type {unknown} */ (window)).__testRoom.setCameraMode(m), mode)
  await tab.waitForTimeout(500)
}
const clearDebug = () => run(() => /** @type {Page} */ (/** @type {unknown} */ (window)).__testRoom.setDebugCamera(null))
/** @param {[number, number, number]} position @param {[number, number, number]} target @param {number} [fov] */
const debugCamera = async (position, target, fov = 55) => {
  await run(([p, t, f]) => /** @type {Page} */ (/** @type {unknown} */ (window)).__testRoom.setDebugCamera({ position: p, target: t, fov: f }), [position, target, fov])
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
      const w = /** @type {Page} */ (/** @type {unknown} */ (window))
      // eslint-disable-next-line no-new-func
      if (!new Function('w', 'a', `return (${source})(w, a)`)(w, a)) return false
      w.__testRoom.pause()
      return true
    },
    [test.toString(), arg],
    { timeout, polling: 'raf' },
  )
/** The street's numbers. */
const stats = () => run(() => /** @type {Page} */ (/** @type {unknown} */ (window)).__mannequin.street.stats)
/** Walker `id` as drawn. @param {number} id */
const walker = (id) => run((i) => /** @type {Page} */ (/** @type {unknown} */ (window)).__mannequin.street.walker(i), id)
/** Lays a street of `count` walkers (the play mode with the player's body alone, from the bench) at `centre`, the player `away` metres off its south edge looking at it, and waits for the bodies and the clips. @param {number} count @param {[number, number]} centre @param {number} [away] @param {number} [seed] */
const street = async (count, centre, away = 9, seed = 1) => {
  await run(([n, c, a, s]) => {
    const w = /** @type {Page} */ (/** @type {unknown} */ (window))
    w.__testRoom.bench('mannequin_area')?.set('street', String(n))
    w.__mannequin.street.start(n, { seed: s, centre: c })
    w.__testRoom.look([c[0], 1.6, c[1] - 3.5 - a], [c[0], 1.2, c[1]])
  }, [count, centre, away, seed])
  const began = Date.now()
  await run(() => /** @type {Page} */ (/** @type {unknown} */ (window)).__mannequin.street.ready())
  const s = await stats()
  console.log(`esbarrao-ombro: ${count} walkers laid in ${((Date.now() - began) / 1000).toFixed(1)} s (${s.built} built, clips ${s.clipsDone}/${s.clipsAsked})`)
  return (Date.now() - began) / 1000
}
/** The flow time of the street now. */
const flowTime = () => run(() => /** @type {Page} */ (/** @type {unknown} */ (window)).__mannequin.street.stats.time)
const CENTRE = /** @type {[number, number]} */ ([0, 14])

/**
 * Two walkers staged to brush shoulders on a street of their own: walker 0 east at `speed0`, walker 1 west, 0.3 m apart sideways, both distracted. Without `stopAt` runs until their bump and returns
 * it (its flow time relative to the staging); with it, stages and resumes (a new flow: no cooldown) and returns the flow time it staged at.
 * @param {number} speed0 @param {number} [stopAt]
 */
const stageShoulder = async (speed0, stopAt) => {
  await street(2, CENTRE, 14, 1)
  // the bodies walk in the engine: the flow puts them at their places by walking them there (`moveBy`, a few seconds), then they are fresh walkers
  const staged = await run(async ([cx, cz, v0]) => {
    const w = /** @type {Page} */ (/** @type {unknown} */ (window))
    const s = w.__mannequin.street
    const off = 0.42
    const spots = [[cx - 3, cz + off / 2], [cx + 3, cz - off / 2]]
    if (w.__testRoom.paused) w.__testRoom.resume()
    for (let f = 0; f < 900; f++) {
      let arrived = true
      for (const [i, [x, z]] of spots.entries()) {
        const one = s.flow.agents[i]
        if (Math.hypot(x - one.x, z - one.z) > 0.04) {
          arrived = false
          s.flow.moveBy(i, x - one.x, z - one.z)
        }
      }
      if (arrived) break
      await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)))
    }
    w.__testRoom.pause()
    const place = (/** @type {number} */ i, /** @type {number} */ gx, /** @type {number} */ speed) => {
      const one = s.flow.agents[i]
      const yaw = gx > one.x ? Math.PI / 2 : -Math.PI / 2
      Object.assign(one, { goal: [gx, one.z], yaw, cruise: speed, vx: Math.sin(yaw) * speed, vz: 0, state: 'walking', hold: 0, held: 0, reaction: null, look: 0, lookAt: null, distracted: 1000, nextRoll: 1000, shift: [0, 0], pending: null, after: null })
    }
    place(0, cx + 9, v0)
    place(1, cx - 9, 1.3)
    return s.stats.time
  }, [...CENTRE, speed0])
  await resume()
  if (stopAt !== undefined) return staged
  await tab.waitForFunction(() => /** @type {Page} */ (/** @type {unknown} */ (window)).__mannequin.street.stats.bumps.some((/** @type {any} */ b) => b.b !== 'player'), null, { timeout: 30000, polling: 'raf' }).catch(() => undefined)
  const bump = (await stats()).bumps.find((/** @type {any} */ b) => b.b !== 'player')
  return bump ? { ...bump, time: bump.time - staged } : null
}
/** Close three-quarter view from above, ahead of walker 0 on the south side, tracking the middle of the two (the chest's turn is seen from the front and above). @param {any} a @param {any} b */
const closeCamera = (a, b) => {
  const mx = (a.x + b.x) / 2
  const mz = (a.z + b.z) / 2
  return debugCamera([mx + 1.1, 2.4, mz - 1.9], [mx, 1.2, mz], 42)
}
/** A camera point `ahead` metres in front of a walker (where it faces) and `aside` to its right, at the height of the face, so the turn of its head is seen. @param {{ x: number, z: number, yaw: number }} one @param {number} ahead @param {number} aside @returns {[number, number, number]} */
const aheadOf = (one, ahead, aside) => [one.x + Math.sin(one.yaw) * ahead + Math.cos(one.yaw) * aside, 1.65, one.z + Math.cos(one.yaw) * ahead - Math.sin(one.yaw) * aside]
const report = /** @type {Record<string, unknown>} */ ({})
try {
  await run(() => {
    const w = /** @type {Page} */ (/** @type {unknown} */ (window))
    const canvas = document.querySelector('canvas')
    const app = document.getElementById('app')
    if (app) for (const element of app.querySelectorAll('*')) if (element !== canvas && !element.contains(canvas)) /** @type {HTMLElement} */ (element).style.visibility = 'hidden'
    if (w.__testRoom.paused) w.__testRoom.resume()
    w.__testRoom.environment.set({ nightFactor: 0, rain: 0, windX: 0, windZ: 0, windSpeed: 0, gust: 0, wetness: 0 })
  })
  await tab.waitForTimeout(1500)
  await run(async () => {
    const w = /** @type {Page} */ (/** @type {unknown} */ (window))
    w.__testRoom.bench('mannequin_area')?.act('play')
    const play = w.__mannequin.play
    for (let i = 0; i < 600 && play.status.includes('montando'); i++) await new Promise((resolve) => setTimeout(resolve, 50))
    await play.ready()
  })
  await camera('third')
  const FRAMES = /** @type {const} */ ([-0.3, 0.05, 0.2, 0.4, 0.7, 1.1])
  if (process.env.OMBRO_ONLY !== 'player' && process.env.OMBRO_ONLY !== 'costas' && process.env.OMBRO_ONLY !== 'fila' && process.env.OMBRO_ONLY !== 'cadeia' && process.env.OMBRO_ONLY !== 'densa') {
  // ---- 1. the sequence of a light (both walking) and a medium (one jogging) shoulder bump, close third person
  for (const [name, speed] of process.env.OMBRO_ONLY === 'reacoes' ? [] : /** @type {const} */ ([['leve', 1.4], ['medio', 2.8]])) {
    const hit = /** @type {any} */ (await stageShoulder(speed))
    if (!hit) throw new Error(`esbarrao-ombro: the staged walkers did not bump (${name})`)
    console.log(`esbarrao-ombro: ${name} bump ${hit.kinds.join('/')} at ${hit.time.toFixed(2)} s of flow`)
    const again = /** @type {number} */ (await stageShoulder(speed, hit.time))
    for (const [k, at] of FRAMES.entries()) {
      await until((w, t) => w.__mannequin.street.stats.time >= t, again + hit.time + at, 60000)
      const a = await walker(0)
      const b = await walker(1)
      await closeCamera(a, b)
      await shot(`01-${name}-${k + 1}.png`, `${name} shoulder bump, frame ${k + 1} (${at} s from the contact), close third person`, { kinds: hit.kinds, a: { state: a.state, head: +a.head.toFixed(1) }, b: { state: b.state, head: +b.head.toFixed(1) } })
      await clearDebug()
      await resume()
    }
  }
  // ---- 2. the three reactions after: stop and complain, complain walking on, follow
  {
    const hit = /** @type {any} */ (await stageShoulder(1.4))
    const again = /** @type {number} */ (await stageShoulder(1.4, hit.time))
    await until((w, t) => w.__mannequin.street.stats.time >= t, again + hit.time + 1.0, 60000)
    // walker 1 stops and complains (its pose and turn staged on the flow's fields: the choice is unit tested), walker 0 glances back walking on
    await run(() => {
      const s = /** @type {Page} */ (/** @type {unknown} */ (window)).__mannequin.street
      const [a, b] = s.flow.agents
      Object.assign(b, { state: 'staring', hold: 2.4, held: 0, vx: 0, vz: 0, lookAt: 0, look: 3, pending: null, after: { kind: 'stop', gesture: 'complain', seconds: 2.4, side: 1, t: 0 } })
      Object.assign(a, { lookAt: 1, look: 2, after: { kind: 'complain-walk', gesture: 'glance', seconds: 1.6, side: -1, t: 0 } })
    })
    await resume()
    const t0 = await flowTime()
    for (const [k, at] of /** @type {const} */ ([[0.6, 'a'], [1.2, 'b'], [1.8, 'c']]).entries()) {
      await until((w, t) => w.__mannequin.street.stats.time >= t, t0 + at[0], 60000)
      const a = await walker(0)
      const b = await walker(1)
      await debugCamera(aheadOf(b, 2.2, 1.8), [b.x, 1.25, b.z], 50)
      await shot(`02-para-e-reclama-${k + 1}.png`, `walker 1 stopped and complaining (turned to the other, arm out palm up, head shaking), ${at[0]} s`, { b: { state: b.state, head: +b.head.toFixed(1) } })
      await debugCamera(aheadOf(a, 3.0, 1.4), [a.x, 1.25, a.z], 50)
      await shot(`03-reclama-andando-${k + 1}.png`, `walker 0 looking back over the shoulder with a short arm gesture while walking on, ${at[0]} s`, { a: { state: a.state, head: +a.head.toFixed(1) } })
      await clearDebug()
      await resume()
    }
  }
  {
    // follow: a bump whose bumped body just goes on (no look, no gesture): the sequence of the walker after the contact
    const hit = /** @type {any} */ (await stageShoulder(1.4))
    const again = /** @type {number} */ (await stageShoulder(1.4, hit.time))
    for (const [k, at] of /** @type {const} */ ([0.1, 0.6, 1.2]).entries()) {
      await until((w, t) => w.__mannequin.street.stats.time >= t, again + hit.time + at, 60000)
      await run(() => { for (const one of /** @type {Page} */ (/** @type {unknown} */ (window)).__mannequin.street.flow.agents) Object.assign(one, { after: null, pending: null, look: 0, lookAt: null }) })
      const a = await walker(0)
      const b = await walker(1)
      await closeCamera(a, b)
      await shot(`04-segue-${k + 1}.png`, `a bump the bumped body just walks on from (corrects the route, does not look), ${at} s`, { a: { state: a.state }, b: { state: b.state } })
      await clearDebug()
      await resume()
    }
  }
  }
  // ---- 3. the player and a walker (owner, 2026-12-20: "em terceira o boneco não mexe o ombro [...] correndo pior ainda, que aí pode cair [...] tromba de costas ele abre o braço"): each case in the
  // first and the third person (the third from a debug camera beside the two, so the player's body is seen; the room's own camera is read instead, `view`: it must not turn with the bump), frames
  // 0, 0.05, 0.1 and 0.15 s after the contact and later ones; each case asserts what the player did and fails when the two never met.
  //   - lado/andando: the player walks into a walker's shoulder (a jolt, or shrugged off);
  //   - lado/correndo: the player runs (3.6 m/s) head on into a walker: it goes down to the floor (the shove's fall);
  //   - costas/andando: a walker at 1.6 m/s comes into the back of the player standing: a stumble forward in steps;
  //   - costas/correndo: a runner at 3.5 m/s into the back of the player standing: it goes down;
  //   - atras/correndo (owner, 2026-12-21: "quando corro e esbarro de costas não tem interação"): the player runs along the street into the back of a walker walking away, who does not see it:
  //     the walker stumbles or goes down and the runner feels the shock too (a jolt at least);
  //   - frente/correndo: the player runs head on into a walker walking toward it: both react harder than walking (the runner is braced on one leg, it stumbles).
  /** @typedef {{ how: 'lado' | 'costas' | 'atras' | 'frente', gait: 'andando' | 'correndo', expect: readonly string[], frames: readonly number[], walker?: readonly string[] }} PlayerCase `expect` is what the player did, `walker` what the walker did. */
  /** @type {readonly PlayerCase[]} */
  const PLAYER_CASES = [
    { how: 'lado', gait: 'andando', expect: ['twist', 'none'], frames: [0, 0.05, 0.1, 0.15, 0.35, 0.7] },
    { how: 'lado', gait: 'correndo', expect: ['fall'], frames: [0, 0.05, 0.1, 0.15, 0.5, 1.0, 1.6, 3.0, 4.5, 6.0] },
    { how: 'costas', gait: 'andando', expect: ['stagger'], frames: [0, 0.05, 0.1, 0.15, 0.4, 0.8] },
    { how: 'costas', gait: 'correndo', expect: ['fall'], frames: [0, 0.05, 0.1, 0.15, 0.5, 1.0, 1.6] },
    { how: 'atras', gait: 'correndo', expect: ['twist', 'stagger', 'fall'], walker: ['stagger', 'fall'], frames: [0, 0.05, 0.1, 0.15, 0.5, 1.0, 1.6] },
    { how: 'frente', gait: 'correndo', expect: ['stagger', 'fall'], walker: ['stagger', 'fall'], frames: [0, 0.05, 0.1, 0.15, 0.5, 1.0, 1.6] },
  ]
  /** @type {string[]} */
  const failures = []
  /** The player's frames after each contact (`playerDown` and the view): what the room played, in the index. @type {Record<string, unknown>} */
  const falls = {}
  /** @type {Record<string, unknown>[]} */
  const eyeGaps = []
  for (const [index, { how, gait, expect, frames: times, walker: walkerExpect }] of process.env.OMBRO_ONLY === 'reacoes' || process.env.OMBRO_ONLY === 'fila' || process.env.OMBRO_ONLY === 'cadeia' || process.env.OMBRO_ONLY === 'densa' ? [] : PLAYER_CASES.entries()) {
    // OMBRO_ONLY=costas: only the bumps from behind
    if (process.env.OMBRO_ONLY === 'costas' && how !== 'costas') continue
    // OMBRO_CASE=<how>-<gait> (lado-correndo...): only that case
    if (process.env.OMBRO_CASE && process.env.OMBRO_CASE !== `${how}-${gait}`) continue
    for (const [m, mode] of /** @type {const} */ (['first', 'third']).entries()) {
      // a player still on the floor (or lying after it) takes no push: the case before must be over, up on its feet (a shove's fall ends lying: it gets up on C)
      await resume()
      await until((w) => /** @type {any} */ (w.__mannequin.play).playerDown === null, null, 20000).catch(() => undefined)
      await resume()
      if (['lying', 'prone', 'crawling'].includes(await run(() => /** @type {any} */ (/** @type {Page} */ (/** @type {unknown} */ (window))).__mannequin.play.prone?.state))) await tab.keyboard.press('KeyC')
      const up = await until((w) => /** @type {any} */ (w.__mannequin.play).playerDown === null && [undefined, 'up'].includes(/** @type {any} */ (w.__mannequin.play).prone?.state), null, 20000).then(() => true, () => false)
      if (!up) console.log(`esbarrao-ombro: ${how}/${gait}/${mode}: the player was still down after 20 s`)
      await resume()
      await street(2, CENTRE, 3, 11)
      // the street runs east-west, 7 m wide: the walkers keep inside it. Walking from the side it walks into walker 0 coming south, 0.3 m across, the camera on it. Running
      // from the side it runs north and walker 0 crosses its way from its right, timed to reach its lane with it (a body it does not see: a runner braced for one it sees only
      // twists). From behind walker 0 walks or runs straight into the back of the standing player. The walker is driven (`__drive`): the flow's look-ahead and separation steer
      // a walker round a body standing still, and a scripted walk keeps the encounter from never happening
      const cross = how === 'lado' && gait === 'correndo'
      await run(async ([cx, cz, side, running, crossing, along]) => {
        const w = /** @type {Page} */ (/** @type {unknown} */ (window))
        const agents = w.__mannequin.street.flow.agents
        // the player: 6.5 m south of the centre looking north from the side (`street`); from behind 1 m south of it looking south, inside the street (the walkers keep to it)
        // along the street (atras, frente): the player 9 m west of the centre looking east, the walker ahead of it on its line (4.5 m: walking away; 6 m: coming at it)
        const p = along ? [cx - 9, 1.6, cz] : side ? [cx, 1.6, cz - 6.5] : [cx, 1.6, cz - 1]
        const place = (/** @type {number} */ i, /** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ gx, /** @type {number} */ gz, /** @type {number} */ speed) => {
          const one = agents[i]
          const yaw = Math.atan2(gx - x, gz - z)
          Object.assign(one, { goal: [gx, gz], yaw, cruise: speed, vx: Math.sin(yaw) * speed, vz: Math.cos(yaw) * speed, state: 'walking', hold: 0, held: 0, reaction: null, look: 0, lookAt: null, distracted: 1000, nextRoll: 1000, shift: [0, 0], pending: null, after: null })
        }
        const meet = p[2] + 5
        const spots = along ? [[p[0] + (along === 'atras' ? 4.5 : 6), cz + 0.04], [cx - 6, cz + 3]] : crossing ? [[p[0] + 2.4, meet], [cx - 6, cz + 4]] : side ? [[cx + 0.3, cz + 1.5], [cx - 6, cz + 4]] : [[p[0] + 0.04, p[2] + (running ? 2.2 : 1.2)], [cx - 6, cz + 4]]
        if (w.__testRoom.paused) w.__testRoom.resume()
        w.__testRoom.look([p[0], 1.6, p[2]], along ? [p[0] + 6, 1.6, p[2]] : [p[0], 1.6, p[2] + (side ? 6 : -6)])
        for (let f = 0; f < 900; f++) {
          let arrived = true
          for (const [i, [x, z]] of spots.entries()) {
            const one = agents[i]
            if (Math.hypot(x - one.x, z - one.z) > 0.04) {
              arrived = false
              w.__mannequin.street.flow.moveBy(i, x - one.x, z - one.z)
            }
          }
          if (arrived) break
          await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)))
        }
        w.__testRoom.pause()
        const [x0, z0] = spots[0]
        if (along) place(0, x0, z0, x0 + (along === 'atras' ? 30 : -30), z0, 1.3)
        else if (crossing) place(0, x0, z0, x0 - 30, z0, 1.4)
        else if (side) place(0, x0, z0, x0, cz - 30, 1.4)
        else place(0, x0, z0, x0, z0 - 30, running ? 3.5 : 1.3)
        place(1, cx - 6, cz + 4, cx + 9, cz + 4, 1.3)
        // the drive, each frame until the contact: from behind straight at the player's back at its speed; crossing, it is held where 2 m/s brings it
        // 0.38 m right of the player's axis when the player reaches its line: it meets the front of the shoulder, where the runner does not see it
        w.__drive = (side && !crossing) || along ? null : { crossing, meet, speed: running ? 3.5 : 1.3, last: [], going: false, v: 0, pace: 2 }
        if (!w.__driveLoop) {
          w.__driveLoop = true
          const drive = () => {
            const d = w.__drive
            if (d && !w.__testRoom.paused) {
              const one = w.__mannequin.street.flow.agents[0]
              const me = w.__testRoom.playerPosition
              let vx = 0
              let vz = 0
              if (d.crossing) {
                const t = w.__mannequin.street.stats.time
                // its speed over the last 0.3 s of the flow's time
                d.last.push([t, me[2]])
                while (d.last.length > 2 && t - d.last[1][0] >= 0.3) d.last.shift()
                if (t > d.last[0][0]) d.v = (me[2] - d.last[0][1]) / (t - d.last[0][0])
                const left = d.meet - me[2]
                // held at the spot it would start from to be there with the player at 2 m/s, until the player is 1.2 m from its line; then it hurries across, its pace
                // kept on time each frame (1.4 to 2.6 m/s) until the player reaches the line
                d.going ||= left < 1.2
                const gap = one.x - (me[0] + 0.38)
                if (!d.going) w.__mannequin.street.flow.moveBy(0, (2 * left) / Math.max(3, d.v) - gap, d.meet - one.z)
                if (d.going && left > 0.1) d.pace = Math.min(2.6, Math.max(1.4, (gap * Math.max(3, d.v)) / left))
                vx = d.going ? -d.pace : 0
              } else {
                const ex = me[0] - one.x
                const ez = me[2] - one.z
                const el = Math.hypot(ex, ez) || 1
                vx = (ex / el) * d.speed
                vz = (ez / el) * d.speed
              }
              Object.assign(one, d.crossing ? { vx, vz: 0, yaw: -Math.PI / 2, goal: [one.x - 30, one.z], cruise: -vx } : { vx, vz, yaw: Math.atan2(vx, vz), goal: [one.x + vx * 30, one.z + vz * 30], cruise: d.speed })
            }
            requestAnimationFrame(drive)
          }
          requestAnimationFrame(drive)
        }
      }, [...CENTRE, how === 'lado', gait === 'correndo', cross, how === 'atras' || how === 'frente' ? how : ''])
      await camera(mode)
      await run((/** @type {boolean} */ chase) => {
        const w = /** @type {Page} */ (/** @type {unknown} */ (window))
        w.__chase = chase ? 0 : null
        if (!w.__chaseLoop) {
          w.__chaseLoop = true
          const go = () => {
            if (w.__chase !== null && !w.__testRoom.paused) {
              const p = w.__testRoom.playerPosition
              const one = w.__mannequin.street.walker(w.__chase)
              w.__testRoom.look([p[0], 1.6, p[2]], [one.x, 1.3, one.z])
            }
            requestAnimationFrame(go)
          }
          requestAnimationFrame(go)
        }
      }, how === 'lado' && !cross)
      const before = (await stats()).flow.playerBumps
      await resume()
      if (how === 'lado' || how === 'atras' || how === 'frente') {
        if (gait === 'correndo') await tab.keyboard.down('ShiftLeft')
        await tab.keyboard.down('KeyW')
      }
      // held at the frame of the contact (`until` pauses the room in it)
      const met = await until((w, n) => w.__mannequin.street.stats.flow.playerBumps > n, before, 30000).then(() => true, () => false)
      await run(() => {
        const w = /** @type {Page} */ (/** @type {unknown} */ (window))
        w.__chase = null
        w.__drive = null
      })
      if (!met) {
        await tab.keyboard.up('KeyW')
        await tab.keyboard.up('ShiftLeft')
        throw new Error(`esbarrao-ombro: the player and the walker never met (${how}, ${gait}, ${mode} person)`)
      }
      const hit = (await stats()).bumps.filter((/** @type {any} */ b) => b.b === 'player').pop()
      const t0 = hit ? hit.time : await flowTime()
      const name = `${String(5 + index * 2 + m).padStart(2, '0')}-jogador-${how}-${gait}-${mode === 'first' ? '1a' : '3a'}`
      /** @type {{ jolt: boolean, stumble: boolean, down: boolean }} */
      const seen = { jolt: false, stumble: false, down: false }
      // the keys are let go at the contact (the room is held on its frame): the player does not keep running into the one it met, and a fall is the contact's, not the key's
      const driving = how === 'lado' || how === 'atras' || how === 'frente'
      if (driving) {
        await tab.keyboard.up('KeyW')
        if (gait === 'correndo') await tab.keyboard.up('ShiftLeft')
      }
      // where the two were and how fast the walker went at the contact (a contact the player did not make by running into it shows here)
      const meeting = await run((/** @type {number} */ id) => {
        const w = /** @type {Page} */ (/** @type {unknown} */ (window))
        const one = /** @type {any} */ (w.__mannequin.street.flow.agents[id])
        return { player: [...w.__testRoom.playerPosition], walker: [one.x, one.z], walkerV: [one.vx, one.vz], state: one.state }
      }, hit ? hit.a : 0)
      console.log(`esbarrao-ombro: ${how}/${gait}/${mode}: at the contact ${JSON.stringify(meeting)}, flow time ${hit?.time}`)
      /** The player's fall as the room says it, frame by frame: seconds after the contact, `playerDown` (its phase: down, lying, rise...) and the first-person view's quaternion. @type {{ at: number, down: unknown, view: number[] }[]} */
      const fall = []
      for (const [k, at] of times.entries()) {
        if (at > 0) await until((w, t) => w.__mannequin.street.stats.time >= t, t0 + at, 30000).catch(() => undefined)
        const one = await walker(hit ? hit.a : 0)
        const me = /** @type {{ position: number[], eye: number[], view: number[], jolt: unknown, stumble: unknown, down: unknown }} */ (await run(() => {
          const w = /** @type {Page & { __mannequin: { play: { playerJolt: unknown, playerStumble: unknown, playerDown: unknown } } }} */ (/** @type {unknown} */ (window))
          const camera = /** @type {any} */ (w.__testRoom).camera
          return { position: [...w.__testRoom.playerPosition], eye: camera ? [camera.position.x, camera.position.y, camera.position.z] : [], view: camera ? [camera.quaternion.x, camera.quaternion.y, camera.quaternion.z, camera.quaternion.w] : [], jolt: w.__mannequin.play.playerJolt, stumble: w.__mannequin.play.playerStumble, down: w.__mannequin.play.playerDown }
        }))
        seen.jolt ||= me.jolt !== null
        seen.stumble ||= me.stumble !== null
        seen.down ||= me.down !== null
        // the first-person eye against the walker's body: its distance to the walker's axis less the walker's shoulders (the street's radius, 0.22 m); under 0 the eye is inside the body
        const eyeGap = me.eye.length ? Math.hypot(me.eye[0] - one.x, me.eye[2] - one.z) - 0.22 : NaN
        if (mode === 'first') eyeGaps.push({ print: `${name}-${k + 1}`, eyeGap: +eyeGap.toFixed(3) })
        fall.push({ at, down: me.down, view: me.view.map((v) => +v.toFixed(4)) })
        // third person: the camera follows the player's capsule (beside it: from the south when it runs along the street, from the east when it runs across), whether it stands, lies or rises
        if (mode === 'third' && driving) await debugCamera(how === 'lado' ? [me.position[0] + 3.4, 1.7, me.position[2]] : [me.position[0], 1.7, me.position[2] - 3.4], [me.position[0], 0.9, me.position[2]], 55)
        else if (mode === 'third') await debugCamera([(me.position[0] + one.x) / 2 + 2.6, 1.6, (me.position[2] + one.z) / 2 + (how === 'costas' ? 1.2 : -1.6)], [(me.position[0] + one.x) / 2, 1.0, (me.position[2] + one.z) / 2], 55)
        else await frames()
        await shot(`${name}-${k + 1}.png`, `${how === 'lado' ? 'the player into a walker\'s shoulder' : how === 'atras' ? 'the player running into a walker\'s back' : how === 'frente' ? 'the player running head on into a walker' : 'a walker into the player\'s back'}, ${gait}, ${at} s after the contact, ${mode} person`, { kinds: hit?.kinds, energies: hit?.energies, closing: hit?.closing, walker: one.state, jolt: me.jolt, stumble: me.stumble, down: me.down, view: me.view.map((v) => +v.toFixed(4)), eyeGap: +eyeGap.toFixed(3) })
        await clearDebug()
        await resume()
      }
      falls[`${how}-${gait}-${mode}`] = { kinds: hit?.kinds, energies: hit?.energies, closing: hit?.closing, frames: fall }
      // what the player did, asserted: the flow's kind for it, and its body playing it (the jolt, the steps, down on the floor)
      const kind = hit?.kinds[1]
      const shown = kind === 'twist' ? seen.jolt : kind === 'stagger' ? seen.stumble : kind === 'fall' ? seen.down : true
      const walked = hit?.kinds[0]
      if (walkerExpect && (!walked || !walkerExpect.includes(walked))) failures.push(`${how}/${gait}/${mode}: the walker ${walked ?? 'never bumped'} (wanted ${walkerExpect.join(' or ')})`)
      if (!kind || !expect.includes(kind) || !shown) failures.push(`${how}/${gait}/${mode}: the player ${kind ?? 'never bumped'} (wanted ${expect.join(' or ')}), its body ${JSON.stringify(seen)}`)
      console.log(`esbarrao-ombro: ${how}/${gait}/${mode}: kinds ${JSON.stringify(hit?.kinds)}, energies ${JSON.stringify(hit?.energies?.map((/** @type {number} */ e) => +e.toFixed(2)))}, closing ${hit?.closing?.toFixed(2)} m/s, the body ${JSON.stringify(seen)}`)
    }
  }
  // ---- 4. the flow round a player at the kerb (owner, 2026-12-21: "tem um momento que meu personagem trava outros": a line of five walkers pressed behind and beside the player, none passing): 60
  // walkers on the street, the player standing at the south kerb and then walking along it, facing west; the walkers within 3 m of it are sampled every 0.25 s of flow time, a walker that
  // goes under 0.1 m/s by where it was (not by what it wants) for more than 2 s counts as held; the walkers that bump and stop to complain (the aftermath: `staring`) are not held by the player.
  if (!process.env.OMBRO_ONLY || process.env.OMBRO_ONLY === 'fila') {
    for (const mode of /** @type {const} */ (['parado', 'andando'])) {
      await resume()
      await street(60, CENTRE, 3, 5)
      const kerbZ = CENTRE[1] - 3.1
      await run(([cx, z, walking]) => {
        const w = /** @type {Page} */ (/** @type {unknown} */ (window))
        if (w.__testRoom.paused) w.__testRoom.resume()
        w.__testRoom.look([walking ? cx + 8 : cx, 1.6, z], [walking ? cx - 6 : cx, 1.6, z])
      }, [CENTRE[0], kerbZ, mode === 'andando'])
      if (mode === 'andando') await tab.keyboard.down('KeyW')
      const watched = await run(async ([seconds]) => {
        const w = /** @type {Page} */ (/** @type {unknown} */ (window))
        const s = w.__mannequin.street
        const agents = s.flow.agents
        const last = agents.map((/** @type {any} */ a) => [a.x, a.z])
        const still = agents.map(() => 0)
        let longest = 0
        const held = new Set()
        const windows = [0, 0, 0, 0].map(() => ({ speed: 0, samples: 0 }))
        const t0 = s.stats.time
        let next = t0
        while (s.stats.time - t0 < seconds) {
          await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)))
          if (s.stats.time < next) continue
          next += 0.25
          const me = w.__testRoom.playerPosition
          for (const [i, a] of agents.entries()) {
            const moved = Math.hypot(a.x - last[i][0], a.z - last[i][1]) / 0.25
            last[i] = [a.x, a.z]
            if (Math.hypot(a.x - me[0], a.z - me[2]) >= 3 || a.state !== 'walking' || Math.hypot(a.goal[0] - a.x, a.goal[1] - a.z) < 1.5) {
              still[i] = 0
              continue
            }
            const window = windows[Math.min(3, Math.floor(((s.stats.time - t0) / seconds) * 4))]
            window.speed += moved
            window.samples++
            if (moved < 0.1) {
              still[i] += 0.25
              longest = Math.max(longest, still[i])
              if (still[i] > 2) held.add(a.id)
            } else still[i] = 0
          }
        }
        return { longest, held: held.size, windows: windows.map((win) => ({ samples: win.samples, speed: win.samples ? +(win.speed / win.samples).toFixed(2) : null })) }
      }, [30])
      console.log(`esbarrao-ombro: fila/${mode}: ${JSON.stringify(watched)}`)
      if (mode === 'andando') await tab.keyboard.up('KeyW')
      await pause()
      const me = await run(() => [.../** @type {Page} */ (/** @type {unknown} */ (window)).__testRoom.playerPosition])
      await debugCamera([me[0] + 4.5, 5.5, me[2] - 5], [me[0], 1, me[2] + 0.5], 50)
      await shot(`20-fila-${mode}.png`, `60 walkers round the player at the south kerb, ${mode}, after 30 s of flow`, watched)
      await clearDebug()
      report[`fila-${mode}`] = watched
      if (watched.held > 0 || watched.longest > 2.5) failures.push(`fila/${mode}: ${watched.held} walkers held by the player (longest ${watched.longest} s)`)
      await run(() => /** @type {Page} */ (/** @type {unknown} */ (window)).__mannequin.street.stop())
    }
  }
  // ---- 5. the chain (owner, 2026-12-21: "efeito em cadeia de esbarrão e queda"): 15 people in 3 across and 5 deep (the even ones walking away at 1.1 m/s, the others standing, none looking back), the
  // player runs into the first row from behind at the room's run (3.65 m/s) and lets go of the keys at the contact. Seen from above and from the third person beside: the impact, the first one
  // thrown onto the next, and the chain dying out. Asserted: at least one second-hand bump, and part of the cluster never moved from its feet (it dies out).
  if (process.env.OMBRO_ONLY === 'cadeia') {
    const spacing = Number(process.env.OMBRO_SPACING ?? 0.8)
    const seed = Number(process.env.OMBRO_SEED ?? 1)
    await resume()
    await until((w) => /** @type {any} */ (w.__mannequin.play).playerDown === null, null, 20000).catch(() => undefined)
    await resume()
    await street(15, CENTRE, 3, seed)
    await run(async ([cx, cz, gap]) => {
      const w = /** @type {Page} */ (/** @type {unknown} */ (window))
      const agents = w.__mannequin.street.flow.agents
      // the player 9 m west of the centre looking east; the cluster 4 m ahead of it, row by row (3 across, the odd rows half a step over), a few centimetres off the grid
      const jitter = (/** @type {number} */ id) => (((id * 2654435761) >>> 0) % 1000) / 1000 * 0.12 - 0.06
      const spots = agents.map((_, id) => [cx - 5 + Math.floor(id / 3) * gap, cz + ((id % 3) - 1) * gap + (Math.floor(id / 3) % 2 === 1 ? gap / 2 : 0) + jitter(id + 97 * 1)])
      if (w.__testRoom.paused) w.__testRoom.resume()
      w.__testRoom.look([cx - 9, 1.6, cz], [cx - 3, 1.6, cz])
      for (let f = 0; f < 1200; f++) {
        let arrived = true
        for (const [i, [x, z]] of spots.entries()) {
          const one = agents[i]
          if (Math.hypot(x - one.x, z - one.z) > 0.04) {
            arrived = false
            w.__mannequin.street.flow.moveBy(i, x - one.x, z - one.z)
          }
        }
        if (arrived) break
        await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)))
      }
      w.__testRoom.pause()
      for (const [id, one] of agents.entries()) {
        const walking = id % 2 === 0
        Object.assign(one, { goal: walking ? [one.x + 30, one.z] : [one.x, one.z], yaw: Math.PI / 2, cruise: walking ? 1.1 : 0, vx: walking ? 1.1 : 0, vz: 0, state: 'walking', hold: 0, held: 0, reaction: null, look: 0, lookAt: null, distracted: 1000, nextRoll: 1000, shift: [0, 0], pending: null, after: null })
      }
    }, [...CENTRE, spacing])
    await camera('third')
    const before = (await stats()).flow.playerBumps
    await resume()
    await tab.keyboard.down('ShiftLeft')
    await tab.keyboard.down('KeyW')
    const met = await until((w, n) => w.__mannequin.street.stats.flow.playerBumps > n, before, 30000).then(() => true, () => false)
    await tab.keyboard.up('KeyW')
    await tab.keyboard.up('ShiftLeft')
    if (!met) throw new Error('esbarrao-ombro: the player never reached the cluster')
    const first = (await stats()).bumps.filter((/** @type {any} */ b) => b.b === 'player').pop()
    const t0 = first ? first.time : await flowTime()
    /** @type {{ at: number, states: string[], chain: number, chains: number[] }[]} */
    const timeline = []
    for (const at of [0.25, 0.6, 1.0, 1.6, 3.5]) {
      await until((w, t) => w.__mannequin.street.stats.time >= t, t0 + at, 30000).catch(() => undefined)
      const now = await run(() => {
        const w = /** @type {Page} */ (/** @type {unknown} */ (window))
        const s = w.__mannequin.street
        return { me: [...w.__testRoom.playerPosition], bodies: s.flow.agents.map((/** @type {any} */ a) => ({ x: a.x, z: a.z, state: a.state })), chains: s.stats.bumps.filter((/** @type {any} */ b) => b.chain > 0).map((/** @type {any} */ b) => b.chain) }
      })
      const mx = now.bodies.reduce((/** @type {number} */ sum, /** @type {any} */ b) => sum + b.x, 0) / now.bodies.length
      timeline.push({ at, states: now.bodies.map((/** @type {any} */ b) => b.state), chain: now.chains.length, chains: now.chains })
      // from above, the whole cluster and the player; and the third person beside it, from the south
      await debugCamera([mx - 0.5, 8, CENTRE[1] - 0.8], [mx - 0.5, 0, CENTRE[1]], 50)
      // the room may draw one frame with the camera of before: set it again and let two more frames pass
      await debugCamera([mx - 0.5, 8, CENTRE[1] - 0.8], [mx - 0.5, 0, CENTRE[1]], 50)
      await tab.waitForTimeout(400)
      await shot(`30-cadeia-${spacing}-cima-${String(timeline.length)}.png`, `the chain from above, ${at} s after the contact (spacing ${spacing} m, seed ${seed})`, { states: now.bodies.map((/** @type {any} */ b) => b.state[0]).join(''), chainBumps: now.chains.length })
      await debugCamera([mx - 0.4, 2.1, CENTRE[1] - 5.4], [mx - 0.4, 0.9, CENTRE[1]], 58)
      await shot(`31-cadeia-${spacing}-terceira-${String(timeline.length)}.png`, `the chain in the third person, ${at} s after the contact (spacing ${spacing} m, seed ${seed})`, { states: now.bodies.map((/** @type {any} */ b) => b.state[0]).join(''), chainBumps: now.chains.length })
      await clearDebug()
      await resume()
    }
    const last = timeline[timeline.length - 1]
    const worst = Math.max(...timeline.map((frame) => frame.states.filter((state) => state !== 'walking' && state !== 'staring').length))
    report.cadeia = { spacing, seed, first: first ? { kinds: first.kinds, closing: first.closing } : null, timeline, worstDown: worst, chainBumps: last?.chain ?? 0 }
    console.log(`esbarrao-ombro: cadeia: spacing ${spacing} seed ${seed}, first ${JSON.stringify(first?.kinds)}, chain bumps ${last?.chain}, most bodies down or stumbling at once ${worst} of 15`)
    if (!last || last.chain < 1) failures.push(`cadeia: no second-hand bump (spacing ${spacing}, seed ${seed})`)
    if (worst >= 15) failures.push('cadeia: the whole cluster went down')
    await run(() => /** @type {Page} */ (/** @type {unknown} */ (window)).__mannequin.street.stop())
  }
  // ---- 6. the pressed crowd (owner, 2026-12-21: "Físico, mas multidão mais densa"): the room's `dense` street (36 standing, shoulders touching, 4.6 people/m2, laid by the bench's choice as a player does it),
  // the player runs into the nearest row from the south at the room's run and lets go of the keys at the contact. From above and from the third person beside it. Asserted: the chain goes past one level.
  if (process.env.OMBRO_ONLY === 'densa') {
    const seed = Number(process.env.OMBRO_SEED ?? 1)
    await resume()
    await until((w) => /** @type {any} */ (w.__mannequin.play).playerDown === null, null, 20000).catch(() => undefined)
    await resume()
    await run(([c, s]) => {
      const w = /** @type {Page} */ (/** @type {unknown} */ (window))
      w.__testRoom.bench('mannequin_area')?.set('street', 'dense')
      w.__mannequin.street.start(36, { seed: s, centre: c, pressed: true })
      w.__testRoom.look([c[0], 1.6, c[1] - 6.5], [c[0], 1.2, c[1]])
    }, [CENTRE, seed])
    await run(() => /** @type {Page} */ (/** @type {unknown} */ (window)).__mannequin.street.ready())
    await camera('third')
    const before = (await stats()).flow.playerBumps
    await resume()
    await tab.keyboard.down('ShiftLeft')
    await tab.keyboard.down('KeyW')
    const met = await until((w, n) => w.__mannequin.street.stats.flow.playerBumps > n, before, 30000).then(() => true, () => false)
    await tab.keyboard.up('KeyW')
    await tab.keyboard.up('ShiftLeft')
    if (!met) throw new Error('esbarrao-ombro: the player never reached the pressed crowd')
    const first = (await stats()).bumps.filter((/** @type {any} */ b) => b.b === 'player').pop()
    const t0 = first ? first.time : await flowTime()
    /** @type {{ at: number, states: string[], chain: number, depth: number }[]} */
    const timeline = []
    for (const at of [0.25, 0.6, 1.0, 1.6, 3.5]) {
      await until((w, t) => w.__mannequin.street.stats.time >= t, t0 + at, 30000).catch(() => undefined)
      const now = await run(() => {
        const w = /** @type {Page} */ (/** @type {unknown} */ (window))
        const s = w.__mannequin.street
        return { bodies: s.flow.agents.map((/** @type {any} */ a) => ({ x: a.x, z: a.z, state: a.state })), chains: s.stats.bumps.filter((/** @type {any} */ b) => b.chain > 0).map((/** @type {any} */ b) => b.chain), depth: s.stats.flow.chainDepth }
      })
      const mz = now.bodies.reduce((/** @type {number} */ sum, /** @type {any} */ b) => sum + b.z, 0) / now.bodies.length
      timeline.push({ at, states: now.bodies.map((/** @type {any} */ b) => b.state), chain: now.chains.length, depth: now.depth })
      const marks = { states: now.bodies.map((/** @type {any} */ b) => b.state[0]).join(''), chainBumps: now.chains.length, depth: now.depth }
      await debugCamera([CENTRE[0], 9, mz - 0.5], [CENTRE[0], 0, mz], 50)
      await debugCamera([CENTRE[0], 9, mz - 0.5], [CENTRE[0], 0, mz], 50)
      await tab.waitForTimeout(400)
      await shot(`40-densa-cima-${String(timeline.length)}.png`, `the pressed crowd from above, ${at} s after the contact (seed ${seed})`, marks)
      await debugCamera([CENTRE[0] - 3.6, 3.2, mz - 4.2], [CENTRE[0], 0.7, mz], 55)
      await debugCamera([CENTRE[0] - 3.6, 3.2, mz - 4.2], [CENTRE[0], 0.7, mz], 55)
      await tab.waitForTimeout(400)
      await shot(`41-densa-terceira-${String(timeline.length)}.png`, `the pressed crowd in the third person, ${at} s after the contact (seed ${seed})`, marks)
      await clearDebug()
      await resume()
    }
    const last = timeline[timeline.length - 1]
    const worst = Math.max(...timeline.map((frame) => frame.states.filter((state) => state !== 'walking' && state !== 'staring').length))
    report.densa = { seed, first: first ? { kinds: first.kinds, closing: first.closing } : null, timeline, worstDown: worst, chainBumps: last?.chain ?? 0, depth: last?.depth ?? 0 }
    console.log(`esbarrao-ombro: densa: seed ${seed}, first ${JSON.stringify(first?.kinds)}, chain bumps ${last?.chain}, deepest chain ${last?.depth}, most bodies down or stumbling at once ${worst} of 36`)
    if (!last || last.depth < 2) failures.push(`densa: the chain did not pass one level (seed ${seed})`)
    await run(() => /** @type {Page} */ (/** @type {unknown} */ (window)).__mannequin.street.stop())
  }
  report.eyeGaps = eyeGaps
  report.falls = falls
  report.failures = failures
  await camera('third')
  await run(() => /** @type {Page} */ (/** @type {unknown} */ (window)).__mannequin.street.stop())
  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`esbarrao-ombro: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, 'index.json'), `${JSON.stringify({ prints, ...report }, null, 2)}\n`)
  console.log(`esbarrao-ombro: ${prints.length} prints in ${out}`)
  if (Array.isArray(report.failures) && report.failures.length) throw new Error(`esbarrao-ombro: the player's bumps failed: ${report.failures.join('; ')}`)
} finally {
  await opened.browser.close()
}
