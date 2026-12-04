// The owner's step (2026-12-03, docs/checklist-ajustes.md §3): the improvised flamethrower on the sedan's door until it catches, then nothing until its tank
// explodes; frame times from the page's own requestAnimationFrame in the 2.5 s after the blast (peak) and the 25 s after (long), with the room log's seconds and
// slow frames. Writes <outDir>/car-fire-<label>.json and, with `shots`, the blast, the fire and the smoke. PROFILE=<ms> records a CPU profile from the flame to
// the blast + ms. Outside CI (§9); measure with the page rebuilt and the measure lock held.
// Run: node build.mjs && node car-fire-perf-test.mjs [page|-] [label] [outDir] [shots]; fails when the tank never goes or the page throws.
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const [pageArg, labelArg, outArg, shots] = process.argv.slice(2)
// the daily run (tools/gpu/browser-checks.mjs) passes nothing: the page just built, its shots folder
const page_ = pageArg && pageArg !== '-' ? pageArg : join(here, 'dist/test-room.html')
const label = labelArg ?? 'daily'
const outDir = outArg ?? join(here, 'shots/car-fire')
const load = createRequire(import.meta.url)
// the daily run hands NODE_PATH to pnpm's playwright-core; a machine with playwright installed uses that
const { chromium } = /** @type {typeof import('playwright')} */ ((() => {
  try {
    return load('playwright')
  } catch {
    return load('playwright-core')
  }
})())
mkdirSync(outDir, { recursive: true })
const browser = await chromium.launch({ args: ['--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu', '--no-sandbox'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
/** @type {string[]} */
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(`${pathToFileURL(resolve(page_)).href}?table=0&ui=0`, { timeout: 180000 })
await page.waitForFunction(() => window.__testRoom && typeof window.__testRoom.spawn === 'function', null, { timeout: 240000 })
await page.waitForTimeout(3000)
/** @param {string} code @param {unknown} [arg] */
const room = (code, arg) => page.evaluate(({ c, a }) => new Function('r', 'a', c)(window.__testRoom, a), { c: code, a: arg })
const gpu = await room('const g = r.log.entries({ type: "gpu" })[0]; return g ? g.text : null')
// clear of the scene's own cars (the weather rig parks a sedan near [1.6, 0, -2.5]): a car born inside another is a defect of the scene, not the blast
await room('r.spawn("sedan", [8, 0, -4], 0)')
await page.waitForTimeout(3000)
// the class, not the case: no body of the physics world (but the floor under it) stands inside the spawned car's box
const inside = await room(`const seen = new Set(); const q = [[r, 0]]; let pw = null
  while (q.length && !pw) { const [o, depth] = q.shift(); if (!o || typeof o !== 'object' || seen.has(o) || depth > 5) continue; seen.add(o)
    try { if ('activeCount' in o && o.bodies instanceof Map) { pw = o; break } } catch {}
    for (const k of Object.keys(o)) { try { q.push([o[k], depth + 1]) } catch {} } }
  if (!pw) return 'no physics world'
  const box = (e) => { const b = e.body.GetWorldSpaceBounds(); return [b.mMin.GetX(), b.mMin.GetY(), b.mMin.GetZ(), b.mMax.GetX(), b.mMax.GetY(), b.mMax.GetZ()] }
  const cars = [...pw.bodies.values()].filter((e) => e.layer === 'vehicle')
  if (cars.length !== 1) return cars.length + ' vehicles in the world'
  const c = box(cars[0]); const SLACK = 0.02; const out = []
  for (const e of pw.bodies.values()) {
    // the car's own stand-in boxes (vehicleProxy) follow it inside its box by design
    if (e === cars[0] || e.layer === 'agent' || e.layer === 'vehicleProxy') continue
    const b = box(e)
    if (b[4] <= c[1] + 0.05) continue
    if (b[0] < c[3] - SLACK && c[0] < b[3] - SLACK && b[1] < c[4] - SLACK && c[1] < b[4] - SLACK && b[2] < c[5] - SLACK && c[2] < b[5] - SLACK) out.push(e.layer + ' ' + b.map((v) => v.toFixed(2)).join(','))
  }
  return out.length ? out.length + ' bodies inside the car: ' + out.slice(0, 5).join(' | ') : null`)
if (inside) {
  await browser.close()
  throw new Error(`car-fire: the scene put the car where something else stands (${inside})`)
}
const look = () => room('r.look([8, 4, 3], [8, 0.8, -4])')
await look()
await page.waitForTimeout(2000)
await room(`window.__ex = null; window.__frames = []
  const tick = () => { window.__frames.push(performance.now()); requestAnimationFrame(tick) }; requestAnimationFrame(tick)
  r.on('event', (e) => { for (const x of Array.isArray(e) ? e : [e]) if (x && x.type === 'explode' && window.__ex === null) { window.__ex = performance.now(); window.__exT = x.t } })`)
let cdp = null
if (process.env.PROFILE) {
  cdp = await page.context().newCDPSession(page)
  await cdp.send('Profiler.enable')
  await cdp.send('Profiler.setSamplingInterval', { interval: 500 })
  await cdp.send('Profiler.start')
}
// the owner's step: the improvised flamethrower on the car's door until the tank goes
await room('r.setTool("improvised_flamethrower")')
await page.waitForTimeout(800)
const t0 = Date.now()
// the flame until the car catches (the owner's: the seats 0.4 s into the flame), then nothing: the fire reaches the tank by itself, in the page's own frames
await room(`window.__lit = false; r.on('event', (e) => { for (const x of Array.isArray(e) ? e : [e]) if (x && x.type === 'ignite') window.__lit = true })`)
while (!(await room('return window.__lit || window.__ex !== null')) && Date.now() - t0 < 90000) {
  await room('r.look([5.4, 1.3, -3.4], [7.1, 0.7, -3.4]); r.use(0.05)')
  await page.waitForTimeout(30)
}
await room('r.setTool("hand")')
while ((await room('return window.__ex')) === null && Date.now() - t0 < 120000) await page.waitForTimeout(100)
if (cdp) {
  const exAt = await room('return window.__ex')
  const nowAt = await room('return performance.now()')
  await page.waitForTimeout(Math.max(0, exAt + Number(process.env.PROFILE) - nowAt))
  // the page's clock read before the stop: serialising the profile takes seconds, so the blast is placed from the profile's end by this distance
  const stopAt = await room('return performance.now()')
  const { profile } = await cdp.send('Profiler.stop')
  writeFileSync(join(outDir, `car-fire-${label}.cpuprofile`), JSON.stringify({ ...profile, exFromEndUs: Math.round((stopAt - exAt) * 1000) }))
  console.log('profile stopped at ex +', (stopAt - exAt).toFixed(0), 'ms')
}
await room('r.setTool("hand")')
await look()
const ex = await room('return window.__ex')
if (ex === null) throw new Error('no explosion in 90 s')
if (shots) {
  for (const [name, at] of [['blast', 400], ['fire', 2500], ['smoke', 9000]]) {
    const now = await room('return performance.now()')
    await page.waitForTimeout(Math.max(0, ex + at - now))
    await page.screenshot({ path: join(outDir, `car-fire-${label}-${name}.png`) })
  }
}
const nowAfter = await room('return performance.now()')
await page.waitForTimeout(Math.max(0, ex + 27600 - nowAfter))
const result = await room(`const f = window.__frames, ex = window.__ex
  const win = (a, b) => { const d = []; for (let i = 1; i < f.length; i++) if (f[i] >= ex + a && f[i] < ex + b) d.push(f[i] - f[i - 1]); d.sort((x, y) => x - y)
    const mean = d.reduce((s, x) => s + x, 0) / Math.max(1, d.length); return { frames: d.length, fps: +(d.length / ((b - a) / 1000)).toFixed(1), meanMs: +mean.toFixed(1), p95Ms: +(d[Math.floor(d.length * 0.95)] ?? 0).toFixed(1), maxMs: +(d[d.length - 1] ?? 0).toFixed(1) } }
  const exT = window.__exT ?? r.log.entries({ type: 'explode' }).at(-1)?.t
  const secs = r.log.entries({ type: 'perf_second' }).filter((e) => e.t >= exT - 3 && e.t <= exT + 28).map((e) => ({ dt: +(e.t - exT).toFixed(2), fps: e.data.fps, avgMs: e.data.avgMs, p95Ms: e.data.p95Ms, particles: e.data.particles, fires: e.data.fires }))
  const slow = r.log.entries({ type: 'slow_frame' }).filter((e) => e.t >= exT && e.t <= exT + 28).map((e) => ({ dt: +(e.t - exT).toFixed(2), work: e.data.workMs, phases: e.data.phases }))
  const before = win(-3000, 0)
  return { peak: win(0, 2500), long: win(2500, 27500), before, secs, slow }`)
writeFileSync(join(outDir, `car-fire-${label}.json`), JSON.stringify({ label, gpu, errors, ...result }, null, 1))
console.log(label, gpu, 'peak', JSON.stringify(result.peak), 'long', JSON.stringify(result.long), 'before', JSON.stringify(result.before), 'errors', errors.length)
await browser.close()
if (errors.length > 0) {
  console.error(`car-fire-perf-test: the page threw: ${errors.join('; ')}`)
  process.exit(1)
}
