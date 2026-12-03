// The owner's step (2026-12-02, docs/checklist-ajustes.md §3): an M32 round into the lawn at (-10.35, -5.88), then, once everything settles, prints from the rim in
// first and third person: the hole must stay in sight, the debris small, of the ground's colours, around it. Prints the pieces near the hole (count, biggest, colours).
// Outside CI (§9), in the daily run (tools/gpu/browser-checks.mjs); fails when the page throws or a piece by the hole is bigger than a clod. Run: node build.mjs && node crater-debris-shots.mjs [label] [outDir]; MODE=<explosion id> sets a blast off there instead of firing; X, Z move the spot.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const tag = process.argv[2] ?? 'daily'
const out = process.argv[3] ?? join(here, 'shots/crater-debris')
mkdirSync(out, { recursive: true })
const load = createRequire(import.meta.url)
// the daily run hands NODE_PATH to pnpm's playwright-core; a machine with playwright installed uses that
const { chromium } = /** @type {typeof import('playwright')} */ ((() => {
  try {
    return load('playwright')
  } catch {
    return load('playwright-core')
  }
})())
const base = pathToFileURL(join(here, 'dist/test-room.html')).href
const SPOT = [Number(process.env.X ?? -10.35), 0, Number(process.env.Z ?? -5.88)]
const browser = await chromium.launch({ args: ['--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu', '--no-sandbox'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
/** @type {string[]} */
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(`${base}?table=0&ui=0`, { timeout: 180000 })
await page.waitForFunction(() => window.__testRoom && typeof window.__testRoom.spawn === 'function', null, { timeout: 240000 })
await page.waitForTimeout(3000)
/** @param {string} code @param {unknown} [arg] */
const room = (code, arg) => page.evaluate(({ c, a }) => new Function('r', 'a', c)(window.__testRoom, a), { c: code, a: arg })
/** @param {string} name */
const shot = async (name) => {
  const path = join(out, `crater-${tag}-${name}.png`)
  await page.screenshot({ path, timeout: 60000 })
  console.log('saved', path)
}
const ground = await room('return { y: r.terrain.heightAt(a[0], a[2]), column: r.terrain.columnAt(a[0], a[2]) }', SPOT)
console.log('ground at spot', JSON.stringify(ground))
// the owner fired the M32 from a few metres off, down at the ground
const MODE = process.env.MODE ?? 'fire'
if (MODE === 'fire') {
  await room('r.setTool("m32_mgl")')
  await room('r.look(a.eye, a.target)', { eye: [SPOT[0] + 4.5, 1.65, SPOT[2] + 4.5], target: [SPOT[0], ground.y, SPOT[2]] })
  await page.waitForTimeout(1500)
  await room('r.waitUntilReady(3)')
  await room('r.use()')
} else {
  await room('r.blastAt(a.id, a.at)', { id: MODE, at: [SPOT[0], ground.y + 0.045, SPOT[2]] })
}
await page.waitForTimeout(9000)
const counts = await room(`const v = r.renderer.vfx
  const chunks = v.pools().chunks.items
  const near = chunks.filter((c) => Math.hypot(c.x - a[0], c.z - a[2]) < 2.2)
  let low = { y: Infinity, x: a[0], z: a[2] }
  for (let dx = -1.5; dx <= 1.5; dx += 0.05) for (let dz = -1.5; dz <= 1.5; dz += 0.05) { const y = r.terrain.heightAt(a[0] + dx, a[2] + dz); if (y < low.y) low = { y, x: a[0] + dx, z: a[2] + dz } }
  return { chunks: chunks.length, near: near.length, biggest: Math.max(0, ...near.map((c) => Math.max(c.sx, c.sy, c.sz))), resting: near.filter((c) => c.rest).length, low,
    colors: [...new Set(near.map((c) => c.color.map((x) => x.toFixed(2)).join(',')))].slice(0, 8) }`, SPOT)
console.log('chunks', JSON.stringify(counts))
// GROUND_PIECE_MAX_SIDE (game-vfx): no piece by the hole bigger than a clod
const MAX_SIDE = 0.14
if (counts.biggest > MAX_SIDE + 1e-6) errors.push(`a piece ${counts.biggest.toFixed(2)} m across by the hole (at most ${MAX_SIDE} m)`)
const centre = [counts.low.x, SPOT[1], counts.low.z]
// first person: standing at the rim, looking down into the hole as in the owner's print
await room('r.setCameraMode("first")')
await room('r.look(a.eye, a.target)', { eye: [centre[0] + 1.7, ground.y + 1.65, centre[2] + 1.7], target: [centre[0], ground.y - 0.2, centre[2]] })
await page.waitForTimeout(1200)
await shot('1st')
await room('r.setCameraMode("third")')
await room('r.look(a.eye, a.target)', { eye: [centre[0] + 2.2, ground.y + 1.65, centre[2] + 2.2], target: [centre[0], ground.y - 0.2, centre[2]] })
await page.waitForTimeout(1500)
await shot('3rd')
await browser.close()
if (errors.length > 0) {
  console.error(`crater-debris-shots: the page threw: ${errors.join('; ')}`)
  process.exit(1)
}
