// The walkers of the street drawn on the GPU (spec of the hordes, 2026-12-20: `mannequin-gpu/` of game-characters-three) against the rich mannequins, in the browser (CLAUDE.md §5, §9).
// 1. compare: the same bodies in the same frame drawn both ways (`drawing: 'both'`, `showDrawing`), third person, first person and from the side, walking and fallen; per view a print of each,
//    the pixels that differ between them and a sheet (old on the left, new on the right).
// 2. crouch: one walker held in a deep crouch (`crouch_idle`), drawn both ways, third person (side, front) and first person: the crotch line is where the GPU skin differs most.
// 3. bake: the frames while the street's kinds bake off the frame (the area's `warm`), the longest slice of each bake.
// 4. perf: 10, 30, 60, 150 and 300 walkers on the GPU and 10, 30 and 60 rich (the method of docs/desempenho-pedestres-esbarroes.md: the main thread per frame from the DevTools protocol, the
//    street's own step, the draw calls of the bodies and of the page), the street grown with the count so the density stays that of 60 on 20 x 7 m.
// Software GL (SwiftShader): the frame time here is not the GPU's, only the main thread's numbers mean anything.
// Prints go to .omc/hordas-gpu/shots (or HORDAS_OUT/shots), the numbers to .omc/hordas-gpu/perf.json. Phases: HORDAS_PHASES=bake,compare,crouch,rua,perf (default all); HORDAS_COUNTS=10,30
// and HORDAS_RICH=10,30,60 choose the counts. The perf phase measures under the machine's measure lock (tools/gpu/measure-lock.mjs) and waits for a quiet machine first.
// Run: node build.mjs && node hordas-gpu.mjs. File:// with the network blocked.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'
import { flockExists, lockDecision, rerunUnderLock, waitForQuietMachine } from '../../tools/gpu/measure-lock.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const root = process.env.HORDAS_OUT ?? join(here, '../../.omc/hordas-gpu')
const out = join(root, 'shots')
const phases = new Set((process.env.HORDAS_PHASES ?? 'bake,compare,crouch,rua,perf').split(','))
// the numbers of one measure at a time on this machine (a run that only takes prints does not wait for it)
if (phases.has('perf') && lockDecision({ env: process.env, hasFlock: flockExists() }) === 'reexec') process.exit(rerunUnderLock(fileURLToPath(import.meta.url), process.argv.slice(2)))
const gpuCounts = (process.env.HORDAS_COUNTS ?? '10,30,60,150,300').split(',').map(Number)
const richCounts = (process.env.HORDAS_RICH ?? '10,30,60').split(',').filter(Boolean).map(Number)
if (!existsSync(page)) {
  console.log('hordas-gpu: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('hordas-gpu: playwright not found: skipped')
  process.exit(0)
}

const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area' })
const { page: tab } = opened
// the frames from the page's opening on: the street's kinds bake off the frame meanwhile (the area's `warm`)
await tab.evaluate(() => {
  const w = /** @type {any} */ (window)
  w.__bakeFrames = []
  let last = performance.now()
  const go = () => {
    if (!w.__bakeFrames) return
    const now = performance.now()
    w.__bakeFrames.push(now - last)
    last = now
    requestAnimationFrame(go)
  }
  requestAnimationFrame(go)
})
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)
const pause = () => run(() => /** @type {any} */ (window).__testRoom.pause())
const resume = () => run(() => /** @type {any} */ (window).__testRoom.resume())
/** Two drawn frames (the room draws while paused). */
const frames = async () => {
  await run(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(undefined)))))
  await tab.waitForTimeout(300)
}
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
const stats = () => run(() => /** @type {any} */ (window).__mannequin.street.stats)
/** @param {number} id */
const walker = (id) => run((i) => /** @type {any} */ (window).__mannequin.street.walker(i), id)
/**
 * Lays a street of `count` walkers drawn `drawing` at `centre` (length and width given), the player `away` metres off its south edge, and waits for the bodies and the clips.
 * @param {number} count @param {string} drawing @param {[number, number]} centre @param {{ away?: number, seed?: number, length?: number, width?: number }} [o]
 */
const street = async (count, drawing, centre, o = {}) => {
  const began = Date.now()
  await run(([n, d, c, a, s, l, w]) => {
    const win = /** @type {any} */ (window)
    // the street steps with the room: a room held for a print would never lay it
    if (win.__testRoom.paused) win.__testRoom.resume()
    win.__testRoom.bench('mannequin_area').set('street', String(Math.min(60, n)))
    win.__mannequin.street.start(n, { seed: s, centre: c, length: l, width: w, drawing: d })
    win.__testRoom.look([c[0], 1.6, c[1] - w / 2 - a], [c[0], 1.2, c[1]])
  }, [count, drawing, centre, o.away ?? 9, o.seed ?? 1, o.length ?? 20, o.width ?? 7])
  await run(() => /** @type {any} */ (window).__mannequin.street.ready())
  const s = await stats()
  const seconds = (Date.now() - began) / 1000
  console.log(`hordas-gpu: ${count} walkers (${drawing}) laid in ${seconds.toFixed(1)} s (${s.built} built, clips ${s.clipsDone}/${s.clipsAsked})`)
  return seconds
}
const CENTRE = /** @type {[number, number]} */ ([0, 14])
/** The view turned each frame toward walker `id` while the room runs (`null` stops it): the first person's eye stays the player's own. @param {number | null} id */
const chase = (id) =>
  run((i) => {
    const w = /** @type {any} */ (window)
    w.__chase = i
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
  }, id)
const modes = /** @type {('third' | 'first')[]} */ ((process.env.HORDAS_MODES ?? 'third,first').split(','))

/** @type {{ file: string, note: string, numbers?: unknown }[]} */
const prints = []
/**
 * The same frame drawn rich and on the GPU: a print of each, the share of pixels that differ (any channel by more than 24 of 255) and a sheet of the two side by side.
 * @param {string} tag @param {string} note
 */
const compare = async (tag, note) => {
  /** @type {Record<string, string>} */
  const shots = {}
  for (const which of ['rich', 'gpu']) {
    await run((w) => /** @type {any} */ (window).__mannequin.street.showDrawing(w), which)
    await frames()
    const file = `${tag}-${which === 'rich' ? 'antigo' : 'novo'}.png`
    const buffer = await tab.screenshot({ path: join(out, file) })
    shots[which] = buffer.toString('base64')
  }
  const result = await run(async ([a, b, caption]) => {
    const load = (/** @type {string} */ data) => new Promise((resolve) => { const image = new Image(); image.onload = () => resolve(image); image.src = `data:image/png;base64,${data}` })
    const [left, right] = /** @type {HTMLImageElement[]} */ (await Promise.all([load(a), load(b)]))
    const w = left.width
    const h = left.height
    const read = (/** @type {HTMLImageElement} */ image) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d')); x.drawImage(image, 0, 0); return x.getImageData(0, 0, w, h).data }
    const p = read(left)
    const q = read(right)
    let differ = 0
    let body = 0
    for (let i = 0; i < p.length; i += 4) {
      const d = Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2]))
      if (d > 24) differ++
      if (d > 2) body++
    }
    const sheet = document.createElement('canvas')
    sheet.width = w
    sheet.height = Math.round(h / 2) + 28
    const x = /** @type {CanvasRenderingContext2D} */ (sheet.getContext('2d'))
    x.fillStyle = '#111'
    x.fillRect(0, 0, sheet.width, sheet.height)
    x.drawImage(left, 0, 28, w / 2, h / 2)
    x.drawImage(right, w / 2, 28, w / 2, h / 2)
    x.fillStyle = '#fff'
    x.font = '16px sans-serif'
    x.fillText(`antigo (rico, CPU) | novo (GPU) — ${caption}`, 8, 19)
    return { differ: differ / (w * h), touched: body / (w * h), sheet: sheet.toDataURL('image/png').split(',')[1] }
  }, [shots.rich, shots.gpu, note])
  writeFileSync(join(out, `${tag}-lado-a-lado.png`), Buffer.from(result.sheet, 'base64'))
  const numbers = { differ: +(result.differ * 100).toFixed(3), touched: +(result.touched * 100).toFixed(3) }
  prints.push({ file: `${tag}-lado-a-lado.png`, note, numbers })
  console.log(`hordas-gpu: ${tag} — ${note}: ${numbers.differ}% of the pixels differ by more than 24/255 (${numbers.touched}% by more than 2)`)
  await run(() => /** @type {any} */ (window).__mannequin.street.showDrawing('gpu'))
  return numbers
}

const report = /** @type {Record<string, unknown>} */ ({})
try {
  if (phases.has('bake')) {
    const began = Date.now()
    await run(() => /** @type {any} */ (window).__mannequin.street.warm())
    const frames = await run(() => {
      const w = /** @type {any} */ (window)
      const list = /** @type {number[]} */ (w.__bakeFrames)
      w.__bakeFrames = null
      return list
    })
    const sorted = [...frames].sort((/** @type {number} */ a, /** @type {number} */ b) => a - b)
    const frameNumbers = { waitedSeconds: +((Date.now() - began) / 1000).toFixed(1), frames: frames.length, frameMaxMs: +(sorted[sorted.length - 1] ?? 0).toFixed(1), frameP95Ms: +(sorted[Math.floor(sorted.length * 0.95)] ?? 0).toFixed(1), framesOver50: frames.filter((/** @type {number} */ f) => f > 50).length }
    // each kind's bake: its main-thread time and its longest slice (the walkers laid on the baked kinds)
    await street(10, 'gpu', CENTRE)
    const kinds = (await stats()).gpu.map((/** @type {any} */ k) => ({ bakeMs: Math.round(k.bakeMs), longestSliceMs: +k.longestSliceMs.toFixed(1), fitVertices: k.fit.fitted + k.fit.failed, failed: k.fit.failed }))
    await run(() => /** @type {any} */ (window).__mannequin.street.stop())
    report.bake = { ...frameNumbers, kinds }
    console.log(`hordas-gpu: bake ${JSON.stringify(report.bake)}`)
  }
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

  if (phases.has('compare')) {
    // ---- 1. walking: three walkers coming down the street at the player, drawn both ways in the same frame
    const comparisons = /** @type {Record<string, unknown>} */ ({})
    for (const mode of modes) {
      await street(3, 'both', CENTRE, { away: 2, seed: 11 })
      await run(([cx, cz]) => {
        const w = /** @type {any} */ (window)
        const agents = w.__mannequin.street.flow.agents
        const place = (/** @type {number} */ i, /** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ gx, /** @type {number} */ gz) => {
          const one = agents[i]
          const yaw = Math.atan2(gx - x, gz - z)
          Object.assign(one, { x, z, goal: [gx, gz], yaw, vx: Math.sin(yaw) * one.cruise, vz: Math.cos(yaw) * one.cruise, state: 'walking', hold: 0, held: 0, reaction: null, look: 0, lookAt: null, distracted: 1000, nextRoll: 1000, shift: [0, 0] })
        }
        place(0, cx + 0.3, cz + 1, cx + 0.3, cz - 30)
        place(1, cx - 1.4, cz + 2.5, cx + 9, cz + 2.5)
        place(2, cx + 1.6, cz + 3.5, cx - 9, cz + 3.5)
      }, CENTRE)
      await camera(mode)
      // the view on walker 0, whose face is coming at the player, turned while the room runs
      await chase(0)
      await resume()
      // a few steps toward it: the first person's eye is laid on the body once the player moves (held still from the bench, the camera stayed under the floor)
      await tab.keyboard.down('KeyW')
      await tab.waitForTimeout(700)
      await tab.keyboard.up('KeyW')
      await tab.waitForTimeout(300)
      await pause()
      await chase(null)
      const one = await walker(0)
      await frames()
      comparisons[`walk-${mode}`] = await compare(`01-andando-${mode === 'first' ? '1a' : '3a'}`, `walking, ${mode} person`)
      if (mode === 'third') {
        // from the side, close: the lower trunk, the neck and the face are where the GPU skin differs most from the rich one (the fold of the hips is drawn on the CPU)
        await debugCamera([one.x - 2.4, 1.1, one.z + 0.2], [one.x, 0.95, one.z], 45)
        comparisons['walk-side'] = await compare('01-andando-lado', 'walking, close from the side')
        await debugCamera([one.x + 0.9, 1.45, one.z - 1.3], [one.x, 1.25, one.z], 40)
        comparisons['walk-face'] = await compare('01-andando-rosto', 'walking, the face and the neck')
        await clearDebug()
      }
    }
    // ---- 2. fallen: the player runs into a walker and knocks it down (third and first person), drawn both ways at the fall and on the ground
    for (const mode of modes) {
      await street(3, 'both', CENTRE, { away: 3, seed: 11 })
      await run(([cx, cz]) => {
        const w = /** @type {any} */ (window)
        const agents = w.__mannequin.street.flow.agents
        const place = (/** @type {number} */ i, /** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ gx, /** @type {number} */ gz) => {
          const one = agents[i]
          const yaw = Math.atan2(gx - x, gz - z)
          Object.assign(one, { x, z, goal: [gx, gz], yaw, vx: Math.sin(yaw) * one.cruise, vz: Math.cos(yaw) * one.cruise, state: 'walking', hold: 0, held: 0, reaction: null, look: 0, lookAt: null, distracted: 1000, nextRoll: 1000, shift: [0, 0] })
        }
        place(0, cx + 0.15, cz - 1.5, cx + 0.15, cz - 30)
        place(1, cx + 5, cz + 2.5, cx - 9, cz + 2.5)
        place(2, cx - 5, cz + 1.5, cx + 9, cz + 1.5)
      }, CENTRE)
      await camera(mode)
      await chase(0)
      await resume()
      const before = (await stats()).flow.playerBumps
      await tab.keyboard.down('ShiftLeft')
      await tab.keyboard.down('KeyW')
      await tab.waitForFunction((/** @type {number} */ n) => /** @type {any} */ (window).__mannequin.street.stats.flow.playerBumps > n, before, { timeout: 30000, polling: 'raf' }).catch(() => console.log('hordas-gpu: the player did not reach the walker'))
      await tab.keyboard.up('KeyW')
      await tab.keyboard.up('ShiftLeft')
      await chase(null)
      const hit = (await stats()).bumps.filter((/** @type {any} */ b) => b.b === 'player').pop()
      const struck = hit ? hit.a : 0
      const t0 = hit ? hit.time : (await stats()).time
      for (const [tag, at] of /** @type {const} */ ([['queda', 0.5], ['chao', 1.6]])) {
        await tab
          .waitForFunction(
            (/** @type {number} */ t) => {
              const w = /** @type {any} */ (window)
              if (w.__mannequin.street.stats.time < t) return false
              w.__testRoom.pause()
              return true
            },
            t0 + at,
            { timeout: 30000, polling: 'raf' },
          )
          .catch(() => undefined)
        const one = await walker(struck)
        if (mode === 'third') {
          const me = await run(() => /** @type {any} */ (window).__testRoom.playerPosition)
          await debugCamera([one.x + 2.6, 1.3, one.z - 1.2], [(me[0] + one.x) / 2, 0.5, (me[2] + one.z) / 2], 55)
        } else await frames()
        comparisons[`${tag}-${mode}`] = { state: one.state, ...(await compare(`02-${tag}-${mode === 'first' ? '1a' : '3a'}`, `a walker knocked down (${one.state}), ${mode} person`)) }
        await clearDebug()
        await resume()
      }
    }
    await camera('third')
    report.compare = comparisons
  }

  if (phases.has('rua')) {
    // ---- 30 walkers on the GPU seen from above, walking in the room's physics: where they stood and where they are 3 s later, two prints
    await street(30, 'gpu', CENTRE)
    await debugCamera([CENTRE[0], 16, CENTRE[1] - 6], [CENTRE[0], 0, CENTRE[1]], 60)
    await resume()
    const places = () => run(() => { const s = /** @type {any} */ (window).__mannequin.street; return Array.from({ length: s.stats.count }, (_, i) => s.walker(i)).map((w) => [w.x, w.z]) })
    const before = await places()
    await tab.screenshot({ path: join(out, '04-rua-30-gpu-a.png') })
    await tab.waitForTimeout(3000)
    const after = await places()
    await tab.screenshot({ path: join(out, '04-rua-30-gpu-b.png') })
    const moved = before.map((/** @type {number[]} */ p, /** @type {number} */ i) => Math.hypot(after[i][0] - p[0], after[i][1] - p[1])).sort((/** @type {number} */ a, /** @type {number} */ b) => a - b)
    const s = await stats()
    report.rua = { walkers: s.count, built: s.built, bodyDrawCalls: s.bodyDrawCalls, movedMedianM: +moved[Math.floor(moved.length / 2)].toFixed(2), movedMinM: +moved[0].toFixed(2), simSeconds: +s.time.toFixed(1) }
    prints.push({ file: '04-rua-30-gpu-b.png', note: '30 walkers on the GPU from above, 3 s after 04-rua-30-gpu-a.png' })
    console.log(`hordas-gpu: rua ${JSON.stringify(report.rua)}`)
    await clearDebug()
  }

  if (phases.has('crouch')) {
    // ---- 3. a deep crouch: one walker held in `crouch_idle` in front of the player, drawn both ways
    const crouch = /** @type {Record<string, unknown>} */ ({})
    for (const mode of modes) {
      await street(3, 'both', CENTRE, { away: 3, seed: 11 })
      await camera(mode)
      await resume()
      // a few steps: the first person's eye is laid on the body once the player moves
      await tab.keyboard.down('KeyW')
      await tab.waitForTimeout(700)
      await tab.keyboard.up('KeyW')
      await tab.waitForTimeout(300)
      await run(([cx, cz]) => {
        const w = /** @type {any} */ (window)
        const street = w.__mannequin.street
        const p = w.__testRoom.playerPosition
        // the way the player looks: at the street's centre
        const yaw = Math.atan2(cx - p[0], cz - p[2])
        const agents = street.flow.agents
        // the others far off; walker 0 1.6 m in front of the player, facing it, held there
        const x = p[0] + Math.sin(yaw) * 1.6
        const z = p[2] + Math.cos(yaw) * 1.6
        Object.assign(agents[0], { x, z, yaw: yaw + Math.PI, vx: 0, vz: 0, reaction: null, look: 0, lookAt: null })
        Object.assign(agents[1], { x: x + 30, z })
        Object.assign(agents[2], { x: x - 30, z })
        street.flow.holdFor(0, 1e3)
        street.pin(0, { clip: 'crouch_idle', t: 0.5 })
        w.__testRoom.look([p[0], p[1], p[2]], [x, 0.55, z])
        return { x, z, eye: p }
      }, CENTRE)
      await tab.waitForTimeout(800)
      await pause()
      await frames()
      if (mode === 'third') {
        // the cameras from the walker's own front (it faces the player): side, the front and the crotch from low, the back and the waist
        const one = await walker(0)
        const f = [Math.sin(one.yaw), Math.cos(one.yaw)]
        const r = [f[1], -f[0]]
        await debugCamera([one.x + r[0] * 1.6, 0.75, one.z + r[1] * 1.6], [one.x, 0.5, one.z], 45)
        crouch['side-3a'] = await compare('03-agachado-lado-3a', 'deep crouch (crouch_idle), third person, from the side')
        await debugCamera([one.x + f[0] * 1.2 + r[0] * 0.2, 0.4, one.z + f[1] * 1.2 + r[1] * 0.2], [one.x, 0.42, one.z], 45)
        crouch['front-3a'] = await compare('03-agachado-frente-3a', 'deep crouch (crouch_idle), third person, the front and the crotch')
        await debugCamera([one.x - f[0] * 1.3, 0.75, one.z - f[1] * 1.3], [one.x, 0.5, one.z], 45)
        crouch['back-3a'] = await compare('03-agachado-costas-3a', 'deep crouch (crouch_idle), third person, the back and the waist')
        await clearDebug()
      } else crouch['first'] = await compare('03-agachado-1a', 'deep crouch (crouch_idle), first person')
      await run(() => /** @type {any} */ (window).__mannequin.street.pin(0, null))
      await resume()
    }
    await camera('third')
    report.crouch = crouch
  }

  if (phases.has('perf')) {
    const quiet = await waitForQuietMachine({ label: 'hordas-gpu' })
    // ---- the cost of each count (all in view from above, the player off the street) ---------------------------------------------------------------------------------------------------
    const cdp = await opened.context.newCDPSession(tab)
    await cdp.send('Performance.enable')
    const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((/** @type {{ name: string, value: number }} */ m) => [m.name, m.value]))
    const WINDOW_MS = Number(process.env.HORDAS_WINDOW_MS ?? 15000)
    /** @type {any[]} */
    const rows = []
    const baseline = await metrics()
    // 0: the play mode with no street (the room's own main thread in the same view)
    const runs = [{ count: 0, drawing: 'none' }, ...gpuCounts.map((count) => ({ count, drawing: 'gpu' })), ...richCounts.map((count) => ({ count, drawing: 'rich' }))]
    for (const { count, drawing } of runs) {
      // the density of 60 walkers on 20 x 7 m kept for the bigger crowds
      const grow = Math.max(1, Math.sqrt(count / 60))
      const length = 20 * grow
      const width = 7 * grow
      const laid = count > 0 ? await street(count, drawing, CENTRE, { length, width }) : (await run(() => /** @type {any} */ (window).__mannequin.street.stop()), 0)
      await debugCamera([CENTRE[0], 17 * grow, CENTRE[1] - 7 * grow], [CENTRE[0], 0, CENTRE[1]], 60)
      await resume()
      await tab.waitForTimeout(2500)
      await run(() => {
        const w = /** @type {any} */ (window)
        w.__mannequin.street.resetTiming()
        // the JS time of three's render (the scene walked, the draw calls sent): on a real GPU the main thread's share of the drawing; SwiftShader rasterises in another process
        const gl = w.__testRoom.webgl
        if (gl && !gl.__timed) {
          const render = gl.render.bind(gl)
          gl.render = (/** @type {unknown} */ scene, /** @type {unknown} */ camera) => {
            const t = performance.now()
            render(scene, camera)
            gl.__renderMs += performance.now() - t
          }
          gl.__timed = true
        }
        if (gl) gl.__renderMs = 0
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
      await tab.waitForTimeout(WINDOW_MS)
      const after = await metrics()
      const numbers = await run(() => {
        const w = /** @type {any} */ (window)
        w.__frameLoop = false
        const list = w.__frames.slice(1).sort((/** @type {number} */ a, /** @type {number} */ b) => a - b)
        const gl = w.__testRoom.webgl?.info
        return { renderMs: w.__testRoom.webgl?.__renderMs ?? null, frames: list.length, frameMean: list.reduce((/** @type {number} */ a, /** @type {number} */ b) => a + b, 0) / list.length, frameP95: list[Math.floor(list.length * 0.95)], street: w.__mannequin.street.stats, gl: gl ? { calls: gl.render.calls, triangles: gl.render.triangles, geometries: gl.memory.geometries, textures: gl.memory.textures } : null }
      })
      const row = {
        walkers: count,
        drawing,
        street: [+length.toFixed(1), +width.toFixed(1)],
        laidSeconds: +laid.toFixed(1),
        frames: numbers.frames,
        frameMeanMs: numbers.frames > 0 ? +numbers.frameMean.toFixed(1) : null,
        frameP95Ms: numbers.frames > 0 ? +numbers.frameP95.toFixed(1) : null,
        mainThreadMsPerFrame: +(((after.TaskDuration - before.TaskDuration) * 1000) / Math.max(1, numbers.frames)).toFixed(2),
        scriptMsPerFrame: +(((after.ScriptDuration - before.ScriptDuration) * 1000) / Math.max(1, numbers.frames)).toFixed(2),
        // the main thread's share of the window: what a frame costs it whatever the frame's length (SwiftShader makes long frames, and the room's fixed steps grow with them)
        mainThreadShare: +((after.TaskDuration - before.TaskDuration) / (WINDOW_MS / 1000)).toFixed(3),
        renderJsMsPerFrame: numbers.renderMs === null ? null : +(numbers.renderMs / Math.max(1, numbers.frames)).toFixed(2),
        streetStepMs: +numbers.street.timing.stepMs.toFixed(2),
        streetStepP95Ms: +numbers.street.timing.stepP95.toFixed(2),
        flowMs: +numbers.street.timing.flowMs.toFixed(3),
        poseMsPerBody: +numbers.street.timing.poseMsPerBody.toFixed(4),
        applyMsPerBody: +numbers.street.timing.applyMsPerBody.toFixed(4),
        bodyDrawCalls: numbers.street.bodyDrawCalls,
        gpuKinds: numbers.street.gpu.map((/** @type {any} */ k) => ({ bodies: k.bodies, batches: k.batches, vertices: k.vertices, bakeMs: Math.round(k.bakeMs), longestSliceMs: +k.longestSliceMs.toFixed(1), fitRmsMm: +(k.fit.rmsError * 1000).toFixed(2), fitMaxMm: +(k.fit.maxError * 1000).toFixed(1) })),
        jsHeapMB: +(after.JSHeapUsedSize / 1048576).toFixed(1),
        jsHeapOverBaselineMB: +((after.JSHeapUsedSize - baseline.JSHeapUsedSize) / 1048576).toFixed(1),
        gl: numbers.gl,
      }
      rows.push(row)
      console.log(`hordas-gpu: perf ${JSON.stringify(row)}`)
      await clearDebug()
    }
    report.perf = { load: quiet, note: 'Chromium headless with SwiftShader (software GL): frame times include the GPU work done on the CPU in another process and are not a GPU measure; mainThreadMsPerFrame is the page main thread (DevTools TaskDuration), streetStepMs the street module alone (flow + pose + drawing of every body).', windowMs: WINDOW_MS, rows }
    writeFileSync(join(root, 'perf.json'), `${JSON.stringify(report.perf, null, 2)}\n`)
  }

  await run(() => /** @type {any} */ (window).__mannequin.street.stop())
  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`hordas-gpu: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  // what an earlier run of the other phase wrote stays (by key)
  const indexFile = join(out, 'index.json')
  const kept = existsSync(indexFile) ? /** @type {Record<string, unknown>} */ (JSON.parse(readFileSync(indexFile, 'utf8'))) : {}
  writeFileSync(indexFile, `${JSON.stringify({ ...kept, ...(prints.length ? { prints } : {}), ...report }, null, 2)}\n`)
  console.log(`hordas-gpu: ${prints.length} comparisons in ${out}`)
} finally {
  await opened.browser.close()
}
