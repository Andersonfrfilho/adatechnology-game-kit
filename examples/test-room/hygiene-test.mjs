// Washing the body in the real room through the action menu (U), in first and third person: the shower starts with soap and shampoo on its shelf and the washbasin
// with soap, a toothbrush, toothpaste and a glass on its counter. "Ensaboar-se" and "Passar shampoo" wait for the running shower and leave foam on the forearm and the
// torso or on the hair; "Lavar as mãos" and "Escovar os dentes" open the tap, foam the hands or the mouth and rinse it off. A weapon in the hand makes them wait for free
// hands, a bar of soap shrinks as it is used and a bottle of shampoo runs out. Prints what happened and saves shots/hygiene-<room>-<camera>-*.png.
// Run: node build.mjs && node hygiene-test.mjs [url] [first|third|-] [area=house_complete]   (default dist/test-room.html, both views, the shower and the washbasin on
// their own). The room draws on the machine's GPU, as the browser suites of tools/gpu do (§9: never in CI).
import { createRequire } from 'node:module'
import { existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)
/** Playwright from NODE_PATH (browser-checks sets it), else the workspace's playwright-core. @returns {typeof import('playwright')} */
const loadPlaywright = () => {
  try {
    return require('playwright')
  } catch {
    return require('playwright-core')
  }
}
const { chromium } = loadPlaywright()
const shots = join(here, 'shots')
mkdirSync(shots, { recursive: true })
const base = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : pathToFileURL(join(here, 'dist/test-room.html')).href
const modes = /** @type {import('@adatechnology/game-test-room').CameraMode[]} */ (process.argv[3] && process.argv[3] !== '-' ? [process.argv[3]] : ['first', 'third'])
const room = process.argv[4] ?? 'items=shower,sink_bathroom&table=0'
const roomName = /area=(\w+)/.exec(room)?.[1] ?? 'furniture'
const FIXTURES = ['shower', 'sink_bathroom']
/** The pistol put in the hand to see washing wait for free hands. */
const WEAPON = 'glock_17'
/** Most shampoo runs to empty a bottle (300 ml, 8 ml a dose). */
const MAX_SHAMPOO_RUNS = 45

const chrome = existsSync('/usr/bin/google-chrome-stable') ? '/usr/bin/google-chrome-stable' : undefined
const browser = await chromium.launch({ args: ['--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu', '--no-sandbox'], ...(chrome ? { executablePath: chrome } : {}) })
/** @type {string[]} */
const failures = []
const check = (/** @type {unknown} */ ok, /** @type {string} */ label) => {
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${label}`)
  if (!ok) failures.push(label)
}

for (const mode of modes) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', (e) => failures.push(`${mode}: page error ${e.message}`))
  page.on('crash', () => failures.push(`${mode}: the page crashed`))
  await page.goto(`${base}?${room}&cam=${mode}`, { timeout: 180000 })
  await page.waitForFunction(() => window.__testRoom, null, { timeout: 420000 })
  await page.waitForFunction((ids) => ids.every((id) => window.__testRoom.spawned().some((s) => s.itemId === id)), FIXTURES, { timeout: 60000 })
  await page.waitForTimeout(2000)
  const shot = (/** @type {string} */ name) => page.screenshot({ path: join(shots, `hygiene-${roomName}-${mode}-${name}.png`), timeout: 180000 })
  const fixtureOf = (/** @type {string} */ type) => page.evaluate((t) => {
    const s = window.__testRoom.spawned().find((x) => x.itemId === t)
    if (!s) return null
    const box = new window.__THREE.Box3().setFromObject(s.root)
    return { id: s.objectId, at: /** @type {[number, number, number]} */ ([s.root.position.x, s.root.position.y, s.root.position.z]), ry: s.root.rotation.y, top: box.max.y }
  }, type)
  /** Stands in front of the fixture, `back` metres out, and looks at `height` over it (the shelf, the bowl). */
  const face = async (/** @type {{ at: [number, number, number]; ry: number }} */ f, /** @type {number} */ height, back = 0.75) => {
    const [x, , z] = f.at
    const front = [Math.sin(f.ry), Math.cos(f.ry)]
    /** @type {[[number, number, number], [number, number, number]]} */
    const view = [[x + front[0] * back, 1.6, z + front[1] * back], [x, height, z - 0.05]]
    await page.evaluate(([eye, target]) => window.__testRoom.look(eye, target), view)
    await page.waitForTimeout(400)
  }
  const menu = async () => {
    await page.keyboard.press('KeyU')
    await page.waitForTimeout(300)
    return page.evaluate(() => [...document.querySelectorAll('[data-action-menu] button')].map((b) => ({ text: b.textContent ?? '', disabled: /** @type {HTMLButtonElement} */ (b).disabled || b.classList.contains('unavailable') })))
  }
  const closeMenu = () => page.keyboard.press('Escape')
  const choose = (/** @type {string} */ label) => page.evaluate((l) => {
    const button = [...document.querySelectorAll('[data-action-menu] button')].find((b) => (b.textContent ?? '').includes(l))
    if (button) /** @type {HTMLButtonElement} */ (button).click()
    return !!button
  }, label)
  const logSize = () => page.evaluate(() => window.__testRoom.log.entries().length)
  const heardSince = (/** @type {number} */ from, /** @type {RegExp} */ text, timeout = 90000) =>
    page.waitForFunction(([n, src]) => window.__testRoom.log.entries().slice(n).some((e) => new RegExp(src).test(e.text ?? '')), /** @type {[number, string]} */ ([from, text.source]), { timeout }).then(() => true, () => false)
  const said = () => page.evaluate(() => window.__testRoom.log.entries().slice(-4).map((e) => e.text))
  /** The foam the room gives the body now on each place (`RoomAvatarState.foam`, what the avatar draws as bubbles). */
  const foam = () => page.evaluate(() => window.__testRoom.avatarState().foam ?? null)
  /** The most foam each place showed while `seconds` pass. */
  const foamPeak = async (/** @type {number} */ seconds) => {
    /** @type {Record<string, number>} */
    const peak = {}
    for (let t = 0; t < seconds; t += 0.25) {
      for (const [k, v] of Object.entries((await foam()) ?? {})) peak[k] = Math.max(peak[k] ?? 0, v)
      await page.waitForTimeout(250)
    }
    return peak
  }
  /** The drawn size of the items of an id (a bar of soap shrinks as it is used). */
  const sizeOf = (/** @type {string} */ itemId) => page.evaluate((id) => {
    /** @type {number[][]} */
    const out = []
    window.__testRoom.scene.traverse((n) => {
      const tag = n.userData.contents?.item ?? n.userData.item?.id
      if (tag === id && n.visible) out.push(new window.__THREE.Box3().setFromObject(n).getSize(new window.__THREE.Vector3()).toArray().map((v) => +v.toFixed(4)))
    })
    return out
  }, itemId)
  /** Runs a menu action and waits for its end; answers the menu, the foam peak and whether it ended washed. */
  const wash = async (/** @type {string} */ label, /** @type {string} */ shotName, /** @type {number} */ foamAfter) => {
    const entries = await menu()
    const offered = entries.find((e) => e.text.includes(label))
    check(offered && !offered.disabled, `${mode}: "${label}" offered (${JSON.stringify(offered)})`)
    const from = await logSize()
    check(await choose(label), `${mode}: "${label}" chosen`)
    const peak = await foamPeak(foamAfter)
    await shot(shotName)
    const done = await heardSince(from, /Lavado e enxaguado/)
    console.log(`${mode}: ${label}: foam peak ${JSON.stringify(peak)}; log ${JSON.stringify(await said())}`)
    return { peak, done }
  }

  if (await page.evaluate(() => [...document.querySelectorAll('h3')].some((h) => /Teclas/.test(h.textContent ?? '') && h.offsetParent !== null))) await page.keyboard.press('F1')

  // the shower: soap and shampoo on its shelf, offered only with the water running
  const shower = await fixtureOf('shower')
  check(shower, `${mode}: shower in the room`)
  if (shower) {
    await face(shower, 0.9, 1.1)
    await shot('shower-shelf')
    const off = await menu()
    console.log(`${mode}: shower menu, water off`, JSON.stringify(off))
    check(off.some((e) => e.text.includes('Ensaboar-se') && e.disabled), `${mode}: soaping waits for the running shower`)
    await shot('shower-menu-off')
    check(await choose('Ligar o chuveiro'), `${mode}: shower turned on`)
    await page.waitForTimeout(800)
    const soapBefore = await sizeOf('soap')
    const body = await wash('Ensaboar-se', 'lather-body-foam', 3.5)
    check((body.peak.arms ?? 0) > 0 && (body.peak.torso ?? 0) > 0, `${mode}: soaping leaves foam on the forearm and the torso (${JSON.stringify(body.peak)})`)
    check(body.done, `${mode}: soaped and rinsed under the shower`)
    console.log(`${mode}: soap sizes before ${JSON.stringify(soapBefore)}, after ${JSON.stringify(await sizeOf('soap'))}`)
    await face(shower, 0.9, 1.1)
    const hair = await wash('Passar shampoo', 'shampoo-hair-foam', 3)
    check((hair.peak.hair ?? 0) > 0, `${mode}: shampoo leaves foam on the hair (${JSON.stringify(hair.peak)})`)
    check(hair.done, `${mode}: hair shampooed and rinsed`)

    // a weapon in the hand: washing waits for free hands
    await page.evaluate((w) => window.__testRoom.equip(w), WEAPON)
    await page.waitForTimeout(1200)
    await face(shower, 0.9, 1.1)
    const armed = await menu()
    console.log(`${mode}: shower menu, armed`, JSON.stringify(armed))
    check(armed.some((e) => e.text.includes('Ensaboar-se') && e.disabled), `${mode}: no soaping with a pistol in the hand`)
    await shot('armed-shower-menu')
    await closeMenu()
    await page.evaluate(() => window.__testRoom.equip('hand'))
    await page.waitForTimeout(1200)
  }

  // the washbasin: soap, toothbrush, toothpaste and a glass on its counter; the tap opened and closed by the use
  const basin = await fixtureOf('sink_bathroom')
  check(basin, `${mode}: washbasin in the room`)
  if (basin) {
    await face(basin, basin.top - 0.1)
    await shot('washbasin-counter')
    const hands = await wash('Lavar as mãos', 'wash-hands-foam', 3)
    check((hands.peak.hands ?? 0) > 0, `${mode}: washing the hands leaves foam on them (${JSON.stringify(hands.peak)})`)
    check(hands.done, `${mode}: hands washed and rinsed`)
    await face(basin, basin.top - 0.1)
    const teeth = await wash('Escovar os dentes', 'brush-teeth-foam', 3.2)
    check((teeth.peak.mouth ?? 0) > 0, `${mode}: brushing leaves foam at the mouth (${JSON.stringify(teeth.peak)})`)
    check(teeth.done, `${mode}: teeth brushed`)
    await page.evaluate((w) => window.__testRoom.equip(w), WEAPON)
    await page.waitForTimeout(1200)
    await face(basin, basin.top - 0.1)
    const armed = await menu()
    check(armed.some((e) => e.text.includes('Lavar as mãos') && e.disabled), `${mode}: no washing the hands with a pistol in the hand`)
    await shot('armed-washbasin-menu')
    await closeMenu()
    await page.evaluate(() => window.__testRoom.equip('hand'))
    await page.waitForTimeout(1000)
  }

  // the shampoo runs out (in the last view only: it is the same in both), the bar of soap shrinks with every soaping
  if (shower && mode === modes[modes.length - 1]) {
    await page.evaluate(() => window.__testRoom.setFastForward(true))
    let spent = false
    for (let run = 0; run < MAX_SHAMPOO_RUNS && !spent; run++) {
      await face(shower, 0.9, 1.1)
      const entries = await menu()
      const entry = entries.find((e) => e.text.includes('Passar shampoo'))
      if (!entry || entry.disabled) {
        spent = /acabou/i.test(entry?.text ?? '')
        console.log(`${mode}: shampoo after ${run} runs: ${JSON.stringify(entry)}`)
        await shot('shampoo-empty-menu')
        await closeMenu()
        break
      }
      const from = await logSize()
      await choose('Passar shampoo')
      await heardSince(from, /Lavado e enxaguado|acabou/, 60000)
    }
    await page.evaluate(() => window.__testRoom.setFastForward(false))
    check(spent, `${mode}: the shampoo runs out and soaping says so`)
    console.log(`${mode}: soap sizes at the end ${JSON.stringify(await sizeOf('soap'))}`)
    await face(shower, 0.9, 1.1)
    await shot('shower-shelf-after')
  }
  await page.close()
}
await browser.close()
console.log(failures.length === 0 ? 'hygiene: all checks passed' : `hygiene: ${failures.length} failed\n${failures.join('\n')}`)
process.exit(failures.length === 0 ? 0 : 1)
