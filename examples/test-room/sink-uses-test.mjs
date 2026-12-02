// Washing the dishes and drinking water at the sinks, in the real room through the action menu (U), in first and third person: the kitchen sink starts with dirty
// dishes, detergent, a sponge and a glass; "Lavar a louça" opens the tap, scrubs foam onto each dish, rinses it under the running water and sets it clean on the
// drainboard; "Beber água" takes the glass, fills it under the tap, closes the tap and drinks; a sink with no glass at hand offers no water. Prints what happened and
// saves shots/sink-<room>-<camera>-*.png. Run: node build.mjs && node sink-uses-test.mjs [url] [first|third|-] [area=house_complete]   (default dist/test-room.html, both
// views, the three sinks on their own); the held glass and dish are measured against the drawn stream of the tap (CLAUDE.md §5).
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
/** The room to open (`area=house_complete`, the whole house); default the three sinks on their own in the furniture room. */
const room = process.argv[4] ?? `items=${['sink_kitchen', 'utility_sink', 'sink_bathroom'].join(',')}&table=0`
const roomName = /area=(\w+)/.exec(room)?.[1] ?? 'furniture'
const SINKS = ['sink_kitchen', 'utility_sink', 'sink_bathroom']
/** How far, on the floor plane, the held glass or dish may be from the tap's stream while it fills or rinses, metres: the stream lands in it. */
const UNDER_STREAM_XZ = 0.07
/**
 * The share of the time the water runs with a thing in the hands that the thing must spend under the stream: more than half. The rest is the hands bringing it in
 * and taking it back between the strokes (each hand use starts and ends at the hand rest).
 */
const UNDER_STREAM_SHARE = 0.5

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
  await page.goto(`${base}?${room}&cam=${mode}`, { timeout: 180000 })
  await page.waitForFunction(() => window.__testRoom, null, { timeout: 420000 })
  await page.waitForFunction((ids) => ids.every((id) => window.__testRoom.spawned().some((s) => s.itemId === id)), SINKS, { timeout: 60000 })
  await page.waitForTimeout(2000)
  const shot = (/** @type {string} */ name) => page.screenshot({ path: join(shots, `sink-${roomName}-${mode}-${name}.png`), timeout: 180000 })
  /** The sink of that type: its id and where it stands. */
  const sinkOf = (/** @type {string} */ type) => page.evaluate((t) => {
    const s = window.__testRoom.spawned().find((x) => x.itemId === t)
    return s ? { id: s.objectId, at: [s.root.position.x, s.root.position.y, s.root.position.z], ry: s.root.rotation.y } : null
  }, type)
  /** Stands in front of the sink and looks into its bowl. */
  const faceSink = async (/** @type {{ id: string; at: number[]; ry: number }} */ sink) => {
    const [x, , z] = sink.at
    const front = [Math.sin(sink.ry), Math.cos(sink.ry)]
    // the bowl of the sink, a little under its top (a basin is lower than a kitchen counter)
    const top = await page.evaluate((id) => {
      const root = window.__testRoom.spawned().find((s) => s.objectId === id)?.root
      return root ? new window.__THREE.Box3().setFromObject(root).max.y : 0.9
    }, sink.id)
    /** @type {[Vec3, Vec3]} */
    const sight = [[x + front[0] * 0.75, 1.6, z + front[1] * 0.75], [x - 0.08, Math.min(top, 1.0) - 0.12, z - 0.02]]
    await page.evaluate(([eye, target]) => window.__testRoom.look(eye, target), sight)
    await page.waitForTimeout(400)
  }
  /** Opens the action menu (U) and answers its entries: label and whether it can be chosen. */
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
  /** The last lines of the room's log. */
  const said = () => page.evaluate(() => window.__testRoom.log.entries().slice(-6).map((e) => e.text))
  const items = (/** @type {string} */ itemId) => page.evaluate((id) => window.__testRoom.spawned().filter((s) => s.itemId.endsWith(id)).map((s) => ({ id: s.objectId, x: s.root.position.x, y: s.root.position.y, z: s.root.position.z })), itemId)
  const heard = (/** @type {RegExp} */ text, timeout = 90000) => page.waitForFunction((src) => window.__testRoom.log.entries().some((e) => new RegExp(src).test(e.text ?? '')), text.source, { timeout }).then(() => true, () => false)
  /**
   * Where the running stream of the sink `sinkId` leaves its tap, world metres: the first ring of the drawn stream that falls inside the sink's own box, the nearest to
   * its middle (null when its water does not run). The drawn streams are a pool shared by every tap in the scene, so a room with many sinks (the whole house) has
   * other streams running too: only the one over the tested sink counts.
   */
  const outlet = (/** @type {string} */ sinkId) => page.evaluate((id) => {
    const room = window.__testRoom
    const T = window.__THREE
    const sink = room.spawned().find((s) => s.objectId === id)?.root
    if (!sink) return null
    const box = new T.Box3().setFromObject(sink).expandByScalar(0.05)
    const middle = box.getCenter(new T.Vector3())
    /** @type {[number, number, number] | null} */
    let at = null
    let nearest = Infinity
    room.scene.traverse((o) => {
      if (!o.visible || !/^effects:stream/.test(o.name)) return
      const pos = /** @type {import('three').Mesh} */ (o).geometry.getAttribute('position')
      const v = new T.Vector3()
      let x = 0, y = 0, z = 0
      for (let i = 0; i < 9; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld)
        x += v.x; y += v.y; z += v.z
      }
      const ring = new T.Vector3(x / 9, y / 9, z / 9)
      if (!Number.isFinite(ring.x) || Math.abs(ring.x) + Math.abs(ring.z) === 0 || !box.containsPoint(ring)) return
      const d = Math.hypot(ring.x - middle.x, ring.z - middle.z)
      if (d < nearest) {
        nearest = d
        at = [ring.x, ring.y, ring.z]
      }
    })
    return at
  }, sinkId)
  /** The centre of the thing the hand holds now (the held piece of the room, whatever else of its kind lies around), world metres. */
  const heldAt = () => page.evaluate(() => {
    const room = window.__testRoom
    const piece = room.renderer.pieces().find((p) => p.held)
    if (!piece) return null
    const c = new window.__THREE.Box3().setFromObject(piece.root).getCenter(new window.__THREE.Vector3())
    return [c.x, c.y, c.z]
  })
  /**
   * Follows a use at the sink `sinkId` from now until `done` is logged: every 100 ms in which its water runs and the hand holds a thing, whether that thing is under
   * the stream (within `UNDER_STREAM_XZ` of it on the floor plane, below the outlet). Answers the share of that time it was, the nearest it came and the seconds
   * measured: the whole use, the scrub and the rinse alike, not the best moment of it, and whether `done` came. `shots` are taken on the way, at their second of the use.
   */
  const underStream = async (/** @type {string} */ sinkId, /** @type {RegExp} */ done, /** @type {ReadonlyArray<readonly [number, string]>} */ shots = [], timeout = 90000) => {
    const taken = new Set()
    const from = await page.evaluate(() => window.__testRoom.log.entries().length)
    const finished = () => page.evaluate(([n, src]) => window.__testRoom.log.entries().slice(Number(n)).some((e) => new RegExp(String(src)).test(e.text ?? '')), [from, done.source])
    let samples = 0
    let under = 0
    let nearest = Infinity
    let ended = false
    for (let t = 0; t < timeout / 1000 && !(ended = await finished()); t += 0.1) {
      for (const [at, name] of shots) if (!taken.has(name) && t >= at) await shot(name).then(() => taken.add(name))
      const [o, h] = [await outlet(sinkId), await heldAt()]
      if (o && h) {
        samples++
        const xz = Math.hypot(h[0] - o[0], h[2] - o[2])
        nearest = Math.min(nearest, xz)
        if (xz <= UNDER_STREAM_XZ && o[1] - h[1] > 0) under++
      }
      await page.waitForTimeout(100)
    }
    return { share: samples ? under / samples : 0, nearest, seconds: samples / 10, ended }
  }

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
  // the whole wash, the scrub and the rinse: while the water runs with the dish in the hands, the dish is under the stream most of the time
  const plateUnder = await underStream(kitchen.id, /Louça lavada/, [[2, 'washing-foam'], [5.5, 'washing-rinse']])
  console.log(`${mode}: plate vs stream`, JSON.stringify(plateUnder))
  check(plateUnder.share > UNDER_STREAM_SHARE, `${mode}: the dish is held under the running tap through the scrub and the rinse (${(plateUnder.share * 100).toFixed(0)} % of ${plateUnder.seconds.toFixed(1)} s, nearest ${plateUnder.nearest.toFixed(3)} m)`)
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
  // the glass on the counter of this sink: a room with many sinks (the whole house) has a glass on other counters too
  const cup = await page.evaluate((id) => {
    const room = window.__testRoom
    /** @type {Vec3[]} */
    const out = []
    room.spawned().find((s) => s.objectId === id)?.root.traverse((n) => { if (n.userData.contents?.item === 'cup' && n.userData.contents.container === 'counter') { const p = n.getWorldPosition(new window.__THREE.Vector3()); out.push([p.x, p.y, p.z]) } })
    return out[0] ?? null
  }, kitchen.id)
  check(cup, `${mode}: a glass on the counter`)
  if (cup) {
    const [x, , z] = kitchen.at
    const front = [Math.sin(kitchen.ry), Math.cos(kitchen.ry)]
    /** @type {Vec3} */
    const glassTop = [cup[0], cup[1] + 0.04, cup[2]]
    /** @type {[Vec3, Vec3]} */
    const toGlass = [[x + front[0] * 0.75, 1.5, z + front[1] * 0.75], glassTop]
    await page.evaluate(([eye, target]) => window.__testRoom.look(eye, target), toGlass)
    // the body stops at the counter and the eye sits at its own height: aim again from where the camera really is
    for (let i = 0; i < 2; i++) {
      await page.waitForTimeout(300)
      await page.evaluate((target) => { const room = window.__testRoom; const c = room.camera.position; room.look([c.x, c.y, c.z], target) }, glassTop)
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
    // the filling, until the tap is closed: the glass under the stream most of the time the water runs
    const glassUnder = await underStream(kitchen.id, /off_tap_handle/, [[1, 'filling-glass']])
    console.log(`${mode}: glass vs stream`, JSON.stringify(glassUnder))
    check(glassUnder.share > UNDER_STREAM_SHARE, `${mode}: the glass is held under the running tap while it fills (${(glassUnder.share * 100).toFixed(0)} % of ${glassUnder.seconds.toFixed(1)} s, nearest ${glassUnder.nearest.toFixed(3)} m)`)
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
    // the laundry tub washes its dirty plate too, with its own detergent and sponge; the glass in the hand is put down first
    await page.evaluate(() => window.__testRoom.avatarState().holding && window.__testRoom.grab())
    await page.waitForTimeout(400)
    await page.evaluate(() => window.__testRoom.setCameraMode('first'))
    await faceSink(utility)
    await shot('utility-sink-objects')
    const tub = await menu()
    await page.evaluate((m) => window.__testRoom.setCameraMode(m), mode)
    console.log(`${mode}: tub menu`, JSON.stringify(tub))
    check(tub.some((e) => e.text.includes('Lavar a louça') && !e.disabled), `${mode}: the laundry tub offers to wash its dirty dishes`)
    check(await choose('Lavar a louça'), `${mode}: tub wash chosen`)
    const tubUnder = await underStream(utility.id, /Louça lavada/, [[2.6, 'utility-sink-washing'], [5.5, 'utility-sink-rinse']])
    console.log(`${mode}: tub plate vs stream`, JSON.stringify(tubUnder))
    check(tubUnder.share > UNDER_STREAM_SHARE, `${mode}: the laundry tub's dish is held under its tap through the scrub and the rinse (${(tubUnder.share * 100).toFixed(0)} % of ${tubUnder.seconds.toFixed(1)} s)`)
    check(tubUnder.ended, `${mode}: the laundry tub washed its dishes`)
  }
  await page.close()
}
await browser.close()
console.log(failures.length === 0 ? 'sink uses: all checks passed' : `sink uses: ${failures.length} failed\n${failures.join('\n')}`)
process.exit(failures.length === 0 ? 0 : 1)
