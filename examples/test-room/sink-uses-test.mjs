// Washing the dishes and drinking water at the sinks, in the real room through the action menu (U), in first and third person: the kitchen sink starts with dirty
// dishes, detergent, a sponge and a glass; "Lavar a louça" opens the tap, scrubs foam onto each dish, rinses it under the running water and sets it clean on the
// drainboard; "Beber água" takes the glass, fills it under the tap, closes the tap and drinks; a sink with no glass at hand offers no water. Prints what happened and
// saves shots/sink-*.png. Run: node build.mjs && node sink-uses-test.mjs [url] [first|third]   (default dist/test-room.html, both views)
import { createRequire } from 'node:module'
import { existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const { chromium } = /** @type {typeof import('playwright')} */ (createRequire(import.meta.url)('playwright'))
const shots = join(here, 'shots')
mkdirSync(shots, { recursive: true })
const base = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : pathToFileURL(join(here, 'dist/test-room.html')).href
const modes = /** @type {import('@adatechnology/game-test-room').CameraMode[]} */ (process.argv[3] ? [process.argv[3]] : ['first', 'third'])
const SINKS = ['sink_kitchen', 'utility_sink', 'sink_bathroom']

// the room draws on the machine's GPU, as the browser suites of tools/gpu do (§9: never in CI)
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
  await page.goto(`${base}?items=${SINKS.join(',')}&table=0&cam=${mode}`, { timeout: 180000 })
  await page.waitForFunction(() => window.__testRoom, null, { timeout: 420000 })
  await page.waitForFunction((ids) => ids.every((id) => window.__testRoom.spawned().some((s) => s.itemId === id)), SINKS, { timeout: 60000 })
  await page.waitForTimeout(2000)
  const shot = (/** @type {string} */ name) => page.screenshot({ path: join(shots, `sink-${mode}-${name}.png`), timeout: 180000 })
  /** The sink of that type: its id and where it stands. */
  const sinkOf = (/** @type {string} */ type) => page.evaluate((t) => {
    const s = window.__testRoom.spawned().find((x) => x.itemId === t)
    return s ? { id: s.objectId, at: [s.root.position.x, s.root.position.y, s.root.position.z], ry: s.root.rotation.y } : null
  }, type)
  /** Stands in front of the sink and looks into its bowl. */
  const faceSink = async (/** @type {{ at: number[]; ry: number }} */ sink) => {
    const [x, , z] = sink.at
    const front = [Math.sin(sink.ry), Math.cos(sink.ry)]
    // the bowl of the sink, a little under its top (a basin is lower than a kitchen counter)
    const top = await page.evaluate((id) => new window.__THREE.Box3().setFromObject(window.__testRoom.spawned().find((s) => s.objectId === id).root).max.y, sink.id)
    await page.evaluate(([eye, target]) => window.__testRoom.look(eye, target), [[x + front[0] * 0.75, 1.6, z + front[1] * 0.75], [x - 0.08, Math.min(top, 1.0) - 0.12, z - 0.02]])
    await page.waitForTimeout(400)
  }
  /** Opens the action menu (U) and answers its entries: label and whether it can be chosen. */
  const menu = async () => {
    await page.keyboard.press('KeyU')
    await page.waitForTimeout(300)
    return page.evaluate(() => [...document.querySelectorAll('[data-action-menu] button')].map((b) => ({ text: b.textContent ?? '', disabled: b.disabled || b.classList.contains('unavailable') })))
  }
  const closeMenu = () => page.keyboard.press('Escape')
  const choose = (/** @type {string} */ label) => page.evaluate((l) => {
    const button = [...document.querySelectorAll('[data-action-menu] button')].find((b) => (b.textContent ?? '').includes(l))
    if (button) button.click()
    return !!button
  }, label)
  /** The last lines of the room's log. */
  const said = () => page.evaluate(() => window.__testRoom.log.entries().slice(-6).map((e) => e.text))
  const items = (/** @type {string} */ itemId) => page.evaluate((id) => window.__testRoom.spawned().filter((s) => s.itemId.endsWith(id)).map((s) => ({ id: s.objectId, x: s.root.position.x, y: s.root.position.y, z: s.root.position.z })), itemId)
  const heard = (/** @type {RegExp} */ text, timeout = 90000) => page.waitForFunction((src) => window.__testRoom.log.entries().some((e) => new RegExp(src).test(e.text ?? '')), text.source, { timeout }).then(() => true, () => false)

  // the keys panel opens on a first visit: closed, so the shots show the room
  if (await page.evaluate(() => [...document.querySelectorAll('h3')].some((h) => /Teclas/.test(h.textContent ?? '') && h.offsetParent !== null))) await page.keyboard.press('F1')
  // kitchen sink: wash the dishes
  const kitchen = await sinkOf('sink_kitchen')
  check(kitchen, `${mode}: kitchen sink in the room`)
  if (!kitchen) continue
  await faceSink(kitchen)
  await shot('kitchen-start')
  const entries = await menu()
  console.log(`${mode}: menu`, JSON.stringify(entries))
  check(entries.some((e) => e.text.includes('Lavar a louça') && !e.disabled), `${mode}: "Lavar a louça" offered with dirty dishes in the sink, detergent and sponge on the counter`)
  check(entries.some((e) => e.text.includes('Beber água com a mão') && !e.disabled), `${mode}: "Beber água com a mão" offered with no glass in the hand`)
  check(entries.some((e) => e.text.includes('Beber água no copo') && e.disabled), `${mode}: "Beber água no copo" waits for the glass in the hand`)
  await shot('kitchen-menu')
  check(await choose('Lavar a louça'), `${mode}: wash chosen`)
  await page.waitForTimeout(2600)
  await shot('washing-foam')
  await page.waitForTimeout(3000)
  await shot('washing-rinse')
  check(await heard(/Louça lavada/), `${mode}: dishes washed`)
  console.log(`${mode}: log`, JSON.stringify(await said()))
  await page.waitForTimeout(800)
  await shot('dishes-on-rack')

  // the same sink, no glass in the hand: drink from the cupped hands
  await faceSink(kitchen)
  await menu()
  check(await choose('Beber água com a mão'), `${mode}: drink from the hands chosen`)
  await page.waitForTimeout(2200)
  await shot('drinking-cupped-hands')
  check(await heard(/Você bebeu .* com a mão/, 60000), `${mode}: water drunk from the hands`)

  // the glass on the counter taken in the hand, then filled at the tap and drunk
  const cup = await page.evaluate(() => {
    const room = window.__testRoom
    const out = []
    for (const s of room.spawned()) s.root.traverse((n) => { if (n.userData.contents?.item === 'cup' && n.userData.contents.container === 'counter') { const p = n.getWorldPosition(new window.__THREE.Vector3()); out.push([p.x, p.y, p.z]) } })
    return out[0] ?? null
  })
  check(cup, `${mode}: a glass on the counter`)
  if (cup) {
    const [x, , z] = kitchen.at
    const front = [Math.sin(kitchen.ry), Math.cos(kitchen.ry)]
    await page.evaluate(([eye, target]) => window.__testRoom.look(eye, target), [[x + front[0] * 0.75, 1.5, z + front[1] * 0.75], [cup[0], cup[1] + 0.04, cup[2]]])
    // the body stops at the counter and the eye sits at its own height: aim again from where the camera really is
    for (let i = 0; i < 2; i++) {
      await page.waitForTimeout(300)
      await page.evaluate((target) => { const room = window.__testRoom; const c = room.camera.position; room.look([c.x, c.y, c.z], target) }, [cup[0], cup[1] + 0.04, cup[2]])
    }
    await page.waitForTimeout(300)
    // the hand takes from where the eye aims: in third person the aim starts at the eye too, so the take is done looking through it
    await page.evaluate(() => window.__testRoom.setCameraMode('first'))
    await page.waitForTimeout(200)
    await page.evaluate(() => window.__testRoom.grab())
    await page.evaluate((m) => window.__testRoom.setCameraMode(m), mode)
    await page.waitForTimeout(1500)
    await faceSink(kitchen)
    const withGlass = await menu()
    console.log(`${mode}: menu with the glass`, JSON.stringify(withGlass))
    check(withGlass.some((e) => e.text.includes('Beber água no copo') && !e.disabled), `${mode}: "Beber água no copo" offered with the glass in the hand`)
    check(withGlass.some((e) => e.text.includes('Beber água com a mão') && e.disabled), `${mode}: no drinking from the hands with a glass in them`)
    check(await choose('Beber água no copo'), `${mode}: drink from the glass chosen`)
    await page.waitForTimeout(1600)
    await shot('filling-glass')
    const glassWater = () => page.evaluate(() => window.__testRoom.fluids.containers().filter((c) => c.liters > 0.05 && c.capacity < 1).map((c) => ({ id: c.id, liters: c.liters, liquid: c.liquid })))
    let full = await glassWater()
    for (let i = 0; i < 20 && !full.some((c) => c.liquid === 'water'); i++) {
      await page.waitForTimeout(200)
      full = await glassWater()
    }
    console.log(`${mode}: glass while filling`, JSON.stringify(full))
    check(full.some((c) => c.liquid === 'water'), `${mode}: the glass holds water from the tap`)
    await page.waitForTimeout(2200)
    await shot('drinking-glass')
    check(await heard(/Você bebeu 0\.[12]\d l de água$/, 60000), `${mode}: the glass drunk`)
    console.log(`${mode}: log`, JSON.stringify(await said()))
  }

  // the bathroom basin with nothing in the hand (the glass put down): water from the hands, not from a glass
  const bathroom = await sinkOf('sink_bathroom')
  if (bathroom) {
    await page.evaluate(() => window.__testRoom.grab())
    await page.waitForTimeout(500)
    // the menu offers what the aim rests on: looked at through the eye, the bowl and not the cabinet door under it
    await page.evaluate(() => window.__testRoom.setCameraMode('first'))
    await faceSink(bathroom)
    const there = await menu()
    await page.evaluate((m) => window.__testRoom.setCameraMode(m), mode)
    console.log(`${mode}: bathroom menu`, JSON.stringify(there))
    check(there.some((e) => e.text.includes('Beber água no copo') && e.disabled), `${mode}: bathroom, no glass in the hand: no water in a glass`)
    check(there.some((e) => e.text.includes('Beber água com a mão') && !e.disabled), `${mode}: bathroom, no glass in the hand: water from the hands`)
    await shot('bathroom-no-glass')
    await closeMenu()
  }
  const utility = await sinkOf('utility_sink')
  if (utility) {
    await faceSink(utility)
    await shot('utility-sink-objects')
  }
  await page.close()
}
await browser.close()
console.log(failures.length === 0 ? 'sink uses: all checks passed' : `sink uses: ${failures.length} failed\n${failures.join('\n')}`)
process.exit(failures.length === 0 ? 0 : 1)
