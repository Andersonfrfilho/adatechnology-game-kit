// Free walking and the camera's recentring in the third person (owner, 2026-12-20), recorded in the browser (CLAUDE.md §5): Shift + S turns the body to face the camera, animated, and runs
// toward it (prints at 0 / 0.1 / 0.2 / 0.3 / 0.5 s and the yaw of the body every frame), and the middle button brings the camera back behind the body (3 prints, the yaw of the view every
// frame; a hand on the view cancels it). The room is stepped by hand (`update(1/60)` in one task, then held), so the frames are exact. Prints go to
// examples/characters-test-area/shots/terceira-livre/ (or TERCEIRA_OUT), with index.json and the numbers.
// Run: node build.mjs && node terceira-livre.mjs (file://, the network blocked); TERCEIRA_URL=http://127.0.0.1:<port>/characters-test-area/dist/sala-personagens.html opens a page served here instead.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.TERCEIRA_OUT ?? join(here, 'shots/terceira-livre')
const url = process.env.TERCEIRA_URL
if (url === undefined && !existsSync(page)) {
  console.log('terceira-livre: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return undefined } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('terceira-livre: playwright not found: skipped')
  process.exit(0)
}

const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area', ...(url ? { url } : {}) })
const { page: tab } = opened
/** @type {{ file: string, note: string, numbers?: unknown }[]} */
const prints = []
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)
/** @param {string} file @param {string} note @param {unknown} [numbers] */
const shot = async (file, note, numbers) => {
  await tab.screenshot({ path: join(out, file) })
  prints.push({ file, note, numbers })
  console.log(`terceira-livre: ${file} - ${note}${numbers ? ` ${JSON.stringify(numbers)}` : ''}`)
}
/**
 * Steps the room `count` frames of 1/60 s in one task (held before and after) and answers, per frame, the body's yaw (the root's, minus pi: the view's convention), the view's yaw and the
 * player's place. @param {number} count
 */
const frames = (count) =>
  run((n) => {
    const room = /** @type {any} */ (window).__testRoom
    const control = room.viewControl
    room.resume()
    /** @type {{ body: number, view: number, pitch: number, x: number, z: number }[]} */
    const rows = []
    for (let i = 0; i < n; i++) {
      room.update(1 / 60)
      const at = room.playerPosition
      rows.push({ body: room.avatar.root.rotation.y - Math.PI, view: control.yaw, pitch: control.pitch, x: at[0], z: at[2] })
    }
    room.pause()
    return rows
  }, count)
const wrap = (/** @type {number} */ a) => Math.atan2(Math.sin(a), Math.cos(a))
const deg = (/** @type {number} */ r) => Math.round(((r * 180) / Math.PI) * 10) / 10
/** The largest frame to frame move of a yaw track (degrees), across the wrap. @param {number[]} track */
const biggestStep = (track) => deg(Math.max(0, ...track.slice(1).map((yaw, i) => Math.abs(wrap(yaw - track[i])))))

try {
  await run(() => {
    const w = /** @type {any} */ (window)
    const canvas = document.querySelector('canvas')
    for (const element of document.body.querySelectorAll('*')) if (element !== canvas && !element.contains(canvas)) /** @type {HTMLElement} */ (element).style.visibility = 'hidden'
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
  await run(() => /** @type {any} */ (window).__testRoom.setCameraMode('third'))
  await tab.waitForTimeout(600)
  // the bodies about out of the way: the player goes to the corner of the area farthest from them (no opponent within the guard range), looking along the room
  await run(() => {
    const w = /** @type {any} */ (window)
    const play = w.__mannequin.play
    const spots = [[-9, -9], [9, -9], [-9, 9], [9, 9], [0, 10], [0, -10], [10, 0], [-10, 0]]
    const near = (/** @type {number[]} */ s) => Math.min(...play.others.map((/** @type {any} */ o) => Math.hypot(o.x - s[0], o.z - s[1])))
    const best = spots.sort((a, b) => near(b) - near(a))[0]
    w.__spot = { at: best, nearest: near(best) }
    w.__testRoom.look([best[0], 1.6, best[1]], [best[0], 1.6, best[1] - 5])
  })
  await tab.keyboard.down('KeyW')
  await frames(20)
  await tab.keyboard.up('KeyW')
  await frames(30)
  const spot = await run(() => /** @type {any} */ (window).__spot)
  console.log(`terceira-livre: the player's spot ${JSON.stringify(spot)}`)
  /** @type {Record<string, unknown>} */
  const numbers = { spot }

  // ---- 1. Shift + S: the body turns to face the camera and runs toward it
  for (const [label, hold] of /** @type {const} */ ([['walk', false], ['run', true]])) {
    await frames(30)
    if (hold) await tab.keyboard.down('ShiftLeft')
    await tab.keyboard.down('KeyS')
    /** @type {{ body: number, view: number, x: number, z: number }[]} */
    let all = []
    const marks = hold ? [0, 6, 12, 18, 30] : [0, 12, 30]
    let at = 0
    for (const mark of marks) {
      const rows = await frames(Math.max(1, mark - at))
      all = all.concat(rows)
      at = Math.max(mark, 1)
      const last = rows[rows.length - 1]
      await shot(`3a-${label}-${String(Math.round((all.length / 60) * 100)).padStart(3, '0')}.png`, `third person, ${hold ? 'Shift + S' : 'S alone'}, ${(all.length / 60).toFixed(2)} s: the body ${deg(wrap(last.body - last.view))} degrees from the view's front`, { body: deg(last.body), view: deg(last.view) })
    }
    const rows = all.concat(await frames(60))
    const relative = rows.map((row) => deg(wrap(row.body - row.view)))
    const reached = relative.findIndex((r) => Math.abs(Math.abs(r) - 180) < 3)
    const travelled = Math.hypot(rows[rows.length - 1].x - rows[0].x, rows[rows.length - 1].z - rows[0].z)
    numbers[label] = {
      turnedWithin3DegAtFrame: reached,
      turnSeconds: reached < 0 ? null : Math.round((reached / 60) * 100) / 100,
      biggestBodyStepDeg: biggestStep(rows.map((row) => row.body)),
      bodyFromFrontDegAfter: relative[relative.length - 1],
      metresTravelled: Math.round(travelled * 100) / 100,
      seconds: Math.round((rows.length / 60) * 100) / 100,
    }
    console.log(`terceira-livre: ${label} ${JSON.stringify(numbers[label])}`)
    await tab.keyboard.up('KeyS')
    if (hold) await tab.keyboard.up('ShiftLeft')
    await frames(60)
  }

  // ---- 2. the camera comes back behind the body (the middle button), 3 prints, no frame with a jump; a hand on the view cancels it
  await run(() => /** @type {any} */ (window).__testRoom.look([0, 1.6, 0], [0, 1.6, -5]))
  await frames(30)
  await tab.keyboard.down('ShiftLeft')
  await tab.keyboard.down('KeyS')
  await frames(40)
  await tab.keyboard.up('KeyS')
  await tab.keyboard.up('ShiftLeft')
  await frames(20)
  const before = (await frames(1))[0]
  numbers.beforeRecenter = { body: deg(before.body), view: deg(before.view), fromBodyDeg: deg(wrap(before.view - before.body)) }
  await shot('3b-recentre-0.png', `third person, before the middle button: the view ${deg(wrap(before.view - before.body))} degrees from where the body faces`)
  await tab.mouse.click(300, 300, { button: 'middle' })
  /** @type {{ body: number, view: number, pitch: number }[]} */
  let track = []
  for (const mark of [6, 12, 60]) {
    const rows = await frames(mark - track.length)
    track = track.concat(rows)
    const last = rows[rows.length - 1]
    await shot(`3b-recentre-${String(mark).padStart(2, '0')}.png`, `third person, recentring, ${(track.length / 60).toFixed(2)} s: the view ${deg(wrap(last.view - last.body))} degrees from behind the body`, { view: deg(last.view), body: deg(last.body) })
  }
  const settledAt = track.findIndex((row) => Math.abs(wrap(row.view - row.body)) < 1.2 * (Math.PI / 180))
  numbers.recenter = {
    biggestViewStepDeg: biggestStep(track.map((row) => row.view)),
    settledWithin1p2DegAtFrame: settledAt,
    settleSeconds: settledAt < 0 ? null : Math.round((settledAt / 60) * 100) / 100,
    finalFromBodyDeg: deg(wrap(track[track.length - 1].view - track[track.length - 1].body)),
    finalPitchDeg: deg(track[track.length - 1].pitch),
    bodyMovedDuringDeg: deg(Math.max(...track.map((row) => Math.abs(wrap(row.body - track[0].body))))),
  }
  console.log(`terceira-livre: recentre ${JSON.stringify(numbers.recenter)}`)
  // a hand on the view mid-way ends it
  await run(() => /** @type {any} */ (window).__testRoom.viewControl.turnBy(0, 2.5))
  await frames(1)
  await tab.mouse.click(300, 300, { button: 'middle' })
  const half = await frames(10)
  await run(() => /** @type {any} */ (window).__testRoom.viewControl.turnBy(0, 0.2))
  const after = await frames(30)
  numbers.handCancel = { viewAtCancelDeg: deg(half[half.length - 1].view), viewMovedAfterDeg: deg(Math.max(...after.map((/** @type {{ view: number }} */ row) => Math.abs(wrap(row.view - after[0].view))))) }
  console.log(`terceira-livre: hand ${JSON.stringify(numbers.handCancel)}`)
  // the numbers must stay in their band: out of it the run fails
  const n = /** @type {any} */ (numbers)
  /** @type {string[]} */
  const failures = []
  const check = (/** @type {string} */ name, /** @type {boolean} */ ok) => ok || failures.push(name)
  check('the walk (S alone) keeps the body to the view', n.walk.biggestBodyStepDeg === 0 && Math.abs(n.walk.bodyFromFrontDegAfter) < 1)
  check('the run turns the body to face the camera within 0.4 s', n.run.turnSeconds !== null && n.run.turnSeconds <= 0.4 && Math.abs(Math.abs(n.run.bodyFromFrontDegAfter) - 180) < 2)
  check('the body never jumps more than 15 degrees a frame', n.run.biggestBodyStepDeg <= 15)
  check('the run goes faster than the retreat', n.run.metresTravelled > 2 * n.walk.metresTravelled)
  check('the recentring never jumps more than 15 degrees a frame', n.recenter.biggestViewStepDeg <= 15)
  check('the recentring settles within 0.6 s, behind the body, at its pitch', n.recenter.settleSeconds !== null && n.recenter.settleSeconds <= 0.6 && Math.abs(n.recenter.finalFromBodyDeg) < 1 && Math.abs(n.recenter.finalPitchDeg + 8) < 1)
  check('the body stays put while the camera comes round', n.recenter.bodyMovedDuringDeg < 1)
  check('a hand on the view cancels the recentring', n.handCancel.viewMovedAfterDeg < 0.5)
  if (failures.length > 0) {
    console.log(`terceira-livre: OUT OF BAND: ${failures.join('; ')}`)
    process.exitCode = 1
  }
  writeFileSync(join(out, 'index.json'), JSON.stringify({ prints, numbers, errors: opened.errors }, null, 2))
  if (opened.errors.length > 0) console.log(`terceira-livre: page errors: ${JSON.stringify(opened.errors.slice(0, 5))}`)
} finally {
  await opened.browser.close()
}
