// The controls of the physical-fall page (poc/queda-fisica, `?queda=fisica`): keys and bench buttons that shove, blast, switch conscious/limp and set how many bodies fall together,
// and the numbers on the bench (ragdoll physics ms mean and p95, frame ms, fps, active bodies). Presses 2 (4 bodies) and Up (a shove from the front), lets the bodies fall, and prints the page
// with its panels. Checks: 4 bodies, all in the ragdoll after the shove, the physics window read, 16 bodies and back to 1 leave nothing behind. Print: .omc/queda-fisica/controles/ (or QUEDA_FISICA_OUT).
// Run: node build.mjs && node queda-fisica-controles.mjs. Software GL, file:// with the network blocked.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.QUEDA_FISICA_OUT ? join(process.env.QUEDA_FISICA_OUT, 'controles') : resolve(here, '../../.omc/queda-fisica/controles')
if (!existsSync(page)) {
  console.log('queda-fisica-controles: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('queda-fisica-controles: playwright not found: skipped')
  process.exit(0)
}

const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=queda_fisica_area&queda=fisica' })
const { page: tab } = opened
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)
/** @param {boolean} ok @param {string} what */
const check = (ok, what) => {
  if (!ok) throw new Error(`queda-fisica-controles: ${what}`)
  console.log(`queda-fisica-controles: ok - ${what}`)
}
const api = () => run(() => {
  const q = /** @type {any} */ (window).__quedaFisica
  return { bodies: q.bodies, state: q.state, time: q.time, stats: q.stats }
})

try {
  await tab.waitForFunction(() => /** @type {any} */ (window).__quedaFisica?.ready === true, null, { timeout: 120000 })
  await run(() => /** @type {any} */ (window).__testRoom.setCameraMode('first'))
  if (await run(() => Boolean(document.querySelector('.tr-keys.open')))) await tab.keyboard.press('F1')
  // 4 bodies with the key 2, then a shove from the front with Up: every body falls together
  await tab.keyboard.press('Digit2')
  check((await api()).bodies === 4, 'key 2: 4 bodies')
  await tab.keyboard.press('ArrowUp')
  await tab.waitForFunction(() => /** @type {any} */ (window).__quedaFisica.time > 0.6, null, { timeout: 120000, polling: 'raf' })
  const fallen = await api()
  check(fallen.stats.active === 4, `all 4 bodies in the ragdoll after the shove (${fallen.stats.active})`)
  check(fallen.stats.physicsMean > 0 && fallen.stats.physicsP95 >= fallen.stats.physicsMean, `physics ms read: mean ${fallen.stats.physicsMean.toFixed(2)} p95 ${fallen.stats.physicsP95.toFixed(2)}`)
  check(fallen.stats.frameMs > 0 && fallen.stats.fps > 0, `frame ${fallen.stats.frameMs.toFixed(1)} ms, ${fallen.stats.fps.toFixed(0)} fps`)
  // let the metrics panel sample (4 Hz) and draw before the print
  await tab.waitForTimeout(1500)
  // the whole row of 4 bodies in view (the first-person camera of the room does not follow the bench's look)
  await run(() => /** @type {any} */ (window).__testRoom.setDebugCamera({ position: [7.8, 6, 0.5], target: [-2.7, 0.5, 0], fov: 55 }))
  await run(() => { /** @type {any} */ (window).__shotFrame = /** @type {any} */ (window).__testRoom.webgl?.info.render.frame ?? 0 })
  await tab.waitForFunction(() => { const w = /** @type {any} */ (window); return !w.__testRoom.webgl || w.__testRoom.webgl.info.render.frame >= w.__shotFrame + 3 }, null, { timeout: 30000, polling: 100 })
  check((await run(() => document.querySelector('[data-testid="queda-fisica-numbers"]')?.textContent ?? '')).includes('fps'), 'the numbers are on the screen')
  await tab.screenshot({ path: join(out, 'empurrao-4-corpos.png') })
  // limp (0) and the blast (Enter), then 16 bodies (4), then back to 1: the bodies that leave take their ragdolls with them
  await tab.keyboard.press('Digit0')
  await tab.keyboard.press('ArrowRight')
  check((await api()).stats.active === 4, 'limp shove from the side: 4 bodies in the ragdoll')
  await tab.keyboard.press('Enter')
  check((await api()).stats.active === 4, 'blast: 4 bodies in the ragdoll')
  await tab.keyboard.press('Digit4')
  check((await api()).bodies === 16, 'key 4: 16 bodies')
  await tab.keyboard.press('ArrowDown')
  const sixteen = (await api()).stats
  check(sixteen.active + sixteen.clip === 16 && sixteen.active <= 8, `shove from behind: 16 bodies down, ${sixteen.active} in physics (the nearest, at most 8) and ${sixteen.clip} by clip`)
  await tab.keyboard.press('Digit1')
  const back = await api()
  check(back.bodies === 1 && back.stats.active === 0, 'key 1: back to 1 body, standing, the others out of the world')
  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`queda-fisica-controles: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  console.log(`queda-fisica-controles: print in ${out}`)
} finally {
  await opened.browser.close()
}
