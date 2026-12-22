// The objects of the lot the interactables kit draws (a barbecue, a laundry tub, a kennel, a bin) shot and blown up in the real room (CLAUDE.md §9: by hand, never in CI),
// on the street of `?street=1`, in first person: 8 rounds of 7.62 at each, the hits they get from the world, a C4 beside it, and shots/lot-objetos-*.png before and after.
// Run: node build.mjs && node lot-objects-test.mjs
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)
const { chromium } = /** @type {typeof import('playwright')} */ (['playwright', 'playwright-core'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean))
const shots = join(here, 'shots')
mkdirSync(shots, { recursive: true })

/** @typedef {[number, number, number]} V3 */
/** The objects as the room places the seed-1 house (turned 180 degrees about its middle): the piece, its centre on the floor, and the side the shooter stands on. @type {{ name: string, part: string, at: [number, number], from: [number, number] }[]} */
const OBJECTS = [
  { name: 'churrasqueira', part: 'lot_object:bbq:backyard.bbq@front', at: [0, -5.93], from: [0, -3.4] },
  { name: 'tanque', part: 'lot_object:utility_sink:backyard.tub', at: [-3.11, -5.85], from: [-3.11, -3.4] },
  { name: 'casinha', part: 'lot_object:dog_house:backyard.doghouse', at: [6.22, -10.63], from: [6.22, -8.2] },
  { name: 'lixeira', part: 'lot_object:wheelie_bin:backyard.bin', at: [0, -10.68], from: [0, -8.2] },
]

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1100, height: 800 } })
/** @type {string[]} */
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(`${pathToFileURL(join(here, 'dist/sala-casas.html')).href}?street=1&cam=first&arena=40`, { timeout: 180000 })
await page.waitForFunction(() => window.__floorplanReport, null, { timeout: 300000 })
await page.waitForTimeout(15000)
await page.evaluate(() => {
  const canvas = document.querySelector('canvas')
  for (const el of document.body.querySelectorAll('*')) if (canvas && el !== canvas && !el.contains(canvas)) /** @type {HTMLElement} */ (el).style.visibility = 'hidden'
})

/** @type {string[]} */
const failures = []
/** @param {unknown} ok @param {string} label @param {unknown} [data] */
const check = (ok, label, data) => {
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${label}${data === undefined ? '' : ` ${JSON.stringify(data)}`}`)
  if (!ok) failures.push(label)
}
/** @param {string} name @param {number[]} eye @param {number[]} at */
const shot = async (name, eye, at) => {
  await page.evaluate(([e, a]) => window.__testRoom.look(/** @type {V3} */ (e), /** @type {V3} */ (a)), [eye, at])
  await page.waitForTimeout(1500)
  await page.screenshot({ path: join(shots, `lot-objetos-${name}.png`), timeout: 240000 })
}
/** Whether a ray at knee to chest height, from each side, still finds the piece. @param {string} part @param {[number, number]} at */
const stands = (part, at) =>
  page.evaluate(([id, p]) => {
    const w = window.__testRoom.world
    for (const y of [0.4, 0.7, 1.0, 1.4]) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (String(w.raycast([p[0] - dx * 1.2, y, p[1] - dz * 1.2], [dx, 0, dz], 1.2)?.part) === id) return true
    return false
  }, /** @type {[string, [number, number]]} */ ([part, at]))

for (const object of OBJECTS) {
  const [x, z] = object.at
  const dir = Math.sign(z - object.from[1])
  const eye = [object.from[0], 1.5, object.from[1]]
  check(await stands(object.part, object.at), `${object.name}: the world has it before the shots`)
  await shot(`${object.name}-antes`, eye, [x, 0.6, z])
  const tally = await page.evaluate(([p, d, id]) => {
    /** @type {Record<string, number>} */
    const events = {}
    let hitsOnIt = 0
    for (let i = 0; i < 8; i++) {
      const hits = window.__testRoom.world.shoot([p[0] + 0.05 * ((i % 4) - 1.5), 0.5 + 0.1 * (i % 3), p[1] - d * 2.4], [0, 0, d], 2000, 7.62, 'test')
      for (const h of hits.filter((hit) => hit.part === id)) { hitsOnIt++; for (const e of h.events ?? []) events[e.type] = (events[e.type] ?? 0) + 1 }
    }
    return { hitsOnIt, events }
  }, /** @type {[[number, number], number, string]} */ ([object.at, dir, object.part]))
  check(tally.hitsOnIt > 0 && Object.keys(tally.events).length > 0, `${object.name}: the rounds hit it and the world answers with events`, tally)
  await page.waitForTimeout(4000)
  await shot(`${object.name}-tiros`, eye, [x, 0.6, z])
  await page.evaluate(([p]) => window.__testRoom.blastAt('c4', [p[0], 0.4, p[1]]), /** @type {[[number, number]]} */ ([object.at]))
  await page.waitForTimeout(9000)
  check(!(await stands(object.part, object.at)), `${object.name}: the blast takes it away`)
  await shot(`${object.name}-explosao`, eye, [x, 0.6, z])
}
check(errors.length === 0, 'no error in the page', errors.slice(0, 3))
await browser.close()
if (failures.length) { console.log(`${failures.length} failed`); process.exit(1) }
console.log('ok')
