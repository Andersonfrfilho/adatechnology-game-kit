// The blast's frame on the physical-fall page (poc/queda-fisica), on the machine's own GPU (Intel Arrow Lake integrated, Mesa; no NVIDIA offload): for each action, the frames
// of the 2 s after it against the 1 s before (ms per frame: mean, p95, max), and where the time went, timed in place in the page: the action's call (the dolls made, the
// clip falls, the explosion's spawn), the explosion's spawn alone (`effects.play`), the effects' frame (`effects.update`), each module's frame, the three.js render (shadows,
// shader links inside it) and the programs linked. Run from the worktree: node .omc/queda-fisica/lag.mjs [out.json]. LAG_VIEW=1920x1080 by default.
import { createRequire } from 'node:module'
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repo = resolve(here, '../..')
const page = join(repo, 'examples/characters-test-area/dist/sala-personagens.html')
const require = createRequire(join(repo, 'examples/characters-test-area/'))
const { chromium } = ['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean)
const [w, h] = (process.env.LAG_VIEW ?? '1920x1080').split('x').map(Number)
const out = process.argv[2] ?? join(here, 'lag.json')
const shots = process.env.LAG_SHOTS ?? join(here, 'r6')
mkdirSync(shots, { recursive: true })

const browser = await chromium.launch({ args: ['--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu', '--no-sandbox'] })
const context = await browser.newContext({ viewport: { width: w, height: h } })
await context.route('**/*', (route) => (/^(file|data|blob|about):/.test(route.request().url()) ? route.continue() : route.abort()))
const tab = await context.newPage()
const errors = []
tab.on('pageerror', (e) => errors.push(e.message))
await tab.goto(pathToFileURL(page).href + '?area=queda_fisica_area&queda=fisica', { timeout: 180000 })
await tab.waitForFunction(() => window.__quedaFisica?.ready === true, null, { timeout: 300000, polling: 500 })
if (await tab.evaluate(() => Boolean(document.querySelector('.tr-keys.open')))) await tab.keyboard.press('F1')
const gpu = await tab.evaluate(() => {
  const gl = window.__testRoom.webgl?.getContext?.()
  const ext = gl?.getExtension('WEBGL_debug_renderer_info')
  return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown'
})
console.log(`lag: GPU ${gpu}, ${w}x${h}`)
await tab.evaluate(() => window.__testRoom.setCameraMode?.('third'))

// the timers, in place: each wraps a method of the page's own objects and adds its ms to the current frame's row
await tab.evaluate(() => {
  const room = window.__testRoom
  const probe = (window.__lagProbe = { rows: [], row: null, recording: false })
  const add = (key, ms) => {
    if (!probe.row) return
    probe.row[key] = (probe.row[key] ?? 0) + ms
  }
  const wrap = (object, method, key) => {
    if (!object || typeof object[method] !== 'function') return false
    const original = object[method].bind(object)
    object[method] = (...args) => {
      const t = performance.now()
      try {
        return original(...args)
      } finally {
        add(key, performance.now() - t)
      }
    }
    return true
  }
  probe.wrapped = {
    play: wrap(room.effects, 'play', 'vfxSpawn'),
    vfxUpdate: wrap(room.effects, 'update', 'vfxUpdate'),
    vfxPresent: wrap(room.effects, 'present', 'vfxPresent'),
    render: wrap(room.webgl, 'render', 'render'),
    blast: wrap(window.__quedaFisica, 'blast', 'action'),
    crowdBlast: wrap(window.__quedaFisica, 'crowdBlast', 'action'),
  }
  for (const [id, system] of room.frameParts?.moduleFrames ?? []) wrap(system, 'update', `module:${id}`)
  // physics: the room's Jolt step, when the page lends it
  const physics = room.kit?.physics?.services?.world ?? null
  if (physics) probe.wrapped.physics = wrap(physics, 'step', 'physics')
  let last = performance.now()
  const tick = (now) => {
    if (probe.recording) {
      const qf = window.__qfTimes
      if (qf && probe.row) for (const [k, v] of Object.entries(qf)) probe.row[`qf:${k}`] = v
      if (qf) for (const k of Object.keys(qf)) qf[k] = 0
      if (probe.row) probe.row.physicsStep = window.__quedaFisica.stats.physicsMean
      if (probe.row) probe.row.dt = now - last
      if (probe.row) probe.row.programs = room.webgl?.info?.programs?.length ?? 0
      if (probe.row) probe.rows.push(probe.row)
      probe.row = { t: now }
    }
    last = now
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
})
console.log('lag: wrapped', JSON.stringify(await tab.evaluate(() => window.__lagProbe.wrapped)))

const pct = (values, p) => {
  if (!values.length) return 0
  const s = [...values].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]
}
const sum = (rows, key) => rows.reduce((a, r) => a + (r[key] ?? 0), 0)
const max = (rows, key) => rows.reduce((a, r) => Math.max(a, r[key] ?? 0), 0)

/** Records 1 s, runs `act` (marks its frame), records 2 s more; the frames before and after, and the sums by source. */
const measure = async (name, act) => {
  await tab.evaluate(() => {
    const p = window.__lagProbe
    p.rows = []
    p.row = null
    p.recording = true
  })
  await tab.waitForTimeout(1000)
  await tab.evaluate(() => {
    const p = window.__lagProbe
    if (p.row) p.row.mark = true
  })
  await act()
  await tab.waitForTimeout(2000)
  const rows = await tab.evaluate(() => {
    const p = window.__lagProbe
    p.recording = false
    return p.rows
  })
  const at = Math.max(0, rows.findIndex((r) => r.mark))
  const before = rows.slice(0, at).filter((r) => r.dt !== undefined)
  const after = rows.slice(at).filter((r) => r.dt !== undefined)
  const dts = after.map((r) => r.dt)
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))].filter((k) => !['t', 'dt', 'mark', 'programs'].includes(k))
  const sources = Object.fromEntries(keys.map((k) => [k, { firstFramesMs: +sum(after.slice(0, 3), k).toFixed(2), maxFrameMs: +max(after, k).toFixed(2), meanAfterMs: +(sum(after, k) / Math.max(1, after.length)).toFixed(2), meanBeforeMs: +(sum(before, k) / Math.max(1, before.length)).toFixed(2) }]))
  const result = {
    name,
    before: { frames: before.length, meanMs: +(sum(before, 'dt') / Math.max(1, before.length)).toFixed(1), p95Ms: +pct(before.map((r) => r.dt), 95).toFixed(1) },
    after: { frames: after.length, meanMs: +(sum(after, 'dt') / Math.max(1, after.length)).toFixed(1), p95Ms: +pct(dts, 95).toFixed(1), maxMs: +Math.max(...dts).toFixed(1), under30fps: dts.filter((d) => d > 1000 / 30).length },
    worst: after.map((r, i) => ({ i, ...r })).sort((a, b) => b.dt - a.dt).slice(0, 4).map(({ t, mark, ...r }) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'number' ? +v.toFixed(2) : v]))),
    programsLinked: (after.at(-1)?.programs ?? 0) - (before.at(-1)?.programs ?? after[0]?.programs ?? 0),
    sources,
  }
  console.log(`lag: ${name}: before ${result.before.meanMs} ms; after mean ${result.after.meanMs} p95 ${result.after.p95Ms} max ${result.after.maxMs} ms, ${result.after.under30fps} frames over 33 ms, ${result.programsLinked} programs linked`)
  for (const wst of result.worst.slice(0, 2)) console.log(`lag:   worst ${JSON.stringify(wst)}`)
  return result
}

const results = []
const measuring = process.env.LAG_ONLY_SHOTS !== '1'
const key = (k) => async () => { await tab.keyboard.press(k) }
const settle = async () => {
  await tab.evaluate(() => window.__quedaFisica.reset())
  await tab.waitForTimeout(2500)
}
if (measuring) {
await tab.evaluate(() => window.__quedaFisica.setBodies(1))
await tab.waitForTimeout(1500)
results.push(await measure('Enter, 1 body (first blast of the page)', key('Enter')))
await settle()
results.push(await measure('Enter, 1 body (again)', key('Enter')))
await tab.evaluate(() => window.__quedaFisica.setBodies(16))
await tab.waitForTimeout(2500)
results.push(await measure('Enter, 16 bodies (8 in physics)', key('Enter')))
await settle()
results.push(await measure('blast() of the page API, 16 bodies (the same as Enter, its call timed)', async () => { await tab.evaluate(() => window.__quedaFisica.blast([0, 1], 2.5, 2, false)) }))
await settle()
// the bench's blast button (the area's panel; the test table's own "Explosão" is a trial on the item on the table, off with none)
const label = await tab.evaluate(() => [...document.querySelectorAll('button:not([disabled])')].map((b) => b.textContent.trim()).find((t) => /^Explos/.test(t)) ?? null)
console.log(`lag: panel button ${label}`)
if (label) results.push(await measure(`panel button "${label}"`, async () => { await tab.locator('button:not([disabled])', { hasText: label }).first().click() }))
await tab.waitForTimeout(3000)
await tab.keyboard.press('Backspace')
await tab.waitForFunction(() => window.__quedaFisica.crowdReady === true && window.__quedaFisica.bodies === 24, null, { timeout: 300000, polling: 250 })
await tab.waitForTimeout(2500)
results.push(await measure('= in the crowd (24 people)', key('Equal')))
await tab.waitForTimeout(2000)
}

// the prints: the explosion in third person at the flash and 0.3 s after (the room held there), 1 body
if (process.env.LAG_NO_SHOTS !== '1') {
  await tab.evaluate(() => window.__quedaFisica.setBodies(1))
  await tab.waitForTimeout(2500)
  const hold = (t) => tab.waitForFunction((a) => { if (window.__quedaFisica.time <= a) return false; window.__testRoom.pause(); return true }, t, { timeout: 30000, polling: 'raf' })
  await tab.keyboard.press('Enter')
  await hold(0.03)
  await tab.screenshot({ path: join(shots, 'explosao-1clarao.png') })
  await tab.evaluate(() => window.__testRoom.resume())
  await hold(0.3)
  await tab.screenshot({ path: join(shots, 'explosao-2depois-0.3s.png') })
  await tab.evaluate(() => window.__testRoom.resume())
  console.log(`lag: blastShown ${await tab.evaluate(() => window.__quedaFisica.blastShown)}`)
  // the same blast seen from beside the body and the charge, the body drawn on the GPU: at the flash, 0.3 s and 1.5 s
  for (const [scene, bodies] of [['1corpo', 1], ['16corpos', 16]]) {
    await tab.evaluate((n) => window.__quedaFisica.setBodies(n), bodies)
    // the smoke of the blast before is gone (it lives 7 s)
    await tab.waitForTimeout(10000)
    await tab.evaluate((c) => window.__testRoom.setDebugCamera(c), bodies === 1 ? { position: [9, 2.5, -5], target: [0, 0.8, 1.2], fov: 60 } : { position: [10, 5, -12], target: [-2.7, 0.5, 0], fov: 60 })
    await tab.waitForTimeout(500)
    await tab.keyboard.press('Enter')
    for (const [k, t] of [[1, 0.03], [2, 0.3], [3, 1.5]]) {
      await hold(t)
      await tab.screenshot({ path: join(shots, `explosao-lado-${scene}-${k}-${t}s.png`) })
      await tab.evaluate(() => window.__testRoom.resume())
    }
  }
}

writeFileSync(out, `${JSON.stringify({ gpu, view: [w, h], results, errors: errors.slice(0, 5) }, null, 2)}\n`)
console.log(`lag: ${out}${errors.length ? `; page errors: ${errors.slice(0, 2).join(' | ')}` : ''}`)
await browser.close()
