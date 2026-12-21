// The physical-fall page (poc/queda-fisica, `?queda=fisica`), rounds 2 and 3: the blast that throws (side, the whole flight), the sweeps, the forward ways of breaking a fall, the shoves
// to a side and back, the faint (four seeds), the blow to the stomach (each fall: the side view at the first touch and 0.2 and 0.5 s after it, then at rest side, front and top with the
// wrists' height), the body that tries to get up and dies, the crowd's bench buttons clicked for real (a fall where the walkers are, the charge, the blast and a second one), and the blast
// in the crowd (top and side: before, the impulse, the peak, the landing, 5 s after). Writes the prints, index.json with each fall's numbers and sheet.png to .omc/queda-fisica/cenas (or QUEDA_FISICA_OUT). Software GL, file:// with the network blocked.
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
/** The blast throws the body toward -z for metres: a side view far back. */
const FLIGHT = { position: [2.2, 1.4, -3.5], target: [0, 0.5, -3.5], fov: 100 }
const CROWD_TOP = { position: [0, 24, 0.01], target: [0, 0, 0], fov: 60 }
const CROWD_SIDE = { position: [15, 3.5, 0], target: [0, 0.8, 0], fov: 70 }
/**
 * Views on a body lying at `p` (its pelvis), set by the way it went from the origin: across it (from its side, away from the room's table at +x), along it from where it stood, and
 * from above. @param {readonly number[]} p
 */
const near = (p) => {
  const n = Math.hypot(p[0], p[2])
  const way = n > 0.3 ? [p[0] / n, p[2] / n] : [0, 1]
  const across = way[1] > 0 ? [-way[1], way[0]] : [way[1], -way[0]]
  const side = across[0] > 0 ? [-across[0], -across[1]] : across
  return /** @type {const} */ ([
    ['lado', { position: [p[0] + side[0] * 2.4, 0.9, p[2] + side[1] * 2.4], target: [p[0], 0.25, p[2]], fov: 60 }],
    ['frente', { position: [p[0] - way[0] * 2.6, 1.5, p[2] - way[1] * 2.6], target: [p[0], 0.25, p[2]], fov: 55 }],
    ['cima', { position: [p[0], 3.4, p[2] + 0.01], target: [p[0], 0, p[2]], fov: 55 }],
  ])
}
const pelvis = () => run(() => /** @type {any} */ (window).__quedaFisica.pelvises[0])
const now = () => run(() => /** @type {any} */ (window).__quedaFisica.time)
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
/** @param {boolean} ok @param {string} what */
const check = (ok, what) => {
  if (!ok) throw new Error(`queda-fisica-cenas: ${what}`)
  console.log(`queda-fisica-cenas: ok - ${what}`)
}

/**
 * One fall of one body: the side view at the first touch and 0.2 and 0.5 s after it (an arm thrown up shows there), then at rest from the side, the front and above, with the wrists'
 * height at rest (an arm left in the air). @param {string} id @param {string} note @param {(q: any) => void} hit
 */
const fall = async (id, note, hit) => {
  if (!want(id)) return
  await run(() => /** @type {any} */ (window).__quedaFisica.setBodies(1))
  await run(hit)
  await until((w) => w.__quedaFisica.metrics?.firstTouch !== '' || w.__quedaFisica.time > 3)
  const touch = await now()
  await shoot(`${id}-1contato`, `${note}: first touch`, [near(await pelvis())[0]])
  for (const [k, after] of /** @type {const} */ ([[2, 0.2], [3, 0.5]])) {
    await resume()
    await until((w, a) => w.__quedaFisica.time > a, touch + after)
    await shoot(`${id}-${k}contato+${after}s`, `${note}: ${after} s after the first touch`, [near(await pelvis())[0]])
  }
  await resume()
  await until((w) => (w.__quedaFisica.metrics?.restAt ?? -1) >= 0 || w.__quedaFisica.time > 8)
  const wrists = await run(() => /** @type {any} */ (window).__quedaFisica.wrists)
  await shoot(`${id}-4repouso`, `${note}: at rest, wrists ${wrists.map((/** @type {number} */ y) => y.toFixed(2)).join(' / ')} m`, near(await pelvis()))
  numbers[id] = { ...(await metrics()), wristsAtRest: wrists }
  await resume()
}

/** The largest horizontal distance (m) between the same body's pelvis in two reads. @param {number[][]} a @param {number[][]} b */
const moved = (a, b) => Math.max(...a.map((p, i) => Math.hypot(p[0] - (b[i]?.[0] ?? 0), p[2] - (b[i]?.[2] ?? 0))))

try {
  await tab.waitForFunction(() => /** @type {any} */ (window).__quedaFisica?.ready === true, null, { timeout: 240000 })
  await run(() => /** @type {any} */ (window).__testRoom.setCameraMode('first'))
  // the blasts' fireball and smoke (game-vfx, round 4b) are drawn hidden here: these prints read the bodies, and a 2 to 8 kg charge's smoke covers them for seconds
  // (the explosion itself is printed by .omc/queda-fisica/lag.mjs)
  await run(() => { const root = /** @type {any} */ (window).__testRoom.effects?.root; if (root) root.visible = false })
  if (await run(() => Boolean(document.querySelector('.tr-keys.open')))) await tab.keyboard.press('F1')

  // 00. the room's furniture (round 5): no body stands inside it (16 in the grid, whose fourth column is where the bookcase stands; the crowd walking), and a body shoved and
  // one thrown by a blast into the bookcase (x -3.5) stop on it: side and top at the touch, 0.5 s after and at rest
  if (want('estante')) {
    await run(() => /** @type {any} */ (window).__quedaFisica.setBodies(16))
    await tab.waitForTimeout(500)
    numbers.estanteGrade = await run(() => /** @type {any} */ (window).__quedaFisica.inFurniture)
    check(numbers.estanteGrade === 0, `16 bodies in the grid: ${numbers.estanteGrade} inside the furniture`)
    await shoot('estante-0grade', 'the grid of 16: the fourth column steps out of the bookcase', [['cima', { position: [-2.7, 9, 0.01], target: [-2.7, 0, 0], fov: 70 }]])
    const SIDE = { position: [-3.1, 1.2, 3.2], target: [-3.1, 0.6, 0], fov: 60 }
    const TOP = { position: [-3.1, 4, 0.01], target: [-3.1, 0, 0], fov: 60 }
    const views = /** @type {const} */ ([['lado', SIDE], ['cima', TOP]])
    for (const [id, note, hit] of /** @type {const} */ ([
      ['estante-empurrao', 'shoved (limp) into the bookcase', () => /** @type {any} */ (window).__quedaFisica.push([-1, 0], 160, false)],
      ['estante-explosao', 'thrown by a blast into the bookcase', () => /** @type {any} */ (window).__quedaFisica.blast([1, 0], 2.5, 2, false)],
    ])) {
      await run(() => /** @type {any} */ (window).__quedaFisica.setBodies(1))
      await run(() => /** @type {any} */ (window).__quedaFisica.place([-2.4, 0], Math.PI / 2))
      await tab.waitForTimeout(300)
      await run(hit)
      await until((w) => w.__quedaFisica.time > 0.45)
      await shoot(`${id}-1`, `${note}: 0.45 s`, views)
      await resume()
      await until((w) => w.__quedaFisica.time > 1)
      await shoot(`${id}-2`, `${note}: 1 s`, views)
      await resume()
      await until((w) => (w.__quedaFisica.metrics?.restAt ?? -1) >= 0 || w.__quedaFisica.time > 6)
      await shoot(`${id}-3`, `${note}: at rest`, views)
      numbers[id] = { pelvis: await pelvis(), metrics: await metrics() }
      await resume()
    }
    await run(() => /** @type {any} */ (window).__quedaFisica.crowdReset())
    let inside = 0
    for (let k = 0; k < 20; k++) {
      await tab.waitForTimeout(250)
      const now = await run(() => {
        const q = /** @type {any} */ (window).__quedaFisica
        return { n: q.inFurniture, at: q.pelvises.filter((/** @type {number[]} */ p) => q.furnitureAt(p[0], p[2])).map((/** @type {number[]} */ p) => p.map((v) => +v.toFixed(2))) }
      })
      if (now.n > 0) console.log(`queda-fisica-cenas: in the furniture at ${k * 0.25} s: ${JSON.stringify(now.at)}`)
      inside = Math.max(inside, now.n)
    }
    numbers.estanteMultidao = inside
    check(inside === 0, `the crowd walking 5 s: at most ${inside} inside the furniture`)
    await run(() => /** @type {any} */ (window).__quedaFisica.setBodies(1))
  }

  // 0. the crowd from the bench's buttons, clicked (the owner's way): a fall where the walkers are, the charge, the blast and a second one
  if (want('multidao-botoes')) {
    const button = (/** @type {string | RegExp} */ text, nth = 0) => tab.locator('button.tr-btn', { hasText: text }).nth(nth)
    await button('Reiniciar a multidão').click()
    check((await run(() => /** @type {any} */ (window).__quedaFisica.bodies)) === 24, 'button "Reiniciar a multidão": 24 people')
    await tab.waitForFunction(() => /** @type {any} */ (window).__quedaFisica.crowdReady === true, null, { timeout: 300000 })
    await tab.waitForTimeout(1500)
    const top = /** @type {const} */ ([['cima', CROWD_TOP]])
    await until(() => true)
    const walking = await run(() => /** @type {any} */ (window).__quedaFisica.pelvises)
    await shoot('botoes-1andando', 'the crowd walking, before the faint button', top)
    await button('Desmaio (8)').click()
    await resume()
    await until((w) => w.__quedaFisica.time > 0.05)
    const fainting = await run(() => /** @type {any} */ (window).__quedaFisica.pelvises)
    await shoot('botoes-2desmaio', 'the faint button in the crowd: everyone faints where they were walking', top)
    const shift = moved(walking, fainting)
    check(shift < 0.5, `the faint button in the crowd keeps everyone where they were (largest shift ${shift.toFixed(2)} m)`)
    numbers.crowdFaintShiftM = shift
    await resume()
    await tab.waitForTimeout(2500)
    await until(() => true)
    await shoot('botoes-3desmaio-depois', 'the crowd 2.5 s after the faint button', top)
    await resume()
    await button('Reiniciar a multidão').click()
    await tab.waitForTimeout(1500)
    await button(/^8$/, 1).click()
    await button('Explosão na multidão').click()
    const first = await run(() => /** @type {any} */ (window).__quedaFisica.crowd.people)
    const inPhysics = first.filter((/** @type {any} */ p) => p.physics).length
    check(first.length === 24 && inPhysics > 0, `buttons "8" (kg) and "Explosão na multidão": the blast happens (${inPhysics} thrown in physics, ${first.filter((/** @type {any} */ p) => p.fate === 'clip').length} by clip, ${first.filter((/** @type {any} */ p) => p.fate === 'scared').length} scared)`)
    await until((w) => w.__quedaFisica.time > 0.4)
    await shoot('botoes-4explosao', 'the blast button with 8 kg: the flight', top)
    await resume()
    await tab.waitForTimeout(2500)
    const lying = await run(() => /** @type {any} */ (window).__quedaFisica.pelvises)
    await button('Explosão na multidão').click()
    await until((w) => w.__quedaFisica.time > 0.6)
    const again = await run(() => /** @type {any} */ (window).__quedaFisica.pelvises)
    const thrown = lying.filter((/** @type {number[]} */ p, /** @type {number} */ i) => Math.hypot(p[0] - again[i][0], p[2] - again[i][2]) > 0.3).length
    check(thrown > 0, `a second click on the blast button throws again (${thrown} bodies moved more than 0.3 m)`)
    numbers.crowdButtons = { people: first.length, physics: inPhysics, secondThrown: thrown }
    await shoot('botoes-5segunda', 'a second blast, clicked: the bodies already down in physics are thrown again where they lie', top)
    await resume()
  }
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
  // shoves to a side and back, conscious and limp (the arm on top, the arms right after the floor)
  await fall('lado-consciente', 'shove to its left, conscious', () => /** @type {any} */ (window).__quedaFisica.push([1, 0], 160, true))
  await fall('lado-mole', 'shove to its right, limp', () => /** @type {any} */ (window).__quedaFisica.push([-1, 0], 160, false))
  await fall('tras-consciente', 'shove backward, conscious', () => /** @type {any} */ (window).__quedaFisica.push([0, -1], 160, true))
  await fall('tras-mole', 'shove backward, limp', () => /** @type {any} */ (window).__quedaFisica.push([0, -1], 160, false))
  // 5. tries to get up and dies: down, the hands under the shoulders, the push, the shaking, the arms give, it stays
  if (want('morre')) {
    await run(() => /** @type {any} */ (window).__quedaFisica.setBodies(1))
    await run(() => /** @type {any} */ (window).__quedaFisica.riseAndDie())
    await until((w) => String(w.__quedaFisica.metrics?.reaction ?? '').startsWith('rise-and-die'), undefined, 60000)
    const start = await now()
    numbers.morreReaction = (await metrics()).reaction
    for (const [k, after, what] of /** @type {const} */ ([[1, 0.5, 'the hands come under the shoulders'], [2, 1.4, 'the arms push: the chest off the floor'], [3, 1.9, 'the arms shake'], [4, 2.4, 'the arms give'], [5, 2.9, 'down flat, no guard']])) {
      await resume()
      await until((w, a) => w.__quedaFisica.time > a, start + after)
      await shoot(`morre-${k}`, `tries to get up and dies: ${what}`, near(await pelvis()).slice(0, 2))
    }
    await resume()
    await until((w) => w.__quedaFisica.state === 'dead', undefined, 60000)
    await resume()
    await tab.waitForTimeout(2000)
    await until(() => true)
    await shoot('morre-6fica', 'it stays down', near(await pelvis()))
    numbers.morre = await metrics()
    await resume()
  }
  // 6. faint (four seeds: forward over a side, to a side, on its back rarely); 7. blow to the stomach
  for (const k of [1, 2, 3, 4]) await fall(`desmaio-${k}`, `faint where it stands (seed ${k})`, () => /** @type {any} */ (window).__quedaFisica.faint())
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
  // the sheet holds the first 48 prints (the browser gives up on a page of 100+ inlined screenshots); every print is in the folder
  const cells = prints.slice(0, 48).map((p) => `<figure><img src="data:image/png;base64,${readFileSync(join(out, p.file)).toString('base64')}"><figcaption>${p.file}</figcaption></figure>`).join('')
  const sheet = await opened.context.newPage()
  await sheet.setViewportSize({ width: 2400, height: 1200 })
  await sheet.setContent(`<style>body{margin:0;background:#111;color:#eee;font:14px sans-serif;display:grid;grid-template-columns:repeat(6,1fr);gap:4px}figure{margin:0}img{width:100%;display:block}</style>${cells}`)
  await sheet.screenshot({ path: join(out, 'sheet.png'), fullPage: true })
  console.log(`queda-fisica-cenas: ${prints.length} prints and sheet.png in ${out}`)
} finally {
  await opened.browser.close()
}
