// The player struck and shoved by a body about while it gets up (owner, 2026-12-23: "quando a pessoa está subindo ele não tem interação com golpes"): each blow is thrown so that it lands at a share of the
// rise, and is printed at the contact and after it, from the side and by the player's own eyes (CLAUDE.md §5), the room stepped by hand at 60 frames a second (`tests/mannequin-player-rising*.test.ts`
// measures the same). Prints, index.json and folha.png (a row a blow) go to examples/characters-test-area/shots/levantando/ (or LEVANTANDO_OUT); needs ImageMagick for the sheet.
// Run: node build.mjs && node levantando.mjs (ACEITE_GPU=1: on the machine's own GPU). file:// with the network blocked.
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.LEVANTANDO_OUT ?? join(here, 'shots/levantando')
if (!existsSync(page)) {
  console.log('levantando: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('levantando: playwright not found: skipped')
  process.exit(0)
}

const WHO = 'average_f'
/** The blows: the share of the rise each lands at, the part brought in reach and how far in front of the body (metres), the frames to its contact. */
const CASES = [
  { id: 'chute-30', blow: 'kick', share: 0.3, joint: 'thoracic', away: 1.14, contact: 18 },
  { id: 'jab-60', blow: 'jab', share: 0.6, joint: 'head', away: 0.58, contact: 33 },
  { id: 'empurrao-60', blow: 'shove', share: 0.6, joint: 'thoracic', away: 0.55, contact: 35 },
  { id: 'jab-85', blow: 'jab', share: 0.85, joint: 'head', away: 0.58, contact: 33 },
  { id: 'chute-85', blow: 'kick', share: 0.85, joint: 'thoracic', away: 1.14, contact: 18 },
  { id: 'empurrao-85', blow: 'shove', share: 0.85, joint: 'thoracic', away: 0.55, contact: 35 },
]
/** Frames after the contact printed. */
const AFTER = [0, 9, 24, 60]
const GPU = ['--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu', '--no-sandbox', '--mute-audio']

const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area', ...(process.env.ACEITE_GPU === '1' ? { args: GPU } : {}) })
const { page: tab } = opened
await tab.setViewportSize({ width: 800, height: 600 })
/** @type {{ file: string, note: string, numbers: unknown }[]} */
const prints = []
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)
/** The frame as it stands now, drawn by the room and read off its canvas. @returns {Promise<string>} */
const drawn = () => run(() => new Promise((done) => {
  const renderer = /** @type {any} */ (window).__testRoom.webgl
  const from = renderer.info.render.frame
  const poll = () => (renderer.info.render.frame >= from + 2 ? done(renderer.domElement.toDataURL('image/png').split(',')[1]) : requestAnimationFrame(poll))
  requestAnimationFrame(poll)
}))
/** @param {string} tag @param {string} note */
const moment = async (tag, note) => {
  const numbers = await run(() => /** @type {any} */ (window).__rising.read())
  for (const view of ['lado', '1a']) {
    await run((side) => /** @type {any} */ (window).__rising.look(side), view === 'lado')
    const file = `${tag}-${view}.png`
    writeFileSync(join(out, file), Buffer.from(await drawn(), 'base64'))
    prints.push({ file, note: `${note} (${view})`, numbers })
  }
  await run(() => /** @type {any} */ (window).__testRoom.setDebugCamera(null))
  console.log(`levantando: ${tag} ${JSON.stringify(numbers)}`)
}

try {
  await run(() => {
    const room = /** @type {any} */ (window).__testRoom
    const app = document.getElementById('app')
    const canvas = document.querySelector('canvas')
    if (app) for (const element of app.querySelectorAll('*')) if (element !== canvas && !element.contains(canvas)) /** @type {HTMLElement} */ (element).style.visibility = 'hidden'
    room.environment.set({ nightFactor: 0, rain: 0, windX: 0, windZ: 0, windSpeed: 0, gust: 0, wetness: 0 })
    room.bench('mannequin_area').act('play')
  })
  await run(async () => {
    const play = /** @type {any} */ (window).__mannequin.play
    for (let i = 0; i < 600 && play.status.includes('montando'); i++) await new Promise((resolve) => setTimeout(resolve, 50))
    await play.ready()
  })
  await run((who) => {
    const w = /** @type {any} */ (window)
    const room = w.__testRoom
    const play = w.__mannequin.play
    const body = () => play.others.find((/** @type {any} */ other) => other.id === who && !other.pair)
    const root = () => play.avatar.root
    const vector = new (room.camera.position.constructor)()
    /** @param {string} joint */
    const at = (joint) => {
      const p = root().getObjectByName(joint).getWorldPosition(vector)
      return { x: p.x, y: p.y, z: p.z }
    }
    /** @param {number} count @param {() => boolean} [until] */
    const frames = (count, until) => {
      room.resume()
      let n = 0
      while (n < count) {
        room.update(1 / 60)
        n++
        if (until?.()) break
      }
      room.pause()
      return n
    }
    play.cast(who, 'untrained')
    const start = body()
    room.look([start.x + Math.sin(start.yaw) * 1.8, 1.6, start.z + Math.cos(start.yaw) * 1.8], [start.x, 1.3, start.z])
    room.setCameraMode('first')
    frames(60)
    const home = { x: root().position.x, z: root().position.z }
    /** @param {string} blow */
    const throwIt = (blow) => (blow === 'shove' ? play.shoveFrom(who) : play.blowFrom(who, blow === 'kick' ? 'kick_front_R' : blow))
    /** @param {string} blow */
    const cameTo = (blow) => (blow === 'shove' ? play.shoves.atPlayer : blow === 'kick' ? play.npcOf(who).kick.last : play.npcOf(who).lastBlow)
    const fresh = () => {
      play.fightVitals('player').reset()
      play.fightVitals(who).reset()
    }
    /** The player shoved onto its seat in front of the body, up to where its rise begins. */
    const fell = async () => {
      fresh()
      room.viewControl.moveBy(home.x - root().position.x, home.z - root().position.z)
      frames(90)
      for (let i = 0; i < 200 && !play.fallPlayer({ cause: 'shove', direction: [0, -1], energy: 0.7, rise: 'firm' }); i++) {
        frames(5)
        await new Promise((resolve) => setTimeout(resolve, 50))
      }
      frames(1200, () => play.playerDown === 'rise')
    }
    /** @type {Record<string, { x: number, y: number, z: number }[]>} */
    const path = { head: [], thoracic: [] }
    let struckBefore = /** @type {unknown} */ (null)
    let health = 0
    w.__rising = {
      async prepare() {
        for (const blow of ['jab', 'kick', 'shove']) {
          for (let i = 0; i < 200 && !throwIt(blow); i++) {
            frames(5)
            await new Promise((resolve) => setTimeout(resolve, 50))
          }
          frames(90)
        }
        await fell()
        const keep = () => {
          path.head?.push(at('head'))
          path.thoracic?.push(at('thoracic'))
          return play.playerDown === null
        }
        keep()
        frames(1200, keep)
        frames(60)
        return path.head?.length
      },
      /** @param {{ blow: string, share: number, joint: string, away: number, contact: number }} one */
      async strike({ blow, share, joint, away, contact }) {
        await fell()
        const way = path[joint] ?? []
        const from = Math.max(1, Math.round(share * way.length) - contact)
        frames(from)
        const a = way[from]
        const b = way[Math.min(way.length - 1, from + contact)]
        const now = at(joint)
        const { x, z, yaw } = body()
        if (a && b) room.viewControl.moveBy(x + Math.sin(yaw) * away - now.x - (b.x - a.x), z + Math.cos(yaw) * away - now.z - (b.z - a.z))
        frames(1)
        health = play.fightVitals('player').state.health
        struckBefore = cameTo(blow)
        const thrown = throwIt(blow)
        frames(120, () => cameTo(blow) !== struckBefore)
        return { thrown, came: cameTo(blow) }
      },
      frames,
      up: () => frames(1800, () => play.playerDown === null),
      read: () => ({ down: play.playerDown, struck: play.playerStruck, stumble: !!play.playerStumble, hips: +at('pelvis').y.toFixed(2), head: +at('head').y.toFixed(2), eye: +room.camera.position.y.toFixed(2), lost: +(health - play.fightVitals('player').state.health).toFixed(1) }),
      /** @param {boolean} side */
      look(side) {
        if (!side) return room.setDebugCamera(null)
        const p = at('pelvis')
        const { x, z } = body()
        const length = Math.hypot(x - p.x, z - p.z) || 1
        const [ax, az, mx, mz] = [(x - p.x) / length, (z - p.z) / length, (x + p.x) / 2, (z + p.z) / 2]
        return room.setDebugCamera({ position: [mx - az * 2.6, 1.2, mz + ax * 2.6], target: [mx, 0.85, mz], fov: 50 })
      },
    }
  }, WHO)
  console.log(`levantando: a rise of ${await run(() => /** @type {any} */ (window).__rising.prepare())} frames`)
  for (const one of CASES) {
    const came = await run((c) => /** @type {any} */ (window).__rising.strike(c), one)
    console.log(`levantando: ${one.id} ${JSON.stringify(came)}`)
    let last = 0
    for (const after of AFTER) {
      if (after > last) await run((n) => /** @type {any} */ (window).__rising.frames(n), after - last)
      last = after
      await moment(`${one.id}-${String(after).padStart(2, '0')}`, `${one.id}, ${after} frames after the contact`)
    }
    const frames = await run(() => /** @type {any} */ (window).__rising.up())
    console.log(`levantando: ${one.id} on its feet ${frames} frames later: ${JSON.stringify(await run(() => /** @type {any} */ (window).__rising.read()))}`)
  }
  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`levantando: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, 'index.json'), `${JSON.stringify(prints, null, 2)}\n`)
  const ordered = CASES.flatMap(({ id }) => ['lado', '1a'].flatMap((view) => AFTER.map((after) => `${id}-${String(after).padStart(2, '0')}-${view}.png`)))
  try {
    execFileSync('montage', ['-label', '%t', ...ordered, '-tile', `${AFTER.length * 2}x`, '-geometry', '320x240+2+2', join(out, 'folha.png')], { cwd: out })
  } catch (error) {
    console.log(`levantando: no sheet (ImageMagick): ${error instanceof Error ? error.message : error}`)
  }
  console.log(`levantando: ${prints.length} prints in ${out}`)
} finally {
  await opened.browser.close()
}
