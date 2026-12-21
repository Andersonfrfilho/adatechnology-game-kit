// The second round of the physical-fall page (poc/queda-fisica, `?queda=fisica`): the blast that throws (side, the whole flight), the sweeps, the forward ways of breaking a fall, the faint,
// the blow to the stomach, the body that tries to get up and dies (side and front, on the floor and at rest), and the blast in the crowd (top and side: before, the impulse, the peak, the
// landing, 5 s after). Writes the prints, index.json with each fall's numbers and sheet.png to .omc/queda-fisica/cenas (or QUEDA_FISICA_OUT). Software GL, file:// with the network blocked.
// Run: node build.mjs && node queda-fisica-cenas.mjs.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.QUEDA_FISICA_OUT ? join(process.env.QUEDA_FISICA_OUT, 'cenas') : resolve(here, '../../.omc/queda-fisica/cenas')
if (!existsSync(page)) {
  console.log('queda-fisica-cenas: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('queda-fisica-cenas: playwright not found: skipped')
  process.exit(0)
}
const only = process.env.QUEDA_FISICA_CENAS ? process.env.QUEDA_FISICA_CENAS.split(',') : null

const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=queda_fisica_area&queda=fisica' })
const { page: tab } = opened
/** @type {{ file: string, note: string }[]} */
const prints = []
/** @type {Record<string, unknown>} */
const numbers = {}
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)
const resume = () => run(() => /** @type {any} */ (window).__testRoom.resume())
/** Waits for `test` (run in the page each frame) and holds the room there. @param {(...args: any[]) => any} test @param {any} [arg] @param {number} [timeout] */
const until = (test, arg, timeout = 180000) =>
  tab.waitForFunction(
    (/** @type {[string, unknown]} */ [source, a]) => {
      const w = /** @type {any} */ (window)
      if (!new Function('w', 'a', `return (${source})(w, a)`)(w, a)) return false
      w.__testRoom.pause()
      return true
    },
    [test.toString(), arg],
    { timeout, polling: 'raf' },
  )
/** The body stands at the origin facing +z; the room's table stands at x 2.5 m, so the side view stays this side of it. */
const SIDE = { position: [1.9, 0.8, -0.3], target: [0, 0.4, -0.3], fov: 75 }
const FRONT = { position: [1.0, 2.2, 4.6], target: [0, 0.3, 0.4], fov: 55 }
/** The blast throws the body toward -z for metres: a side view far back. */
const FLIGHT = { position: [2.2, 1.4, -3.5], target: [0, 0.5, -3.5], fov: 100 }
const CROWD_TOP = { position: [0, 24, 0.01], target: [0, 0, 0], fov: 60 }
const CROWD_SIDE = { position: [15, 3.5, 0], target: [0, 0.8, 0], fov: 70 }
/** @param {string} name @param {string} note @param {readonly (readonly [string, object])[]} views */
const shoot = async (name, note, views) => {
  for (const [view, camera] of views) {
    await run((c) => /** @type {any} */ (window).__testRoom.setDebugCamera(c), camera)
    await run(() => { /** @type {any} */ (window).__shotFrame = /** @type {any} */ (window).__testRoom.webgl?.info.render.frame ?? 0 })
    await tab.waitForFunction(() => { const w = /** @type {any} */ (window); return !w.__testRoom.webgl || w.__testRoom.webgl.info.render.frame >= w.__shotFrame + 3 }, null, { timeout: 30000, polling: 100 })
    const file = `${name}-${view}.png`
    await tab.screenshot({ path: join(out, file) })
    prints.push({ file, note })
    console.log(`queda-fisica-cenas: ${file} — ${note}`)
  }
}
const metrics = () => run(() => /** @type {any} */ (window).__quedaFisica.metrics)
const want = (/** @type {string} */ id) => !only || only.includes(id)

/** One fall of one body: printed side and front on the floor (the first touch) and at rest, its numbers kept. @param {string} id @param {string} note @param {(q: any) => void} hit */
const fall = async (id, note, hit) => {
  if (!want(id)) return
  await run(() => /** @type {any} */ (window).__quedaFisica.setBodies(1))
  await run(hit)
  await until((w) => w.__quedaFisica.metrics?.firstTouch !== '' || w.__quedaFisica.time > 3)
  await shoot(`${id}-1chao`, `${note}: first touch`, [['lado', SIDE], ['frente', FRONT]])
  await resume()
  await until((w) => (w.__quedaFisica.metrics?.restAt ?? -1) >= 0 || w.__quedaFisica.time > 6)
  await shoot(`${id}-2assentado`, `${note}: at rest`, [['lado', SIDE], ['frente', FRONT]])
  numbers[id] = await metrics()
  await resume()
}

try {
  await tab.waitForFunction(() => /** @type {any} */ (window).__quedaFisica?.ready === true, null, { timeout: 240000 })
  await run(() => /** @type {any} */ (window).__testRoom.setCameraMode('first'))
  if (await run(() => Boolean(document.querySelector('.tr-keys.open')))) await tab.keyboard.press('F1')
  await run(() => {
    const canvas = document.querySelector('canvas')
    for (const element of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('body *'))) if (canvas && !element.contains(canvas)) element.style.visibility = 'hidden'
  })

  // 1. the blast that throws: 8 kg of TNT 2.5 m in front, out cold; the whole flight from the side
  if (want('explosao')) {
    await run(() => /** @type {any} */ (window).__quedaFisica.setBodies(1))
    await run(() => /** @type {any} */ (window).__quedaFisica.blast([0, 1], 2.5, 8, false))
    const flight = /** @type {const} */ ([['lado', FLIGHT]])
    await until((w) => w.__quedaFisica.time > 0.02)
    await shoot('explosao-1impulso', 'blast 8 kg at 2.5 m: the impulse', flight)
    await resume()
    await until((w) => w.__quedaFisica.time > 0.15)
    await shoot('explosao-2subida', 'rise', flight)
    await resume()
    await until((w) => w.__quedaFisica.time > 0.35)
    await shoot('explosao-3pico', 'peak', flight)
    await resume()
    await until((w) => (w.__quedaFisica.metrics?.landingDistance ?? -1) >= 0 || w.__quedaFisica.time > 2)
    await shoot('explosao-4pouso', 'landing', flight)
    await resume()
    await until((w) => w.__quedaFisica.time > 1.4)
    await shoot('explosao-5deslize', 'slide', flight)
    await resume()
    await until((w) => (w.__quedaFisica.metrics?.restAt ?? -1) >= 0 || w.__quedaFisica.time > 6)
    await shoot('explosao-6assentado', 'at rest', flight)
    numbers.explosao = await metrics()
    await resume()
  }

  // 3. sweeps (conscious from behind, left, right; limp from behind)
  await fall('rasteira-tras', 'sweep from behind, conscious', () => /** @type {any} */ (window).__quedaFisica.sweep('behind', true))
  await fall('rasteira-esquerda', 'sweep from the left, conscious', () => /** @type {any} */ (window).__quedaFisica.sweep('left', true))
  await fall('rasteira-direita', 'sweep from the right, conscious', () => /** @type {any} */ (window).__quedaFisica.sweep('right', true))
  await fall('rasteira-tras-mole', 'sweep from behind, limp', () => /** @type {any} */ (window).__quedaFisica.sweep('behind', false))
  // 4. forward: the four ways (the knees with a light shove: it is the slow fall)
  await fall('frente-duas-maos', 'forward, both hands', () => /** @type {any} */ (window).__quedaFisica.push([0, 1], 160, true, 'two-hands'))
  await fall('frente-uma-mao', 'forward, one hand', () => /** @type {any} */ (window).__quedaFisica.push([0, 1], 160, true, 'one-hand'))
  await fall('frente-joelhos', 'forward, knees first (light shove)', () => /** @type {any} */ (window).__quedaFisica.push([0, 1], 70, true, 'knees'))
  await fall('frente-rolando', 'forward, forearm and roll', () => /** @type {any} */ (window).__quedaFisica.push([0, 1], 160, true, 'roll'))
  // 5. tries to get up and dies: on the floor, the half kneel, the collapse, at rest
  if (want('morre')) {
    await run(() => /** @type {any} */ (window).__quedaFisica.setBodies(1))
    await run(() => /** @type {any} */ (window).__quedaFisica.riseAndDie())
    await until((w) => w.__quedaFisica.state === 'dying')
    await shoot('morre-1meio-joelho', 'tries to get up: the half kneel, the motors start to fade', [['lado', SIDE], ['frente', FRONT]])
    await resume()
    await until((w) => w.__quedaFisica.state === 'dead')
    await shoot('morre-2desaba', 'the motors gone: it collapses', [['lado', SIDE], ['frente', FRONT]])
    await resume()
    await tab.waitForTimeout(3000)
    await until(() => true)
    await shoot('morre-3fica', 'it stays down', [['lado', SIDE], ['frente', FRONT]])
    numbers.morre = await metrics()
    await resume()
  }
  // 6. faint; 7. blow to the stomach
  await fall('desmaio', 'faint where it stands', () => /** @type {any} */ (window).__quedaFisica.faint())
  await fall('estomago', 'blow to the stomach', () => /** @type {any} */ (window).__quedaFisica.winded())

  // 2b. the blast in the crowd: top and side, before, the impulse, the peak, the landing, 5 s after
  if (want('multidao')) {
    await run(() => /** @type {any} */ (window).__quedaFisica.crowdReset())
    await tab.waitForFunction(() => /** @type {any} */ (window).__quedaFisica.crowdReady === true, null, { timeout: 300000 })
    const views = /** @type {const} */ ([['cima', CROWD_TOP], ['lado', CROWD_SIDE]])
    await tab.waitForTimeout(1500)
    await until(() => true)
    await shoot('multidao-1antes', 'the crowd walking and running', views)
    await resume()
    await run(() => /** @type {any} */ (window).__quedaFisica.crowdBlast(8))
    await until((w) => w.__quedaFisica.time > 0.02)
    await shoot('multidao-2impulso', 'blast of 8 kg at the centre: the impulse', views)
    await resume()
    await until((w) => w.__quedaFisica.time > 0.35)
    await shoot('multidao-3pico', 'peak of the flight', views)
    await resume()
    await until((w) => w.__quedaFisica.time > 1)
    await shoot('multidao-4pouso', 'landing', views)
    await resume()
    await until((w) => w.__quedaFisica.time > 5)
    await shoot('multidao-5depois', '5 s after', views)
    numbers.multidao = await run(() => /** @type {any} */ (window).__quedaFisica.crowd)
    numbers.multidaoStats = await run(() => /** @type {any} */ (window).__quedaFisica.stats)
    await resume()
  }

  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`queda-fisica-cenas: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, 'index.json'), `${JSON.stringify({ prints, numbers }, null, 2)}\n`)
  const cells = prints.map((p) => `<figure><img src="data:image/png;base64,${readFileSync(join(out, p.file)).toString('base64')}"><figcaption>${p.file}</figcaption></figure>`).join('')
  const sheet = await opened.context.newPage()
  await sheet.setViewportSize({ width: 2400, height: 1200 })
  await sheet.setContent(`<style>body{margin:0;background:#111;color:#eee;font:14px sans-serif;display:grid;grid-template-columns:repeat(6,1fr);gap:4px}figure{margin:0}img{width:100%;display:block}</style>${cells}`)
  await sheet.screenshot({ path: join(out, 'sheet.png'), fullPage: true })
  console.log(`queda-fisica-cenas: ${prints.length} prints and sheet.png in ${out}`)
} finally {
  await opened.browser.close()
}
