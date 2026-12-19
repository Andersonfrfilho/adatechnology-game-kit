// The sideways gaits of the player body (CLAUDE.md §5), recorded in the browser: the side step (feet apart, feet closed), the side run in flight, a diagonal, the backward walk, all third person
// from the debug camera close to the legs, and first person moving sideways. Each print is taken with the room paused at the moment the gait is asked for.
// Prints go to examples/characters-test-area/shots/side/ (or SIDE_OUT), with index.json listing each print.
// Run: node build.mjs && node side.mjs. Software GL, file:// with the network blocked.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'
import { frameBodyInPage } from '../../tools/check-area/phase-zero.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.SIDE_OUT ?? join(here, 'shots/side')
if (!existsSync(page)) {
  console.log('side: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('side: playwright not found: skipped')
  process.exit(0)
}

const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area' })
const { page: tab } = opened
/** @type {{ file: string, note: string }[]} */
const prints = []
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)
/** @param {string} file @param {string} note */
const shot = async (file, note) => {
  await tab.screenshot({ path: join(out, file) })
  prints.push({ file, note })
  console.log(`side: ${file} - ${note}`)
}
/** @param {'keydown' | 'keyup'} type @param {string[]} codes */
const keys = (type, codes) => run(([t, list]) => list.forEach((/** @type {string} */ code) => window.dispatchEvent(new KeyboardEvent(t, { code }))), [type, codes])
/**
 * Holds `codes`, waits until `when` (a body run in the page, given the avatar and the gap between the ankles along the body's left, metres) is true, pauses the room and returns what was read.
 * @param {string[]} codes @param {string} when
 */
const holdUntil = async (codes, when) => {
  await keys('keydown', codes)
  await tab.waitForTimeout(1500)
  await tab.waitForFunction(`(() => {
    const w = window
    const avatar = w.__mannequin.play.avatar
    const rest = 0.073 * avatar.root.scale.y
    const at = (id) => avatar.mannequin.nodes.get(id).getWorldPosition(new avatar.root.position.constructor())
    const l = at('ankleL')
    const r = at('ankleR')
    const gap = Math.hypot(l.x - r.x, l.z - r.z)
    const lift = Math.min(l.y, r.y) - avatar.root.position.y
    const high = Math.max(l.y, r.y) - avatar.root.position.y
    return (${when})
  })()`, null, { timeout: 60000, polling: 'raf' })
  await run(() => /** @type {any} */ (window).__testRoom.pause())
  const read = await run(() => {
    const avatar = /** @type {any} */ (window).__mannequin.play.avatar
    return { side: avatar.side, locomotion: avatar.locomotion.id }
  })
  await tab.waitForTimeout(500)
  return read
}
const release = async (/** @type {string[]} */ codes) => {
  await run(() => /** @type {any} */ (window).__testRoom.resume())
  await keys('keyup', codes)
  await tab.waitForTimeout(600)
}
/** @param {number} azimuthDeg */
const closeUp = (azimuthDeg) => run(frameBodyInPage, { azimuthDeg, distance: 3.8, fovDeg: 34, lookHeight: 0.9 })

try {
  await run(() => {
    const w = /** @type {any} */ (window)
    const canvas = document.querySelector('canvas')
    const app = document.getElementById('app')
    if (app) for (const element of app.querySelectorAll('*')) if (element !== canvas && !element.contains(canvas)) /** @type {HTMLElement} */ (element).style.visibility = 'hidden'
    if (w.__testRoom.paused) w.__testRoom.resume()
    w.__testRoom.environment.set({ nightFactor: 0, rain: 0, windX: 0, windZ: 0, windSpeed: 0, gust: 0, wetness: 0 })
  })
  await tab.waitForTimeout(1500)
  await run(() => /** @type {any} */ (window).__testRoom.bench('mannequin_area').act('play'))
  await run(async () => {
    const play = /** @type {any} */ (window).__mannequin.play
    for (let i = 0; i < 600 && play.status.includes('montando'); i++) await new Promise((resolve) => setTimeout(resolve, 50))
    await play.ready()
  })
  // out of the way of the bodies about: face the open side (-z), the body's left is then -x
  await run(() => {
    const room = /** @type {any} */ (window).__testRoom
    const at = room.playerPosition
    room.setCameraMode('third')
    room.look([at[0], 1.6, at[2]], [at[0], 1.6, at[2] - 5])
  })
  await tab.waitForTimeout(800)

  // the debug camera is set each time just before the room pauses, so it frames where the body is then; the room is paused at once after the gait is reached
  for (const [file, note, codes, when, azimuth] of /** @type {const} */ ([
    ['side-step-open.png', 'side step to the left, feet apart (the lead foot landed), seen from the front', ['KeyA'], 'gap > 0.55', 0],
    ['side-step-closed.png', 'side step to the left, feet together (the trail foot closed), seen from the front', ['KeyA'], 'gap < 0.16', 0],
    ['side-step-side-view.png', 'side step to the left, seen from the body right side, feet apart', ['KeyA'], 'gap > 0.55', 90],
    ['side-run-flight.png', 'side run (Shift + A) in flight, both feet off the ground, seen from the front', ['KeyA', 'ShiftLeft'], 'lift > rest + 0.03', 0],
    ['diagonal.png', 'forward and left (W + A): the gait and the side step blended, seen from the body right side', ['KeyW', 'KeyA'], 'gap > 0.5', 90],
    ['backward.png', 'backward walk (S), seen from the body right side', ['KeyS'], 'gap > 0.45', 90],
  ])) {
    await run(() => {
      const room = /** @type {any} */ (window).__testRoom
      room.setCameraMode('third')
    })
    // the camera follows the body while it plays: frame it each rAF until the moment is reached
    await run((a) => {
      const w = /** @type {any} */ (window)
      w.__frame = () => {
        const room = w.__testRoom
        const p = room.playerPosition
        const angle = (a * Math.PI) / 180
        room.setDebugCamera({ position: [p[0] + Math.sin(angle) * 3.8, 1.0, p[2] - Math.cos(angle) * 3.8], target: [p[0], 0.9, p[2]], fov: 34 })
        w.__frameId = requestAnimationFrame(w.__frame)
      }
      w.__frame()
    }, azimuth)
    const read = await holdUntil([...codes], when)
    await run(() => cancelAnimationFrame(/** @type {any} */ (window).__frameId))
    await closeUp(azimuth)
    await tab.waitForTimeout(500)
    await shot(file, `${note} (side ${read.side ? `${read.side.clip} ${read.side.weight.toFixed(2)}` : 'none'}, ${read.locomotion})`)
    await release([...codes])
    await run(() => /** @type {any} */ (window).__testRoom.setDebugCamera(null))
    // walk back toward the middle so the arena edge does not hold the body
    const at = await run(() => /** @type {any} */ (window).__testRoom.playerPosition)
    await run((p) => /** @type {any} */ (window).__testRoom.look([p[0], 1.6, p[2]], [p[0], 1.6, p[2] - 5]), at)
  }

  // first person moving sideways: nothing odd should appear (only the arms, if any, and the floor)
  await run(() => /** @type {any} */ (window).__testRoom.setCameraMode('first'))
  await tab.waitForTimeout(500)
  await keys('keydown', ['KeyA'])
  await tab.waitForTimeout(1800)
  await run(() => /** @type {any} */ (window).__testRoom.pause())
  await tab.waitForTimeout(500)
  await shot('first-person-sideways.png', 'first person, moving left (A): the view as the body side steps')
  await run(() => /** @type {any} */ (window).__testRoom.resume())
  await keys('keyup', ['KeyA'])

  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`side: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, 'index.json'), `${JSON.stringify({ prints }, null, 2)}\n`)
  console.log(`side: ${prints.length} prints in ${out}`)
} finally {
  await opened.browser.close()
}
