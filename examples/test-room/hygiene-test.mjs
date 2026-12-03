// Washing the body in the real room through the action menu (U), in first and third person: the shower starts with soap and shampoo on its shelf and the washbasin
// with soap, a toothbrush, toothpaste and a glass on its counter. "Ensaboar-se" and "Passar shampoo" wait for the running shower and leave foam on the forearm and the
// torso or on the hair; "Lavar as mãos" and "Escovar os dentes" open the tap, foam the hands or the mouth and rinse it off. A weapon in the hand makes them wait for free
// hands, a bar of soap shrinks as it is used and a bottle of shampoo runs out. Prints what happened and saves shots/hygiene-<room>-<camera>-*.png.
// Run: node build.mjs && node hygiene-test.mjs [url] [first|third|-] [area=house_complete]   (default dist/test-room.html, both views, the shower and the washbasin on
// their own). The room draws on the machine's GPU, as the browser suites of tools/gpu do (§9: never in CI).
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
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
    /** @type {Vec3} */
    const at = [s.root.position.x, s.root.position.y, s.root.position.z]
    return { id: s.objectId, at, ry: s.root.rotation.y, top: box.max.y }
  }, type)
  /** Stands in front of the fixture, `back` metres out, and looks at `height` over it (the shelf, the bowl). */
  const face = async (/** @type {{ at: Vec3; ry: number }} */ f, /** @type {number} */ height, back = 0.75) => {
    const [x, , z] = f.at
    /** @type {[Vec3, Vec3]} */
    const sight = [[x + Math.sin(f.ry) * back, 1.6, z + Math.cos(f.ry) * back], [x, height, z - 0.05]]
    await page.evaluate(([eye, target]) => window.__testRoom.look(eye, target), sight)
    await page.waitForTimeout(400)
  }
  /** Aims through the eye (the menu offers what the aim rests on: the bowl, not the cabinet door under it), then goes back to this view. */
  const faceThroughEye = async (/** @type {{ at: Vec3; ry: number }} */ f, /** @type {number} */ height, back = 0.75) => {
    await page.evaluate(() => window.__testRoom.setCameraMode('first'))
    await face(f, height, back)
  }
  const backToView = () => page.evaluate((m) => window.__testRoom.setCameraMode(m), mode)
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
    page.waitForFunction((/** @type {{ n: number; src: string }} */ arg) => window.__testRoom.log.entries().slice(arg.n).some((e) => new RegExp(arg.src).test(e.text ?? '')), { n: from, src: text.source }, { timeout }).then(() => true, () => false)
  const said = () => page.evaluate(() => window.__testRoom.log.entries().slice(-4).map((e) => e.text))
  /** The foam on each place of the body now, 0..1 (what the room gives the body to draw: `RoomAvatarState.foam`). */
  const foam = () => page.evaluate(() => window.__testRoom.avatarState().foam ?? null)
  /** The drawn size of the items of an id (a bar of soap shrinks as it is used). */
  const sizeOf = (/** @type {string} */ itemId) => page.evaluate((id) => {
    const THREE = window.__THREE
    /** @type {Vec3[]} */
    const out = []
    if (!THREE) return out
    const measure = (/** @type {import('three').Object3D} */ n) => {
      const size = new THREE.Box3().setFromObject(n).getSize(new THREE.Vector3())
      out.push([+size.x.toFixed(4), +size.y.toFixed(4), +size.z.toFixed(4)])
    }
    // still drawn as a shelf's contents, or taken into the world by its first use
    window.__testRoom.scene.traverse((n) => n.userData.contents?.item === id && n.visible && measure(n))
    for (const s of window.__testRoom.spawned()) if (s.itemId === id || s.itemId.endsWith(`_${id}`)) measure(s.root)
    return out
  }, itemId)
  /** Waits until the menu offers `label` (the water starts to run on the next steps), up to `seconds`. */
  const offeredWithin = async (/** @type {string} */ label, seconds = 6) => {
    for (let t = 0; t < seconds; t += 0.5) {
      const entry = (await menu()).find((e) => e.text.includes(label))
      await closeMenu()
      if (entry && !entry.disabled) return true
      await page.waitForTimeout(500)
    }
    return false
  }
  /**
   * The body seen from before it and from each side, a little ahead (third person only: the follow camera looks at its back). The room's camera stays its own:
   * each view is drawn once by a renderer of the page's three.js with a camera of its own, over the same scene, leaving out of that drawing only the furniture
   * that stands between the camera and the chest (the shower's walls), so the foam on the body shows.
   */
  const frontShot = async (/** @type {string} */ name) => {
    if (mode !== 'third') return
    for (const view of /** @type {const} */ (['front', 'left', 'right'])) {
      const png = await page.evaluate((v) => {
        const THREE = window.__THREE
        const room = window.__testRoom
        const body = room.avatar?.root
        if (!THREE || !body) return null
        body.updateMatrixWorld(true)
        const at = body.getWorldPosition(new THREE.Vector3())
        const turn = body.getWorldQuaternion(new THREE.Quaternion())
        // the body's front is its +z, its side its x
        const ahead = new THREE.Vector3(0, 0, 1).applyQuaternion(turn).setY(0).normalize()
        const side = new THREE.Vector3(1, 0, 0).applyQuaternion(turn).setY(0).normalize()
        const away = v === 'front' ? ahead.clone().multiplyScalar(1.5) : side.clone().multiplyScalar(v === 'left' ? 1.3 : -1.3).addScaledVector(ahead, 0.55)
        const camera = new THREE.PerspectiveCamera(55, 1280 / 720, 0.05, 200)
        camera.position.set(at.x + away.x, at.y + 1.45, at.z + away.z)
        camera.lookAt(at.x, at.y + 1.2, at.z)
        // a piece of furniture between this camera and the chest (the shower's own walls) is left out of this one drawing
        const chest = new THREE.Vector3(at.x, at.y + 1.2, at.z)
        const sight = new THREE.Ray(camera.position.clone(), chest.clone().sub(camera.position).normalize())
        const reach = camera.position.distanceTo(chest)
        const hit = new THREE.Vector3()
        /** @type {import('three').Object3D[]} */
        const hidden = []
        for (const spawned of room.spawned()) {
          if (!spawned.root.visible) continue
          const box = new THREE.Box3().setFromObject(spawned.root)
          if (box.containsPoint(chest) && !box.containsPoint(camera.position) ? sight.intersectBox(box, hit) !== null : sight.intersectBox(box, hit) !== null && camera.position.distanceTo(hit) < reach) {
            spawned.root.visible = false
            hidden.push(spawned.root)
          }
        }
        const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
        renderer.setSize(1280, 720, false)
        renderer.toneMapping = THREE.ACESFilmicToneMapping
        renderer.render(room.scene, camera)
        for (const root of hidden) root.visible = true
        const url = renderer.domElement.toDataURL('image/png')
        renderer.dispose()
        renderer.forceContextLoss()
        return url
      }, view)
      if (png) writeFileSync(join(shots, `hygiene-${roomName}-${mode}-${name}-${view}.png`), Buffer.from(png.split(',')[1] ?? '', 'base64'))
    }
  }
  /** Waits, up to `seconds`, until the most foam on `surfaces` reaches `share` (the foam grows over the scrub): answers the peak of every place. */
  const foamUntil = async (/** @type {readonly string[]} */ surfaces, share = 0.8, seconds = 15) => {
    /** @type {Record<string, number>} */
    const peak = {}
    for (let t = 0; t < seconds; t += 0.2) {
      for (const [k, v] of Object.entries((await foam()) ?? {})) peak[k] = Math.max(peak[k] ?? 0, v)
      if (surfaces.some((surface) => (peak[surface] ?? 0) >= share)) break
      await page.waitForTimeout(200)
    }
    return peak
  }
  /** Runs a menu action and waits for its end; answers the menu, the foam peak and whether it ended washed. */
  const wash = async (/** @type {string} */ label, /** @type {string} */ shotName, /** @type {readonly string[]} */ surfaces) => {
    const entries = await menu()
    const offered = entries.find((e) => e.text.includes(label))
    console.log(`${mode}: menu`, JSON.stringify(entries))
    check(offered && !offered.disabled, `${mode}: "${label}" offered (${JSON.stringify(offered)})`)
    const from = await logSize()
    if (offered && !offered.disabled) check(await choose(label), `${mode}: "${label}" chosen`)
    else await closeMenu()
    const peak = await foamUntil(surfaces)
    await shot(shotName)
    await frontShot(shotName)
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
    // the washing uses are listed once the room lends a body to play them: wait for it
    for (let t = 0; t < 30 && !(await menu()).some((e) => e.text.includes('Ensaboar-se')); t++) {
      await closeMenu()
      await page.waitForTimeout(1000)
    }
    await closeMenu()
    const off = await menu()
    console.log(`${mode}: shower menu, water off`, JSON.stringify(off))
    check(off.some((e) => e.text.includes('Ensaboar-se') && e.disabled), `${mode}: soaping waits for the running shower`)
    await shot('shower-menu-off')
    check(await choose('Abrir / fechar'), `${mode}: shower door opened, to step in under the water`)
    await page.waitForTimeout(1500)
    // the open door stands where the aim was: the valve and the shelf are past it
    await closeMenu()
    await face(shower, 0.9, 1.1)
    console.log(`${mode}: shower menu, door open`, JSON.stringify(await menu()))
    check(await choose('Ligar o chuveiro'), `${mode}: shower turned on`)
    check(await offeredWithin('Ensaboar-se'), `${mode}: soaping offered once the shower runs`)
    const soapBefore = await sizeOf('soap')
    const body = await wash('Ensaboar-se', 'lather-body-foam', ['arms', 'torso'])
    check((body.peak.arms ?? 0) > 0 && (body.peak.torso ?? 0) > 0, `${mode}: soaping leaves foam on the forearm and the torso (${JSON.stringify(body.peak)})`)
    check(body.done, `${mode}: soaped and rinsed under the shower`)
    console.log(`${mode}: soap sizes before ${JSON.stringify(soapBefore)}, after ${JSON.stringify(await sizeOf('soap'))}`)
    await face(shower, 0.9, 1.1)
    const hair = await wash('Passar shampoo', 'shampoo-hair-foam', ['hair'])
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
    await faceThroughEye(basin, basin.top - 0.1)
    await backToView()
    await shot('washbasin-counter')
    await faceThroughEye(basin, basin.top - 0.1)
    const hands = await wash('Lavar as mãos', 'wash-hands-foam', ['hands'])
    check((hands.peak.hands ?? 0) > 0, `${mode}: washing the hands leaves foam on them (${JSON.stringify(hands.peak)})`)
    check(hands.done, `${mode}: hands washed and rinsed`)
    await backToView()
    await faceThroughEye(basin, basin.top - 0.1)
    const teeth = await wash('Escovar os dentes', 'brush-teeth-foam', ['mouth'])
    await backToView()
    check((teeth.peak.mouth ?? 0) > 0, `${mode}: brushing leaves foam at the mouth (${JSON.stringify(teeth.peak)})`)
    check(teeth.done, `${mode}: teeth brushed`)
    await page.evaluate((w) => window.__testRoom.equip(w), WEAPON)
    await page.waitForTimeout(1200)
    await faceThroughEye(basin, basin.top - 0.1)
    const armed = await menu()
    await backToView()
    console.log(`${mode}: washbasin menu, armed`, JSON.stringify(armed))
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
    let waits = 0
    for (let run = 0; run < MAX_SHAMPOO_RUNS && !spent; run++) {
      await face(shower, 0.9, 1.1)
      const entries = await menu()
      const entry = entries.find((e) => e.text.includes('Passar shampoo'))
      // the last run still going (a slow page): wait for it instead of reading its "in use" as the bottle being empty
      if (entry?.disabled && /em uso/i.test(entry.text) && waits++ < 20) {
        await closeMenu()
        await page.waitForTimeout(3000)
        run--
        continue
      }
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
