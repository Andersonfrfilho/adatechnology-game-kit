// A body in a fight faces the player at once (owner, 2026-12-19: "pode ser suave em outro momento mas, no ataque é crítico"), recorded in the browser, first and third person (CLAUDE.md §5):
// the player strikes a fighter from its side (90 degrees) and from behind (150), and the fighter pivots on the ball of its lead foot to face it in about 0.3 s a quarter turn (`fightPivotOf`) instead of
// the slow two-step turn with the head leading. Prints at 0 / 0.15 / 0.3 / 0.45 s after the blow is thrown, and a view from above at the end of the pivot (the feet back in the fighting stance).
// The room is stepped by hand (`update(1/60)` in one task, then held), so the frames are exact. Prints go to examples/characters-test-area/shots/giro/ (or GIRO_OUT), with index.json.
// Run: node build.mjs && node giro.mjs. Software GL, file:// with the network blocked.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.GIRO_OUT ?? join(here, 'shots/giro')
if (!existsSync(page)) {
  console.log('giro: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return undefined } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('giro: playwright not found: skipped')
  process.exit(0)
}

const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area' })
const { page: tab } = opened
const WHO = 'average_f'
/** @type {{ file: string, note: string, numbers?: unknown }[]} */
const prints = []
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)
/** @param {string} file @param {string} note @param {unknown} [numbers] */
const shot = async (file, note, numbers) => {
  await tab.screenshot({ path: join(out, file) })
  prints.push({ file, note, numbers })
  console.log(`giro: ${file} — ${note}${numbers ? ` ${JSON.stringify(numbers)}` : ''}`)
}
/** @param {'first' | 'third'} mode */
const camera = async (mode) => {
  await run((m) => /** @type {any} */ (window).__testRoom.setCameraMode(m), mode)
  await tab.waitForTimeout(600)
}
/**
 * A camera in the third person on the player and the body, across the line between them (side view, `y` 1.2 m high, 2.4 m out), re-placed at every print, since the body moves in its pivot.
 */
const sideView = () =>
  run((who) => {
    const w = /** @type {any} */ (window)
    const body = w.__mannequin.play.others.find((/** @type {any} */ other) => other.id === who && !other.pair)
    const me = w.__testRoom.playerPosition
    const ax = body.x - me[0]
    const az = body.z - me[2]
    const length = Math.hypot(ax, az) || 1
    const mx = (me[0] + body.x) / 2
    const mz = (me[2] + body.z) / 2
    w.__testRoom.setDebugCamera({ position: [mx - (az / length) * 2.2, 1.3, mz + (ax / length) * 2.2], target: [mx, 0.95, mz], fov: 48 })
  }, WHO)
const clearDebug = () => run(() => /** @type {any} */ (window).__testRoom.setDebugCamera(null))
/** Steps the room `count` frames of 1/60 s in one task (the room held before and after), and answers where the body is and how far its front is from the player. @param {number} count */
const frames = (count) =>
  run(
    ([n, who]) => {
      const w = /** @type {any} */ (window)
      const room = w.__testRoom
      room.resume()
      for (let i = 0; i < n; i++) room.update(1 / 60)
      room.pause()
      const body = w.__mannequin.play.others.find((/** @type {any} */ other) => other.id === who && !other.pair)
      const me = room.playerPosition
      const bearing = Math.atan2(me[0] - body.x, me[2] - body.z)
      const err = (Math.atan2(Math.sin(bearing - body.yaw), Math.cos(bearing - body.yaw)) * 180) / Math.PI
      return { x: body.x, z: body.z, yaw: body.yaw, error: err, distance: Math.hypot(me[0] - body.x, me[2] - body.z), state: w.__mannequin.play.npcOf(who).state }
    },
    [count, WHO],
  )
/** The player stands 1 m from the body (0.65 m when it is behind it: the jab must reach), `around` degrees to the left of its front, its eyes on it. @param {number} around */
const comeAround = (around, far = 0) =>
  run(
    ([who, a, d]) => {
      const w = /** @type {any} */ (window)
      const body = w.__mannequin.play.others.find((/** @type {any} */ other) => other.id === who && !other.pair)
      const eye = w.__mannequin.play.avatar.eye().y
      const yaw = body.yaw + (a * Math.PI) / 180
      w.__testRoom.look([body.x + Math.sin(yaw) * d, eye, body.z + Math.cos(yaw) * d], [body.x, 1.3, body.z])
    },
    [WHO, around, far || (around > 120 ? 0.65 : 1.0)],
  )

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
  // the scripted view hides the body until the player moves: a short step
  await tab.keyboard.down('KeyW')
  await tab.waitForTimeout(250)
  await tab.keyboard.up('KeyW')
  // nobody but the woman fights: the others stay out of it
  await run(() => {
    const play = /** @type {any} */ (window).__mannequin.play
    for (const other of play.others) if (!other.pair) play.cast(other.id, other.id === 'average_f' ? 'fighter' : 'untrained', 'block')
  })
  // the step clips (the pivots among them) are solved a few samples a frame: let the room run until they are there
  await frames(900)

  // 0 / 0.15 / 0.3 / 0.45 s; from behind the body does not see the blow and turns when it lands (about 0.5 s), so that case goes on to 1 s
  const timesFor = (/** @type {number} */ around) => (around > 120 ? [0, 0.15, 0.3, 0.45, 0.6, 0.8, 1] : [0, 0.15, 0.3, 0.45])
  for (const mode of /** @type {const} */ (['third', 'first'])) {
    await clearDebug()
    await camera(mode === 'third' ? 'third' : 'first')
    for (const around of [90, 150]) {
      // a body that faced the player, out of the fight: the player comes round it and strikes
      await frames(300)
      // the player comes round to the side, out of reach, and the head follows it (a body notices the player within 4 m); then it closes in and strikes
      await comeAround(around, 3)
      await frames(120)
      await comeAround(around)
      await frames(2)
      const start = await frames(0)
      await run(() => /** @type {any} */ (window).__mannequin.play.act('jab'))
      let at = 0
      /** @type {{ time: number, error: number, distance: number, state: string }[]} */
      const track = []
      let faced = -1
      for (const time of timesFor(around)) {
        const n = Math.round((time - at) * 60)
        const now = await frames(n)
        at = time
        track.push({ time, error: Math.round(now.error), distance: Math.round(now.distance * 100) / 100, state: now.state })
        if (mode === 'third') {
          await sideView()
          await tab.waitForTimeout(500)
        }
        await shot(`${mode === 'first' ? '1a' : '3a'}-${around}-${String(Math.round(time * 100)).padStart(3, '0')}.png`, `${mode} person, struck from ${around} degrees, ${time} s after the blow is thrown, the body ${Math.round(now.error)} degrees off the player`, { error: now.error, distance: now.distance, state: now.state })
      }
      // the time to face, from the prints (their steps are 0.15 s; the exact time is the test's, `mannequin-npc-pivot.test.ts`)
      faced = track.find((row) => Math.abs(row.error) <= 15)?.time ?? -1
      console.log(`giro: ${mode} ${around} degrees: from ${Math.round(start.error)} degrees off; first print within 15 degrees: ${faced < 0 ? 'none by the last print' : `${faced} s`}; track ${JSON.stringify(track)}`)
      prints.push({ file: '', note: `${mode} ${around}: first print within 15 degrees: ${faced}`, numbers: { track } })
      await clearDebug()
    }
  }
  // from above, the feet at the end of a pivot: the stance again, turned
  await camera('third')
  await frames(300)
  await comeAround(90, 3)
  await frames(120)
  await comeAround(90)
  await frames(2)
  await run(() => /** @type {any} */ (window).__mannequin.play.act('jab'))
  await frames(21)
  const above = await run((who) => {
    const w = /** @type {any} */ (window)
    const body = w.__mannequin.play.others.find((/** @type {any} */ other) => other.id === who && !other.pair)
    // from above and a little to the side, so the feet show under the trunk
    w.__testRoom.setDebugCamera({ position: [body.x + 1.3, 2.6, body.z - 0.9], target: [body.x, 0.1, body.z], fov: 40 })
    return { x: body.x, z: body.z, yaw: body.yaw }
  }, WHO)
  await tab.waitForTimeout(700)
  await shot('cima-pivo-fim.png', 'from above, the end of the pivot (0.35 s): the feet in the fighting stance, turned toward the player', above)
  await run(() => /** @type {any} */ (window).__testRoom.setDebugCamera(null))
  writeFileSync(join(out, 'index.json'), JSON.stringify(prints, null, 2))
} finally {
  await opened.browser.close()
}
