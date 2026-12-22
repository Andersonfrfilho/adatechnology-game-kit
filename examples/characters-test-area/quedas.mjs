// The falls and the rises of the player's body in the play mode of the mannequin area (owner, 2026-12-20: "a queda está muito robotizada e ao levantar também"; "levantar com apoio de
// braço"; "no nocaute as mãos ficam levantadas"), recorded in the browser in sequence, third person close from the side (about 3 m) and first person (CLAUDE.md §5): one fall per cause
// (a sweep, a knockout from the guard to the back and to a side, a shove back, a shove to a side, a bump) and the rise after each (from the face, the back, a side, the seat, the hip).
// Every print lists what was read at it: the seconds since the fall, the phase, the heights of the head, the pelvis, the wrists and the shoulders over the floor.
// Prints go to examples/characters-test-area/shots/quedas/ (or QUEDAS_OUT), with index.json listing each print and the numbers read at it.
// Run: node build.mjs && node quedas.mjs. Software GL, file:// with the network blocked.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.QUEDAS_OUT ?? join(here, 'shots/quedas')
if (!existsSync(page)) {
  console.log('quedas: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('quedas: playwright not found: skipped')
  process.exit(0)
}

/**
 * The scenes: a fall of the player's body (`fallPlayer`: the cause and the way it is thrown in its own frame, +x its left, +z its front), the seconds after it to print the fall at, and the
 * seconds of its rise to print it at (0.6 s past the clip's keys: the room starts the rise that much after it reads the phase; the rise of a shove from behind is the player's own, on C, from lying face down; owner, 2026-12-21: "subir um depois o outro"): on the hands and
 * knees, on both knees, the half kneel with the hand on the thigh, the back foot off the floor, the hand still pushing with that foot in the air, the full squat on both flat feet, standing.
 * A scene with `only` plays when QUEDAS_ONLY names it (a dense sheet of one stretch).
 * `hand` the player's handedness for the scene (right when left out); `request.tiredness` how tired it rises (one leg after the other when tired), `request.wobble` the knee giving on the way, `request.rise` the form forced (left out, the seed draws it: one leg after the other about 4 in 5).
 * @type {{ tag: string, note: string, request: { cause: string, direction: [number, number], energy?: number, outcome?: 'partial' | 'complete', tiredness?: number, wobble?: boolean, rise?: 'firm' | 'one-leg' }, guard?: boolean, street?: number, fall: number[], rise: number[], onC?: boolean, only?: boolean, hand?: 'right' | 'left' }[]}
 */
const SCENES = [
  { tag: 'rasteira', note: 'sweep from behind: the feet go out, down on the left side, the arm takes it; rise from the side', request: { cause: 'sweep', direction: [0, 1], outcome: 'complete' }, fall: [0.1, 0.25, 0.35, 0.45, 0.55, 0.7, 1.0], rise: [2.3, 2.74, 3.45, 3.86, 4.06, 4.47, 7.15] },
  // the sweep's fall every 0.05 s, to print in profile (QUEDAS_VIEW=left): the support knee gives before the body goes down (review, 2026-12-21)
  { tag: 'rasteira-perfil', note: 'sweep from behind, every 0.05 s: the support knee bends as the feet go out', request: { cause: 'sweep', direction: [0, 1], outcome: 'complete' }, fall: Array.from({ length: 12 }, (_, i) => +(0.05 + i * 0.05).toFixed(2)), rise: [], only: true },
  { tag: 'rasteira-frente', note: 'sweep from in front: the feet go out ahead, down on the back, the arms slap the floor; rise from the back', request: { cause: 'sweep', direction: [0, -1], outcome: 'complete' }, fall: [0.1, 0.25, 0.35, 0.45, 0.55, 0.7, 1.0], rise: [2.55, 2.99, 3.7, 4.11, 4.31, 4.72, 7.4] },
  { tag: 'nocaute-costas', note: 'knockout from the guard onto the back; rise from the back', request: { cause: 'knockout', direction: [0, -1] }, guard: true, fall: [0.06, 0.18, 0.3, 0.42, 0.55, 0.7, 1.0], rise: [2.55, 2.99, 3.7, 4.11, 4.31, 4.72, 7.4] },
  { tag: 'nocaute-lado', note: 'knockout from the guard onto the left side; rise from the side', request: { cause: 'knockout', direction: [1, -0.2] }, guard: true, fall: [0.06, 0.18, 0.3, 0.42, 0.55, 0.7, 1.0], rise: [2.3, 2.74, 3.45, 3.86, 4.06, 4.47, 7.15] },
  { tag: 'empurrao-tras', note: 'shove back: seated on the hands; rise from the seat', request: { cause: 'shove', direction: [0, -1], energy: 0.7 }, fall: [0.08, 0.2, 0.32, 0.44, 0.56, 0.75, 1.1], rise: [0.6, 1.0, 1.5, 2.3, 3.05, 4.3] },
  // the rise from the seat (owner, 2026-12-21: "dobrar a perna direita mantendo a esquerda reta e apoiar a mão esquerda, daí dobrar a esquerda e apoiar a outra mão e então ir levantando"; no turn onto
  // a side): the strong knee up and the other hand down, both knees up and both hands down, the weight over the feet, then the full squat and up (firm) or the strong foot ahead and up over it (tired)
  { tag: 'empurrao-tras-denso', note: 'shove back: from the seat up (the strong knee first, no turn onto a side), every 0.1 s', request: { cause: 'shove', direction: [0, -1], energy: 0.7 }, fall: [], rise: Array.from({ length: 32 }, (_, i) => +(0.1 + i * 0.1).toFixed(1)), only: true },
  { tag: 'cansado-destro', note: 'shove back, tired, right-handed: right knee up and left hand down, left knee up and right hand down, over the feet, the right foot ahead, up over it', request: { cause: 'shove', direction: [0, -1], energy: 0.5, tiredness: 0.5, rise: 'one-leg' }, fall: [1.1], rise: [0.05, 0.6, 1.0, 1.5, 1.85, 2.3, 2.5, 3.05, 3.45, 4.3], only: true },
  { tag: 'cansado-canhoto', note: 'shove back, tired, left-handed: the mirror, the left knee up first and the right hand down, the left foot ahead', request: { cause: 'shove', direction: [0, -1], energy: 0.5, tiredness: 0.5, rise: 'one-leg' }, hand: 'left', fall: [1.1], rise: [0.05, 0.6, 1.0, 1.5, 1.85, 2.3, 2.5, 3.05, 3.45, 4.3], only: true },
  { tag: 'descansado-destro', note: 'shove back, rested, right-handed: the firm rise, right knee first, through the full squat (forced)', request: { cause: 'shove', direction: [0, -1], energy: 0.7, tiredness: 0, rise: 'firm' }, fall: [1.1], rise: [0.05, 0.6, 1.0, 1.5, 1.95, 2.3, 3.2], only: true },
  { tag: 'descansado-canhoto', note: 'shove back, rested, left-handed: the firm rise, left knee first (forced)', request: { cause: 'shove', direction: [0, -1], energy: 0.7, tiredness: 0, rise: 'firm' }, hand: 'left', fall: [1.1], rise: [0.05, 0.6, 1.0, 1.5, 1.95, 2.3, 3.2], only: true },
  { tag: 'bambeada-destro', note: 'shove back, tired, right-handed, the front knee gives for a moment on the way up', request: { cause: 'shove', direction: [0, -1], energy: 0.5, tiredness: 0.5, rise: 'one-leg', wobble: true }, fall: [1.1], rise: [2.5, 3.05, 3.3, 3.6, 4.0, 4.9], only: true },
  // the turn over on the floor alone, every 0.12 s: it rolls with the head where it points (owner, 2026-12-22: "a forma que ele gira no chão, deslizando")
  { tag: 'giro-costas', note: 'knockout onto the back: the turn over onto the belly, every 0.12 s', request: { cause: 'knockout', direction: [0, -1] }, guard: true, fall: [], rise: Array.from({ length: 12 }, (_, i) => +(0.15 + i * 0.12).toFixed(2)), only: true },
  { tag: 'giro-lado', note: 'knockout onto the left side: the turn over onto the belly, every 0.08 s', request: { cause: 'knockout', direction: [1, -0.2] }, guard: true, fall: [], rise: Array.from({ length: 12 }, (_, i) => +(0.15 + i * 0.08).toFixed(2)), only: true },
  // the whole rise every 0.3 s (owner, 2026-12-22: "a subida da queda está muito robotizada", "a forma que ele gira no chão, deslizando"): turning over on the floor and up, the hip first, the head last
  { tag: 'levantar-costas', note: 'knockout onto the back: the whole rise, every 0.3 s', request: { cause: 'knockout', direction: [0, -1] }, guard: true, fall: [], rise: Array.from({ length: 18 }, (_, i) => +(0.3 + i * 0.3).toFixed(1)), only: true },
  { tag: 'levantar-empurrao', note: 'shove back, rested: the whole rise, every 0.3 s', request: { cause: 'shove', direction: [0, -1], energy: 0.7, tiredness: 0, rise: 'firm' }, fall: [], rise: Array.from({ length: 18 }, (_, i) => +(0.3 + i * 0.3).toFixed(1)), only: true },
  { tag: 'empurrao-lado', note: 'shove to the right: on the hip, the hand props it; rise from the hip', request: { cause: 'shove', direction: [-1, 0], energy: 0.9 }, fall: [0.08, 0.2, 0.32, 0.44, 0.56, 0.75, 1.1], rise: [2.4, 2.84, 3.55, 3.96, 4.16, 4.57, 7.25] },
  { tag: 'empurrao-frente', note: 'a hard shove from behind all the way down: the hands take it, on the face; rise from the face (C)', request: { cause: 'shove', direction: [0, 1], energy: 0.9, outcome: 'complete' }, fall: [0.08, 0.2, 0.32, 0.44, 0.56, 0.75, 1.1], rise: [1.56, 2.01, 2.7, 3.14, 3.34, 3.75, 6.4], onC: true },
  // up off the belly one knee first (owner, 2026-12-22: "não com uma perna dobrando primeiro que a outra — as duas juntas"): the hands push the chest up, the strong side's knee under its hip, then the other
  { tag: 'brucos-destro', note: 'a hard shove from behind, face down, right-handed: the right knee comes under first, then the left (C)', request: { cause: 'shove', direction: [0, 1], energy: 0.9, outcome: 'complete' }, fall: [1.1], rise: [0.2, 0.45, 0.7, 0.95, 1.3, 2.0, 2.8, 4.2], onC: true, only: true },
  { tag: 'brucos-canhoto', note: 'a hard shove from behind, face down, left-handed: the left knee first (C)', request: { cause: 'shove', direction: [0, 1], energy: 0.9, outcome: 'complete' }, hand: 'left', fall: [1.1], rise: [0.2, 0.45, 0.7, 0.95, 1.3, 2.0, 2.8, 4.2], onC: true, only: true },
  // firm off a hip, the strong knee first whatever side it fell on (review, 2026-12-22): right-handed down on the left hip, left-handed down on the right one
  { tag: 'lado-firme-destro', note: 'shove from the right, down on the left hip, right-handed, firm: over onto the belly, the right knee under first', request: { cause: 'shove', direction: [1, 0], energy: 0.9, rise: 'firm' }, fall: [1.1], rise: [0.4, 0.8, 1.2, 1.4, 1.55, 1.7, 1.85, 2.3, 3.0, 4.0, 4.8], only: true },
  { tag: 'lado-firme-canhoto', note: 'shove from the left, down on the right hip, left-handed, firm: over onto the belly, the left knee under first', request: { cause: 'shove', direction: [-1, 0], energy: 0.9, rise: 'firm' }, hand: 'left', fall: [1.1], rise: [0.4, 0.8, 1.2, 1.4, 1.55, 1.7, 1.85, 2.3, 3.0, 4.0, 4.8], only: true },
  { tag: 'parcial-empurrao', note: 'a shove from behind caught on the hands and knees: up again from there', request: { cause: 'shove', direction: [0, 1], energy: 0.9, outcome: 'partial' }, fall: [0.08, 0.2, 0.32, 0.44, 0.56, 0.75, 1.0], rise: [0.9, 1.59, 2.3, 2.71, 2.91, 3.32, 6.05] },
  // the player's side falls measured over the floor, alone and in a crowd (owner, 2026-12-21: "na sala eu caí de lado e parece que fiquei flutuando", with the crowd): the lowest point at rest
  { tag: 'flutua-empurrao-lado', note: 'shove to the right, lying on the hip: the lowest point on the floor', request: { cause: 'shove', direction: [-1, 0], energy: 0.9 }, fall: [0.6, 0.8, 1.0, 1.6], rise: [], only: true },
  { tag: 'flutua-esbarrao', note: 'a hard bump from the right, down on the left hip: the lowest point on the floor', request: { cause: 'bump', direction: [1, 0.2], energy: 1 }, fall: [0.6, 0.8, 1.0, 1.6], rise: [], only: true },
  { tag: 'flutua-rasteira', note: 'sweep, down on the left side: the lowest point on the floor', request: { cause: 'sweep', direction: [0, 1], outcome: 'complete' }, fall: [0.6, 0.8, 1.0, 1.6], rise: [], only: true },
  { tag: 'flutua-multidao', note: 'in a street of 12 walkers, a hard bump from the right, down on the left hip: the lowest point on the floor', request: { cause: 'bump', direction: [1, 0.2], energy: 1 }, street: 12, fall: [0.6, 0.8, 1.0, 1.6], rise: [], only: true },
  { tag: 'esbarrao', note: 'a hard bump from the right: down on the left hip; rise from the hip', request: { cause: 'bump', direction: [1, 0.2], energy: 1 }, fall: [0.08, 0.2, 0.32, 0.44, 0.56, 0.75, 1.1], rise: [2.4, 2.84, 3.55, 3.96, 4.16, 4.57, 7.25] },
]

const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area' })
const { page: tab } = opened
/** @type {{ file: string, note: string, numbers?: unknown }[]} */
const prints = []
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)
const wait = (/** @type {number} */ ms) => tab.waitForTimeout(ms)
const pause = () => run(() => /** @type {any} */ (window).__testRoom.pause())
const resume = () => run(() => /** @type {any} */ (window).__testRoom.resume())
const clearDebug = () => run(() => /** @type {any} */ (window).__testRoom.setDebugCamera(null))
/** @param {'first' | 'third'} mode */
const camera = (mode) => run((m) => /** @type {any} */ (window).__testRoom.setCameraMode(m), mode)
/** What is read now: the phase, the heights over the floor (m) of the head, the pelvis, the wrists and the shoulders. */
const numbersNow = () =>
  run(() => {
    const w = /** @type {any} */ (window)
    const play = w.__mannequin.play
    const avatar = play.avatar
    const vector = new (avatar.root.position.constructor)()
    avatar.root.updateMatrixWorld(true)
    /** @param {string} id */
    const heightOf = (id) => {
      const node = avatar.mannequin.nodes.get(id)
      return node ? +node.getWorldPosition(vector).y.toFixed(3) : null
    }
    // the lowest drawn point of the body over the floor (y 0): lying, more than 2 cm is a body floating (owner, 2026-12-21: "caí de lado e parece que fiquei flutuando")
    /** @type {{ name: string, y: number }[]} */
    const meshes = []
    avatar.mannequin.root.traverse((/** @type {any} */ o) => {
      const position = o.isMesh && o.visible ? o.geometry.attributes.position : null
      if (!position) return
      o.updateWorldMatrix(true, false)
      let y = Infinity
      for (let i = 0; i < position.count; i++) y = Math.min(y, vector.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld).y)
      meshes.push({ name: `${o.parent?.name ?? ''}/${o.name}`, y: +y.toFixed(3) })
    })
    meshes.sort((a, b) => a.y - b.y)
    const lowest = meshes[0]?.y ?? Infinity
    w.__lowestMeshes = meshes.filter((m) => !m.name.match(/(DIP|PIP|MCP|CMC|IP)[LR]?$|^\/$|^\/\w*$/)).slice(0, 14)
    return { down: play.playerDown, prone: play.prone?.state ?? null, lowest, lows: w.__lowestMeshes.map((/** @type {{ name: string, y: number }} */ m) => `${m.name}:${m.y}`).join(' '), rootY: +avatar.root.position.y.toFixed(3), head: heightOf('head'), pelvis: heightOf('pelvis'), wristL: heightOf('wristL'), wristR: heightOf('wristR'), shoulderL: heightOf('shoulderL'), shoulderR: heightOf('shoulderR') }
  })
/** The point the side camera looks at and the side it stands on, fixed at the start of a scene (the body falls about it). */
/** @type {{ x: number, z: number, yaw: number }} */
let anchor = { x: 0, z: 0, yaw: 0 }
const fixAnchor = async () => {
  anchor = await run(() => {
    const root = /** @type {any} */ (window).__mannequin.play.avatar.root
    return { x: root.position.x, z: root.position.z, yaw: root.rotation.y }
  })
}
/** A debug camera 3 m off the body's right side (QUEDAS_VIEW=front: 3 m in front of it; QUEDAS_VIEW=left: off its left side, the profile of a fall to the left), at the height of a standing chest, looking at the place it fell. */
const viewFrom = process.env.QUEDAS_VIEW ?? 'right'
const sideView = () =>
  run(
    ([a, from]) => {
      const w = /** @type {any} */ (window)
      const side = from === 'left' ? -1 : 1
      const position = from === 'front' ? [a.x + Math.sin(a.yaw) * 3, 1.0, a.z + Math.cos(a.yaw) * 3] : [a.x - side * Math.cos(a.yaw) * 3, 1.0, a.z + side * Math.sin(a.yaw) * 3]
      w.__testRoom.setDebugCamera({ position, target: [a.x, 0.55, a.z], fov: 50 })
    },
    [anchor, viewFrom],
  )
/** Prints of this moment, the room held: the side view close, then the first person. @param {string} tag @param {string} note */
const moment = async (tag, note) => {
  await pause()
  const numbers = await numbersNow()
  for (const view of /** @type {const} */ (['third', 'first'])) {
    if (view === 'third') {
      await camera('third')
      await sideView()
    } else {
      await clearDebug()
      await camera('first')
    }
    // three frames drawn with this camera (a loaded machine draws slower than any fixed wait: the print showed the frame before, in the room's own camera)
    await run(() => void (/** @type {any} */ (window).__framesAt = /** @type {any} */ (window).__roomClock.frames + 3))
    await until((w) => w.__roomClock.frames >= w.__framesAt, 30000)
    await wait(100)
    const file = `${view === 'third' ? '3a' : '1a'}-${tag}.png`
    await tab.screenshot({ path: join(out, file) })
    prints.push({ file, note: `${view}: ${note}`, numbers })
  }
  console.log(`quedas: ${tag} — ${note} ${JSON.stringify(numbers)}`)
  await clearDebug()
  await camera('third')
  await resume()
}
/** Waits for `test` (run in the page, `w` its window) up to `timeout` ms of the room running. @param {(w: any) => any} test @param {number} [timeout] */
const until = (test, timeout = 60000) =>
  tab.waitForFunction(
    (/** @type {string} */ source) => {
      const w = /** @type {any} */ (window)
      // eslint-disable-next-line no-new-func
      return new Function('w', `return (${source})(w)`)(w)
    },
    test.toString(),
    { timeout, polling: 'raf' },
  )
/** The room's own clock (seconds): the frames' time while it runs (each frame's at most 0.1 s, `ROOM_SCALE` of it), held while it is paused (counted in the page, frame by frame, with the frames drawn). */
const now = () => run(() => /** @type {any} */ (window).__roomClock.t)
/** The room's clock runs at the frames' time (the play mode's bodies do not follow the room's slow motion). */
const ROOM_SCALE = 1
/** Waits until `seconds` of the room after `start` and prints the moment. @param {number} start @param {number} seconds @param {string} tag @param {string} note */
const at = async (start, seconds, tag, note) => {
  await run(([s, sec]) => void (/** @type {any} */ (window).__target = s + sec), [start, seconds])
  // the room is held in the frame the time is reached (the page pauses it there, not a round trip later)
  await until((w) => {
    if (w.__roomClock.t < w.__target) return false
    w.__testRoom.pause()
    return true
  }, 60000)
  const late = (await now()) - start
  await moment(tag, `${note} (${late.toFixed(2)} s)`)
  return late
}

try {
  await run(() => {
    const w = /** @type {any} */ (window)
    const canvas = document.querySelector('canvas')
    const app = document.getElementById('app')
    if (app) for (const element of app.querySelectorAll('*')) if (element !== canvas && !element.contains(canvas)) /** @type {HTMLElement} */ (element).style.visibility = 'hidden'
    if (w.__testRoom.paused) w.__testRoom.resume()
    w.__testRoom.environment.set({ nightFactor: 0, rain: 0, windX: 0, windZ: 0, windSpeed: 0, gust: 0, wetness: 0 })
  })
  await run((scale) => {
    const w = /** @type {any} */ (window)
    const clock = { t: 0, last: performance.now(), frames: 0 }
    w.__roomClock = clock
    const tick = () => {
      const at = performance.now()
      if (!w.__testRoom.paused) clock.t += Math.min(0.1, (at - clock.last) / 1000) * scale
      clock.last = at
      clock.frames++
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }, ROOM_SCALE)
  await wait(1500)
  await run(() => /** @type {any} */ (window).__testRoom.bench('mannequin_area').act('play'))
  await run(async () => {
    const play = /** @type {any} */ (window).__mannequin.play
    for (let i = 0; i < 600 && play.status.includes('montando'); i++) await new Promise((resolve) => setTimeout(resolve, 50))
    await play.ready()
  })
  await tab.keyboard.down('KeyW')
  await wait(250)
  await tab.keyboard.up('KeyW')
  await until((w) => w.__mannequin.play.prone?.ready === true, 240000)

  // QUEDAS_ONLY=<tag>,<tag> plays those scenes alone
  for (const scene of SCENES.filter((s) => (process.env.QUEDAS_ONLY ? process.env.QUEDAS_ONLY.split(',').includes(s.tag) : !s.only))) {
    // the clips of the fall: asked by the first call, the fall goes once they are there
    await run(() => /** @type {any} */ (window).__mannequin.play.avatar.fight.guard(false))
    await wait(800)
    if (scene.guard) {
      await run(() => /** @type {any} */ (window).__mannequin.play.avatar.fight.guard(true))
      await wait(900)
    }
    await run((h) => /** @type {any} */ (window).__mannequin.play.setHandedness(h), scene.hand ?? 'right')
    // a step before each scene: the room's controller lays the first-person view by the body only once it has taken input (the one step at the start came before the clips were ready, and the
    // first-person prints stayed where the room opened, at a standing eye height, as in `jogador-cai.mjs`)
    await tab.keyboard.down('KeyW')
    await wait(250)
    await tab.keyboard.up('KeyW')
    await wait(800)
    // a crowd around the player: a street of `street` walkers laid about it
    if (scene.street) {
      await run((n) => {
        const w = /** @type {any} */ (window)
        const root = w.__mannequin.play.avatar.root
        w.__testRoom.bench('mannequin_area').set('street', String(n))
        w.__mannequin.street.start(n, { seed: 1, centre: [root.position.x, root.position.z] })
      }, scene.street)
      await run(() => /** @type {any} */ (window).__mannequin.street.ready())
      await wait(1500)
    }
    await fixAnchor()
    await run((r) => void (/** @type {any} */ (window).__request = r), scene.request)
    await until((w) => w.__mannequin.play.fallPlayer(w.__request) === true, 240000).catch(() => console.log(`quedas: ${scene.tag}: the fall did not go`))
    // the pelvis frame by frame from the fall to lying under the keys: the hand-off from the fall to the prone stance must not jump (the largest step between two drawn frames)
    if (scene.onC) await run(() => {
      const w = /** @type {any} */ (window)
      const play = w.__mannequin.play
      const node = play.avatar.mannequin.nodes.get('pelvis')
      const vector = new (play.avatar.root.position.constructor)()
      /** @type {{ steps: { phase: string, step: number, root: number, dt: number }[], last: number[] | null, root: number[] | null, skip: number, at: number, on: boolean }} */
      const track = { steps: [], last: null, root: null, skip: 0, at: performance.now(), on: true }
      w.__pelvisTrack = track
      const step = () => {
        if (!track.on) return
        const time = performance.now()
        if (!w.__testRoom.paused) {
          play.avatar.root.updateMatrixWorld(true)
          const p = node.getWorldPosition(vector).toArray()
          const phase = `${play.playerDown ?? '-'}/${play.prone?.state ?? '-'}`
          const r = play.avatar.root.position
          if (track.skip > 0) track.skip--
          else if (track.last && track.root) track.steps.push({ phase, step: Math.hypot(p[0] - track.last[0], p[1] - track.last[1], p[2] - track.last[2]), root: Math.hypot(r.x - track.root[0], r.z - track.root[1]), dt: (time - track.at) / 1000 })
          track.last = p
          track.root = [r.x, r.z]
        } else {
          // the room's first frames after a print carry the time it was held (up to 0.1 s a frame): not a step of the body's own
          track.last = null
          track.root = null
          track.skip = 2
        }
        track.at = time
        requestAnimationFrame(step)
      }
      requestAnimationFrame(step)
    })
    const start = await now()
    for (const [i, seconds] of scene.fall.entries()) await at(start, seconds, `${scene.tag}-queda-${i + 1}`, `${scene.note}: fall`)
    if (scene.onC) {
      await until((w) => w.__mannequin.play.prone?.state === 'prone', 30000).catch(() => console.log(`quedas: ${scene.tag}: did not end lying under the keys`))
      await wait(600)
      // the speed of the pelvis (m/s) frame by frame: at the hand-off (the phase changes) it must not stand out of the frames around it
      /** @type {{ phase: string, step: number, root: number, dt: number, speed: number, change: boolean }[]} */
      const track = await run(() => {
        const t = /** @type {any} */ (window).__pelvisTrack
        t.on = false
        return /** @type {{ phase: string, step: number, root: number, dt: number }[]} */ (t.steps).map((s, /** @type {number} */ i, /** @type {{ phase: string }[]} */ all) => ({ ...s, speed: s.step / Math.max(s.dt, 1e-3), change: i > 0 && all[i - 1].phase !== s.phase }))
      })
      const handoffs = track.flatMap((s, i) => (s.change ? [track.slice(Math.max(0, i - 2), i + 3).map((x) => `${x.phase} ${x.speed.toFixed(2)} m/s (${(x.step * 100).toFixed(1)} cm, root ${(x.root * 100).toFixed(1)} cm)`).join(' | ')] : []))
      console.log(`quedas: ${scene.tag}: the pelvis around each hand-off (${track.length} frames): ${handoffs.join(' || ') || 'no hand-off seen'}`)
      await run(() => /** @type {any} */ (window).__mannequin.play.pressC(performance.now() / 1000))
    } else await until((w) => w.__mannequin.play.playerDown === 'rise', 30000).catch(() => console.log(`quedas: ${scene.tag}: no rise`))
    const riseStart = await now()
    for (const [i, seconds] of scene.rise.entries()) await at(riseStart, seconds, `${scene.tag}-levanta-${i + 1}`, `${scene.note}: rise`)
    await until((w) => w.__mannequin.play.playerDown === null && (w.__mannequin.play.prone?.state ?? 'up') === 'up', 30000).catch(() => console.log(`quedas: ${scene.tag}: not up again`))
    await wait(1200)
  }

  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`quedas: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, 'index.json'), `${JSON.stringify({ prints }, null, 2)}\n`)
  console.log(`quedas: ${prints.length} prints in ${out}`)
} finally {
  await opened.browser.close()
}
