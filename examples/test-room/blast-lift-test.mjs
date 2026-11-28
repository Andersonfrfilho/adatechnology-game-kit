// A motorcycle, a car and a bus thrown up by a tank blast in the real room (spec H3, 2026-11-28): the rise comes from the wave on the floor and the body's mass, on the
// engine's body. Two rounds: the same 1.2 MJ charge under each, then each on its own tank (the diesel bus has none). Saves shots/blast-lift-*.png and prints the peak
// rise of each body. Outside CI (CLAUDE.md §9).
// Run: node build.mjs && node blast-lift-test.mjs [url] [prefix]
import { createRequire } from 'node:module'
import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const { chromium } = /** @type {typeof import('playwright')} */ (createRequire(import.meta.url)('playwright'))
const shots = join(here, 'shots')
mkdirSync(shots, { recursive: true })
const base = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : pathToFileURL(join(here, 'dist/test-room.html')).href
const prefix = process.argv[3] ?? 'blast-lift'
const out = process.env.OUT

const VEHICLES = [
  { id: 'sport_bike', at: [-6, 0, 9] },
  { id: 'sedan', at: [-1.5, 0, 9] },
  { id: 'city_bus', at: [5.5, 0, 9] },
]
/** A car's 55 l of petrol going up. */
const SAME_CHARGE = 1.2e6
/** Seconds after the blast the print is taken: a car leaving at 3 m/s is near the top of its rise. */
const PEAK_SECONDS = 0.3

const browser = await chromium.launch({ args: ['--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu', '--no-sandbox'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 })
/** @type {string[]} */
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(`${base}?table=0&ui=0`, { timeout: 180000 })
await page.waitForFunction(() => window.__testRoom && typeof window.__testRoom.spawn === 'function', null, { timeout: 240000 })
await page.waitForTimeout(2000)
/** @param {string} code @param {unknown} [arg] */
const room = (code, arg) => page.evaluate(({ c, a }) => new Function('r', 'a', c)(window.__testRoom, a), { c: code, a: arg })
const shot = async (/** @type {string} */ name) => {
  const path = join(shots, `${prefix}-${name}.png`)
  await page.screenshot({ path, timeout: 60000 })
  if (out) copyFileSync(path, join(out, `${prefix}-${name}.png`))
  console.log('saved', path)
}

/** @param {string} round @param {number | undefined} energy */
async function trial(round, energy) {
  await room('r.clear()')
  for (const v of VEHICLES) await room('r.spawn(a.id, a.at, 0)', v)
  await room('r.look([0, 1.7, 1], [0, 0.9, 9])')
  // the bodies are built once the hulls are planned, then settle on their tyres
  await page.waitForFunction((ids) => {
    const list = window.__testRoom.spawned().filter((o) => ids.includes(o.itemId))
    return list.length === ids.length && list.every((o) => o.root.userData.physicalCar?.isBuilt?.())
  }, VEHICLES.map((v) => v.id), { timeout: 120000 })
  await page.waitForTimeout(5000)
  await room(`const ids = a.ids
    window.__lift = ids.map((id) => { const o = r.spawned().find((s) => s.itemId === id); o.root.updateMatrixWorld(true); return { id, root: o.root, rest: o.root.getWorldPosition(new o.root.position.constructor()).y, peak: 0 } })
    const track = () => { for (const e of window.__lift) { const y = e.root.getWorldPosition(new e.root.position.constructor()).y; e.peak = Math.max(e.peak, y - e.rest) } window.__liftFrame = requestAnimationFrame(track) }
    track()
    for (const e of window.__lift) { const c = e.root.userData.vehicle; e.root.userData.kit.explode(c, { now: true, skipBlastEffect: true, ...(a.energy !== undefined ? { energy: a.energy } : {}) }) }`, { ids: VEHICLES.map((v) => v.id), energy })
  await page.waitForTimeout(PEAK_SECONDS * 1000)
  await room('r.pause()')
  await shot(round)
  await room('r.resume()')
  await page.waitForTimeout(4000)
  const peaks = await room('cancelAnimationFrame(window.__liftFrame); return window.__lift.map((e) => ({ id: e.id, peak: +e.peak.toFixed(3), speed: +(e.root.userData.vehicle.blast?.lift?.speed ?? 0).toFixed(2), energy: e.root.userData.vehicle.blast?.energy ?? 0 }))')
  console.log(round, JSON.stringify(peaks))
  return peaks
}

const same = await trial('same-charge', SAME_CHARGE)
const own = await trial('own-tank', undefined)
console.log(JSON.stringify({ name: 'blast-lift', same, own, errors }))
await browser.close()
