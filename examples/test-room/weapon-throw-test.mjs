// G throws the weapon in the hand (owner, 2026-12-07: G did nothing with a pistol or the vz. 61 drawn from the hotbar), in the real room, first and third person: the hand
// carries the weapon forward and lets go, the weapon flies as its world object, lies on the floor and, picked up again, comes back with the rounds it had.
// Prints the checks and saves `<out>/throw-<weapon>-<mode>-<n>.png`.
// Run: node build.mjs && node weapon-throw-test.mjs <url> [out]   (outside CI, CLAUDE.md §9)
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)
const { chromium } = /** @type {typeof import('playwright')} */ (require(process.env.PLAYWRIGHT_MODULE ?? 'playwright'))
const base = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : pathToFileURL(join(here, 'dist/test-room.html')).href
const out = process.argv[3] ?? join(here, 'shots')
mkdirSync(out, { recursive: true })

const browser = await chromium.launch({ args: ['--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu', '--no-sandbox'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
/** @type {string[]} */
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(`${base}?table=0&ui=0`, { timeout: 180000 })
await page.waitForFunction(() => window.__testRoom && typeof window.__testRoom.spawn === 'function', null, { timeout: 240000 })
await page.waitForTimeout(3000)

/** @type {string[]} */
const failures = []
const check = (/** @type {unknown} */ ok, /** @type {string} */ label) => {
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${label}`)
  if (!ok) failures.push(label)
}
/** Runs `code` with the room as `r` and `arg` as `a`. */
const room = (/** @type {string} */ code, /** @type {unknown} */ arg = undefined) => page.evaluate(({ c, a }) => new Function('r', 'a', c)(window.__testRoom, a), { c: code, a: arg })
const tap = async (/** @type {string} */ code) => {
  await page.keyboard.down(code)
  await page.waitForTimeout(40)
  await page.keyboard.up(code)
}

for (const weapon of ['glock_17', 'vz61']) {
  for (const mode of /** @type {const} */ (['first', 'third'])) {
    const name = (/** @type {string} */ step) => join(out, `throw-${weapon}-${mode}-${step}.png`)
    console.log(`--- ${weapon}, ${mode} person`)
    await room('r.clear(); r.setSlowMotion(false); r.setDebugCamera(null); r.setCameraMode(a.mode); r.look([0, 1.65, 3], [0, 1.4, -2]); r.setTool(a.weapon)', { mode, weapon })
    await page.waitForTimeout(1200)
    for (let shot = 0; shot < 3; shot++) {
      await room('r.use()')
      await page.waitForTimeout(350)
    }
    await page.waitForTimeout(800)
    const rounds = await room('return r.tool.ammo')
    check(await room('return r.tool.def.id') === weapon, `${weapon} ${mode}: the weapon is in hand with ${rounds} rounds`)
    // third person: from the side, the whole body and the throw in the frame
    if (mode === 'third') await room('r.setDebugCamera({ position: [2.6, 1.6, 2.4], target: [0, 1.1, 1.4] })')
    await room('r.setSlowMotion(true)')
    await page.waitForTimeout(300)
    await page.screenshot({ path: name('0-in-hand') })
    await tap('KeyG')
    for (let frame = 1; frame <= 5; frame++) {
      await page.waitForTimeout(260)
      await page.screenshot({ path: name(`${frame}-throw`) })
    }
    await room('r.setSlowMotion(false)')
    await page.waitForTimeout(2500)
    const thrown = await room('const e = r.log.entries().filter((x) => x.type === "throw").at(-1); return e ? { objectId: e.objectId, data: e.data } : null')
    check(thrown?.data?.weapon === weapon && thrown?.data?.rounds === rounds, `${weapon} ${mode}: G threw it with its ${rounds} rounds (${JSON.stringify(thrown?.data)})`)
    check(await room('return r.tool.def.category') === 'hand', `${weapon} ${mode}: the hand is free`)
    if (!thrown?.objectId) continue
    // where it lies: a point of it seen from above (it lies on its side), the eye 0.7 m back from it
    const top = await room(`const at = r.world.state(a).position; for (const dx of [0, -0.05, 0.05, -0.1, 0.1, -0.15, 0.15]) for (const dz of [0, -0.05, 0.05, -0.1, 0.1, -0.15, 0.15]) { const hit = r.world.raycast([at[0] + dx, 1.5, at[2] + dz], [0, -1, 0], 3); if (hit && hit.object === a) return hit.point } return null`, thrown.objectId)
    check(top, `${weapon} ${mode}: it lies on the floor as its world object`)
    if (!top) continue
    if (mode === 'third') await room('r.setDebugCamera({ position: [a[0] + 1.2, 1.2, a[2] + 1.4], target: a })', top)
    await room('r.look([a[0], 1.65, a[2] + 0.7], a)', top)
    await page.waitForTimeout(900)
    await page.screenshot({ path: name('6-on-the-floor') })
    // the aim takes it from the eye (the shoulder view's ray runs past it), as hands-test does; then the view of this run again
    await room('r.setCameraMode("first"); r.look([a[0], 1.65, a[2] + 0.7], a)', top)
    await page.waitForTimeout(400)
    await room('r.grab()')
    await room('r.setCameraMode(a)', mode)
    await page.waitForTimeout(1200)
    const back = await room('return { id: r.tool.def.id, ammo: r.tool.ammo }')
    check(back.id === weapon && back.ammo === rounds, `${weapon} ${mode}: picked up again, in hand with ${back.ammo} rounds (thrown with ${rounds})`)
    await room('r.look([a[0], 1.65, a[2] + 0.7], [a[0], 1.3, a[2] - 3])', top)
    await page.waitForTimeout(900)
    await page.screenshot({ path: name('7-picked-up') })
  }
}

check(errors.length === 0, `no page errors (${errors.slice(0, 3).join(' | ')})`)
await browser.close()
console.log(failures.length ? `${failures.length} failed` : 'all passed')
process.exit(failures.length ? 1 : 0)
