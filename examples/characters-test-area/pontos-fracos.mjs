// The weak points of the fight bodies (owner, 2026-12-20), recorded in the browser, first and third person (CLAUDE.md §5): the roundhouse kick, the front elbow of the guard, the hand of the pain on
// the stomach and on the ribs, the player's shove with the other body beside it and behind it, the defence the body reads (high guard against a blow to the head, the elbows dropped against a blow to
// the body, the shin raised against a kick), the lateral slip that starts with the blow, and the child's forward roll. The room is stepped by hand (`update(1/60)` in one task, then held), so the frames
// are exact. PF_URL opens a page served here (the "before" run is the main's); prints go to PF_OUT (default .omc/pontos-fracos/shots), index.json beside them. PF_ONLY=a,b runs those scenarios.
// Run: node build.mjs && node pontos-fracos.mjs (file://, the network blocked).
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.PF_OUT ?? join(here, '../../.omc/pontos-fracos/shots')
const url = process.env.PF_URL
const only = process.env.PF_ONLY ? new Set(process.env.PF_ONLY.split(',')) : null
if (url === undefined && !existsSync(page)) {
  console.log('pontos-fracos: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return undefined } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('pontos-fracos: playwright not found: skipped')
  process.exit(0)
}

const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area', ...(url ? { url } : {}) })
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
  console.log(`pontos-fracos: ${file} — ${note}${numbers ? ` ${JSON.stringify(numbers)}` : ''}`)
}
/** @param {'first' | 'third'} mode */
const camera = async (mode) => {
  await run((m) => /** @type {any} */ (window).__testRoom.setCameraMode(m), mode)
  await tab.waitForTimeout(500)
}
const clearDebug = () => run(() => /** @type {any} */ (window).__testRoom.setDebugCamera(null))
/** Steps the room `count` frames of 1/60 s in one task (the room held before and after). @param {number} count */
const frames = (count) =>
  run((n) => {
    const room = /** @type {any} */ (window).__testRoom
    room.resume()
    for (let i = 0; i < n; i++) room.update(1 / 60)
    room.pause()
  }, count)
/** Steps frame by frame until `test` (run in the page) holds, at most `limit` frames; answers the frames stepped. @param {(w: any, a: any) => boolean} test @param {any} arg @param {number} limit */
const framesUntil = (test, arg, limit) =>
  run(
    ([source, a, max]) => {
      const w = /** @type {any} */ (window)
      // eslint-disable-next-line no-new-func
      const holds = new Function('w', 'a', `return (${source})(w, a)`)
      const room = w.__testRoom
      room.resume()
      let n = 0
      while (n < max && !holds(w, a)) {
        room.update(1 / 60)
        n++
      }
      room.pause()
      return n
    },
    [test.toString(), arg, limit],
  )
/** The player `d` metres from the body, `around` degrees to the left of its front, looking at the point of it `height` metres high. @param {number} around @param {number} d @param {number} height */
const comeAround = (around, d, height) =>
  run(
    ([who, a, dist, h]) => {
      const w = /** @type {any} */ (window)
      const body = w.__mannequin.play.others.find((/** @type {any} */ other) => other.id === who && !other.pair)
      const eye = w.__mannequin.play.avatar.eye().y
      const yaw = body.yaw + (a * Math.PI) / 180
      w.__testRoom.look([body.x + Math.sin(yaw) * dist, eye, body.z + Math.cos(yaw) * dist], [body.x, h, body.z])
    },
    [WHO, around, d, height],
  )
/**
 * The player `d` metres from the body, facing so that the body is `bearing` degrees to the player's left (the body beside it or behind it).
 * @param {number} bearing @param {number} d
 */
const faceAside = (bearing, d) =>
  run(
    ([who, b, dist]) => {
      const w = /** @type {any} */ (window)
      const body = w.__mannequin.play.others.find((/** @type {any} */ other) => other.id === who && !other.pair)
      const eye = w.__mannequin.play.avatar.eye().y
      const at = body.yaw + 1.2
      const px = body.x + Math.sin(at) * dist
      const pz = body.z + Math.cos(at) * dist
      const facing = Math.atan2(body.x - px, body.z - pz) - (b * Math.PI) / 180
      w.__testRoom.look([px, eye, pz], [px + Math.sin(facing) * 2, eye, pz + Math.cos(facing) * 2])
    },
    [WHO, bearing, d],
  )
/**
 * A debug camera on the player and the body: `side` across the line between them, `npcFront` behind the player on the body's front, `playerFront` behind the body on the player's front, `top` from above.
 * @param {'side' | 'npcFront' | 'playerFront' | 'top'} kind
 */
const debugView = (kind) =>
  run(
    ([who, k]) => {
      const w = /** @type {any} */ (window)
      const me = w.__mannequin.play.avatar.root.position
      const body = w.__mannequin.play.others.find((/** @type {any} */ other) => other.id === who && !other.pair)
      const ax = body.x - me.x
      const az = body.z - me.z
      const length = Math.hypot(ax, az) || 1
      const ux = ax / length
      const uz = az / length
      const mx = (me.x + body.x) / 2
      const mz = (me.z + body.z) / 2
      /** @type {{ position: number[], target: number[], fov: number }} */
      let view
      if (k === 'top') view = { position: [mx, 3.6, mz + 0.4], target: [mx, 0.9, mz], fov: 45 }
      else if (k === 'side') view = { position: [mx - uz * 2.4, 1.15, mz + ux * 2.4], target: [mx, 1.0, mz], fov: 50 }
      else if (k === 'npcFront') view = { position: [me.x - ux * 0.9 - uz * 1.25, 1.5, me.z - uz * 0.9 + ux * 1.25], target: [body.x, 1.0, body.z], fov: 50 }
      else view = { position: [body.x + ux * 0.9 - uz * 1.25, 1.5, body.z + uz * 0.9 + ux * 1.25], target: [me.x, 1.0, me.z], fov: 50 }
      w.__testRoom.setDebugCamera(view)
    },
    [WHO, kind],
  )
/**
 * Prints of the moment, the room held: the debug views, then the third and the first person. `tag` is the file's stem.
 * @param {string} tag @param {string} note @param {('side' | 'npcFront' | 'playerFront' | 'top')[]} views @param {unknown} [numbers] @param {boolean} [firstToo]
 */
const moment = async (tag, note, views, numbers, firstToo = true) => {
  await camera('third')
  for (const view of views) {
    await debugView(view)
    await tab.waitForTimeout(600)
    await shot(`3a-${tag}-${view}.png`, `third person (${view}), ${note}`, numbers)
  }
  await clearDebug()
  if (firstToo) {
    await camera('first')
    await shot(`1a-${tag}.png`, `first person, ${note}`, numbers)
  }
}
/** Whether scenario `name` is asked for. @param {string} name */
const wanted = (name) => only === null || only.has(name)
/** @param {string} name @param {() => Promise<void>} body */
const scenario = async (name, body) => {
  if (!wanted(name)) return
  try {
    await body()
  } catch (error) {
    console.log(`pontos-fracos: scenario ${name} failed: ${error instanceof Error ? error.message.split('\n')[0] : error}`)
    prints.push({ file: '', note: `scenario ${name} failed`, numbers: String(error) })
  } finally {
    await clearDebug()
  }
}
/** The player squares up to the body: a jab out of its reach, then close to it, the body's guard up. @param {number} d */
const squareUp = async (d) => {
  await comeAround(0, 3.2, 1.3)
  await frames(2)
  await run(() => /** @type {any} */ (window).__mannequin.play.act('jab'))
  await frames(45)
  await comeAround(0, d, 1.3)
  await frames(60)
}
const roll = (/** @type {number | null} */ value) => run((v) => /** @type {any} */ (window).__mannequin.play.setKickRoll(v === null ? null : () => v), value)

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
  await tab.keyboard.down('KeyW')
  await tab.waitForTimeout(250)
  await tab.keyboard.up('KeyW')
  // nobody but the woman fights: the others stay out of it
  await run(() => {
    const play = /** @type {any} */ (window).__mannequin.play
    for (const other of play.others) if (!other.pair) play.cast(other.id, other.id === 'average_f' ? 'fighter' : 'untrained', 'block')
  })
  // the step and ground clips are solved a few samples a frame: let the room run until they are there
  await frames(900)
  const reach = await run(() => /** @type {any} */ (window).__mannequin.play.strikeReach('jab'))
  const near = reach - 0.1
  console.log(`pontos-fracos: the jab reaches ${reach.toFixed(2)} m; the player stands ${near.toFixed(2)} m from the body`)

  // ---- 1. the roundhouse kick: the hips turn, the standing foot pivots, the kick comes round -------------------------------------------------------------------------------
  await scenario('circular', async () => {
    await roll(0.99)
    await comeAround(0, 1.0, 1.1)
    await frames(60)
    await run(() => /** @type {any} */ (window).__mannequin.play.kick('round'))
    let at = 0
    for (const time of [0.2, 0.35, 0.5]) {
      await frames(Math.round((time - at) * 60))
      at = time
      await moment(`circular-${String(Math.round(time * 100)).padStart(3, '0')}`, `the roundhouse kick, ${time} s after it is thrown`, ['side', 'top'])
    }
    await roll(null)
    await frames(180)
  })

  // ---- 2. the guard: the front elbow low, over the ribs ----------------------------------------------------------------------------------------------------------------------
  await scenario('guarda', async () => {
    await comeAround(0, 2.6, 1.3)
    await run(() => /** @type {any} */ (window).__mannequin.play.avatar.guard(true))
    await frames(45)
    await moment('guarda', 'the fighting guard held (the front elbow over the lower ribs)', ['side', 'playerFront'])
    await run(() => /** @type {any} */ (window).__mannequin.play.avatar.guard(false))
    await frames(90)
  })

  // ---- 3. the hand of the pain: on the stomach (the jab) and on the ribs (the cross), the arm over the skin, never into it -----------------------------------------------
  for (const [name, strike, where] of /** @type {const} */ ([['estomago', 'jab', 'stomach'], ['costela', 'punch_right', 'ribs']])) {
    await scenario(name, async () => {
      await run(() => /** @type {any} */ (window).__mannequin.play.cast('average_f', 'untrained', 'block'))
      await frames(120)
      await comeAround(0, near, 0.9)
      await frames(60)
      const hits = await run(() => /** @type {any} */ (window).__mannequin.play.fight.hits)
      await run((id) => /** @type {any} */ (window).__mannequin.play.act(id), strike)
      await framesUntil((w, h) => w.__mannequin.play.fight.hits > h, hits, 120)
      // the hand goes to the place hurt in about a third of a second after the contact
      for (const time of [0.35, 0.7]) {
        await frames(Math.round((time - (time === 0.35 ? 0 : 0.35)) * 60))
        await moment(`dor-${name}-${String(Math.round(time * 100)).padStart(3, '0')}`, `the pain's hand on the ${where}, ${time} s after the blow`, ['npcFront', 'side'], await run(() => /** @type {any} */ (window).__mannequin.play.npcOf('average_f').handError), false)
      }
      await run(() => /** @type {any} */ (window).__mannequin.play.cast('average_f', 'fighter', 'block'))
      await frames(300)
    })
  }

  // ---- 4. the shove with the other body beside the player (90 degrees) and behind it (150): the arms go ahead of the chest, the trunk turns a little -------------------------
  // the cone: the other body 45 to 90 degrees to either side (negative: to the right), the aim held at the cone's edge, the chest turning; the shove at all of them, the jab at 60 and 90
  for (const [blow, bearing] of /** @type {[string, number][]} */ ([...[45, 60, 75, 90, -45, -60, -75, -90].map((b) => ['shove', b]), ...[60, 90, -60, -90].map((b) => ['jab', b]), ['shove', 150]])) {
    await scenario(`${blow}-${bearing}`, async () => {
      await run(() => /** @type {any} */ (window).__mannequin.play.cast('average_f', 'untrained', 'block'))
      await frames(120)
      await faceAside(bearing, 0.8)
      await frames(60)
      await run((b) => {
        const play = /** @type {any} */ (window).__mannequin.play
        if (b === 'shove') play.shove({ impulse: 1 })
        else play.act('jab')
      }, blow)
      await frames(Math.round(0.3 * 60))
      await moment(`${blow}-${bearing}`, `the ${blow} with the other body ${bearing} degrees to the player's left, 0.3 s after it is thrown`, ['top', 'npcFront'])
      await frames(240)
      await run(() => /** @type {any} */ (window).__mannequin.play.cast('average_f', 'fighter', 'block'))
      await frames(300)
    })
  }

  // ---- 5. the defence it reads: high guard against a blow to the head, the elbows down against a blow to the body, the shin raised against the front kick, a step back from the round one ---------
  await scenario('defesa', async () => {
    // a defensive body does not strike first: the print is of its defence, not of a blow of its own
    await run(() => /** @type {any} */ (window).__mannequin.play.cast('average_f', 'defensive', 'block'))
    await roll(0.99)
    /** @type {[string, string, number, string][]} */
    const cases = [
      ['alto', 'jab', 1.4, 'a jab to the head: the guard goes up'],
      ['baixo', 'jab', 0.9, 'a jab to the body: the elbows drop over the ribs'],
      ['chute-frontal', 'kick:front', 1.0, 'a front kick: the shin is raised to check it'],
      ['chute-circular', 'kick:round', 1.0, 'a round kick: a step back out of its reach'],
    ]
    for (const [name, blow, height, note] of cases) {
      await comeAround(0, near + 0.2, height)
      await frames(180)
      await squareUp(near + 0.2)
      await comeAround(0, near + 0.2, height)
      await frames(30)
      await run((b) => {
        const play = /** @type {any} */ (window).__mannequin.play
        if (b.startsWith('kick:')) play.kick(b.slice(5))
        else play.act(b)
      }, blow)
      await frames(24)
      await moment(`defesa-${name}`, `the body reads ${note} (0.4 s after the throw)`, ['npcFront'], await run(() => /** @type {any} */ (window).__mannequin.play.npcOf('average_f').outcome), false)
      await frames(300)
    }
    await roll(null)
  })

  // ---- 6. the lateral slip: starts with the blow's set-up, the head all the way off the line at the contact -------------------------------------------------------------------------------
  await scenario('esquiva', async () => {
    await run(() => /** @type {any} */ (window).__mannequin.play.cast('average_f', 'fighter', 'dodge'))
    await squareUp(near)
    await comeAround(0, near, 1.3)
    await frames(30)
    await run(() => /** @type {any} */ (window).__mannequin.play.act('jab'))
    let at = 0
    for (const time of [0.15, 0.3, 0.5]) {
      await frames(Math.round((time - at) * 60))
      at = time
      await moment(`esquiva-${String(Math.round(time * 100)).padStart(3, '0')}`, `the jab thrown ${time} s ago (the contact is at 0.55 s): the head goes off the line`, ['npcFront'], undefined, false)
    }
    await frames(300)
  })

  // ---- 7. the first pivot (the pelvis does not fall in a frame): the numbers are giro.mjs's ---------------------------------------------------------------------------------------------------------------

  // ---- 8. the child's forward roll over the shoulders: the head off the floor ---------------------------------------------------------------------------------------------------------------------------------------
  await scenario('rolamento', async () => {
    await run(() => {
      const room = /** @type {any} */ (window).__testRoom
      room.clear()
      room.openArea('mannequin_area')
      room.environment.set({ nightFactor: 0, rain: 0, windX: 0, windZ: 0, windSpeed: 0, gust: 0, wetness: 0 })
      if (room.paused) room.resume()
    })
    await tab.waitForTimeout(2000)
    await run(() => {
      const m = /** @type {any} */ (window).__mannequin
      m.setStageVisible(false)
      m.setRowVisible(true)
      m.setRowPlays(true)
      m.arrange(['child'], 1.3)
    })
    for (const [time, label] of /** @type {[number, string][]} */ ([[2.1, 'over'], [2.5, 'shoulders'], [2.9, 'back']])) {
      await run(async ([id, t]) => {
        const m = /** @type {any} */ (window).__mannequin
        m.select(id)
        await m.ready()
        m.seek(t)
      }, ['roll_forward', time])
      await tab.waitForTimeout(500)
      for (const [view, yaw] of /** @type {[string, number][]} */ ([['side', -Math.PI / 2], ['three-quarter', -Math.PI / 4]])) {
        await run((y) => /** @type {any} */ (window).__mannequin.turn(y), yaw)
        await run(() => /** @type {any} */ (window).__testRoom.setDebugCamera({ position: [0, 0.55, 1.6 / 2 / Math.tan((14 * Math.PI) / 360)], target: [0, 0.55, 0], fov: 14 }))
        await tab.waitForTimeout(600)
        await shot(`3a-rolamento-${label}-${view}.png`, `the child's forward roll, ${label} (${time} s), ${view}`)
      }
    }
  })
  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`pontos-fracos: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, 'index.json'), JSON.stringify(prints, null, 2))
} finally {
  await opened.browser.close()
}
