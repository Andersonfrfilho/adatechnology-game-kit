// The blows thrown from too near (owner, 2026-12-22: "se eu chego muito perto o soco atravessa, em vez de ser golpes curtos"), recorded in the browser, first and third person (CLAUDE.md §5): each
// punch of the player at an adult, at 0.5 m (against it) and 0.7 m, at the contact and 0.1 s after it, then the four chained (the click held) and the guard held. The fist stops on the skin, the elbow
// bent; no hand, forearm or finger inside the other body, and the player's own arms do not cross. The room is stepped by hand, so the frames are exact. Prints go to
// examples/characters-test-area/shots/soco-curto/ (or SOCO_OUT), with index.json. SOCO_TINT=1 paints the other body, to tell whose arm is whose; SOCO_WHO picks it (elder_m).
// Run: node build.mjs && node soco-curto.mjs (file://, the network blocked); SOCO_URL=http://127.0.0.1:<port>/characters-test-area/dist/sala-personagens.html opens a page served here instead.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.SOCO_OUT ?? join(here, 'shots/soco-curto')
const url = process.env.SOCO_URL
if (url === undefined && !existsSync(page)) {
  console.log('soco-curto: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return undefined } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('soco-curto: playwright not found: skipped')
  process.exit(0)
}
const { page: tab, browser, errors } = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area', ...(url ? { url } : {}) })
const WHO = process.env.SOCO_WHO ?? 'elder_m'
const PUNCHES = ['jab', 'punch_right', 'hook', 'uppercut']
/** @type {{ file: string, note: string, numbers?: unknown }[]} */
const prints = []
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)
/** @param {string} file @param {string} note @param {unknown} [numbers] */
const shot = async (file, note, numbers) => {
  await tab.waitForTimeout(700)
  await tab.screenshot({ path: join(out, file) })
  prints.push({ file, note, numbers })
  console.log(`soco-curto: ${file} — ${note}${numbers ? ` ${JSON.stringify(numbers)}` : ''}`)
}
/** Steps the room `count` frames, or (`toContact`) until the blow playing reaches its contact; both fighters stay fresh. @param {number} count @param {boolean} [toContact] */
const frames = (count, toContact = false) =>
  run(
    ([n, until, who]) => {
      const w = /** @type {any} */ (window)
      const play = w.__mannequin.play
      const contacts = play.fight.contacts
      w.__testRoom.resume()
      for (let i = 0; i < n && !(until && play.fight.contacts > contacts); i++) {
        play.fightVitals(who)?.reset()
        play.fightVitals('player')?.reset()
        w.__testRoom.update(1 / 60)
      }
      w.__testRoom.pause()
      const body = play.others.find((/** @type {any} */ other) => other.id === who && !other.pair)
      const me = w.__testRoom.playerPosition
      return { distance: Math.round(Math.hypot(me[0] - body.x, me[2] - body.z) * 100) / 100, hits: play.fight.hits, contacts: play.fight.contacts }
    },
    [count, toContact, WHO],
  )
/** The player in front of the body at `distance`, its eyes on the face. @param {number} distance */
const stand = (distance) =>
  run(
    ([who, d]) => {
      const w = /** @type {any} */ (window)
      const play = w.__mannequin.play
      const body = play.others.find((/** @type {any} */ other) => other.id === who && !other.pair)
      w.__testRoom.look([body.x + Math.sin(body.yaw) * d, play.avatar.eye().y, body.z + Math.cos(body.yaw) * d], [body.x, 1.5, body.z])
    },
    [WHO, distance],
  )
/** @param {string} id */
const act = (id) => run((strike) => /** @type {any} */ (window).__mannequin.play.act(strike), id)
/** The camera of the print: the player's eyes, or from the side (`left` or `right` of the line between the two). @param {'1a' | '3a'} view @param {number} side */
const view = async (view, side) => {
  await run(
    ([first, who, s]) => {
      const w = /** @type {any} */ (window)
      w.__testRoom.setCameraMode(first ? 'first' : 'third')
      if (first) return w.__testRoom.setDebugCamera(null)
      const body = w.__mannequin.play.others.find((/** @type {any} */ other) => other.id === who && !other.pair)
      const me = w.__testRoom.playerPosition
      const ax = body.x - me[0]
      const az = body.z - me[2]
      const length = Math.hypot(ax, az) || 1
      const mx = (me[0] + body.x) / 2
      const mz = (me[2] + body.z) / 2
      w.__testRoom.setDebugCamera({ position: [mx - ((s * az) / length) * 1.5, 1.6, mz + ((s * ax) / length) * 1.5], target: [mx, 1.35, mz], fov: 45 })
    },
    [view === '1a', WHO, side],
  )
}
/** Both views of the frame as it is held. @param {string} name @param {string} note @param {unknown} numbers @param {number} side */
const both = async (name, note, numbers, side) => {
  await view('3a', side)
  await shot(`3a-${name}.png`, `third person, ${note}`, numbers)
  await view('1a', side)
  await shot(`1a-${name}.png`, `first person, ${note}`, numbers)
}

try {
  await run(() => {
    const w = /** @type {any} */ (window)
    const canvas = document.querySelector('canvas')
    for (const element of document.body.querySelectorAll('*')) if (element !== canvas && !element.contains(canvas)) /** @type {HTMLElement} */ (element).style.visibility = 'hidden'
    if (w.__testRoom.paused) w.__testRoom.resume()
    w.__testRoom.environment.set({ nightFactor: 0, rain: 0, windX: 0, windZ: 0, windSpeed: 0, gust: 0, wetness: 0 })
  })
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
  if (process.env.SOCO_TINT) {
    await run((who) => {
      const w = /** @type {any} */ (window)
      w.__testRoom.scene.getObjectByName(`play-${who}`)?.traverse((/** @type {any} */ object) => {
        if (!object.isMesh) return
        object.material = object.material.clone()
        object.material.color.multiply({ r: 1, g: 0.5, b: 0.4 })
      })
    }, WHO)
  }
  await run((who) => /** @type {any} */ (window).__mannequin.play.cast(who, 'untrained'), WHO)
  // the stagings the first blows need are asked for by a first jab
  await stand(0.8)
  await frames(60)
  await act('jab')
  await frames(200)
  await run(() => /** @type {any} */ (window).__mannequin.play.ready())

  for (const distance of [0.5, 0.7]) {
    const cm = Math.round(distance * 100)
    /** The body as it stands again (its last hurt over) with the player at the distance. */
    const settle = async () => {
      for (let k = 0; k < 20; k++) {
        await stand(distance)
        await frames(10)
      }
      await stand(distance)
      await frames(2)
    }
    for (const punch of PUNCHES) {
      await settle()
      const side = punch === 'jab' || punch === 'hook' ? 1 : -1
      await act(punch)
      const hit = await frames(90, true)
      await both(`${cm}-${punch}-contato`, `${punch} at ${distance} m, at the contact`, hit, side)
      const after = await frames(6)
      await both(`${cm}-${punch}-volta`, `${punch} at ${distance} m, 0.1 s after the contact`, after, side)
    }
    await settle()
    await act('jab')
    for (let k = 1; k <= 6; k++) {
      const hit = await frames(90, true)
      await act(PUNCHES[k % 4])
      const next = await frames(5)
      await both(`${cm}-sequencia-${k}`, `the four chained at ${distance} m, 5 frames after contact ${k}`, { hit, next }, 1)
    }
    await frames(70)
    await both(`${cm}-guarda`, `the guard after them at ${distance} m`, await frames(1), 1)
  }
  writeFileSync(join(out, 'index.json'), JSON.stringify({ prints, errors }, null, 1))
  if (errors.length > 0) console.log(`soco-curto: page errors: ${errors.slice(0, 3).join(' | ')}`)
} finally {
  await browser.close()
}
process.exit(0)
