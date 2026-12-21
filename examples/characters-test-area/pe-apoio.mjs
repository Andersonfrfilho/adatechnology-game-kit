// Prints of the planted foot, the sweep, the roll and the child's guard (owner, 2026-12-20: "a perna de base treme" in the side step and the side walk, "a rasteira mal aparece", "a cabeça
// encosta no chão no rolamento", "cotovelo da guarda da criança"), recorded in the browser (CLAUDE.md §5):
// - strips of the stage body, close up: the side step and the side run of the man from the front (the planted leg), the forward roll of the child of 6 from the side over its shoulders
//   (1.7 to 2.5 s, where the head touched the floor), the child's guard from the front and the side;
// - the play mode: the side step in the guard and the side walk out of it, a sequence in the third person and one print in the first; the sweep (J) on the old man stepped frame by frame
//   (the foot out to the side, the sweep across, the contact), from the side, in the third person and the first.
// Prints go to examples/characters-test-area/shots/pe-apoio/ (or PE_APOIO_OUT), with sheet.png stacking every strip.
// Run: node build.mjs && node pe-apoio.mjs. Software GL, file:// with the network blocked.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.PE_APOIO_OUT ?? join(here, 'shots/pe-apoio')
if (!existsSync(page)) {
  console.log('pe-apoio: no room page (run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('pe-apoio: playwright not found: skipped')
  process.exit(0)
}
const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area' })
const { page: tab } = opened
/**
 * What the page exposes that this script reads, typed to the parts it uses (the room's `TestRoom` and the characters area's `window.__mannequin`).
 * @typedef {{ x: number, y: number, z: number }} Xyz
 * @typedef {{ getWorldPosition(out: Xyz): Xyz, position: Xyz & { constructor: new () => Xyz } }} Node
 * @typedef {{ root: { position: Xyz, rotation: { y: number } }, eye(): Xyz, guard(on: boolean): boolean, mannequin: { nodes: Map<string, Node> } }} PlayAvatar
 * @typedef {{
 *   others: { id: string, x: number, z: number, yaw: number, pair: boolean }[], status: string, ready(): Promise<void>, avatar: PlayAvatar, cast(id: string, temperament: string): boolean,
 *   kick(kind: string, lead?: boolean): boolean, setKickRoll(roll: (() => number) | null): void
 * }} Play
 * @typedef {{
 *   select(id: string): void, ready(): Promise<void>, seek(t: number): void, durationOf(id: string): number, stage: { nodes: Map<string, Node>, setLayers(layers: Record<string, boolean>): void },
 *   setRowPlays(on: boolean): void, setRowVisible(on: boolean): void, setStageVisible(on: boolean, row: boolean): void, setBody(id: string): void, turn(yaw: number): void, play: Play
 * }} Mannequin
 * @typedef {{
 *   paused: boolean, resume(): void, pause(): void, update(dt: number): void, environment: { set(values: Record<string, number>): void }, bench(id: string): { act(action: string): void },
 *   setCameraMode(mode: 'first' | 'third'): void, setDebugCamera(view: { position: number[], target: number[], fov: number } | null): void, look(eye: number[], target: number[]): void
 * }} TestRoom
 * @typedef {{ __testRoom: TestRoom, __mannequin: Mannequin }} RoomWindow
 */
/**
 * Runs `fn` in the page with `arg`.
 * @template T, A
 * @param {(arg: A) => T | Promise<T>} fn @param {A} [arg] @returns {Promise<T>}
 */
const run = (fn, arg) => /** @type {Promise<T>} */ (tab.evaluate(fn, /** @type {A} */ (arg)))
/** @type {string[]} */
const strips = []
const SIZE = 560

/** Lays PNGs (base64) side by side (`across`) or one under the other, the width scaled to `width` when given. @param {string[]} images @param {boolean} across @param {number} [width] */
const compose = async (images, across, width) => {
  const composer = await opened.context.newPage()
  const png = await composer.evaluate(async (/** @type {[string[], boolean, number]} */ [data, side, wide]) => {
    const loaded = await Promise.all(data.map((/** @type {string} */ b64) => new Promise((resolve) => { const image = new Image(); image.onload = () => resolve(image); image.src = `data:image/png;base64,${b64}` })))
    const all = /** @type {HTMLImageElement[]} */ (loaded)
    const scale = wide && !side ? wide / Math.max(...all.map((image) => image.width)) : 1
    const canvas = document.createElement('canvas')
    canvas.width = side ? all.reduce((sum, image) => sum + image.width, 0) : Math.max(...all.map((image) => image.width)) * scale
    canvas.height = side ? Math.max(...all.map((image) => image.height)) : all.reduce((sum, image) => sum + image.height * scale, 0)
    const context = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'))
    let at = 0
    for (const image of all) {
      if (side) context.drawImage(image, at, 0)
      else context.drawImage(image, 0, at, image.width * scale, image.height * scale)
      at += side ? image.width : image.height * scale
    }
    return canvas.toDataURL('image/png').split(',')[1]
  }, [images, across, width ?? 0])
  await composer.close()
  return /** @type {string} */ (png)
}

/**
 * A strip of the stage body playing clip `id`: one tile per time in `times` (seconds), seen from `direction` at the point `height` metres up over its pelvis, `span` metres of the view tall.
 * @param {string} file @param {string} id @param {number[]} times @param {number[]} direction @param {number} height @param {number} span
 */
const strip = async (file, id, times, direction, height, span) => {
  const viewport = tab.viewportSize() ?? { width: 1600, height: 900 }
  const clip = { x: Math.round((viewport.width - SIZE) / 2), y: Math.round((viewport.height - SIZE) / 2), width: SIZE, height: SIZE }
  await run(async (s) => { const m = /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin; m.select(s); await m.ready() }, id)
  /** @type {string[]} */
  const tiles = []
  for (const t of times) {
    await run((at) => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.seek(at), t)
    await tab.waitForTimeout(300)
    const pelvis = await run(() => { const n = /** @type {Node} */ (/** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.stage.nodes.get('pelvis')); const p = n.getWorldPosition(new n.position.constructor()); return [p.x, p.y, p.z] })
    const fov = 12
    const distance = span / 2 / Math.tan((fov * Math.PI) / 360)
    const length = Math.hypot(...direction)
    const target = [pelvis[0], height, pelvis[2]]
    await run((/** @type {[number[], number[], number]} */ [e, at, f]) => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.setDebugCamera({ position: e, target: at, fov: f }), /** @type {[number[], number[], number]} */ ([target.map((v, k) => v + (direction[k] / length) * distance), target, fov]))
    await tab.waitForTimeout(500)
    tiles.push((await tab.screenshot({ clip })).toString('base64'))
  }
  const png = await compose(tiles, true)
  writeFileSync(join(out, file), Buffer.from(png, 'base64'))
  strips.push(png)
  console.log(`pe-apoio: ${file} (${id} at ${times.map((t) => t.toFixed(2)).join(', ')} s)`)
}
/** Times spread over a clip: `count` of them from 0 to its end (the end left out). @param {string} id @param {number} count @param {number} [from] @param {number} [to] */
const spread = async (id, count, from = 0, to = 1) => {
  const duration = await run(async (s) => { const m = /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin; m.select(s); await m.ready(); return m.durationOf(s) }, id)
  return Array.from({ length: count }, (_, k) => duration * (from + ((to - from) * k) / count))
}
/** The play-mode print, saved and kept for the sheet. @param {string} file */
const shot = async (file) => {
  const png = (await tab.screenshot()).toString('base64')
  writeFileSync(join(out, file), Buffer.from(png, 'base64'))
  strips.push(png)
  console.log(`pe-apoio: ${file}`)
}
/** @param {'first' | 'third'} mode */
const camera = async (mode) => {
  await run((m) => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.setCameraMode(m), mode)
  await tab.waitForTimeout(500)
}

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
  await run(() => { const m = /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin; m.setRowPlays(false); m.setRowVisible(false); m.setStageVisible(true, false); m.stage.setLayers({}) })

  // ---- 1. the stage body, close up ---------------------------------------------------------------------------------------------------------------------------------------------
  await run((b) => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.setBody(b), 'average_m')
  await run((y) => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.turn(y), 0)
  await strip('passo-lateral-homem-frente.png', 'side_step', await spread('side_step', 6), [0, 0.15, 1], 0.4, 1.35)
  await strip('corrida-lateral-homem-frente.png', 'side_run', await spread('side_run', 6), [0, 0.15, 1], 0.4, 1.35)
  await run((b) => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.setBody(b), 'child')
  await strip('rolamento-crianca-lado.png', 'roll_forward', Array.from({ length: 8 }, (_, k) => 1.7 + k * 0.12), [1, 0.1, 0], 0.4, 1.6)
  await strip('guarda-crianca.png', 'fight_guard', [0], [0, 0, 1], 0.75, 1.4)
  await run((y) => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.turn(y), -Math.PI / 2)
  await strip('guarda-crianca-lado.png', 'fight_guard', [0], [0, 0, 1], 0.75, 1.4)
  await run((y) => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.turn(y), 0)
  await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.setDebugCamera(null))

  // ---- 2. the play mode: the side step in the guard, the side walk ----------------------------------------------------------------------------------------------------------------
  await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.bench('mannequin_area').act('play'))
  await run(async () => {
    const play = /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play
    for (let i = 0; i < 600 && play.status.includes('montando'); i++) await new Promise((resolve) => setTimeout(resolve, 50))
    await play.ready()
  })
  await run(() => { const play = /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play; for (const other of play.others) if (!other.pair) play.cast(other.id, 'untrained') })
  for (const [tag, guard] of /** @type {[string, boolean][]} */ ([['guarda', true], ['andando', false]])) {
    await camera('third')
    await run((g) => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.avatar.guard(g), guard)
    await tab.waitForTimeout(800)
    await tab.keyboard.down('KeyA')
    for (let k = 0; k < 4; k++) {
      await tab.waitForTimeout(180)
      await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.pause())
      // close, from the body's front and a little to its side, low: both legs and the feet on the floor
      await run(() => {
        const w = /** @type {RoomWindow} */ (/** @type {unknown} */ (window))
        const root = w.__mannequin.play.avatar.root
        const yaw = root.rotation.y + 0.35
        w.__testRoom.setDebugCamera({ position: [root.position.x + Math.sin(yaw) * 2.4, 0.75, root.position.z + Math.cos(yaw) * 2.4], target: [root.position.x, 0.45, root.position.z], fov: 40 })
      })
      await tab.waitForTimeout(300)
      await shot(`3a-passo-lateral-${tag}-${k + 1}.png`)
      await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.setDebugCamera(null))
      await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.resume())
    }
    await camera('first')
    // the view down at the feet from where the eyes are: nearly straight down, 0.2 m ahead and 0.35 m to the left (the way A goes), past the trunk and the guard
    await run(() => {
      const w = /** @type {RoomWindow} */ (/** @type {unknown} */ (window))
      const avatar = w.__mannequin.play.avatar
      const eye = avatar.eye()
      const yaw = avatar.root.rotation.y
      w.__testRoom.look([eye.x, eye.y, eye.z], [eye.x + Math.sin(yaw) * 0.2 + Math.cos(yaw) * 0.35, 0, eye.z + Math.cos(yaw) * 0.2 - Math.sin(yaw) * 0.35])
    })
    await tab.waitForTimeout(300)
    await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.pause())
    await shot(`1a-passo-lateral-${tag}.png`)
    await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.resume())
    await tab.keyboard.up('KeyA')
    await tab.waitForTimeout(600)
  }
  await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.avatar.guard(false))

  // ---- 3. the sweep (J) on the old man, stepped frame by frame: the foot out to the side, then across in front, the leg straight and low --------------------------------------------
  await camera('third')
  await tab.waitForTimeout(1500)
  await run(() => {
    const w = /** @type {RoomWindow} */ (/** @type {unknown} */ (window))
    const body = w.__mannequin.play.others.find((other) => other.id === 'elder_m' && !other.pair)
    const eye = w.__mannequin.play.avatar.eye().y
    if (!body) throw new Error('pe-apoio: no old man in the play mode')
    w.__testRoom.look([body.x + Math.sin(body.yaw) * 0.85, eye, body.z + Math.cos(body.yaw) * 0.85], [body.x, 0.4, body.z])
    w.__mannequin.play.setKickRoll(() => 0.01)
  })
  await tab.waitForTimeout(1500)
  await run(() => { const w = /** @type {RoomWindow} */ (/** @type {unknown} */ (window)); w.__testRoom.pause(); w.__mannequin.play.kick('sweep') })
  for (const [tag, count] of /** @type {[string, number][]} */ ([['1-recolhe', 7], ['2-varre', 6], ['3-contato', 8]])) {
    await run((n) => { const room = /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom; room.resume(); for (let i = 0; i < n; i++) room.update(1 / 60); room.pause() }, count)
    await run(() => {
      const w = /** @type {RoomWindow} */ (/** @type {unknown} */ (window))
      const me = w.__mannequin.play.avatar.root.position
      const yaw = w.__mannequin.play.avatar.root.rotation.y
      // from the player's left-front, low, at its feet
      w.__testRoom.setDebugCamera({ position: [me.x + Math.sin(yaw + 0.9) * 2.6, 1.1, me.z + Math.cos(yaw + 0.9) * 2.6], target: [me.x + Math.sin(yaw) * 0.3, 0.35, me.z + Math.cos(yaw) * 0.3], fov: 40 })
    })
    await tab.waitForTimeout(500)
    await shot(`rasteira-${tag}-lado.png`)
    await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.setDebugCamera(null))
    await tab.waitForTimeout(300)
    await shot(`3a-rasteira-${tag}.png`)
  }
  await camera('first')
  // the view from the eyes at the sweeping foot (the ankle farther from the root): straight ahead the player's own hip, bent over the sweep, fills it
  await run(() => {
    const w = /** @type {RoomWindow} */ (/** @type {unknown} */ (window))
    const avatar = w.__mannequin.play.avatar
    const root = avatar.root.position
    const feet = ['ankleL', 'ankleR'].map((id) => avatar.mannequin.nodes.get(id)?.getWorldPosition(avatar.eye()))
    const foot = feet.reduce((a, b) => (!a || (b && Math.hypot(b.x - root.x, b.z - root.z) > Math.hypot(a.x - root.x, a.z - root.z)) ? b : a), undefined)
    const eye = avatar.eye()
    if (foot) w.__testRoom.look([eye.x, eye.y, eye.z], [foot.x, foot.y, foot.z])
  })
  await tab.waitForTimeout(300)
  await shot('1a-rasteira-contato.png')
  await run(() => { const w = /** @type {RoomWindow} */ (/** @type {unknown} */ (window)); w.__mannequin.play.setKickRoll(null); w.__testRoom.resume() })

  writeFileSync(join(out, 'sheet.png'), Buffer.from(await compose(strips, false, 2400), 'base64'))
  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`pe-apoio: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  console.log(`pe-apoio: ${strips.length} prints and sheet.png in ${out}`)
} finally {
  await opened.browser.close()
}
