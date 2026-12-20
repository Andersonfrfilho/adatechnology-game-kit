// The player's mannequin body, recorded in the browser (CLAUDE.md §5): the jump and the landing seen from the side in third person, the head pitching to the view in both cameras, and the
// first-person view looking as far down as the body lets it, standing and crouched (the trunk's inside must never show). Prints go to shots/play/ (or BODY_OUT) with body-views.json.
// Run: node build.mjs && node body-views.mjs. Software GL, file:// with the network blocked.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { captionInPage, openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.BODY_OUT ?? join(here, 'shots/play')
if (!existsSync(page)) {
  console.log('body-views: no room page: skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('body-views: playwright not found: skipped')
  process.exit(0)
}

const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area' })
const { page: tab } = opened
/** @type {{ file: string, note: string, measure?: unknown }[]} */
const prints = []
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)
/** @param {string} file @param {string} note @param {unknown} [measure] */
const shot = async (file, note, measure) => {
  await tab.evaluate(captionInPage, note)
  await tab.screenshot({ path: join(out, file) })
  prints.push({ file, note, ...(measure === undefined ? {} : { measure }) })
  console.log(`body-views: ${file} — ${note}${measure === undefined ? '' : ` ${JSON.stringify(measure)}`}`)
}
/** Space is sent as the event the room listens to (the browser driver's own Space key does not carry its code). @param {'keydown' | 'keyup'} type @param {string} code */
const key = (type, code) => run(([t, c]) => window.dispatchEvent(new KeyboardEvent(t, { code: c })), [type, code])
/** @param {'first' | 'third'} mode */
const camera = async (mode) => {
  await run((m) => /** @type {any} */ (window).__testRoom.setCameraMode(m), mode)
  await tab.waitForTimeout(500)
}
/** Looks along the player's yaw 0 (down -z) at `degrees` of pitch (negative down) from where the player stands. @param {number} degrees */
const lookPitch = (degrees) =>
  run((d) => {
    const w = /** @type {any} */ (window)
    const at = w.__testRoom.playerPosition
    const eye = w.__mannequin.play.avatar.eye().y
    const p = (d * Math.PI) / 180
    w.__testRoom.look([at[0], eye, at[2]], [at[0], eye + Math.sin(p) * 10, at[2] - Math.cos(p) * 10])
  }, degrees)
/** The pitch the room holds (degrees) and the head's, from the body. */
const pitches = () =>
  run(() => {
    const w = /** @type {any} */ (window)
    const avatar = w.__mannequin.play.avatar
    return { viewPitchDeg: +(w.__testRoom.avatarState().pitch * 57.2958).toFixed(1), headPitchDeg: +(avatar.headPitch * 57.2958).toFixed(1), eye: avatar.eye().toArray().map((/** @type {number} */ v) => +v.toFixed(3)) }
  })
const paused = async (/** @type {() => Promise<void>} */ print) => {
  await run(() => /** @type {any} */ (window).__testRoom.pause())
  await tab.waitForTimeout(600)
  await print()
  await run(() => /** @type {any} */ (window).__testRoom.resume())
}

try {
  await tab.waitForTimeout(3000)
  await run(() => /** @type {any} */ (window).__testRoom.bench('mannequin_area').act('play'))
  await run(async () => {
    const play = /** @type {any} */ (window).__mannequin.play
    for (let i = 0; i < 600 && play.status.includes('montando'); i++) await new Promise((resolve) => setTimeout(resolve, 50))
    await play.ready()
  })
  // the player's own spot away from the bodies, and a first step to settle the walker
  await tab.waitForTimeout(1500)
  await tab.keyboard.down('KeyS')
  await tab.waitForTimeout(500)
  await tab.keyboard.up('KeyS')
  await tab.waitForTimeout(800)
  const range = await run(() => {
    const r = /** @type {any} */ (window).__mannequin.play.avatar.pitchRange()
    return { downDeg: +(r.down * 57.2958).toFixed(1), upDeg: +(r.up * 57.2958).toFixed(1) }
  })
  console.log(`body-views: the body's pitch range ${JSON.stringify(range)}`)

  // ---- the jump, third person, from the side: the body is held turned to +x while the view looks down -z ----
  await camera('third')
  await run(() => /** @type {any} */ (window).__mannequin.play.avatar.holdYaw(Math.PI / 2))
  await run(() => /** @type {any} */ (window).__testRoom.setThirdPerson({ side: 2.2, back: 3.2 }))
  await lookPitch(-8)
  // a view set by `look` parks the walker: a short step puts it back on its feet before the jump
  await tab.keyboard.down('KeyS')
  await tab.waitForTimeout(300)
  await tab.keyboard.up('KeyS')
  await tab.waitForTimeout(800)
  await shot('jump-0-standing.png', 'third person, side view, standing before the jump', await run(() => ({ y: /** @type {any} */ (window).__testRoom.playerPosition[1] })))
  for (const kind of /** @type {const} */ (['spot', 'moving'])) {
    if (kind === 'moving') await tab.keyboard.down('KeyD')
    await key('keydown', 'Space')
    await tab.waitForTimeout(400)
    await tab.waitForFunction(() => /** @type {any} */ (window).__mannequin.play.avatar.air?.phase === 'flight', null, { timeout: 20000, polling: 'raf' })
    await key('keyup', 'Space')
    await paused(async () => shot(`jump-${kind}-1-takeoff.png`, `third person, side: ${kind === 'moving' ? 'jump while walking' : 'jump on the spot'}, the flight just taken`, await run(() => ({ air: /** @type {any} */ (window).__mannequin.play.avatar.air, y: /** @type {any} */ (window).__testRoom.playerPosition[1] }))))
    await tab.waitForFunction(() => /** @type {any} */ (window).__testRoom.playerPosition[1] > 0.75, null, { timeout: 20000, polling: 'raf' })
    await paused(async () => shot(`jump-${kind}-2-apex.png`, `third person, side: ${kind === 'moving' ? 'jump while walking' : 'jump on the spot'}, at the top`, await run(() => ({ air: /** @type {any} */ (window).__mannequin.play.avatar.air, y: /** @type {any} */ (window).__testRoom.playerPosition[1] }))))
    await tab.waitForFunction(() => /** @type {any} */ (window).__testRoom.playerPosition[1] < 0.12, null, { timeout: 20000, polling: 'raf' })
    await paused(async () => shot(`jump-${kind}-3-coming-down.png`, `third person, side: ${kind === 'moving' ? 'jump while walking' : 'jump on the spot'}, 0.12 m over the floor on the way down`, await run(() => ({ air: /** @type {any} */ (window).__mannequin.play.avatar.air, y: /** @type {any} */ (window).__testRoom.playerPosition[1] }))))
    await tab.waitForFunction(() => /** @type {any} */ (window).__mannequin.play.avatar.air?.phase === 'land' && /** @type {any} */ (window).__mannequin.play.avatar.air.time > 1.2, null, { timeout: 20000, polling: 'raf' })
    await paused(async () => shot(`jump-${kind}-4-landing.png`, `third person, side: ${kind === 'moving' ? 'jump while walking' : 'jump on the spot'}, absorbing the landing`, await run(() => ({ air: /** @type {any} */ (window).__mannequin.play.avatar.air, y: /** @type {any} */ (window).__testRoom.playerPosition[1] }))))
    if (kind === 'moving') await tab.keyboard.up('KeyD')
    await tab.waitForTimeout(1500)
  }
  await run(() => /** @type {any} */ (window).__mannequin.play.avatar.holdYaw(null))

  // ---- the head follows the view, third person, from the side ----
  await run(() => /** @type {any} */ (window).__mannequin.play.avatar.holdYaw(Math.PI / 2))
  for (const degrees of [-60, 0, 55]) {
    await lookPitch(degrees)
    await tab.waitForTimeout(900)
    await shot(`head-third-${degrees}.png`, `third person, side: the view at ${degrees} degrees`, await pitches())
  }
  await run(() => /** @type {any} */ (window).__mannequin.play.avatar.holdYaw(null))
  await run(() => /** @type {any} */ (window).__testRoom.setThirdPerson({ side: 0.9, back: 3.8 }))

  // ---- first person: as far down as the body lets the view go, standing and crouched; and up ----
  await camera('first')
  await lookPitch(-range.downDeg)
  await tab.waitForTimeout(1000)
  await shot('first-down-limit-standing.png', `first person, standing, looking down to the body's limit (${range.downDeg} degrees)`, await pitches())
  await lookPitch(-range.downDeg + 25)
  await tab.waitForTimeout(800)
  await shot('first-down-50-standing.png', 'first person, standing, 25 degrees above the limit', await pitches())
  await lookPitch(range.upDeg)
  await tab.waitForTimeout(1000)
  await shot('first-up-limit-standing.png', `first person, standing, looking up to the body's limit (${range.upDeg} degrees)`, await pitches())
  await tab.keyboard.down('KeyC')
  await tab.waitForTimeout(1500)
  await lookPitch(-range.downDeg)
  await tab.waitForTimeout(1000)
  await shot('first-down-limit-crouched.png', `first person, crouched, looking down to the body's limit (${range.downDeg} degrees)`, await pitches())
  await lookPitch(-range.downDeg + 25)
  await tab.waitForTimeout(800)
  await shot('first-down-50-crouched.png', 'first person, crouched, 25 degrees above the limit', await pitches())
  await lookPitch(0)
  await tab.waitForTimeout(800)
  await shot('first-level-crouched.png', 'first person, crouched, level', await pitches())
  await tab.keyboard.up('KeyC')

  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`body-views: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, 'body-views.json'), `${JSON.stringify({ range, prints }, null, 2)}\n`)
  console.log(`body-views: ${prints.length} prints in ${out}`)
} finally {
  await opened.browser.close()
}
