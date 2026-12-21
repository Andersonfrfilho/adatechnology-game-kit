// The arms of the player's mannequin while the view looks down, level and up (owner, 2026-12-21: "quando eu olho para baixo os braços vão para trás"), recorded in the browser, first and third
// person (CLAUDE.md §5), standing and walking: the trunk bows with the look and the arms go on hanging instead of swinging back with it. Third person from the side and from behind. Each print
// carries the wrist's offset from its shoulder along the body's front (metres, negative behind), in olhar-baixo.json. Prints go to OB_OUT (default .omc/olhar-baixo/shots).
// Run: node build.mjs && node olhar-baixo.mjs (file://, the network blocked); OB_URL opens a page served here instead.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.OB_OUT ?? join(here, '../../.omc/olhar-baixo/shots')
const url = process.env.OB_URL
if (url === undefined && !existsSync(page)) {
  console.log('olhar-baixo: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return undefined } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('olhar-baixo: playwright not found: skipped')
  process.exit(0)
}

const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area', ...(url ? { url } : {}) })
const { page: tab } = opened
/** @type {{ file: string, note: string, wrists?: unknown }[]} */
const prints = []
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)
/** @param {'first' | 'third'} mode */
const camera = async (mode) => {
  await run((m) => /** @type {any} */ (window).__testRoom.setCameraMode(m), mode)
  await tab.waitForTimeout(500)
}
/** Turns the held view to `degrees` of pitch (negative down), the way the mouse does. @param {number} degrees */
const pitchTo = (degrees) =>
  run((d) => {
    const control = /** @type {any} */ (window).__testRoom.viewControl
    control.turnBy((d * Math.PI) / 180 - control.pitch, 0)
  }, degrees)
/** Each wrist's offset from its shoulder along the body's front (+z of the body), metres. */
const wrists = () =>
  run(() => {
    const avatar = /** @type {any} */ (window).__mannequin.play.avatar
    avatar.root.updateWorldMatrix(true, true)
    const inverse = avatar.root.matrixWorld.clone().invert()
    /** @type {Record<string, number>} */
    const row = {}
    for (const side of ['L', 'R']) {
      const at = (/** @type {string} */ id) => avatar.mannequin.nodes.get(id).getWorldPosition(new avatar.root.position.constructor()).applyMatrix4(inverse)
      row[side] = +(at(`wrist${side}`).z - at(`shoulder${side}`).z).toFixed(3)
    }
    return row
  })
/** @param {'side' | 'back' | null} view */
const placeCamera = (view) =>
  run((v) => {
    const room = /** @type {any} */ (window).__testRoom
    if (!v) return room.setDebugCamera(null)
    const at = (/** @type {any} */ (window)).__mannequin.play.avatar.root.position.toArray()
    room.setDebugCamera(v === 'side' ? { position: [at[0] + 2.6, 1.1, at[2]], target: [at[0], 1.0, at[2]], fov: 45 } : { position: [at[0], 1.7, at[2] + 2.4], target: [at[0], 0.95, at[2]], fov: 48 })
  }, view)

try {
  await tab.waitForTimeout(3000)
  await run(() => {
    const canvas = document.querySelector('canvas')
    for (const element of document.body.querySelectorAll('*')) if (element !== canvas && !element.contains(canvas)) /** @type {HTMLElement} */ (element).style.visibility = 'hidden'
  })
  await run(() => /** @type {any} */ (window).__testRoom.bench('mannequin_area').act('play'))
  await run(async () => {
    const play = /** @type {any} */ (window).__mannequin.play
    for (let i = 0; i < 600 && play.status.includes('montando'); i++) await new Promise((resolve) => setTimeout(resolve, 50))
    await play.ready()
  })
  await tab.waitForTimeout(1500)
  await tab.keyboard.down('KeyS')
  await tab.waitForTimeout(500)
  await tab.keyboard.up('KeyS')
  await tab.waitForTimeout(800)
  /** @type {{ mode: 'first' | 'third', views: ('side' | 'back' | null)[] }[]} */
  const plan = [
    { mode: 'first', views: [null] },
    { mode: 'third', views: [null, 'side', 'back'] },
  ]
  for (const { mode, views } of plan) {
    await placeCamera(null)
    await camera(mode)
    /** @type {{ gait: string, name: string, degrees: number, guard?: boolean, crouch?: boolean }[]} */
    const cases = []
    for (const gait of ['parado', 'andando']) for (const [name, degrees] of /** @type {const} */ ([['reto', 0], ['baixo', -75], ['cima', 70]])) cases.push({ gait, name, degrees })
    // the guard held (and the low guard, the view down) and the crouch looking down: the arms there are the guard's and the crouch's, not hanging
    cases.push({ gait: 'parado', name: 'guarda', degrees: 0, guard: true }, { gait: 'parado', name: 'guarda-baixa', degrees: -75, guard: true }, { gait: 'parado', name: 'agachado-baixo', degrees: -75, crouch: true })
    for (const { gait, name, degrees, guard, crouch } of cases) {
      await pitchTo(degrees)
      if (guard) await run(() => /** @type {any} */ (window).__mannequin.play.avatar.guard(true))
      if (crouch) await tab.keyboard.down('KeyC')
      if (gait === 'andando') await tab.keyboard.down('KeyW')
      await tab.waitForTimeout(gait === 'andando' ? 900 : 1200)
      await pitchTo(degrees)
      await tab.waitForTimeout(700)
      await run(() => /** @type {any} */ (window).__testRoom.pause())
      const row = await wrists()
      for (const view of views) {
        await placeCamera(view)
        await tab.waitForTimeout(400)
        const file = `${mode === 'first' ? '1a' : '3a'}-${gait}-${name}${view ? `-${view === 'side' ? 'lado' : 'tras'}` : ''}.png`
        await tab.screenshot({ path: join(out, file) })
        prints.push({ file, note: `${mode} person, ${gait}, view ${name} (${degrees} degrees)${view ? `, seen from the ${view}` : ''}`, wrists: row })
        console.log(`olhar-baixo: ${file} wrists ${JSON.stringify(row)}`)
      }
      await placeCamera(null)
      await run(() => /** @type {any} */ (window).__testRoom.resume())
      if (gait === 'andando') await tab.keyboard.up('KeyW')
      if (crouch) await tab.keyboard.up('KeyC')
      if (guard) await run(() => /** @type {any} */ (window).__mannequin.play.avatar.guard(false))
      await tab.waitForTimeout(600)
    }
  }
  writeFileSync(join(out, '../olhar-baixo.json'), JSON.stringify(prints, null, 1))
} finally {
  await opened.browser.close()
}
