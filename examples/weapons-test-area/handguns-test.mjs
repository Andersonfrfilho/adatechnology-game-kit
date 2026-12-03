// Rule 5 for handguns: one pistol and one revolver in the hand, first and third person, as strips of frames of the reload from empty, the shots (revolver: the cylinder and the hammer
// between them), the aim down the sights, the hand weapon put away and drawn again, and standing and walking with the aim high, level and low.
// Prints go to examples/weapons-test-area/shots/handguns (the PNGs are not tracked). Run: node build.mjs && node handguns-test.mjs [weapon,weapon] [scenario,scenario]
// The scenarios: reload, shots, aim, holster, poses. The weapons default to a pistol and a revolver of the catalogue.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'
import { writeStrip } from '../../tools/check-area/phase-zero.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-armas.html')
if (!existsSync(page)) throw new Error('dist/sala-armas.html missing: run node build.mjs (and build examples/test-room first)')
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) throw new Error('playwright not found')

const out = join(here, 'shots/handguns')
mkdirSync(out, { recursive: true })
const [weaponArg, scenarioArg] = process.argv.slice(2)
const weapons = (weaponArg ?? 'fn_five_seven,colt_python').split(',')
const scenarios = (scenarioArg ?? 'reload,shots,aim,holster,poses').split(',')
/** The aim point's rise over 10 m for the scenarios that look at the hands (a gun held at the hip is under the view looking level). */
const LOOK_DOWN = -12
const CELL = 560
/** Steps of the fixed clock between two frames of a strip (a step is 1/60 s). */
const GAP = 12
/** Third person, for the holster: the player's right hip, with the holster, in the middle of the frame. */
const HOLSTER_CAMERA = process.env.HOLSTER_CAM ? JSON.parse(process.env.HOLSTER_CAM) : { position: [-0.6, 1.2, 3.4], target: [-1.0, 1.0, 5], fov: 40 }

const opened = await openRoomPage({ chromium, pageFile: page })
const { page: tab, context } = opened

/** Runs in the page: puts `weapon` in the hand in `mode`, steady, the room paused. */
/** @param {{ weapon: string, mode: string, rise: number }} params */
async function holdInPage({ weapon, mode, rise }) {
  const room = /** @type {any} */ (window).__testRoom
  room.setDebugCamera(null)
  if (room.paused) room.resume()
  room.environment.set({ nightFactor: 0, rain: 0, windX: 0, windZ: 0, windSpeed: 0, gust: 0, wetness: 0 })
  room.clear()
  room.setCameraMode(mode)
  room.equip(weapon)
  room.waitUntilReady()
  document.querySelectorAll('.tr-root').forEach((node) => { /** @type {HTMLElement} */ (node).style.display = 'none' })
  if (mode !== 'first') room.look([0, 1.7, 6], [0, 1.7 + rise, -4])
  for (let frame = 0; frame < 30; frame++) room.update(1 / 60)
  room.pause()
}

/** Runs in the page: the first-person eye turned down by a drag of the mouse (a press and a move of 4 px or more is a look, not a shot); the player's pitch is not the scripted eye's. */
/** @param {number} moves */
async function lookDownInPage(moves) {
  const room = /** @type {any} */ (window).__testRoom
  room.resume()
  room.webgl.domElement.dispatchEvent(new MouseEvent('mousedown', { button: 0, cancelable: true, bubbles: true }))
  for (let n = 0; n < moves; n++) window.dispatchEvent(new MouseEvent('mousemove', { movementX: 0, movementY: 22, bubbles: true }))
  window.dispatchEvent(new MouseEvent('mouseup', { button: 0, cancelable: true, bubbles: true }))
  for (let frame = 0; frame < 4; frame++) room.update(1 / 60)
  room.pause()
}

/** Runs in the page: `steps` exact steps of the fixed clock, then the room paused again. */
/** @param {number} steps */
async function stepInPage(steps) {
  const room = /** @type {any} */ (window).__testRoom
  room.resume()
  for (let frame = 0; frame < steps; frame++) room.update(1 / 60)
  room.pause()
  return { ammo: room.tool.ammo, reloading: room.tool.reloading === true }
}

/** Runs in the page: the keys and the mouse as the player presses them. */
/** @param {{ code?: string, button?: number }} keys */
async function pressInPage({ code, button }) {
  const room = /** @type {any} */ (window).__testRoom
  room.resume()
  if (code) window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }))
  if (button !== undefined) room.webgl.domElement.dispatchEvent(new MouseEvent('mousedown', { button, cancelable: true, bubbles: true }))
  room.pause()
}
/** @param {{ code?: string, button?: number }} keys */
async function releaseInPage({ code, button }) {
  const room = /** @type {any} */ (window).__testRoom
  room.resume()
  if (code) window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }))
  if (button !== undefined) room.webgl.domElement.dispatchEvent(new MouseEvent('mouseup', { button, cancelable: true, bubbles: true }))
  room.pause()
}

async function fireInPage() {
  const room = /** @type {any} */ (window).__testRoom
  room.resume()
  const status = room.use()
  room.pause()
  return String(status)
}

async function emptyInPage() {
  const room = /** @type {any} */ (window).__testRoom
  room.resume()
  for (let n = 0; room.tool.ammo > 0 && n < 200; n++) {
    room.use()
    for (let frame = 0; frame < 14; frame++) room.update(1 / 60)
  }
  for (let frame = 0; frame < 90; frame++) room.update(1 / 60)
  room.pause()
}

/** The weapon in the hand and the view settled: the area's loading card (it opens again after a clear) gone. */
/** @param {{ weapon: string, mode: string, rise: number, camera?: object }} args */
const hold = async (args) => {
  await tab.evaluate(holdInPage, args)
  await tab.waitForFunction(() => !document.body.innerText.includes('Abrindo'), null, { timeout: 120000 })
  // third person: a camera at the player's front right, level with the chest, where the hands and the gun in them are seen
  if (args.mode === 'third') await tab.evaluate((/** @type {object} */ camera) => /** @type {any} */ (window).__testRoom.setDebugCamera(camera), args.camera ?? { position: [0.9, 1.35, 3.6], target: [0, 1.15, 5], fov: 38 })
  if (args.mode === 'first' && args.rise < 0) await tab.evaluate(lookDownInPage, 12)
  await tab.evaluate(stepInPage, 30)
  // a revolver of the room can come with an empty cylinder: load it, so the strips show a loaded one
  if ((await tab.evaluate(() => /** @type {any} */ (window).__testRoom.tool.ammo)) === 0) {
    await tab.evaluate(pressInPage, { code: 'KeyR' })
    for (let n = 0; n < 12; n++) await tab.evaluate(stepInPage, 60)
  }
}
/** @param {number} steps */
const step = (steps) => tab.evaluate(stepInPage, steps)
/** The part of the 1600 x 900 view that holds the weapon and the hands (first person: below the middle, third: the body in the middle). */
/** @type {Record<string, { x: number, y: number, width: number, height: number }>} */
const CLIPS = { first: { x: 350, y: 250, width: 900, height: 650 }, third: { x: 450, y: 150, width: 700, height: 570 } }
let currentMode = 'first'
/** The slide, the hammer and the cylinder of the weapon in hand, for the label of a frame: a number is a proof where a still frame cannot show a part from this side. */
const partsOf = () =>
  tab.evaluate(() => {
    const room = /** @type {any} */ (window).__testRoom
    const view = room.scene.getObjectByName('weapon-viewmodel')
    const slide = view?.getObjectByName('slide')
    const hammer = view?.getObjectByName('hammer')
    const cylinder = view?.getObjectByName('cylinder')
    return [slide ? `slide ${(slide.position.x * 1000).toFixed(0)}mm` : '', hammer ? `hammer ${hammer.rotation.z.toFixed(2)}` : '', cylinder ? `cyl ${cylinder.rotation.x.toFixed(2)}` : '', `ammo ${room.tool.ammo}`].filter(Boolean).join(' ')
  })
/** @param {string} label */
const shoot = async (label) => {
  await tab.waitForTimeout(250)
  return { png: await tab.screenshot({ clip: CLIPS[currentMode] }), label: `${label} ${await partsOf()}` }
}
/** @param {string} file @param {any[]} frames @param {number} columns */
const strip = async (file, frames, columns) => {
  const written = await writeStrip({ context, frames, file: join(out, `${file}.png`), columns, cellWidth: CELL })
  console.log(`${file}.png ${written.width}px ${frames.length} frames`)
}

/** `count` frames, `GAP` steps apart, from where the room is now. */
/** @param {number} count @param {string} label @param {boolean} [first] @param {number} [gap] */
async function frames(count, label, first = true, gap = GAP) {
  const list = []
  for (let at = 0; at < count; at++) {
    if (at > 0 || !first) await step(gap)
    list.push(await shoot(`${label} +${((at + (first ? 0 : 1)) * gap) / 60}s`))
  }
  return list
}

for (const weapon of weapons) {
  for (const mode of (process.env.MODES ?? 'first,third').split(',')) {
    const name = `${weapon}-${mode}`
    const isRevolver = /colt_python|sw_|taurus_82/.test(weapon)
    currentMode = mode
    if (scenarios.includes('reload')) {
      await hold({ weapon, mode, rise: mode === 'first' ? 0 : LOOK_DOWN })
      await tab.evaluate(emptyInPage)
      await shoot('empty').then((frame) => strip(`${name}-0-empty`, [frame], 1))
      // the gun at the hip is under the eye in a still frame: the first-person strip is shot over the sights, where the whole gun and both hands are in view
      if (mode === 'first') { await tab.evaluate(pressInPage, { button: 2 }); await step(40) }
      await tab.evaluate(pressInPage, { code: 'KeyR' })
      await strip(`${name}-1-reload`, await frames(isRevolver ? 16 : 12, 'reload', false, isRevolver ? 30 : GAP), 4)
      if (mode === 'first') await tab.evaluate(releaseInPage, { button: 2 })
    }
    if (scenarios.includes('shots')) {
      await hold({ weapon, mode, rise: mode === 'first' ? 0 : LOOK_DOWN })
      if (mode === 'first') { await tab.evaluate(pressInPage, { button: 2 }); await step(40) }
      const list = [await shoot('rest')]
      for (let shot = 1; shot <= 4; shot++) {
        await tab.evaluate(fireInPage)
        await step(4)
        list.push(await shoot(`shot ${shot} +4`))
        await step(40)
        list.push(await shoot(`shot ${shot} settled`))
      }
      await strip(`${name}-2-shots`, list, 3)
      if (mode === 'first') await tab.evaluate(releaseInPage, { button: 2 })
    }
    if (scenarios.includes('hammer') && isRevolver) {
      // single action: the thumb takes the hammer back (the cylinder turns), the shot only drops it, then the trigger alone does both
      await hold({ weapon, mode, rise: mode === 'first' ? 0 : LOOK_DOWN })
      if (mode === 'first') { await tab.evaluate(pressInPage, { button: 2 }); await step(40) }
      const list = [await shoot('rest')]
      await tab.evaluate(pressInPage, { code: 'Comma' })
      await step(10)
      list.push(await shoot('cocked'))
      await tab.evaluate(fireInPage)
      await step(4)
      list.push(await shoot('shot from the cocked hammer +4'))
      await step(40)
      list.push(await shoot('settled'))
      await tab.evaluate(fireInPage)
      await step(4)
      list.push(await shoot('double action shot +4'))
      await step(40)
      list.push(await shoot('settled'))
      await strip(`${name}-5-hammer`, list, 3)
      if (mode === 'first') await tab.evaluate(releaseInPage, { button: 2 })
    }
    if (scenarios.includes('holster')) {
      await hold({ weapon, mode, rise: 0, camera: HOLSTER_CAMERA })
      // J pressed with the gun at the waist, not aimed: the view is tilted down (the owner's step) so the hip and the hand are in the frame
      if (mode === 'first') { await tab.evaluate(lookDownInPage, Number(process.env.LOOK_MOVES ?? 18)); await step(20) }
      const list = [await shoot('in hand')]
      await tab.evaluate(pressInPage, { code: 'KeyJ' })
      list.push(...(await frames(5, 'putting away', false)))
      await tab.evaluate(pressInPage, { code: 'KeyJ' })
      list.push(...(await frames(5, 'drawing', false)))
      await strip(`${name}-4-holster`, list, 4)
    }
    if (scenarios.includes('aim')) {
      await hold({ weapon, mode, rise: 0 })
      const list = [await shoot('hip')]
      await tab.evaluate(pressInPage, { button: 2 })
      await step(60)
      list.push(await shoot('aimed'))
      await tab.evaluate(fireInPage)
      await step(3)
      list.push(await shoot('aimed shot +3'))
      await tab.evaluate(releaseInPage, { button: 2 })
      await strip(`${name}-3-aim`, list, 3)
    }
  }
}
writeFileSync(join(out, 'errors.json'), JSON.stringify({ errors: opened.errors, external: opened.external }, null, 2))
await opened.browser.close()
