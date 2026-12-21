// The sweep (J) in the browser (owner, 2026-12-20: "a rasteira mal aparece", and whether its contact meets the other body's foot): the player sweeps the old man standing 0.8 m in front, the luck
// of the sweep set to fall (`setKickRoll`), stepped frame by frame. Read every frame: the kick counts of the play mode (landed, missed, trips, falls), how far the sweeping foot stopped from the
// foot it aims at (`avatar.aimed.shortBy`) and whether the old man went down (`npcOf(id).kick.down`). Close prints in the third person from the player's left-front, low, at the feet, and one
// in the first person at the contact. Throws when the contact does not land or no fall follows.
// Prints go to examples/characters-test-area/shots/rasteira/ (or RASTEIRA_OUT), with sheet.png stacking them. Run: node build.mjs && node rasteira.mjs. Software GL, file:// with the network blocked.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.RASTEIRA_OUT ?? join(here, 'shots/rasteira')
if (!existsSync(page)) {
  console.log('rasteira: no room page (run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('rasteira: playwright not found: skipped')
  process.exit(0)
}
const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area' })
const { page: tab } = opened
/**
 * What the page exposes that this script reads, typed to the parts it uses (the room's `TestRoom` and the characters area's `window.__mannequin`).
 * @typedef {{ x: number, y: number, z: number }} Xyz
 * @typedef {{ position: Xyz, rotation: { y: number } }} Placed
 * @typedef {{ landed: number, missed: number, trips: number, falls: number, dodged: number, blocked: number }} KickCounts
 * @typedef {Xyz & { clone(): Vec }} Vec
 * @typedef {{ getWorldPosition(out: Vec): Vec }} Node
 * @typedef {{ root: Placed, eye(): Vec, guard(on: boolean): boolean, aimed: { shortBy: number } | null, mannequin: { nodes: Map<string, Node> } }} PlayAvatar
 * @typedef {{
 *   others: { id: string, x: number, z: number, yaw: number, pair: boolean }[], status: string, ready(): Promise<void>, avatar: PlayAvatar, cast(id: string, temperament: string): boolean,
 *   kick(kind: string, lead?: boolean): boolean, setKickRoll(roll: (() => number) | null): void, fight: { strike: string | null, kicks: KickCounts },
 *   npcOf(id: string): { kick: { down: string | null } } | null
 * }} Play
 * @typedef {{
 *   paused: boolean, resume(): void, pause(): void, update(dt: number): void, environment: { set(values: Record<string, number>): void }, bench(id: string): { act(action: string): void },
 *   setCameraMode(mode: 'first' | 'third'): void, setDebugCamera(view: { position: number[], target: number[], fov: number } | null): void, look(eye: number[], target: number[]): void
 * }} TestRoom
 * @typedef {{ __testRoom: TestRoom, __mannequin: { play: Play, setRowPlays(on: boolean): void, setRowVisible(on: boolean): void } }} RoomWindow
 */
/**
 * Runs `fn` in the page with `arg`.
 * @template T, A
 * @param {(arg: A) => T | Promise<T>} fn @param {A} [arg] @returns {Promise<T>}
 */
const run = (fn, arg) => /** @type {Promise<T>} */ (tab.evaluate(fn, /** @type {A} */ (arg)))
/** @type {string[]} */
const prints = []
const TARGET = 'elder_m'

/** Lays PNGs (base64) one under the other, scaled to `width`. @param {string[]} images @param {number} width */
const stack = async (images, width) => {
  const composer = await opened.context.newPage()
  const png = await composer.evaluate(async (/** @type {[string[], number]} */ [data, wide]) => {
    const loaded = await Promise.all(data.map((/** @type {string} */ b64) => new Promise((resolve) => { const image = new Image(); image.onload = () => resolve(image); image.src = `data:image/png;base64,${b64}` })))
    const all = /** @type {HTMLImageElement[]} */ (loaded)
    const across = 2
    const tile = wide / across
    const scale = tile / Math.max(...all.map((image) => image.width))
    const rowHeight = Math.max(...all.map((image) => image.height)) * scale
    const canvas = document.createElement('canvas')
    canvas.width = wide
    canvas.height = Math.ceil(all.length / across) * rowHeight
    const context = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'))
    all.forEach((image, k) => context.drawImage(image, (k % across) * tile, Math.floor(k / across) * rowHeight, image.width * scale, image.height * scale))
    return canvas.toDataURL('image/png').split(',')[1]
  }, [images, width])
  await composer.close()
  return /** @type {string} */ (png)
}
/** @param {string} file */
const shot = async (file) => {
  const png = (await tab.screenshot()).toString('base64')
  writeFileSync(join(out, file), Buffer.from(png, 'base64'))
  prints.push(png)
  console.log(`rasteira: ${file}`)
}
/** The camera low at the player's side, square to the line it faces the old man along, looking at the point 0.4 m ahead of the player's feet (between its feet and the old man's); set once before the kick. */
const closeCamera = () =>
  run(() => {
    const w = /** @type {RoomWindow} */ (/** @type {unknown} */ (window))
    const me = w.__mannequin.play.avatar.root.position
    const yaw = w.__mannequin.play.avatar.root.rotation.y
    const at = [me.x + Math.sin(yaw) * 0.4, me.z + Math.cos(yaw) * 0.4]
    w.__testRoom.setDebugCamera({ position: [at[0] + Math.sin(yaw + Math.PI / 2) * 2, 0.5, at[1] + Math.cos(yaw + Math.PI / 2) * 2], target: [at[0], 0.25, at[1]], fov: 40 })
  })
/**
 * One frame on, paused: the counts, the aim's shortfall and the old man's state.
 * @returns {Promise<{ landed: number, missed: number, trips: number, falls: number, dodged: number, blocked: number, shortBy: number | null, down: string | null, strike: string | null }>}
 */
const step = () =>
  run((id) => {
    const w = /** @type {RoomWindow} */ (/** @type {unknown} */ (window))
    const room = w.__testRoom
    room.resume()
    room.update(1 / 60)
    room.pause()
    const play = w.__mannequin.play
    const k = play.fight.kicks
    const aimed = play.avatar.aimed
    return { landed: k.landed, missed: k.missed, trips: k.trips, falls: k.falls, dodged: k.dodged, blocked: k.blocked, shortBy: aimed ? aimed.shortBy : null, down: play.npcOf(id)?.kick.down ?? null, strike: play.fight.strike }
  }, TARGET)

let failed = ''
try {
  await run(() => {
    const room = /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom
    const canvas = document.querySelector('canvas')
    const app = document.getElementById('app')
    if (app) for (const element of app.querySelectorAll('*')) if (element !== canvas && !element.contains(canvas)) /** @type {HTMLElement} */ (element).style.visibility = 'hidden'
    if (room.paused) room.resume()
    room.environment.set({ nightFactor: 0, rain: 0, windX: 0, windZ: 0, windSpeed: 0, gust: 0, wetness: 0 })
  })
  await tab.waitForTimeout(2000)
  await run(() => { const m = /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin; m.setRowPlays(false); m.setRowVisible(false) })
  await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.bench('mannequin_area').act('play'))
  await run(async () => {
    const play = /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play
    for (let i = 0; i < 600 && play.status.includes('montando'); i++) await new Promise((resolve) => setTimeout(resolve, 50))
    await play.ready()
  })
  await run((id) => { const play = /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play; for (const other of play.others) if (!other.pair) play.cast(other.id, 'untrained'); play.cast(id, 'untrained') }, TARGET)
  await run((/** @type {'third'} */ m) => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.setCameraMode(m), 'third')
  // squared up to the old man (its fall's ground clips are asked then), 0.8 m from it
  const placePlayer = () =>
    run((id) => {
      const w = /** @type {RoomWindow} */ (/** @type {unknown} */ (window))
      const body = w.__mannequin.play.others.find((other) => other.id === id)
      if (!body) throw new Error(`no body ${id} standing about`)
      const eye = w.__mannequin.play.avatar.eye().y
      w.__testRoom.look([body.x + Math.sin(body.yaw) * 0.8, eye, body.z + Math.cos(body.yaw) * 0.8], [body.x, 0.4, body.z])
    }, TARGET)
  await placePlayer()
  await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.avatar.guard(true))
  await tab.waitForTimeout(2500)
  await run(async () => { await /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.ready() })
  await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.avatar.guard(false))
  await tab.waitForTimeout(800)
  await placePlayer()
  await tab.waitForTimeout(800)
  await run(() => { const w = /** @type {RoomWindow} */ (/** @type {unknown} */ (window)); w.__testRoom.pause(); w.__mannequin.play.setKickRoll(() => 0.99) })
  await closeCamera()
  const before = await step()
  const thrown = await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.kick('sweep'))
  if (!thrown) throw new Error('the sweep was not thrown (its clip not solved yet)')
  /** @type {string[]} */
  const log = []
  let contactAt = -1
  let fellAt = -1
  let leastShort = Infinity
  // prints: the foot out (frame 6), the sweep across (12), the contact, and the fall after it
  const printAt = new Set([6, 12, 16, 18, 20])
  for (let f = 1; f <= 90; f++) {
    const now = await step()
    if (now.shortBy !== null) leastShort = Math.min(leastShort, now.shortBy)
    log.push(`${f} ${JSON.stringify(now)}`)
    const contact = contactAt < 0 && (now.landed > before.landed || now.missed > before.missed || now.dodged > before.dodged || now.blocked > before.blocked)
    if (contact) contactAt = f
    if (fellAt < 0 && now.down === 'fall') fellAt = f
    if (printAt.has(f) || contact || (fellAt > 0 && (f === fellAt + 8 || f === fellAt + 20))) {
      await tab.waitForTimeout(400)
      await shot(`3a-rasteira-perto-${String(f).padStart(2, '0')}${contact ? '-contato' : ''}${fellAt > 0 && f > fellAt ? '-queda' : ''}.png`)
      if (contact) {
        await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.setDebugCamera(null))
        await run((/** @type {'first'} */ m) => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.setCameraMode(m), 'first')
        // the view from the eyes at the sweeping foot (the ankle farther from the body's root) and past it at the old man's feet: looked at straight down at the old man, the player's own
        // hip, bent over the sweep, filled the view (reviewer, 2026-12-20)
        await run(() => {
          const w = /** @type {RoomWindow} */ (/** @type {unknown} */ (window))
          const avatar = w.__mannequin.play.avatar
          const eye = avatar.eye()
          const root = avatar.root.position
          const feet = ['ankleL', 'ankleR'].map((id) => avatar.mannequin.nodes.get(id)?.getWorldPosition(eye.clone()))
          const foot = feet.reduce((a, b) => (!a || (b && Math.hypot(b.x - root.x, b.z - root.z) > Math.hypot(a.x - root.x, a.z - root.z)) ? b : a), undefined)
          const at = avatar.eye()
          if (foot) w.__testRoom.look([at.x, at.y, at.z], [foot.x, foot.y, foot.z])
        })
        await run(() => { const room = /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom; room.resume(); room.update(0); room.pause() })
        await tab.waitForTimeout(400)
        await shot('1a-rasteira-contato.png')
        await run((/** @type {'third'} */ m) => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.setCameraMode(m), 'third')
        await closeCamera()
      }
    }
    if (fellAt > 0 && f >= fellAt + 20) break
  }
  const last = await step()
  writeFileSync(join(out, 'frames.txt'), `${log.join('\n')}\n`)
  const summary = `contact at frame ${contactAt}, landed ${last.landed - before.landed}, missed ${last.missed - before.missed}, dodged ${last.dodged - before.dodged}, blocked ${last.blocked - before.blocked}, trips ${last.trips - before.trips}, falls ${last.falls - before.falls}, the fall from frame ${fellAt}, the aim's shortfall at least ${Number.isFinite(leastShort) ? (leastShort * 100).toFixed(1) : '-'} cm short of the foot it aims at`
  console.log(`rasteira: ${summary}`)
  writeFileSync(join(out, 'summary.txt'), `${summary}\n`)
  if (contactAt < 0 || last.landed - before.landed !== 1 || last.missed !== before.missed) failed = 'the sweep did not land on the foot'
  else if (last.falls - before.falls !== 1 || fellAt < 0) failed = 'the sweep landed but no fall followed'
  writeFileSync(join(out, 'sheet.png'), Buffer.from(await stack(prints, 2400), 'base64'))
  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`rasteira: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  console.log(`rasteira: ${prints.length} prints and sheet.png in ${out}`)
} finally {
  await opened.browser.close()
}
if (failed) throw new Error(`rasteira: ${failed}`)
