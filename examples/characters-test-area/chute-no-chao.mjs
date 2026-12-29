// Kicking a body on the floor in the browser (owner, 2026-12-21: "chutar quem está no chão"): the old man is swept down (the luck set to fall), and as he lies the player kicks him: the stomp
// at the ribs from 0.4 m, then (swept down again) the low kick at the head from 0.7 m, each looked at (the region under the look). Stepped frame by frame; read every frame: the ground kick counts
// (`fight.groundKicks`), how far the foot stopped from the point aimed at on the body (`avatar.aimed.shortBy`) and the reaction (`npcOf(id).kick.groundKicked`). Close prints in the third person
// from the side, low, and in the first person at the contact and after it (CLAUDE.md §5). Throws when a kick does not land.
// Prints go to examples/characters-test-area/shots/chute-no-chao/ (or CHAO_OUT), with sheet.png stacking them. Run: node build.mjs && node chute-no-chao.mjs. Software GL, file:// with the network blocked.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.CHAO_OUT ?? join(here, 'shots/chute-no-chao')
if (!existsSync(page)) {
  console.log('chute-no-chao: no room page (run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('chute-no-chao: playwright not found: skipped')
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
 *   kick(kind: string, lead?: boolean): boolean, setKickRoll(roll: (() => number) | null): void,
 *   fight: { strike: string | null, kicks: KickCounts, groundKicks: { thrown: number, landed: number, missed: number, last: { kind: string, region: string, short: number, damage: number } | null } },
 *   npcOf(id: string): { kick: { down: string | null, groundKicked: string | null, fallReady: boolean }, vitals: { health: number } } | null
 * }} Play
 * @typedef {{ getObjectByName(name: string): ({ getObjectByName(name: string): Node | undefined } & Node) | undefined }} Scene
 * @typedef {{
 *   scene: Scene, paused: boolean, resume(): void, pause(): void, update(dt: number): void, environment: { set(values: Record<string, number>): void }, bench(id: string): { act(action: string): void },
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
  console.log(`chute-no-chao: ${file}`)
}
/** The camera at the side of the line from the player to the body's part `joint`, 3.2 m off it, looking at the middle of that line; set before the kick. @param {string} joint */
const closeCamera = (joint) =>
  run(([id, part]) => {
    const w = /** @type {RoomWindow} */ (/** @type {unknown} */ (window))
    const me = w.__mannequin.play.avatar.root.position
    const node = w.__testRoom.scene.getObjectByName(`play-${id}`)?.getObjectByName(part)
    if (!node) return
    const p = node.getWorldPosition(w.__mannequin.play.avatar.eye().clone())
    const mid = [(me.x + p.x) / 2, (me.z + p.z) / 2]
    const dx = p.x - me.x, dz = p.z - me.z
    const l = Math.hypot(dx, dz) || 1
    // the side with no body standing between the camera and the two (the others about stood in the way of the view)
    const clear = (/** @type {number} */ sign) => {
      const cx = mid[0] - sign * (dz / l) * 3.2
      const cz = mid[1] + sign * (dx / l) * 3.2
      let worst = Infinity
      for (const other of w.__mannequin.play.others) {
        if (other.id === id) continue
        const vx = mid[0] - cx, vz = mid[1] - cz
        const u = Math.max(0, Math.min(1, ((other.x - cx) * vx + (other.z - cz) * vz) / (vx * vx + vz * vz)))
        worst = Math.min(worst, Math.hypot(other.x - cx - u * vx, other.z - cz - u * vz))
      }
      return worst
    }
    const sign = clear(1) >= clear(-1) ? 1 : -1
    w.__testRoom.setDebugCamera({ position: [mid[0] - sign * (dz / l) * 3.2, 1.1, mid[1] + sign * (dx / l) * 3.2], target: [mid[0], 0.6, mid[1]], fov: 50 })
  }, [TARGET, joint])
/**
 * One frame on, paused: the ground kick counts, the aim's shortfall and the old man's state.
 * @returns {Promise<{ landed: number, missed: number, thrown: number, last: { kind: string, region: string, short: number, damage: number } | null, shortBy: number | null, down: string | null, kicked: string | null, strike: string | null, health: number }>}
 */
const step = () =>
  run((id) => {
    const w = /** @type {RoomWindow} */ (/** @type {unknown} */ (window))
    const room = w.__testRoom
    room.resume()
    room.update(1 / 60)
    room.pause()
    const play = w.__mannequin.play
    const k = play.fight.groundKicks
    const aimed = play.avatar.aimed
    const npc = play.npcOf(id)
    return { landed: k.landed, missed: k.missed, thrown: k.thrown, last: k.last, shortBy: aimed ? aimed.shortBy : null, down: npc?.kick.down ?? null, kicked: npc?.kick.groundKicked ?? null, strike: play.fight.strike, health: npc?.vitals.health ?? 0 }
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
  /** The old man swept down until he lies (the luck set to fall; a sweep that only trips him is thrown again, up to three times). @param {string} before what it is for, in the error */
  const sweepDown = async (before) => {
    let lying = false
    for (let tries = 0; tries < 3 && !lying; tries++) {
      await placePlayer()
      await tab.waitForTimeout(1500)
      await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.setKickRoll(() => 0.99))
      if (!(await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.kick('sweep')))) continue
      lying = await tab.waitForFunction((/** @type {string} */ id) => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.npcOf(id)?.kick.down === 'lie', TARGET, { timeout: 30000, polling: 'raf' }).then(() => true, () => false)
    }
    if (!lying) throw new Error(`${TARGET} was not swept down before ${before}`)
  }
  /** @type {string[]} */
  const log = []
  // the two kicks: looking at the part from that far, the kick and the region it must be
  for (const [joint, at, kind, region] of /** @type {const} */ ([['thoracic', 0.4, 'stomp', 'ribs'], ['head', 0.7, 'low', 'head']])) {
    await sweepDown(`the ${kind}`)
    await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.pause())
    // the player `at` m from the part, on the side it stands, looking at it
    await run((/** @type {[string, string, number]} */ [id, part, far]) => {
      const w = /** @type {RoomWindow} */ (/** @type {unknown} */ (window))
      const node = w.__testRoom.scene.getObjectByName(`play-${id}`)?.getObjectByName(part)
      if (!node) throw new Error(`no ${part}`)
      const eye = w.__mannequin.play.avatar.eye()
      const p = node.getWorldPosition(eye.clone())
      const me = w.__mannequin.play.avatar.root.position
      const dx = me.x - p.x, dz = me.z - p.z
      const l = Math.hypot(dx, dz) || 1
      w.__testRoom.look([p.x + (dx / l) * far, eye.y, p.z + (dz / l) * far], [p.x, p.y, p.z])
    }, /** @type {[string, string, number]} */ ([TARGET, joint, at]))
    await step()
    await closeCamera(joint)
    const before = await step()
    if (!(await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.kick('front')))) throw new Error(`the ${kind} was not thrown`)
    let contactAt = -1
    for (let f = 1; f <= 60; f++) {
      const now = await step()
      log.push(`${kind} ${f} ${JSON.stringify(now)}`)
      const contact = contactAt < 0 && (now.landed > before.landed || now.missed > before.missed)
      if (contact) contactAt = f
      if (f === 6 || f === 14 || contact || (contactAt > 0 && (f === contactAt + 6 || f === contactAt + 18))) {
        await tab.waitForTimeout(400)
        await shot(`3a-${kind}-${region}-${String(f).padStart(2, '0')}${contact ? '-contato' : ''}.png`)
        if (contact || (contactAt > 0 && f === contactAt + 18)) {
          await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.setDebugCamera(null))
          // the room's own first-person camera, the look the player has down at the part (set before the kick), no debug camera; the room hides the player's body while that look is off the eyes
          // the body's lean gives (`inBody`), so the kicking foot is not drawn in it: the body on the floor and its reaction are
          await run((/** @type {'first'} */ m) => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.setCameraMode(m), 'first')
          await run(() => { const room = /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom; room.resume(); room.update(0); room.pause() })
          await tab.waitForTimeout(400)
          await shot(`1a-${kind}-${region}-${String(f).padStart(2, '0')}${contact ? '-contato' : ''}.png`)
          await run((/** @type {'third'} */ m) => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.setCameraMode(m), 'third')
          await closeCamera(joint)
        }
      }
      if (contactAt > 0 && f >= contactAt + 18) break
    }
    const last = await step()
    const summary = `${kind} at the ${region}: contact at frame ${contactAt}, landed ${last.landed - before.landed}, missed ${last.missed - before.missed}, last ${JSON.stringify(last.last)}, health ${before.health} -> ${last.health}`
    console.log(`chute-no-chao: ${summary}`)
    log.push(summary)
    if (last.landed - before.landed !== 1 || last.last?.kind !== kind || last.last?.region !== region) failed ||= `the ${kind} did not land on the ${region}`
    // up again before the next
    await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.setDebugCamera(null))
    await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.resume())
    const up = await tab.waitForFunction((/** @type {string} */ id) => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.npcOf(id)?.kick.down === null, TARGET, { timeout: 120000, polling: 500 }).then(() => true, () => false)
    if (!up) {
      console.log(`chute-no-chao: ${TARGET} not up again: ${JSON.stringify(await run((id) => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.npcOf(id)?.kick, TARGET))}`)
      failed ||= `${TARGET} did not get up after the ${kind}`
      break
    }
    await tab.waitForTimeout(1500)
  }
  // first person, looking up, over a body on the floor and nobody else in reach: the ground kick all the same (the strike thrown is read, and the ground kick is counted)
  await run((/** @type {'third'} */ m) => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.setCameraMode(m), 'third')
  await sweepDown('the kick looking up')
  await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.pause())
  await run((id) => {
    const w = /** @type {RoomWindow} */ (/** @type {unknown} */ (window))
    const node = w.__testRoom.scene.getObjectByName(`play-${id}`)?.getObjectByName('head')
    if (!node) throw new Error('no head')
    const eye = w.__mannequin.play.avatar.eye()
    const p = node.getWorldPosition(eye.clone())
    const me = w.__mannequin.play.avatar.root.position
    const l = Math.hypot(me.x - p.x, me.z - p.z) || 1
    // 0.7 m off the head, the look going level and a little up, far ahead (the target above the eyes: not down at the body)
    const away = [(p.x - me.x) / l, (p.z - me.z) / l]
    w.__testRoom.look([p.x - away[0] * 0.7, eye.y, p.z - away[1] * 0.7], [p.x + away[0] * 6, eye.y + 0.8, p.z + away[1] * 6])
  }, TARGET)
  await step()
  const upBefore = await step()
  await run((/** @type {'first'} */ m) => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.setCameraMode(m), 'first')
  if (!(await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.kick('front')))) throw new Error('the kick looking up was not thrown')
  let upStrike = null
  for (let f = 1; f <= 14; f++) {
    const now = await step()
    upStrike = now.strike ?? upStrike
  }
  await tab.waitForTimeout(400)
  await shot('1c-olhando-para-cima.png')
  const upAfter = await step()
  console.log(`chute-no-chao: looking up: strike ${upStrike}, ground kicks thrown ${upBefore.thrown} -> ${upAfter.thrown}`)
  log.push(`looking up: strike ${upStrike}, ground kicks thrown ${upBefore.thrown} -> ${upAfter.thrown}`)
  if (upAfter.thrown !== upBefore.thrown + 1 || !/^kick_(low|stomp)_/.test(String(upStrike))) failed ||= 'the kick looking up was no ground kick'
  // first person, walking: the room's own camera, W held toward the old man, a few frames in (the view sways, the body is the walker's)
  await run((/** @type {'first'} */ m) => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.setCameraMode(m), 'first')
  await run((id) => {
    const w = /** @type {RoomWindow} */ (/** @type {unknown} */ (window))
    const body = w.__mannequin.play.others.find((other) => other.id === id)
    if (!body) return
    const eye = w.__mannequin.play.avatar.eye().y
    w.__testRoom.look([body.x + Math.sin(body.yaw) * 3, eye, body.z + Math.cos(body.yaw) * 3], [body.x, eye, body.z])
  }, TARGET)
  await run(() => { const room = /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom; room.resume(); room.update(1 / 60); room.pause() })
  await run(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })))
  for (let i = 0; i < 40; i++) await run(() => { const room = /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom; room.resume(); room.update(1 / 60); room.pause() })
  await tab.waitForTimeout(400)
  await shot('1b-andando.png')
  await run(() => window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' })))
  writeFileSync(join(out, 'frames.txt'), `${log.join('\n')}\n`)
  writeFileSync(join(out, 'sheet.png'), Buffer.from(await stack(prints, 2400), 'base64'))
  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`chute-no-chao: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  console.log(`chute-no-chao: ${prints.length} prints and sheet.png in ${out}`)
} finally {
  await opened.browser.close()
}
if (failed) throw new Error(`chute-no-chao: ${failed}`)
