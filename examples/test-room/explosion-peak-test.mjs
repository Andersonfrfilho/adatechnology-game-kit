// The owner's rule (2026-12-03): an explosion holds 60 fps also at its peak (every frame <= 16.7 ms). One page per kind: `car` (the owner's step: the improvised
// flamethrower on the sedan's door until its tank goes, as car-fire-perf-test.mjs), `gas` (a P13 propane bottle shot with a pistol: leak, torch, blast) and
// `grenade` (an M67 at the same spot). Frame times from the page's own requestAnimationFrame: the peak (0..2.5 s after the blast), its 5 worst frames, and the
// room log's slow frames (systems, phases, shaders compiled) in the peak. PROFILE=<ms> records a CPU profile from just before the blast to blast + ms.
// Outside CI (§9): measure with the page rebuilt and the measure lock held.
// Run: node build.mjs && node explosion-peak-test.mjs <car|gas|grenade> [label] [outDir] [page]
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const [kind = 'grenade', labelArg, outArg, pageArg] = process.argv.slice(2)
if (!['car', 'gas', 'grenade'].includes(kind)) throw new Error(`explosion-peak-test: unknown kind ${kind} (car, gas, grenade)`)
const page_ = pageArg ?? join(here, 'dist/test-room.html')
const label = labelArg ?? 'run'
const outDir = outArg ?? join(here, 'shots/explosion-peak')
const load = createRequire(import.meta.url)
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
// the work of each frame: every requestAnimationFrame callback of the page timed, summed per animation frame (main-thread CPU, the GPU wait inside gl calls included)
await page.addInitScript(() => {
  const raf = window.requestAnimationFrame.bind(window)
  /** @type {Array<[number, number]>} */
  const work = []
  let frameAt = -1
  Object.assign(window, { __work: work })
  window.requestAnimationFrame = (cb) => raf((ts) => {
    const start = performance.now()
    try {
      cb(ts)
    } finally {
      const ms = performance.now() - start
      if (ts !== frameAt) {
        frameAt = ts
        work.push([start, ms])
      } else work[work.length - 1][1] += ms
      if (work.length > 20000) work.splice(0, 10000)
    }
  })
})
/** @type {string[]} */
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(`${pathToFileURL(resolve(page_)).href}?table=0&ui=0`, { timeout: 180000 })
await page.waitForFunction(() => window.__testRoom && typeof window.__testRoom.spawn === 'function', null, { timeout: 240000 })
await page.waitForTimeout(3000)
/** @param {string} code @param {unknown} [arg] */
const room = (code, arg) => page.evaluate(({ c, a }) => new Function('r', 'a', c)(window.__testRoom, a), { c: code, a: arg })
const gpu = await room('const g = r.log.entries({ type: "gpu" })[0]; return g ? g.text : null')
if (!gpu || /swiftshader|llvmpipe|software/i.test(gpu)) {
  await browser.close()
  throw new Error(`explosion-peak-test: software GL (${gpu}): not a measurement`)
}
const AT = [8, 0, -4]
if (kind === 'car') await room(`r.spawn("sedan", ${JSON.stringify(AT)}, 0)`)
if (kind === 'gas') await room(`r.spawn("world_propane_p13", ${JSON.stringify(AT)}, 0)`)
await page.waitForTimeout(3000)
const look = () => room(`r.look([8, 4, 3], ${JSON.stringify([AT[0], 0.8, AT[2]])})`)
await look()
await page.waitForTimeout(2000)
await room(`window.__ex = null; window.__frames = []
  const tick = () => { window.__frames.push(performance.now()); requestAnimationFrame(tick) }; requestAnimationFrame(tick)
  r.on('event', (e) => { for (const x of Array.isArray(e) ? e : [e]) if (x && x.type === 'explode' && window.__ex === null) { window.__ex = performance.now(); window.__exT = x.t } })`)
const cdp = await page.context().newCDPSession(page)
const profileMs = Number(process.env.PROFILE ?? 0)
const startProfile = async () => {
  if (!profileMs) return
  await cdp.send('Profiler.enable')
  await cdp.send('Profiler.setSamplingInterval', { interval: 200 })
  await cdp.send('Profiler.start')
}
const t0 = Date.now()
if (kind === 'car') {
  await room('r.setTool("improvised_flamethrower")')
  await page.waitForTimeout(800)
  await room(`window.__lit = false; r.on('event', (e) => { for (const x of Array.isArray(e) ? e : [e]) if (x && x.type === 'ignite') window.__lit = true })`)
  while (!(await room('return window.__lit || window.__ex !== null')) && Date.now() - t0 < 90000) {
    await room('r.look([5.4, 1.3, -3.4], [7.1, 0.7, -3.4]); r.use(0.05)')
    await page.waitForTimeout(30)
  }
  await room('r.setTool("hand")')
  await look()
  await startProfile()
} else if (kind === 'gas') {
  await room('r.setTool("glock_17")')
  await page.waitForTimeout(800)
  await startProfile()
  for (let i = 0; i < 6 && (await room('return window.__ex')) === null; i++) {
    await room(`r.look([8, 1.2, 0], ${JSON.stringify([AT[0], 0.35, AT[2]])}); r.use(0.05)`)
    await page.waitForTimeout(700)
  }
  await room('r.setTool("hand")')
  await look()
} else {
  await startProfile()
  await page.waitForTimeout(300)
  // the room's blastAt logs an action, not a world event: the blast's clock opens right before the call
  // inside an animation frame, as a fuse running out in the game: its cost is that frame's work
  await room(`window.__ok = null; requestAnimationFrame(() => { window.__ex = performance.now(); window.__exT = undefined; window.__ok = r.blastAt('m67', ${JSON.stringify(AT)}) })`)
  await page.waitForFunction(() => Reflect.get(window, '__ok') !== null, null, { timeout: 30000 })
  if (!(await room('return window.__ok'))) throw new Error('explosion-peak-test: blastAt m67 refused')
}
while ((await room('return window.__ex')) === null && Date.now() - t0 < 120000) await page.waitForTimeout(100)
const ex = await room('return window.__ex')
if (ex === null) {
  await browser.close()
  throw new Error(`explosion-peak-test: no explosion (${kind}) in 120 s; errors: ${errors.join('; ')}`)
}
if (profileMs) {
  const nowAt = await room('return performance.now()')
  await page.waitForTimeout(Math.max(0, ex + profileMs - nowAt))
  const stopAt = await room('return performance.now()')
  const { profile } = await cdp.send('Profiler.stop')
  writeFileSync(join(outDir, `peak-${kind}-${label}.cpuprofile`), JSON.stringify({ ...profile, exFromEndUs: Math.round((stopAt - ex) * 1000) }))
}
const nowAfter = await room('return performance.now()')
await page.waitForTimeout(Math.max(0, ex + 6000 - nowAfter))
await page.screenshot({ path: join(outDir, `peak-${kind}-${label}.png`) })
const result = await room(`const f = window.__frames, ex = window.__ex
  const win = (a, b) => { const d = []; for (let i = 1; i < f.length; i++) if (f[i] >= ex + a && f[i] < ex + b) d.push(+(f[i] - f[i - 1]).toFixed(1)); const s = [...d].sort((x, y) => x - y)
    const mean = s.reduce((t, x) => t + x, 0) / Math.max(1, s.length); return { frames: s.length, fps: +(s.length / ((b - a) / 1000)).toFixed(1), meanMs: +mean.toFixed(1), p95Ms: s[Math.floor(s.length * 0.95)] ?? 0, maxMs: s[s.length - 1] ?? 0, worst5: s.slice(-5).reverse(), over16: s.filter((x) => x > 16.7).length } }
  const exT = window.__exT ?? r.log.entries({ type: 'explode' }).at(-1)?.t
  const slow = r.log.entries({ type: 'slow_frame' }).filter((e) => e.t >= exT - 0.1 && e.t <= exT + 2.6).map((e) => ({ dt: +(e.t - exT).toFixed(2), ...e.data }))
  const busy = (a, b) => { const d = window.__work.filter(([at, ms]) => at + ms >= ex + a && at < ex + b).map(([, ms]) => +ms.toFixed(1)); const s = [...d].sort((x, y) => x - y)
    return { frames: s.length, meanMs: +(s.reduce((t, x) => t + x, 0) / Math.max(1, s.length)).toFixed(1), p95Ms: s[Math.floor(s.length * 0.95)] ?? 0, maxMs: s[s.length - 1] ?? 0, worst5: s.slice(-5).reverse(), over16: s.filter((x) => x > 16.7).length, first10: d.slice(0, 10) } }
  // each frame's work in the peak, [start - blast, ms]: what a CPU profile's samples are summed over (cpu-per-frame.mjs)
  const framesPeak = window.__work.filter(([at, ms]) => at + ms >= ex && at < ex + 2500).map(([at, ms]) => [+(at - ex).toFixed(2), +ms.toFixed(2)])
  return { peak: win(0, 2500), after: win(2500, 6000), before: win(-3000, 0), workPeak: busy(0, 2500), workAfter: busy(2500, 6000), slow, framesPeak }`)
writeFileSync(join(outDir, `peak-${kind}-${label}.json`), JSON.stringify({ kind, label, gpu, errors, ...result }, null, 1))
console.log(kind, label, gpu, '\n interval peak', JSON.stringify(result.peak), '\n work peak', JSON.stringify(result.workPeak), '\n work after', JSON.stringify(result.workAfter), '\n errors', errors.length)
await browser.close()
if (errors.length > 0) {
  console.error(`explosion-peak-test: the page threw: ${errors.join('; ')}`)
  process.exit(1)
}
