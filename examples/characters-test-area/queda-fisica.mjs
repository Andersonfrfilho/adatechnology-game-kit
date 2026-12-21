// The physical-fall prototype (poc/queda-fisica, page `?queda=fisica`): an adult mannequin drawn from an active ragdoll in the room's Jolt world, recorded in the browser at each
// moment of two falls (CLAUDE.md §5), in a close third person and from the side: a hard shove at the chest (conscious, the hands toward the fall, the chin in) and a blast
// (`blast-knock`: thrown, out cold, then up). Moments: impact, in the air, touching the floor, at rest, getting up (the get-up clip nearest the pose it came to rest in), standing.
// Prints and index.json (the fall's numbers at each print) go to .omc/queda-fisica/shots (or QUEDA_FISICA_OUT), with sheet.png of them all. QUEDA_FISICA_CUSTO=1 also runs the cost
// bench in node (queda-fisica-custo.mjs). Run: node build.mjs && node queda-fisica.mjs. Software GL, file:// with the network blocked.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.QUEDA_FISICA_OUT ?? resolve(here, '../../.omc/queda-fisica/shots')
if (process.env.QUEDA_FISICA_CUSTO) await import('./queda-fisica-custo.mjs')
if (!existsSync(page)) {
  console.log('queda-fisica: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('queda-fisica: playwright not found: skipped')
  process.exit(0)
}

const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=queda_fisica_area&queda=fisica' })
const { page: tab } = opened
/** @type {{ file: string, note: string, numbers: unknown }[]} */
const prints = []
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)
const resume = () => run(() => /** @type {any} */ (window).__testRoom.resume())
/** Waits for `test` (run in the page each frame) and holds the room there. @param {(...args: any[]) => any} test @param {any} [arg] @param {number} [timeout] */
const until = (test, arg, timeout = 120000) =>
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
/** What the fall is doing now. */
const numbers = () =>
  run(() => {
    const q = /** @type {any} */ (window).__quedaFisica
    return { state: q.state, t: Math.round(q.time * 100) / 100, metrics: q.metrics }
  })
/** The two views of a moment: a close third person (in front and above, off to the side) and the side, both on where the body falls (-z); the room's table stands at x 2.5 m, so they stay this side of it. */
const VIEWS = /** @type {const} */ ([
  ['3p', { position: [1.5, 2.0, 2.3], target: [0, 0.5, -0.7], fov: 55 }],
  ['lado', { position: [1.9, 0.8, -0.8], target: [0, 0.4, -0.8], fov: 72 }],
])
/** @param {string} fall @param {string} moment @param {string} note */
const moment = async (fall, moment, note) => {
  const read = await numbers()
  for (const [view, camera] of VIEWS) {
    await run((c) => /** @type {any} */ (window).__testRoom.setDebugCamera(c), camera)
    // the held room still draws, but software GL draws about two frames a second: wait for three frames past the camera change
    await run(() => { /** @type {any} */ (window).__shotFrame = /** @type {any} */ (window).__testRoom.webgl?.info.render.frame ?? 0 })
    await tab.waitForFunction(() => { const w = /** @type {any} */ (window); return !w.__testRoom.webgl || w.__testRoom.webgl.info.render.frame >= w.__shotFrame + 3 }, null, { timeout: 30000, polling: 100 })
    const file = `${fall}-${moment}-${view}.png`
    await tab.screenshot({ path: join(out, file) })
    prints.push({ file, note, numbers: read })
    console.log(`queda-fisica: ${file} — ${note} ${read.state} t=${read.t}`)
  }
}
/** The six moments of one fall, the room held at each. @param {string} fall @param {string} name */
const record = async (fall, name) => {
  await until((w) => w.__quedaFisica.time > 0.02)
  await moment(fall, '1impacto', `${name}: the hit`)
  await resume()
  await until((w) => w.__quedaFisica.time > 0.3)
  await moment(fall, '2ar', `${name}: in the air / falling`)
  await resume()
  await until((w) => w.__quedaFisica.time > 0.55)
  await moment(fall, '3chao', `${name}: touching the floor`)
  await resume()
  await until((w) => w.__quedaFisica.state === 'recovering')
  await moment(fall, '4assentado', `${name}: at rest, the get-up clip chosen`)
  await resume()
  await until((w) => w.__quedaFisica.state === 'clip')
  await resume()
  await tab.waitForTimeout(1500)
  await until((w) => w.__quedaFisica.state === 'clip')
  await moment(fall, '5levantando', `${name}: getting up`)
  await resume()
  await until((w) => w.__quedaFisica.state === 'standing')
  await moment(fall, '6de-pe', `${name}: standing`)
  await resume()
}

try {
  await tab.waitForFunction(() => /** @type {any} */ (window).__quedaFisica?.ready === true, null, { timeout: 120000 })
  await run(() => /** @type {any} */ (window).__testRoom.setCameraMode('first'))
  // the prints show the body only: the key legend closed (F1) and every panel hidden (all that is not the canvas or holds it)
  if (await run(() => Boolean(document.querySelector('.tr-keys.open')))) await tab.keyboard.press('F1')
  await run(() => {
    const canvas = document.querySelector('canvas')
    for (const element of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('body *'))) if (canvas && !element.contains(canvas)) element.style.visibility = 'hidden'
  })
  // a shove from the front: the body falls back, conscious
  await run(() => /** @type {any} */ (window).__quedaFisica.push([0, -1]))
  await record('empurrao', 'shove at the chest (conscious)')
  const shove = await numbers()
  // a blast in front of the body: thrown back, out cold, then up
  await run(() => /** @type {any} */ (window).__quedaFisica.blast([0, 1]))
  await record('explosao', 'blast 2 kg TNT at 2.5 m (out cold)')
  const blast = await numbers()
  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`queda-fisica: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, 'index.json'), `${JSON.stringify({ prints, shove, blast }, null, 2)}\n`)
  // the sheet: every print in a grid, captioned, one image
  const cells = prints.map((p) => `<figure><img src="data:image/png;base64,${readFileSync(join(out, p.file)).toString('base64')}"><figcaption>${p.file}</figcaption></figure>`).join('')
  const sheet = await opened.context.newPage()
  await sheet.setViewportSize({ width: 2400, height: 1200 })
  await sheet.setContent(`<style>body{margin:0;background:#111;color:#eee;font:14px sans-serif;display:grid;grid-template-columns:repeat(6,1fr);gap:4px}figure{margin:0}img{width:100%;display:block}</style>${cells}`)
  await sheet.screenshot({ path: join(out, 'sheet.png'), fullPage: true })
  console.log(`queda-fisica: ${prints.length} prints and sheet.png in ${out}`)
} finally {
  await opened.browser.close()
}
