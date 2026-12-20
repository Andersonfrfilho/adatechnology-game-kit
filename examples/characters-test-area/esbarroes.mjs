// Bumps on a street of walkers in the play mode of the mannequin area (owner, 2026-12-20: "esbarrões"; "o teste de esbarrões poderia ser feito em um cenário de várias pessoas caminhando"),
// recorded in the browser (CLAUDE.md §5) and measured: the flow from above with 10 and 30 walkers; two walkers brushing shoulders (before, the contact, the recovery: from the side and in a close
// third person); the player running into a walker and knocking it down (first and third person); the one bumped turning its head to look. Then the cost of 10, 30 and 60 walkers on the main
// thread (the street's own step: the flow, each body's pose and drawing; the page's tasks per frame from the DevTools protocol; the clips the worker solved; the JS heap).
// Software GL (SwiftShader): the frame time here is not the GPU's, only the main thread's numbers mean anything.
// Prints go to .omc/esbarroes/shots (or ESBARROES_OUT/shots), the numbers to .omc/esbarroes/perf.json and shots/index.json. Phases: ESBARROES_PHASES=shots,perf (default both).
// Run: node build.mjs && node esbarroes.mjs. File:// with the network blocked.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const root = process.env.ESBARROES_OUT ?? join(here, '../../.omc/esbarroes')
const out = join(root, 'shots')
// `shots` is `top`, `shoulder` and `player` (each one alone too)
const phases = new Set((process.env.ESBARROES_PHASES ?? 'shots,perf').split(',').flatMap((phase) => (phase === 'shots' ? ['top', 'shoulder', 'player'] : [phase])))
if (!existsSync(page)) {
  console.log('esbarroes: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('esbarroes: playwright not found: skipped')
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
  console.log(`esbarroes: ${file} — ${note}${numbers ? ` ${JSON.stringify(numbers)}` : ''}`)
}
const pause = () => run(() => /** @type {any} */ (window).__testRoom.pause())
const resume = () => run(() => /** @type {any} */ (window).__testRoom.resume())
/** @param {'first' | 'third'} mode */
const camera = async (mode) => {
  await run((m) => /** @type {any} */ (window).__testRoom.setCameraMode(m), mode)
  await tab.waitForTimeout(500)
}
const clearDebug = () => run(() => /** @type {any} */ (window).__testRoom.setDebugCamera(null))
/** @param {[number, number, number]} position @param {[number, number, number]} target @param {number} [fov] */
const debugCamera = async (position, target, fov = 55) => {
  await run(([p, t, f]) => /** @type {any} */ (window).__testRoom.setDebugCamera({ position: p, target: t, fov: f }), [position, target, fov])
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
      const w = /** @type {any} */ (window)
      // eslint-disable-next-line no-new-func
      if (!new Function('w', 'a', `return (${source})(w, a)`)(w, a)) return false
      w.__testRoom.pause()
      return true
    },
    [test.toString(), arg],
    { timeout, polling: 'raf' },
  )
/** The street's numbers. */
const stats = () => run(() => /** @type {any} */ (window).__mannequin.street.stats)
/** Walker `id` as drawn. @param {number} id */
const walker = (id) => run((i) => /** @type {any} */ (window).__mannequin.street.walker(i), id)
/** Lays a street of `count` walkers (the play mode with the player's body alone, from the bench) at `centre`, the player `away` metres off its south edge looking at it, and waits for the bodies and the clips. @param {number} count @param {[number, number]} centre @param {number} [away] @param {number} [seed] */
const street = async (count, centre, away = 9, seed = 1) => {
  await run(([n, c, a, s]) => {
    const w = /** @type {any} */ (window)
    w.__testRoom.bench('mannequin_area').set('street', String(n))
    w.__mannequin.street.start(n, { seed: s, centre: c })
    w.__testRoom.look([c[0], 1.6, c[1] - 3.5 - a], [c[0], 1.2, c[1]])
  }, [count, centre, away, seed])
  const began = Date.now()
  await run(() => /** @type {any} */ (window).__mannequin.street.ready())
  const s = await stats()
  console.log(`esbarroes: ${count} walkers laid in ${((Date.now() - began) / 1000).toFixed(1)} s (${s.built} built, clips ${s.clipsDone}/${s.clipsAsked})`)
  return (Date.now() - began) / 1000
}
/** The flow time of the street now. */
const flowTime = () => run(() => /** @type {any} */ (window).__mannequin.street.stats.time)
const CENTRE = /** @type {[number, number]} */ ([0, 14])
/**
 * A street of two walkers staged to brush shoulders: walker 0 east, walker 1 west, 0.3 m apart sideways, both distracted. With `stopAt`, holds the room at that flow time and returns
 * the flow time it staged at; without, runs until their bump and returns it.
 * @param {number} [stopAt]
 */
const stageShoulder = async (stopAt) => {
  await street(2, CENTRE, 14, 1)
  await pause()
  const staged = await run(([cx, cz]) => {
    const w = /** @type {any} */ (window)
    const s = w.__mannequin.street
    const off = 0.3
    const place = (/** @type {number} */ i, /** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ gx) => {
      const one = s.flow.agents[i]
      const yaw = gx > x ? Math.PI / 2 : -Math.PI / 2
      // the bodies walk in the engine: it puts them there (a write of x and z would be read over by where the engine has them)
      s.flow.moveBy(i, x - one.x, z - one.z)
      Object.assign(one, { goal: [gx, z], yaw, vx: Math.sin(yaw) * one.cruise, vz: 0, state: 'walking', hold: 0, held: 0, reaction: null, look: 0, lookAt: null, distracted: 1000, nextRoll: 1000, shift: [0, 0] })
    }
    place(0, cx - 3, cz + off / 2, cx + 9)
    place(1, cx + 3, cz - off / 2, cx - 9)
    return s.stats.time
  }, CENTRE)
  if (stopAt !== undefined) {
    await resume()
    return staged
  }
  await resume()
  await tab.waitForFunction(() => /** @type {any} */ (window).__mannequin.street.stats.bumps.some((/** @type {any} */ b) => b.b !== 'player'), null, { timeout: 30000, polling: 'raf' }).catch(() => undefined)
  const bump = (await stats()).bumps.find((/** @type {any} */ b) => b.b !== 'player')
  return bump ? { ...bump, time: bump.time - staged } : null
}
const report = /** @type {Record<string, unknown>} */ ({})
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
  await camera('third')

  if (phases.has('top')) {
    // ---- 1. the flow from above, 10 and 30 walkers ---------------------------------------------------------------------------------------------------------------------------------
    for (const count of [10, 30]) {
      await street(count, CENTRE)
      await resume()
      await tab.waitForTimeout(4000)
      await pause()
      await debugCamera([CENTRE[0], 17, CENTRE[1] - 7], [CENTRE[0], 0, CENTRE[1]], 60)
      await tab.waitForTimeout(600)
      await shot(`01-vista-cima-${count}.png`, `the street from above, ${count} walkers crossing`, { time: +(await flowTime()).toFixed(1), flow: (await stats()).flow })
      await clearDebug()
      await resume()
    }
  }
  if (phases.has('shoulder')) {
    // ---- 2. two walkers brushing shoulders: before, the contact, the recovery. Staged: two distracted walkers (they do not look ahead, so they do not step aside) on crossing lines 0.3 m
    // apart, on a street of their own (nobody in the way of the camera). The first run finds the contact's flow time, the second (a new flow: no cooldown of the pair) stops around it.
    const twist = /** @type {any} */ (await stageShoulder())
    if (!twist) throw new Error('esbarroes: the staged walkers did not bump')
    console.log(`esbarroes: a shoulder bump (${twist.kinds.join('/')}) at ${twist.time.toFixed(2)} s of flow`)
    const again = /** @type {number} */ (await stageShoulder(twist.time))
    for (const [tag, at, note] of /** @type {const} */ ([['antes', -0.35, 'before'], ['contato', 0.04, 'the contact'], ['recupera', 0.45, 'the recovery (the trunk turned back, the walk goes on)']])) {
      await until((w, t) => w.__mannequin.street.stats.time >= t, again + twist.time + at, 60000)
      const a = await walker(0)
      const b = await walker(1)
      const numbers = { time: +(await flowTime()).toFixed(2), a: { state: a.state, reaction: a.reaction, head: +a.head.toFixed(1) }, b: { state: b.state, reaction: b.reaction, head: +b.head.toFixed(1) } }
      // from the side: across their way, south of the street
      const mx = (a.x + b.x) / 2
      const mz = (a.z + b.z) / 2
      await debugCamera([mx, 1.25, mz - 3.6], [mx, 1.0, mz], 50)
      await shot(`02-ombro-${tag}-lado.png`, `two walkers brush shoulders, ${note}, from the side`, numbers)
      // a close third person: behind walker 0, over its right shoulder (the side walker 1 passes on)
      const yaw = a.yaw
      await debugCamera([a.x - Math.sin(yaw) * 2 + Math.cos(yaw) * 0.75, 1.75, a.z - Math.cos(yaw) * 2 - Math.sin(yaw) * 0.75], [(a.x + b.x) / 2 + Math.sin(yaw) * 0.6, 1.15, (a.z + b.z) / 2 + Math.cos(yaw) * 0.6], 55)
      await shot(`02-ombro-${tag}-3a.png`, `two walkers brush shoulders, ${note}, close third person behind one of them`, numbers)
      await clearDebug()
      await resume()
    }
    // ---- 4. the one bumped turns its head (and trunk) to look at who bumped it
    await until((w) => { const one = w.__mannequin.street.walker(1); const other = w.__mannequin.street.walker(0); return one.lookAt === 0 && Math.abs(one.head) > 20 && Math.hypot(one.x - other.x, one.z - other.z) > 1.4 }, null, 20000).catch(() => console.log('esbarroes: walker 1 did not turn its head far'))
    const one = await walker(1)
    const other = await walker(0)
    // from the south side of the street, framed on walker 1 with walker 0 behind it
    await debugCamera([one.x - 0.6, 1.55, one.z - 2.6], [one.x + 0.3, 1.3, one.z], 50)
    await shot('04-olha-quem-esbarrou.png', 'the one bumped turns its head and trunk to look at who bumped it, then walks on', { head: +one.head.toFixed(1), lookAt: one.lookAt, state: one.state, other: [+other.x.toFixed(2), +other.z.toFixed(2)] })
    await clearDebug()
    await resume()
  }
  if (phases.has('player')) {
    // ---- 3. the player runs into a walker and knocks it down: third and first person. Staged: a distracted walker comes down the street at the player, two more cross behind it.
    for (const mode of /** @type {const} */ (['third', 'first'])) {
      await street(3, CENTRE, 3, 11)
      await run(([cx, cz]) => {
        const w = /** @type {any} */ (window)
        const agents = w.__mannequin.street.flow.agents
        const place = (/** @type {number} */ i, /** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ gx, /** @type {number} */ gz) => {
          const one = agents[i]
          const yaw = Math.atan2(gx - x, gz - z)
          w.__mannequin.street.flow.moveBy(i, x - one.x, z - one.z)
          Object.assign(one, { goal: [gx, gz], yaw, vx: Math.sin(yaw) * one.cruise, vz: Math.cos(yaw) * one.cruise, state: 'walking', hold: 0, held: 0, reaction: null, look: 0, lookAt: null, distracted: 1000, nextRoll: 1000, shift: [0, 0] })
        }
        place(0, cx + 0.15, cz - 1.5, cx + 0.15, cz - 30)
        place(1, cx + 5, cz + 2.5, cx - 9, cz + 2.5)
        place(2, cx - 5, cz + 1.5, cx + 9, cz + 1.5)
      }, CENTRE)
      await camera(mode)
      await run(() => {
        const w = /** @type {any} */ (window)
        w.__chase = 0
        if (!w.__chaseLoop) {
          w.__chaseLoop = true
          const go = () => {
            if (w.__chase !== null && !w.__testRoom.paused) {
              const p = w.__testRoom.playerPosition
              const one = w.__mannequin.street.walker(w.__chase)
              w.__testRoom.look([p[0], p[1], p[2]], [one.x, p[1] - 0.25, one.z])
            }
            requestAnimationFrame(go)
          }
          requestAnimationFrame(go)
        }
      })
      await resume()
      const bumpsBefore = (await stats()).flow.playerBumps
      await tab.keyboard.down('ShiftLeft')
      await tab.keyboard.down('KeyW')
      await tab.waitForFunction((/** @type {number} */ n) => /** @type {any} */ (window).__mannequin.street.stats.flow.playerBumps > n, bumpsBefore, { timeout: 30000, polling: 'raf' }).catch(() => console.log('esbarroes: the player did not reach the walker'))
      await tab.keyboard.up('KeyW')
      await tab.keyboard.up('ShiftLeft')
      await run(() => void (/** @type {any} */ (window).__chase = null))
      const hit = (await stats()).bumps.filter((/** @type {any} */ b) => b.b === 'player').pop()
      const struck = hit ? hit.a : 0
      const t0 = hit ? hit.time : await flowTime()
      for (const [tag, at] of /** @type {const} */ ([['contato', 0.1], ['queda', 0.9]])) {
        await until((w, t) => w.__mannequin.street.stats.time >= t, t0 + at, 30000).catch(() => undefined)
        const one = await walker(struck)
        const numbers = { time: +(await flowTime()).toFixed(2), walker: struck, kinds: hit?.kinds, state: one.state }
        if (mode === 'third') {
          const me = await run(() => /** @type {any} */ (window).__testRoom.playerPosition)
          const mx = (me[0] + one.x) / 2
          await debugCamera([mx + 3.6, 1.5, (me[2] + one.z) / 2 - 1], [mx, 0.8, (me[2] + one.z) / 2], 55)
        } else await frames()
        await shot(`03-jogador-corre-${tag}-${mode === 'first' ? '1a' : '3a'}.png`, `the player running into a walker, ${tag}, ${mode} person`, numbers)
        await clearDebug()
        await resume()
      }
    }
    await camera('third')
  }

  if (phases.has('perf')) {
    // ---- the cost of 10, 30 and 60 walkers (all in view from above, the player off the street) ---------------------------------------------------------------------------------------
    const cdp = await opened.context.newCDPSession(tab)
    await cdp.send('Performance.enable')
    const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((/** @type {{ name: string, value: number }} */ m) => [m.name, m.value]))
    const WINDOW_MS = Number(process.env.ESBARROES_WINDOW_MS ?? 15000)
    /** @type {any[]} */
    const rows = []
    const baseline = await metrics()
    for (const count of [10, 30, 60]) {
      const laid = await street(count, CENTRE, 9, 1)
      await debugCamera([CENTRE[0], 17, CENTRE[1] - 7], [CENTRE[0], 0, CENTRE[1]], 60)
      await resume()
      await tab.waitForTimeout(2500)
      await run(() => {
        const w = /** @type {any} */ (window)
        w.__mannequin.street.resetTiming()
        w.__frames = []
        let last = performance.now()
        w.__frameLoop = true
        const go = () => {
          const now = performance.now()
          w.__frames.push(now - last)
          last = now
          if (w.__frameLoop) requestAnimationFrame(go)
        }
        requestAnimationFrame(go)
      })
      const before = await metrics()
      const flowBefore = await stats()
      await tab.waitForTimeout(WINDOW_MS)
      const after = await metrics()
      const numbers = await run(() => {
        const w = /** @type {any} */ (window)
        w.__frameLoop = false
        const frames = w.__frames.slice(1).sort((/** @type {number} */ a, /** @type {number} */ b) => a - b)
        const gl = w.__testRoom.webgl?.info
        return { frames: frames.length, frameMean: frames.reduce((/** @type {number} */ a, /** @type {number} */ b) => a + b, 0) / frames.length, frameP95: frames[Math.floor(frames.length * 0.95)], street: w.__mannequin.street.stats, gl: gl ? { calls: gl.render.calls, triangles: gl.render.triangles, geometries: gl.memory.geometries, textures: gl.memory.textures } : null }
      })
      const frames = numbers.frames
      const flowSeconds = numbers.street.time - flowBefore.time
      const bumps = numbers.street.flow.bumps - flowBefore.flow.bumps
      const row = {
        walkers: count,
        laidSeconds: +laid.toFixed(1),
        frames,
        frameMeanMs: +numbers.frameMean.toFixed(1),
        frameP95Ms: +numbers.frameP95.toFixed(1),
        // the page's main thread per frame (DevTools: TaskDuration, ScriptDuration over the frames drawn)
        mainThreadMsPerFrame: +(((after.TaskDuration - before.TaskDuration) * 1000) / frames).toFixed(2),
        scriptMsPerFrame: +(((after.ScriptDuration - before.ScriptDuration) * 1000) / frames).toFixed(2),
        streetStepMs: +numbers.street.timing.stepMs.toFixed(2),
        streetStepP95Ms: +numbers.street.timing.stepP95.toFixed(2),
        flowMs: +numbers.street.timing.flowMs.toFixed(3),
        physicsMs: +numbers.street.timing.physicsMs.toFixed(3),
        poseMsPerBody: +numbers.street.timing.poseMsPerBody.toFixed(3),
        applyMsPerBody: +numbers.street.timing.applyMsPerBody.toFixed(3),
        clipsSolved: numbers.street.clipsDone,
        clipsPerSecondInWindow: +numbers.street.timing.clipsPerSecond.toFixed(2),
        jsHeapMB: +(after.JSHeapUsedSize / 1048576).toFixed(1),
        jsHeapOverBaselineMB: +((after.JSHeapUsedSize - baseline.JSHeapUsedSize) / 1048576).toFixed(1),
        gl: numbers.gl,
        flowSeconds: +flowSeconds.toFixed(1),
        bumps,
        bumpsPerMinute: +((bumps / Math.max(1e-6, flowSeconds)) * 60).toFixed(1),
        flow: numbers.street.flow,
      }
      rows.push(row)
      console.log(`esbarroes: perf ${JSON.stringify(row)}`)
      await clearDebug()
    }
    report.perf = { note: 'Chromium headless with SwiftShader (software GL): frame times include the GPU work done on the CPU in another process and are not a GPU measure; mainThreadMsPerFrame is the page main thread (DevTools TaskDuration), streetStepMs the street module alone (flow + pose + apply of every body).', windowMs: WINDOW_MS, rows }
    writeFileSync(join(root, 'perf.json'), `${JSON.stringify(report.perf, null, 2)}\n`)
  }

  await run(() => /** @type {any} */ (window).__mannequin.street.stop())
  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`esbarroes: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  // the prints of earlier runs of other phases stay listed (by file)
  const indexFile = join(out, 'index.json')
  const kept = existsSync(indexFile) ? /** @type {{ prints?: { file: string }[] }} */ (JSON.parse(readFileSync(indexFile, 'utf8'))).prints ?? [] : []
  const files = new Set(prints.map((p) => p.file))
  writeFileSync(indexFile, `${JSON.stringify({ prints: [...kept.filter((p) => !files.has(p.file)), ...prints], ...report }, null, 2)}\n`)
  console.log(`esbarroes: ${prints.length} prints in ${out}`)
} finally {
  await opened.browser.close()
}
