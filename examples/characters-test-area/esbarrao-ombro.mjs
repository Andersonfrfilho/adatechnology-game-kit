// The shoulder bump and what comes after (owner, 2026-12-20: "ombros e torcendo, empurrando"): two walkers brushing shoulders light and medium in a sequence of frames (close third person), the player
// bumping a walker, walking and running, and a walker into the player's back (first and third person), and the three reactions after (stop and complain, complain walking on, follow). The reactions' poses are staged on the flow's own fields (the decision is unit tested).
// OMBRO_ONLY=player runs only the player's prints (OMBRO_ONLY=costas only its bump from behind), OMBRO_ONLY=reacoes only the three reactions and the player's. Prints go to .omc/esbarrao-ombro/shots (or OMBRO_OUT/shots). Run: node build.mjs && node esbarrao-ombro.mjs.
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
/** @typedef {{ x: number, z: number, cruise: number, [field: string]: unknown }} Flowing A body of the flow (the staging writes its fields). */
/** @typedef {{ time: number, built: number, clipsDone: number, clipsAsked: number, bumps: { b: number | 'player', kinds: string[], time: number }[], flow: { playerBumps: number } }} StreetStats */
/** @typedef {{ pause(): void, resume(): void, paused: boolean, setCameraMode(mode: string): void, setDebugCamera(camera: { position: number[], target: number[], fov: number } | null): void, look(from: number[], to: number[]): void, playerPosition: number[], environment: { set(values: Record<string, number>): void }, bench(id: string): { set(key: string, value: string): void, act(action: string): void } | null }} Room */
/** @typedef {{ start(count: number, options: { seed: number, centre: number[] }): void, ready(): Promise<void>, stop(): void, stats: StreetStats, walker(id: number): Drawn, flow: { agents: Flowing[], moveBy(id: number, dx: number, dz: number): void } }} Street */
/** @typedef {Window & { __testRoom: Room, __mannequin: { street: Street, play: { status: string, ready(): Promise<void> } }, __chase: number | null, __chaseLoop?: boolean }} Page The test page's own handles. */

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
  if (process.env.OMBRO_ONLY !== 'player' && process.env.OMBRO_ONLY !== 'costas') {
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
  // ---- 3. the player and a walker (owner, 2026-12-20: "em terceira o boneco não mexe o ombro [...] correndo pior ainda [...] tromba de costas ele abre o braço"): the player walks and runs into a
  // walker's shoulder, and a walker walks into the player's back, each in the first and the third person (the third from a debug camera beside the two, so the player's chest is seen; the room's own
  // third-person camera is measured instead: it must not turn with the bump)
  /** @type {readonly { how: 'lado' | 'costas', gait: 'andando' | 'correndo' }[]} */
  const PLAYER_CASES = process.env.OMBRO_ONLY === 'reacoes' ? [] : [{ how: 'lado', gait: 'andando' }, { how: 'lado', gait: 'correndo' }, { how: 'costas', gait: 'andando' }]
  for (const [index, { how, gait }] of PLAYER_CASES.entries()) {
    // OMBRO_ONLY=costas: only the bump from behind
    if (process.env.OMBRO_ONLY === 'costas' && how !== 'costas') continue
    let printNo = 5 + index * 2
    for (const mode of /** @type {const} */ (['first', 'third'])) {
      await street(2, CENTRE, 3, 11)
      // the player stands 6.5 m south of the centre (`street`): from the side it walks north into walker 0 coming south; from behind walker 0 comes south behind a player looking south, and the
      // player steps back into it (a walker alone steps round a body standing still: the separation of the flow)
      await run(async ([cx, cz, back]) => {
        const w = /** @type {Page} */ (/** @type {unknown} */ (window))
        const agents = w.__mannequin.street.flow.agents
        const place = (/** @type {number} */ i, /** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ gx, /** @type {number} */ gz) => {
          const one = agents[i]
          const yaw = Math.atan2(gx - x, gz - z)
          Object.assign(one, { goal: [gx, gz], yaw, vx: Math.sin(yaw) * one.cruise, vz: Math.cos(yaw) * one.cruise, state: 'walking', hold: 0, held: 0, reaction: null, look: 0, lookAt: null, distracted: 1000, nextRoll: 1000, shift: [0, 0], pending: null, after: null })
        }
        const spots = back ? [[cx + 0.12, cz - 3.2], [cx - 6, cz + 4]] : [[cx + 0.3, cz + 1.5], [cx - 6, cz + 4]]
        if (w.__testRoom.paused) w.__testRoom.resume()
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
        if (back) {
          const p = w.__testRoom.playerPosition
          w.__testRoom.look([p[0], 1.6, p[2]], [p[0], 1.6, p[2] - 6])
          place(0, cx + 0.12, cz - 3.2, cx + 0.12, cz - 30)
        } else place(0, cx + 0.3, cz + 1.5, cx + 0.3, cz - 30)
        place(1, cx - 6, cz + 4, cx + 9, cz + 4)
      }, [...CENTRE, how === 'costas'])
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
              w.__testRoom.look([p[0], 1.6, p[2]], [one.x - 0.3, 1.3, one.z])
            }
            requestAnimationFrame(go)
          }
          requestAnimationFrame(go)
        }
      }, how === 'lado')
      const before = (await stats()).flow.playerBumps
      // the room's camera as the bump starts: the most it turns after it (degrees) is the number of the third person
      await run(() => {
        const w = /** @type {Page & { __view?: number[], __viewTurn?: number }} */ (/** @type {unknown} */ (window))
        w.__view = undefined
        w.__viewTurn = 0
      })
      await resume()
      if (gait === 'correndo') await tab.keyboard.down('ShiftLeft')
      await tab.keyboard.down(how === 'lado' ? 'KeyW' : 'KeyS')
      await tab.waitForFunction((/** @type {number} */ n) => /** @type {Page} */ (/** @type {unknown} */ (window)).__mannequin.street.stats.flow.playerBumps > n, before, { timeout: 30000, polling: 'raf' }).catch(() => console.log(`esbarrao-ombro: no bump with the player (${how}, ${gait}, ${mode})`))
      await tab.keyboard.up(how === 'lado' ? 'KeyW' : 'KeyS')
      if (gait === 'correndo') await tab.keyboard.up('ShiftLeft')
      await run(() => void (/** @type {Page} */ (/** @type {unknown} */ (window)).__chase = null))
      const hit = (await stats()).bumps.filter((/** @type {any} */ b) => b.b === 'player').pop()
      const t0 = hit ? hit.time : await flowTime()
      const name = `${String(printNo).padStart(2, '0')}-jogador-${how}-${gait}-${mode === 'first' ? '1a' : '3a'}`
      printNo++
      for (const [k, at] of /** @type {const} */ ([-0.3, 0.1, 0.35, 0.7, 1.2]).entries()) {
        await until((w, t) => w.__mannequin.street.stats.time >= t, t0 + at, 30000).catch(() => undefined)
        const one = await walker(hit ? hit.a : 0)
        const me = /** @type {{ position: number[], view: number[], jolt: unknown, stumble: unknown, down: unknown }} */ (await run(() => {
          const w = /** @type {Page & { __mannequin: { play: { playerJolt: unknown, playerStumble: unknown, playerDown: unknown } } }} */ (/** @type {unknown} */ (window))
          const camera = /** @type {any} */ (w.__testRoom).camera
          return { position: [...w.__testRoom.playerPosition], view: camera ? [camera.quaternion.x, camera.quaternion.y, camera.quaternion.z, camera.quaternion.w] : [], jolt: w.__mannequin.play.playerJolt, stumble: w.__mannequin.play.playerStumble, down: w.__mannequin.play.playerDown }
        }))
        if (mode === 'third') await debugCamera([(me.position[0] + one.x) / 2 + 2.6, 1.6, (me.position[2] + one.z) / 2 + (how === 'costas' ? 1.2 : -1.6)], [(me.position[0] + one.x) / 2, 1.1, (me.position[2] + one.z) / 2], 55)
        else await frames()
        await shot(`${name}-${k + 1}.png`, `${how === 'lado' ? 'the player into a walker\'s shoulder' : 'the player\'s back into a walker coming behind it'}, ${gait}, ${at} s, ${mode} person`, { kinds: hit?.kinds, walker: one.state, jolt: me.jolt, stumble: me.stumble, down: me.down, view: me.view.map((v) => +v.toFixed(4)) })
        await clearDebug()
        await resume()
      }
    }
  }
  await camera('third')
  await run(() => /** @type {Page} */ (/** @type {unknown} */ (window)).__mannequin.street.stop())
  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`esbarrao-ombro: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, 'index.json'), `${JSON.stringify({ prints, ...report }, null, 2)}\n`)
  console.log(`esbarrao-ombro: ${prints.length} prints in ${out}`)
} finally {
  await opened.browser.close()
}
