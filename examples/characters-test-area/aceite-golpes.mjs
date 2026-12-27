// The acceptance of the blows (owner, 2026-12-22), played on the real page with the keyboard and the mouse: each case aims at a region with the mouse, presses the key (or the button) of the blow and
// reads what is drawn (`aceite-medidas.mjs`): the body and the region hit, how far the fist is from the skin at the contact, how deep the player's hand, forearm, elbow and shoulder go into the other body
// and into its own, how the other body answers and from which frame, the sounds asked for, how much the body goes down. Only the placing is scripted (where the player stands, the other's temperament).
// Nothing here says "passed" for what is not wired yet (`ligado: false`): those are played and measured, and counted apart.
//   node build.mjs && node aceite-golpes.mjs              the short round: the cases that decide
//   ACEITE=completa node aceite-golpes.mjs                every blow x region x distance x camera x body
//   ACEITE_LOTE=2/6 ...                                   one of six independent parts (files with the part in the name)
//   ACEITE_GPU=1 ...                                      on the machine's own GPU (the browser's arguments of tools/gpu/perf-gate.mjs) instead of the software GL
//   ACEITE_CASO=jab ...                                   the cases whose name has the text, or one of several with commas between
// Writes aceite<part>.json, aceite<part>.md and folha<part>.png to shots/aceite-golpes/ (or ACEITE_OUT). ACEITE_CHECK=1 fails the run when a wired case fails past the known debt
// (`aceite-divida.json`, which only goes down: `aceite-divida.mjs`), when a case was not played as it says (NAO VALE), and when there is no page or no browser to play it on.
//   ACEITE_DIVIDA=descer ...                              writes the debts measured lower, and takes out the ones paid
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'
import { conferir, descer } from './aceite-divida.mjs'
import { installMeasures } from './aceite-medidas.mjs'

/**
 * @typedef {'cabeca' | 'peito' | 'barriga' | 'quadril' | 'coxa' | 'canela'} Regiao
 * @typedef {'soco1' | 'soco2' | 'soco3' | 'soco4' | 'clique' | 'sequencia' | 'seis' | 'K' | 'KK' | 'ShiftK' | 'AltK' | 'J' | 'empurrao'} Golpe
 * @typedef {{ golpe: Golpe, regiao: Regiao, distancia: number, camera: '1a' | '3a', alvo: 'elder_m' | 'average_f', situacao?: 'guarda' | 'vazio' | 'chao', desvio?: number, ligado: boolean }} Caso
 */

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.ACEITE_OUT ?? join(here, 'shots/aceite-golpes')
/** Checked, a round that plays nothing is no pass. */
const CONFERE = process.env.ACEITE_CHECK === '1'
if (!existsSync(page)) {
  console.log('aceite-golpes: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(CONFERE ? 1 : 0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('aceite-golpes: playwright not found: skipped')
  process.exit(CONFERE ? 1 : 0)
}

// ---- the limits: what "goes through", "answers" and "lands" mean, in numbers ---------------------------------------------------------------------------------------------------------------------------
/** A skin is let into another this much (mm): a pressed fist, not a hand inside a face. */
const FUNDO_MAX = 10
/** The knuckles are on the skin at the contact within this (mm). */
const PELE_MAX = 30
/** What anybody sees: the head turned, the trunk turned or moved, the forearm of a guard pushed. */
const VISIVEL = { cabecaGraus: 8, troncoGraus: 6, troncoCm: 3, bracoCm: 3 }
/** How much of the first-person picture the player's own trunk may take, standing (%). */
const TRONCO_MAX = 10
/** In the first person, the crosshair that passes farther than this from the region (metres) aimed at nothing: the case says nothing of the blow. In both cameras the mark has to show the region of the case. */
const MIRA_MAX = 0.05
/** The answer begins with the contact: at most this many frames (60 a second) after it. */
const COMECA_MAX = 3
/** The punches in a row of the case `seis`. */
const SEIS = 6

/** @param {Golpe} golpe @param {Regiao} regiao @param {number} distancia @param {'1a' | '3a'} camera @param {'elder_m' | 'average_f'} alvo @param {Partial<Caso>} [more] @returns {Caso} */
const caso = (golpe, regiao, distancia, camera, alvo, more = {}) => ({ golpe, regiao, distancia, camera, alvo, ...more, ligado: more.ligado ?? true })
/** @type {Caso[]} */
const CURTA = [
  caso('soco1', 'cabeca', 0.5, '1a', 'elder_m'),
  caso('soco1', 'peito', 0.5, '3a', 'elder_m'),
  caso('soco2', 'cabeca', 0.5, '3a', 'average_f'),
  caso('soco2', 'barriga', 0.7, '1a', 'elder_m'),
  caso('soco3', 'cabeca', 0.7, '1a', 'elder_m'),
  caso('soco3', 'barriga', 0.5, '3a', 'average_f'),
  caso('soco4', 'barriga', 0.5, '1a', 'elder_m'),
  caso('soco4', 'cabeca', 0.7, '3a', 'average_f'),
  caso('soco2', 'barriga', 0.7, '1a', 'average_f'),
  caso('soco4', 'barriga', 0.5, '1a', 'average_f'),
  caso('soco4', 'barriga', 0.7, '1a', 'elder_m'),
  caso('clique', 'barriga', 0.7, '1a', 'average_f'),
  caso('sequencia', 'cabeca', 0.5, '1a', 'elder_m'),
  caso('soco1', 'cabeca', 0.7, '3a', 'elder_m', { situacao: 'guarda' }),
  caso('soco1', 'cabeca', 0.7, '1a', 'elder_m', { situacao: 'vazio' }),
  // somebody in reach is always hit, the view turned away from them too (degrees to the side)
  caso('soco1', 'cabeca', 0.7, '3a', 'elder_m', { desvio: 30 }),
  caso('soco2', 'cabeca', 0.5, '3a', 'elder_m', { desvio: 45 }),
  // the kicks, the sweep and the shove go to the region too
  caso('K', 'coxa', 0.7, '3a', 'average_f'),
  caso('K', 'barriga', 0.8, '1a', 'elder_m'),
  caso('KK', 'peito', 0.8, '3a', 'elder_m'),
  caso('ShiftK', 'barriga', 0.8, '3a', 'average_f'),
  caso('AltK', 'coxa', 0.7, '1a', 'elder_m'),
  caso('J', 'canela', 0.7, '3a', 'elder_m'),
  caso('empurrao', 'peito', 0.7, '1a', 'elder_m'),
  caso('empurrao', 'barriga', 0.7, '3a', 'average_f'),
  // a hook across the chest: the body on the side the fist does not come from
  caso('soco3', 'cabeca', 0.7, '3a', 'average_f', { desvio: 30 }),
  caso('soco3', 'cabeca', 0.5, '1a', 'elder_m', { desvio: 30 }),
  caso('soco1', 'quadril', 0.7, '3a', 'elder_m'),
  caso('soco2', 'quadril', 0.5, '1a', 'average_f'),
  caso('soco2', 'coxa', 0.5, '3a', 'average_f'),
  // past the arm: the body steps in with the blow
  caso('clique', 'barriga', 1, '1a', 'average_f'),
  caso('soco1', 'cabeca', 1, '3a', 'elder_m'),
  caso('soco1', 'peito', 0.7, '3a', 'elder_m', { situacao: 'chao' }),
  // six punches without walking, on a body that gives ground; and the farthest step
  caso('seis', 'cabeca', 0.7, '3a', 'elder_m'),
  caso('seis', 'cabeca', 0.7, '1a', 'elder_m'),
  caso('soco2', 'cabeca', 1.3, '3a', 'average_f'),
]
/** @returns {Caso[]} */
const completa = () => {
  /** @type {Caso[]} */
  const all = []
  const alvos = /** @type {const} */ (['elder_m', 'average_f'])
  const cameras = /** @type {const} */ (['1a', '3a'])
  for (const alvo of alvos)
    for (const camera of cameras) {
      for (const distancia of [0.5, 0.7, 1]) {
        for (const golpe of /** @type {const} */ (['soco1', 'soco2', 'soco3', 'soco4']))
          for (const regiao of /** @type {const} */ (['cabeca', 'peito', 'barriga', 'quadril', 'coxa', 'canela'])) all.push(caso(golpe, regiao, distancia, camera, alvo, { ligado: regiao !== 'canela' }))
        for (const regiao of /** @type {const} */ (['cabeca', 'peito', 'barriga'])) all.push(caso('clique', regiao, distancia, camera, alvo), caso('sequencia', regiao, distancia, camera, alvo))
        for (const golpe of /** @type {const} */ (['K', 'KK', 'ShiftK', 'AltK', 'J'])) for (const regiao of /** @type {const} */ (['cabeca', 'barriga', 'coxa', 'canela'])) all.push(caso(golpe, regiao, distancia, camera, alvo))
        for (const desvio of [30, 45]) all.push(caso('soco1', 'cabeca', distancia, camera, alvo, { desvio }))
        for (const regiao of /** @type {const} */ (['peito', 'barriga'])) all.push(caso('empurrao', regiao, distancia, camera, alvo))
        all.push(caso('soco1', 'cabeca', distancia, camera, alvo, { situacao: 'guarda' }), caso('soco2', 'barriga', distancia, camera, alvo, { situacao: 'guarda' }))
      }
      for (const golpe of /** @type {const} */ (['soco1', 'soco2', 'soco4', 'clique', 'K', 'empurrao'])) {
        all.push(caso(golpe, 'cabeca', 0.7, camera, alvo, { situacao: 'vazio' }))
        for (const regiao of /** @type {const} */ (['cabeca', 'peito', 'barriga'])) all.push(caso(golpe, regiao, 0.7, camera, alvo, { situacao: 'chao' }))
      }
    }
  return all
}
/** @param {Caso} c */
const nomeDe = (c) => [c.golpe, c.regiao, `${Math.round(c.distancia * 100)}cm`, c.camera, c.alvo === 'elder_m' ? 'idoso' : 'adulto', c.situacao, c.desvio && `virado${c.desvio}`].filter(Boolean).join('-')

const [lote, lotes] = (process.env.ACEITE_LOTE ?? '1/1').split('/').map(Number)
if (!(lote >= 1 && lotes >= lote)) throw new Error(`ACEITE_LOTE=${process.env.ACEITE_LOTE}: use n/total`)
const rodada = process.env.ACEITE === 'completa' ? completa() : CURTA
const casos = rodada.filter((c) => (process.env.ACEITE_CASO ?? '').split(',').some((parte) => nomeDe(c).includes(parte))).filter((_, k) => k % lotes === lote - 1)
const sufixo = lotes > 1 ? `-${lote}de${lotes}` : ''

/** Nearer than this (metres) a foot has no room before the trunk: a kick at it lands on the hips or a leg (`kick-regions.ts`). */
const CHUTE_PERTO = 0.65
const PERNAS = ['thighL', 'thighR', 'shinL', 'shinR']
/** @type {Partial<Record<Regiao, readonly string[]>>} */
const DO_CHUTE = { cabeca: ['chest'], peito: ['chest'], barriga: ['stomach'], quadril: ['pelvis'], coxa: ['thighL', 'thighR'], canela: ['shinL', 'shinR'] }
/** @type {Partial<Record<Regiao, readonly string[]>>} */
const DO_EMPURRAO = { cabeca: ['shoulders'], peito: ['chest'], barriga: ['belly'] }
/** The regions a kick or the shove `golpe` aimed at `regiao` may land on. @param {string} golpe @param {Regiao} regiao @param {number} distancia @returns {readonly string[]} */
const aceitasDe = (golpe, regiao, distancia) => {
  if (golpe.startsWith('kick_sweep')) return ['shinL', 'shinR']
  if (golpe.startsWith('kick_')) return [...(DO_CHUTE[regiao] ?? []), ...(distancia < CHUTE_PERTO && !['coxa', 'canela'].includes(regiao) ? ['pelvis', ...PERNAS] : [])]
  return DO_EMPURRAO[regiao] ?? []
}
/** The regions the mark on the screen shows for each part aimed at. @type {Record<Regiao, readonly string[]>} */
const MARCADAS = { cabeca: ['head', 'neck'], peito: ['chest', 'ribsL', 'ribsR'], barriga: ['stomach'], quadril: ['pelvis'], coxa: ['thighL', 'thighR'], canela: ['shinL', 'shinR'] }
/** What a punch does not take (`PUNCH_PLACES` of game-characters): the only case where it goes elsewhere than the mark. @type {Record<string, readonly string[]>} */
const NAO_PEGA = { jab: [], punch_right: [], hook: ['chest', 'stomach'], uppercut: ['chest', 'neck', 'upperArmL', 'upperArmR'] }

const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area&mira=1', ...(process.env.ACEITE_GPU === '1' ? { args: ['--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu', '--no-sandbox', '--mute-audio'] } : {}) })
const { page: tab, browser, errors } = opened
// the prints' own size: a software GL draws every pixel
await tab.setViewportSize({ width: 1000, height: 750 })
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)
/** @param {number} count */
const idle = (count) => run((n) => /** @type {any} */ (window).__aceite.idle(n), count)
/** @param {number} count @param {boolean} [untilContact] @returns {Promise<boolean>} */
const step = (count, untilContact = false) => run(([n, until]) => /** @type {any} */ (window).__aceite.step(n, until), [count, untilContact])

// ---- the player's hands: the keyboard and the mouse --------------------------------------------------------------------------------------------------------------------------------------------------
const size = tab.viewportSize() ?? { width: 1600, height: 900 }
const mouse = { x: size.width / 2, y: size.height / 2 }
/** Radians a pixel of the mouse turns the view (`LOOK` of the room's player). */
const PIXEL = 0.0022
/** @param {number} dx @param {number} dy */
const moveMouse = async (dx, dy) => {
  mouse.x = Math.max(4, Math.min(size.width - 4, mouse.x + dx))
  mouse.y = Math.max(4, Math.min(size.height - 4, mouse.y + dy))
  await tab.mouse.move(mouse.x, mouse.y)
}
/** The key or the button of a blow, as the player presses it. @param {Golpe} golpe */
const bater = async (golpe) => {
  const tecla = { soco1: 'Digit1', soco2: 'Digit2', soco3: 'Digit3', soco4: 'Digit4', K: 'KeyK', J: 'KeyJ' }[/** @type {string} */ (golpe)]
  if (tecla) return tab.keyboard.press(tecla)
  if (golpe === 'clique' || golpe === 'sequencia') return tab.mouse.click(mouse.x, mouse.y)
  if (golpe === 'KK') {
    await tab.keyboard.press('KeyK')
    return tab.keyboard.press('KeyK')
  }
  const segura = golpe === 'AltK' ? 'Alt' : 'Shift'
  await tab.keyboard.down(segura)
  if (golpe === 'empurrao') await tab.mouse.click(mouse.x, mouse.y)
  else await tab.keyboard.press('KeyK')
  await tab.keyboard.up(segura)
}
/** The frame as it stands now, drawn by the room and read off its canvas in the same turn (a screenshot of a software GL page takes longer than its own limit on a busy machine). @returns {Promise<string>} */
const drawn = () => run(() => new Promise((done) => {
  const renderer = /** @type {any} */ (window).__testRoom.webgl
  const from = renderer.info.render.frame
  const poll = () => (renderer.info.render.frame >= from + 2 ? done(renderer.domElement.toDataURL('image/png').split(',')[1]) : requestAnimationFrame(poll))
  requestAnimationFrame(poll)
}))
/** @type {{ nome: string, png: string }[]} */
const prints = []
/** The frame held, from the side and by the camera of the game. @param {string} nome @param {string} quando @param {'L' | 'R'} lado the side the fist is on */
const fotografar = async (nome, quando, lado) => {
  for (const vista of ['lado', 'jogo']) {
    await run(([who, side, s]) => {
      const w = /** @type {any} */ (window)
      if (!side) return w.__testRoom.setDebugCamera(null)
      const body = w.__mannequin.play.others.find((/** @type {any} */ other) => other.id === who && !other.pair)
      const me = w.__testRoom.playerPosition
      let ax = body.x - me[0]
      let az = body.z - me[2]
      const length = Math.hypot(ax, az) || 1
      const near = Math.min(length, 1.4) / 2
      ax /= length
      az /= length
      const mx = me[0] + ax * near
      const mz = me[2] + az * near
      // the fist's side, unless somebody else stands before the camera there
      const clear = (/** @type {number} */ sign) => Math.min(...w.__mannequin.play.others.filter((/** @type {any} */ other) => other.id !== who || other.pair).map((/** @type {any} */ other) => {
        const u = Math.max(0, Math.min(1, ((other.x - mx) * -sign * az + (other.z - mz) * sign * ax) / 1.9))
        return Math.hypot(other.x - mx + sign * az * 1.9 * u, other.z - mz - sign * ax * 1.9 * u)
      }))
      if (clear(s) < 0.6 && clear(-s) > clear(s)) s = -s
      return w.__testRoom.setDebugCamera({ position: [mx - s * az * 1.9, 1.45, mz + s * ax * 1.9], target: [mx, 1.15, mz], fov: 50 })
    }, [atual, vista === 'lado', lado === 'L' ? 1 : -1])
    const png = await drawn()
    writeFileSync(join(out, `${nome}-${quando}-${vista}.png`), Buffer.from(png, 'base64'))
    prints.push({ nome: `${nome} ${quando} (${vista})`, png })
  }
  await run(() => /** @type {any} */ (window).__testRoom.setDebugCamera(null))
}

// ---- placing: the only scripted part --------------------------------------------------------------------------------------------------------------------------------------------------------------
let atual = 'elder_m'
/** The player in front of the body, `distance` metres off it, its eyes on the region. @param {number} distance @param {Regiao} regiao */
const stand = (distance, regiao) =>
  run(([who, d, region]) => {
    const w = /** @type {any} */ (window)
    const body = w.__mannequin.play.others.find((/** @type {any} */ other) => other.id === who && !other.pair)
    const at = w.__aceite.pointOf(region)
    w.__testRoom.look([body.x + Math.sin(body.yaw) * d, w.__mannequin.play.avatar.eye().y, body.z + Math.cos(body.yaw) * d], at)
  }, [atual, distance, regiao])
/** How far down and up a player looks to aim at somebody in front (radians): past it the view is not one of the game. */
const VISTA = [-1.35, 0.45]
/** A short step back and forth: the view is the body's own eyes again. */
const passo = async () => {
  for (const key of ['KeyS', 'KeyW']) {
    await tab.keyboard.down(key)
    await idle(3)
    await tab.keyboard.up(key)
    await idle(6)
  }
}
/** Turns the mouse into the angles asked (radians, to the left and up). @param {number} yaw @param {number} pitch */
const virar = (yaw, pitch) => moveMouse(-yaw / PIXEL, -pitch / PIXEL)
/** How far off the crosshair of the camera that draws the region is (metres across and up). @param {Regiao} regiao @returns {Promise<[number, number]>} */
const fora = (regiao) => run((region) => {
  const w = /** @type {any} */ (window)
  const p = w.__aceite.pointOf(region)
  const m = w.__aceite.cameraNow()
  const v = [p[0] - m[12], p[1] - m[13], p[2] - m[14]]
  return [v[0] * m[0] + v[1] * m[1] + v[2] * m[2], v[0] * m[4] + v[1] * m[5] + v[2] * m[6]]
}, regiao)
/**
 * In the third person the crosshair runs 0.9 m to the player's side (`THIRD_PERSON_DEFAULTS.side`): no turn puts it on somebody nearer than that. The player faces the body and looks up or down until the dot of
 * the aim (`?mira=1`) is at the height of the region. Answers how far over or under it the dot stays (metres). @param {Regiao} regiao
 */
const mirarDeFrente = async (regiao) => {
  await passo()
  let miss = Infinity
  for (let turn = 0; turn < 40; turn++) {
    const now = await run((region) => {
      const w = /** @type {any} */ (window)
      const p = w.__aceite.pointOf(region)
      const me = w.__testRoom.playerPosition
      const dot = w.__testRoom.scene.getObjectByName('play-aim-contact')
      const view = w.__testRoom.camera.rotation.clone().reorder('YXZ')
      const want = Math.atan2(me[0] - p[0], me[2] - p[2])
      return { yaw: Math.atan2(Math.sin(want - view.y), Math.cos(want - view.y)), pitch: view.x, up: p[1] - (dot?.visible ? dot.position.y : w.__testRoom.camera.position.y) }
    }, regiao)
    miss = Math.abs(now.up)
    if (miss < 0.01 && Math.abs(now.yaw) < 0.01) break
    const tilt = Math.max(-0.1, Math.min(0.1, now.up * 0.8))
    await virar(Math.max(-0.35, Math.min(0.35, now.yaw)), Math.max(VISTA[0] - now.pitch, Math.min(VISTA[1] - now.pitch, tilt)))
    await idle(2)
  }
  const vista = () => run(() => ({ marcada: /** @type {HTMLElement | null} */ (document.querySelector('[data-testid="mannequin-aim"]'))?.dataset.region ?? '', pitch: /** @type {any} */ (window).__testRoom.camera.rotation.clone().reorder('YXZ').x }))
  // the dot goes from the middle of one region to the next's, so it may never be at the height asked: then the view comes down from over the body and stops in the middle of what marks the region of the case
  if (miss >= 0.01 && !MARCADAS[regiao].includes((await vista()).marcada)) {
    await virar(0, -0.5 - (await vista()).pitch)
    /** @type {number[]} */
    const faixa = []
    for (let step = 0; step < 32; step++) {
      await idle(6)
      const { marcada, pitch } = await vista()
      if (MARCADAS[regiao].includes(marcada)) faixa.push(pitch)
      else if (faixa.length > 0) break
      if (pitch <= VISTA[0] + 0.05) break
      await virar(0, -0.03)
    }
    if (faixa.length > 0) await virar(0, (faixa[0] + faixa[faixa.length - 1]) / 2 - (await vista()).pitch)
    await idle(6)
  }
  return Math.round(miss * 1000) / 1000
}
/**
 * The crosshair of the camera that draws put on the region, by the mouse. The angles are worked out first (Newton: the shoulder camera goes round the player as it turns), the view is left some degrees off
 * them, a step back and forth gives the view back to the body's own eyes (a view a script placed stays where it was put and may hide the body: `eye-placement.ts`), and the mouse does the rest.
 * Answers how far the crosshair passes from the point (metres). @param {Regiao} regiao @param {'1a' | '3a'} camera
 */
const mirar = async (regiao, camera) => {
  if (camera === '3a') return mirarDeFrente(regiao)
  const slopes = await run(([region, low, high]) => {
    const w = /** @type {any} */ (window)
    const room = w.__testRoom
    const p = w.__aceite.pointOf(region)
    const eye = room.camera.position.toArray()
    /** @param {number} yaw @param {number} pitch */
    const at = (yaw, pitch) => {
      room.look(eye, [eye[0] - Math.sin(yaw) * Math.cos(pitch), eye[1] + Math.sin(pitch), eye[2] - Math.cos(yaw) * Math.cos(pitch)])
      const m = w.__aceite.cameraNow()
      const v = [p[0] - m[12], p[1] - m[13], p[2] - m[14]]
      return [v[0] * m[0] + v[1] * m[1] + v[2] * m[2], v[0] * m[4] + v[1] * m[5] + v[2] * m[6]]
    }
    const limit = (/** @type {number} */ step) => Math.max(-0.2, Math.min(0.2, step))
    let yaw = Math.atan2(eye[0] - p[0], eye[2] - p[2])
    let pitch = Math.max(low, Math.min(high, Math.atan2(p[1] - eye[1], Math.hypot(p[0] - eye[0], p[2] - eye[2]))))
    let slopes = [1, 0, 0, 1]
    for (let n = 0; n < 25; n++) {
      const off = at(yaw, pitch)
      const d = 1e-3
      const byYaw = at(yaw + d, pitch).map((value, k) => (value - off[k]) / d)
      const byPitch = at(yaw, pitch + d).map((value, k) => (value - off[k]) / d)
      slopes = [byYaw[0], byPitch[0], byYaw[1], byPitch[1]]
      const det = slopes[0] * slopes[3] - slopes[1] * slopes[2]
      if (Math.hypot(off[0], off[1]) < 1e-4 || Math.abs(det) < 1e-6) break
      yaw -= limit((off[0] * slopes[3] - off[1] * slopes[1]) / det)
      pitch = Math.max(low, Math.min(high, pitch - limit((off[1] * slopes[0] - off[0] * slopes[2]) / det)))
    }
    at(yaw + 0.08, Math.min(high, pitch + 0.05))
    return slopes
  }, [regiao, ...VISTA])
  await passo()
  let miss = Infinity
  const det = slopes[0] * slopes[3] - slopes[1] * slopes[2]
  for (let turn = 0; turn < 40; turn++) {
    const [across, up] = await fora(regiao)
    miss = Math.hypot(across, up)
    if (miss < 0.008) break
    const limit = (/** @type {number} */ step) => Math.max(-0.1, Math.min(0.1, step))
    const down = await run(() => /** @type {any} */ (window).__testRoom.camera.rotation.clone().reorder('YXZ').x)
    const pitch = Math.max(VISTA[0] - down, Math.min(VISTA[1] - down, -limit((up * slopes[0] - across * slopes[2]) / det)))
    await virar(-limit((across * slopes[3] - up * slopes[1]) / det), pitch)
    await idle(1)
  }
  return Math.round(miss * 1000) / 1000
}
/**
 * The same at a body on the floor, in both views, quick (it lies there `FALL_LIE` = 1.2 s): the player faces the region and looks down until the line the punch reads (`aimLookOf`: in the first person the look;
 * in the third, from the eye to where the crosshair comes down, brought to the player's front) passes through it. Answers how far from the region it passes (metres).
 * @param {Regiao} regiao @param {'1a' | '3a'} camera
 */
const mirarNoChao = async (regiao, camera) => {
  await passo()
  let miss = Infinity
  for (let turn = 0; turn < 12; turn++) {
    const now = await run(([region, third]) => {
      const w = /** @type {any} */ (window)
      const p = w.__aceite.pointOf(region)
      const eye = w.__testRoom.camera.position.toArray()
      const view = w.__testRoom.camera.rotation.clone().reorder('YXZ')
      const far = Math.hypot(p[0] - eye[0], p[2] - eye[2]) || 1
      let seen = view.x
      if (third) {
        const m = w.__aceite.cameraNow()
        const from = [m[12], m[13], m[14]], along = [-m[8], -m[9], -m[10]]
        // 200 m, as `ModuleHost.aimTarget` goes where the ray meets nothing
        const reach = w.__testRoom.world.raycast(from, along, 200)?.distance ?? 200
        const at = from.map((value, k) => value + along[k] * reach)
        const ahead = -(at[0] - eye[0]) * Math.sin(view.y) - (at[2] - eye[2]) * Math.cos(view.y)
        if (ahead >= 0.2) seen = Math.atan2(at[1] - eye[1], ahead)
      }
      const yaw = Math.atan2(eye[0] - p[0], eye[2] - p[2]) - view.y
      return { yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)), pitch: Math.atan2(p[1] - eye[1], far) - seen, at: view.x, off: Math.hypot(far, p[1] - eye[1]) }
    }, [regiao, camera === '3a'])
    miss = Math.hypot(now.yaw, now.pitch) * now.off
    if (miss < 0.02) break
    await virar(now.yaw, Math.max(VISTA[0] - now.at, Math.min(VISTA[1] - now.at, now.pitch)))
    await idle(1)
  }
  return Math.round(miss * 1000) / 1000
}
/** The body quiet again: what the last case did to it is over. @param {number} distance @param {Regiao} regiao */
const sossegar = async (distance, regiao) => {
  let quiet = 0
  for (let k = 0; k < 90 && quiet < 3; k++) {
    await stand(distance, regiao)
    await idle(10)
    const state = await run((who) => /** @type {any} */ (window).__mannequin.play.npcOf(who)?.state, atual)
    quiet = state === 'idle' ? quiet + 1 : 0
  }
  return quiet >= 3
}

/** @param {Caso} c */
const jogar = async (c) => {
  const nome = nomeDe(c)
  if (atual !== c.alvo) atual = c.alvo
  await run(([who, guard]) => {
    const w = /** @type {any} */ (window)
    w.__mannequin.play.setKickRoll(null)
    w.__mannequin.play.cast(who, guard ? 'defensive' : 'untrained', 'block')
    w.__aceite.choose(who)
  }, [atual, c.situacao === 'guarda'])
  if ((await run(() => /** @type {any} */ (window).__testRoom.cameraMode)) !== (c.camera === '1a' ? 'first' : 'third')) await tab.keyboard.press('KeyV')
  await run((view) => { const room = /** @type {any} */ (window).__testRoom; if (room.cameraMode !== view) room.setCameraMode(view) }, c.camera === '1a' ? 'first' : 'third')
  mouse.x = size.width / 2
  mouse.y = size.height / 2
  await tab.mouse.move(mouse.x, mouse.y)
  const sossegado = await sossegar(c.distancia, c.regiao)
  let mira = null
  if (c.situacao === 'vazio') {
    // where nobody is within three metres, looking level
    await run(() => {
      const w = /** @type {any} */ (window)
      const all = w.__mannequin.play.others
      const me = w.__testRoom.playerPosition
      let best = { x: me[0], z: me[2], room: 0 }
      for (let k = 0; k < 32; k++) for (const far of [2, 4, 6]) {
        const x = me[0] + Math.sin((k * Math.PI) / 16) * far, z = me[2] + Math.cos((k * Math.PI) / 16) * far
        const near = Math.min(...all.map((/** @type {any} */ body) => Math.hypot(body.x - x, body.z - z)))
        if (near > best.room) best = { x, z, room: near }
      }
      const y = w.__mannequin.play.avatar.eye().y
      w.__testRoom.look([best.x, y, best.z], [best.x, y, best.z - 2])
    })
    await passo()
    await idle(20)
  } else if (c.situacao === 'chao') {
    // swept down first, by the key: the luck set to fall
    for (let tries = 0; tries < 3; tries++) {
      await stand(0.8, 'canela')
      await idle(5)
      await run(() => /** @type {any} */ (window).__mannequin.play.setKickRoll(() => 0.99))
      await tab.keyboard.press('KeyJ')
      let down = null
      // frame by frame: every one it has lain is one less to aim and punch in
      for (let k = 0; k < 240 && down !== 'lie'; k++) {
        await idle(1)
        down = await run((who) => /** @type {any} */ (window).__mannequin.play.npcOf(who)?.kick.down, atual)
      }
      if (down === 'lie') break
    }
    await run(([region, d]) => {
      const w = /** @type {any} */ (window)
      const p = w.__aceite.pointOf('peito')
      const me = w.__testRoom.playerPosition
      const l = Math.hypot(me[0] - p[0], me[2] - p[2]) || 1
      w.__testRoom.look([p[0] + ((me[0] - p[0]) / l) * d, w.__mannequin.play.avatar.eye().y, p[2] + ((me[2] - p[2]) / l) * d], w.__aceite.pointOf(region))
    }, [c.regiao, c.distancia])
    mira = await mirarNoChao(c.regiao, c.camera)
  } else {
    await stand(c.distancia, c.regiao)
    await idle(3)
    await mirar(c.regiao, c.camera)
    // the neck and the eye settle after the mouse stops: aimed again at rest
    await idle(10)
    mira = await mirar(c.regiao, c.camera)
  }
  if (c.desvio) {
    await virar((c.desvio * Math.PI) / 180, 0)
    await idle(6)
  }
  const antes = await run(() => ({ corpoDesenhado: /** @type {any} */ (window).__mannequin.play.avatar.root.visible, inclinacao: Math.round((/** @type {any} */ (window).__testRoom.camera.rotation.clone().reorder('YXZ').x * 180) / Math.PI), troncoNaTela: /** @type {any} */ (window).__aceite.ownTrunk(), distancia: /** @type {any} */ (window).__aceite.distance(), linha: /** @type {any} */ (window).__aceite.aims(), mostrador: /** @type {HTMLElement | null} */ (document.querySelector('[data-testid="mannequin-aim"]'))?.dataset.region ?? null }))
  await run(() => /** @type {any} */ (window).__aceite.start())
  /** Whether the body still lies there: it does for `FALL_LIE` only, and on a loaded machine the aim may take longer than that. */
  const deitado = () => run((who) => /** @type {any} */ (window).__mannequin.play.npcOf(who)?.kick.down === 'lie', atual)
  let caido = c.situacao !== 'chao' || (await deitado())
  const lado = /** @type {'L' | 'R'} */ (c.golpe === 'soco2' || c.golpe === 'soco4' ? 'R' : 'L')
  let tocou = false
  /** @type {number | null} */
  let troncoNoContato = null
  const tronco = async () => { troncoNoContato ??= await run(() => /** @type {any} */ (window).__aceite.ownTrunk()) }
  /** @returns {Promise<number[]>} */
  const onde = () => run(() => { const p = /** @type {any} */ (window).__testRoom.playerPosition; return [p[0], p[2]] })
  const saiu = await onde()
  /** How far the body went from where it was at the press to the contact, by itself, centimetres. @type {number[]} */
  const passos = []
  /** The mark while the punch plays: what it was pressed at. @type {string | null} */
  let marcaNoContato = null
  const andou = async (/** @type {number[]} */ de) => { const p = await onde(); passos.push(Math.round(Math.hypot(p[0] - de[0], p[1] - de[1]) * 100)) }
  if (c.golpe === 'seis') {
    // the left and the right in turn, each one after the last is over, the mouse and the feet left alone
    for (let k = 0; k < SEIS; k++) {
      const de = await onde()
      await bater(k % 2 ? 'soco2' : 'soco1')
      const touched = await step(90, true)
      await andou(de)
      if (touched) await fotografar(nome, `contato${k + 1}`, k % 2 ? 'R' : 'L')
      tocou = touched || tocou
      await step(45)
    }
  } else if (c.golpe === 'sequencia') {
    // eight clicks, five a second, whatever the body is doing
    for (let k = 0; k < 8; k++) {
      await bater(c.golpe)
      const touched = await step(12, !tocou)
      if (touched && !tocou) await tronco()
      if (touched && !tocou) await fotografar(nome, 'contato1', lado)
      tocou = touched || tocou
    }
    await fotografar(nome, 'clique8', lado)
  } else {
    await bater(c.golpe)
    tocou = await step(90, true)
    if (c.situacao === 'chao') caido = caido && (await deitado())
    marcaNoContato = await run(() => /** @type {HTMLElement | null} */ (document.querySelector('[data-testid="mannequin-aim"]'))?.dataset.region ?? null)
    await andou(saiu)
    await tronco()
    await fotografar(nome, tocou ? 'contato' : 'sem-contato', lado)
    await step(5)
    if (c.ligado && c.situacao !== 'vazio') await fotografar(nome, '5-quadros-depois', lado)
  }
  await step(35)
  const lido = await run(() => /** @type {any} */ (window).__aceite.finish())
  return { caso: nome, ...c, sossegado, miraPassaA: mira, ...antes, troncoNoContato, tocou, caido, passos, marcaNoContato, ...lido }
}

/** The verdict of a case, criterion by criterion: null where it does not apply. @param {any} r */
const julgar = (r) => {
  /** @type {Record<string, { ok: boolean, valor: string } | null>} */
  const v = { regiao: null, contato: null, atravessaAlvo: null, atravessaProprio: null, reacao: null, som: null, troncoNaTela: null }
  const impactos = r.sons.filter((/** @type {string} */ id) => /^(punch|kick|shove)/.test(id) && !/_swing$/.test(id))
  if (r.situacao === 'vazio') {
    v.som = { ok: impactos.length === 0 && r.sons.length > 0, valor: r.sons.join(' ') || 'nenhum som' }
    v.contato = { ok: r.contatos.every((/** @type {any} */ t) => !t.pegou), valor: r.contatos.map((/** @type {any} */ t) => (t.pegou ? 'pegou' : 'no ar')).join(' ') || 'sem quadro de contato' }
  } else {
    /** @type {any[]} */
    const socos = r.contatos
    // the first punch goes to the region marked on the screen at the press; the next ones of a sequence, each to the mark of its own press, which nobody reads here
    const marca = r.marcaNoContato ?? r.mostrador
    // a kick at a body on the floor goes to the region under the aim itself
    const chuteNoChao = (/** @type {any} */ t) => r.situacao === 'chao' && t.golpe.startsWith('kick_')
    const naMarca = (/** @type {any} */ t, /** @type {number} */ k) => /^(kick_|shove)/.test(t.golpe) ? (r.desvio || (r.situacao === 'chao' && !chuteNoChao(t)) ? t.regiao !== null : (chuteNoChao(t) ? MARCADAS[/** @type {Regiao} */ (r.regiao)] : aceitasDe(t.golpe, r.regiao, r.distancia)).includes(t.regiao)) : t.regiao !== null && (k > 0 || !NAO_PEGA[t.golpe] || t.regiao === marca || NAO_PEGA[t.golpe].includes(marca))
    v.regiao = { ok: socos.length > 0 && socos.every((t, k) => t.corpo === r.alvo && naMarca(t, k)), valor: `marca ${r.mostrador || 'ninguem'}${r.marcaNoContato && r.marcaNoContato !== r.mostrador ? ` (no golpe ${r.marcaNoContato})` : ''}; ` + socos.map((t) => `${t.golpe}:${t.regiao}`).join(' ') || 'nenhum golpe' }
    v.contato = { ok: socos.length >= (r.golpe === 'seis' ? SEIS : 1) && socos.every((t) => t.pegou && t.pele !== null && t.pele.mm <= PELE_MAX), valor: socos.map((t) => `${t.pegou ? 'pegou' : 'NAO pegou'} q${t.quadro} ${t.pele ? `${t.pele.mm}mm ${t.pele.joint} h${t.pele.altura}` : ''}`).join('; ') || 'nenhum' }
    const pegos = socos.filter((t) => t.pegou)
    const responde = (/** @type {any} */ t) => {
      const a = t.reacao
      if (a.comeca === null || a.comeca > COMECA_MAX) return false
      if (t.bloqueou) return a.bracoCm >= VISIVEL.bracoCm
      return t.regiao === 'head' ? a.cabecaGraus >= VISIVEL.cabecaGraus : a.troncoGraus >= VISIVEL.troncoGraus || a.troncoCm >= VISIVEL.troncoCm
    }
    v.reacao = { ok: pegos.length > 0 && pegos.every(responde), valor: pegos.map((t) => `${t.bloqueou ? 'bloqueou ' : ''}cab ${t.reacao.cabecaGraus} tr ${t.reacao.troncoGraus}/${t.reacao.troncoCm}cm br ${t.reacao.bracoCm}cm q+${t.reacao.comeca}`).join('; ') || 'nada pegou' }
    v.som = { ok: impactos.length >= pegos.length && pegos.length > 0, valor: r.sons.join(' ') }
    if (r.situacao === 'guarda') v.guarda = { ok: socos.some((t) => t.bloqueou), valor: socos.some((t) => t.bloqueou) ? 'bloqueou' : 'nao bloqueou' }
  }
  /** @param {Record<string, { mm: number, em: string, quadro: number }>} parts @param {Record<string, number>} [repouso] what the arms hanging at rest already have */
  const fundo = (parts, repouso = {}) => ({ ok: Object.entries(parts).every(([part, d]) => d.mm - (repouso[part] ?? 0) <= FUNDO_MAX), valor: Object.entries(parts).map(([part, d]) => `${part} ${d.mm}mm em ${d.em} q${d.quadro}${repouso[part] ? ` (parado ${repouso[part]})` : ''}`).join(', ') || '0' })
  v.atravessaAlvo = fundo(r.profundidade.alvo)
  v.atravessaProprio = fundo(r.profundidade.proprio, r.profundidade.repouso)
  // how far past its limit each one is, for the debt: punches that do not, millimetres, points of the picture
  const socos = r.situacao === 'vazio' ? [] : r.contatos
  const pior = (/** @type {Record<string, { mm: number }>} */ parts, /** @type {Record<string, number>} */ repouso = {}) => Math.max(0, ...Object.entries(parts).map(([part, d]) => d.mm - (repouso[part] ?? 0)))
  r.medidas = {
    contato: Math.max(0, (r.golpe === 'seis' ? SEIS : 1) - socos.length) + socos.filter((/** @type {any} */ t) => !(t.pegou && t.pele !== null && t.pele.mm <= PELE_MAX)).length,
    atravessaAlvo: pior(r.profundidade.alvo),
    atravessaProprio: pior(r.profundidade.proprio, r.profundidade.repouso),
    troncoNaTela: Math.max(r.troncoNaTela, r.troncoNoContato ?? 0),
  }
  if (r.camera === '1a') v.troncoNaTela = { ok: Math.max(r.troncoNaTela, r.troncoNoContato ?? 0) <= TRONCO_MAX, valor: `${r.troncoNaTela}% antes, ${r.troncoNoContato ?? '-'}% no contato` }
  return v
}

/** @type {any[]} */
const resultados = []
try {
  await run(() => {
    const w = /** @type {any} */ (window)
    document.querySelector('.tr-keys')?.classList.remove('open')
    const canvas = document.querySelector('canvas')
    for (const element of document.body.querySelectorAll('*')) if (element !== canvas && !element.contains(canvas) && !element.closest('[data-testid="mannequin-aim"]')) /** @type {HTMLElement} */ (element).style.visibility = 'hidden'
    if (w.__testRoom.paused) w.__testRoom.resume()
    w.__testRoom.environment.set({ nightFactor: 0, rain: 0, windX: 0, windZ: 0, windSpeed: 0, gust: 0, wetness: 0 })
    w.__testRoom.bench('mannequin_area').act('play')
  })
  await run(async () => {
    const play = /** @type {any} */ (window).__mannequin.play
    for (let i = 0; i < 1200 && play.status.includes('montando'); i++) await new Promise((resolve) => setTimeout(resolve, 50))
    await play.ready()
  })
  // the scripted view hides the body until the player moves: a short step
  await tab.keyboard.down('KeyW')
  await tab.waitForTimeout(250)
  await tab.keyboard.up('KeyW')
  // the page takes the mouse with the first click, as the player's. Chrome without a screen dies under a real pointer lock (the browser process, SIGTRAP): only the lock is answered here, the moves
  // and the buttons are the browser's own events
  await run(() => {
    /** @type {Element | null} */
    let taken = null
    Object.defineProperty(document, 'pointerLockElement', { get: () => taken, configurable: true })
    HTMLCanvasElement.prototype.requestPointerLock = function () {
      taken = this
      document.dispatchEvent(new Event('pointerlockchange'))
      return Promise.resolve()
    }
    const label = /** @type {HTMLElement | null} */ (document.querySelector('[data-testid="mannequin-aim"]'))
    if (label) label.style.pointerEvents = 'none'
  })
  await tab.mouse.move(mouse.x, mouse.y)
  await tab.mouse.click(mouse.x, mouse.y)
  await tab.waitForTimeout(800)
  const presa = await run(() => document.pointerLockElement !== null)
  if (!presa) throw new Error('aceite-golpes: the page did not take the mouse (no pointer lock): nothing would be aimed as the player aims')
  await run(() => { const room = /** @type {any} */ (window).__testRoom; if (room.cameraMode !== 'third') room.setCameraMode('third') })
  await tab.waitForTimeout(500)
  await run(() => /** @type {any} */ (window).__testRoom.pause())
  const lidas = await run(installMeasures, { target: atual })
  await run(() => /** @type {any} */ (window).__testRoom.resume())
  const video = await run(() => new Promise((done) => {
    const renderer = /** @type {any} */ (window).__testRoom.webgl
    const gl = renderer.getContext()
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    const from = renderer.info.render.frame
    const at = performance.now()
    setTimeout(() => done({ renderizador: gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER), quadrosPorSegundo: Math.round(((renderer.info.render.frame - from) * 1000) / (performance.now() - at)) }), 2000)
  }))
  await run(() => /** @type {any} */ (window).__testRoom.pause())
  console.log(`aceite-golpes: ${video.renderizador}, ${video.quadrosPorSegundo} quadros por segundo`)
  console.log(`aceite-golpes: ${casos.length} casos, corpo lido por ${lidas.mine} pecas e ${lidas.points} pontos`)
  await run(() => /** @type {any} */ (window).__aceite.choose('elder_m'))
  // the stagings the blows need are asked for by a first blow, and solved off the frame
  await stand(0.8, 'cabeca')
  await idle(30)
  await tab.keyboard.press('Digit1')
  await idle(120)
  await run(() => /** @type {any} */ (window).__mannequin.play.ready())
  for (const c of casos) {
    if (!browser.isConnected()) throw new Error('aceite-golpes: the browser died')
    const from = Date.now()
    try {
      let r = await jogar(c)
      // the body got up before the punch: that was not a punch at somebody on the floor, so it is played again
      for (let again = 0; again < 2 && !r.caido; again++) r = await jogar(c)
      const veredito = julgar(r)
      const falhas = Object.entries(veredito).filter(([, value]) => value && !value.ok).map(([key]) => key)
      const estado = !c.ligado ? 'AINDA NAO LIGADO' : (r.camera === '1a' && r.miraPassaA > MIRA_MAX) || !r.corpoDesenhado || !r.caido || (r.situacao !== 'vazio' && !MARCADAS[/** @type {Regiao} */ (r.regiao)].includes(r.mostrador)) ? 'NAO VALE (roteiro)' : falhas.length === 0 ? 'PASSOU' : 'FALHOU'
      resultados.push({ ...r, estado, falhas, veredito })
      console.log(`aceite-golpes: ${estado} ${r.caso} ${falhas.join(',')} (${((Date.now() - from) / 1000).toFixed(0)} s)`)
    } catch (error) {
      resultados.push({ caso: nomeDe(c), ...c, estado: 'ERRO', falhas: ['erro'], erro: String(error) })
      console.log(`aceite-golpes: ERRO ${nomeDe(c)}: ${String(error).slice(0, 400)}`)
    }
    writeFileSync(join(out, `aceite${sufixo}.json`), JSON.stringify({ video, limites: { FUNDO_MAX, PELE_MAX, VISIVEL, COMECA_MAX }, resultados, errors }, null, 1))
  }
  const colunas = ['regiao', 'contato', 'atravessaAlvo', 'atravessaProprio', 'reacao', 'som', 'troncoNaTela']
  const linhas = resultados.map((r) => `| ${r.caso} | ${r.estado} | ${r.linha ? `${r.linha.tela}/${r.linha.olho}` : ''} | ${colunas.map((key) => { const value = r.veredito?.[key]; return value ? `${value.ok ? '' : '**X** '}${value.valor}` : (r.erro ? 'erro' : '-') }).join(' | ')} | ${r.abaixou ? `${r.abaixou.quadrilCm}/${r.abaixou.cabecaCm}` : ''} | ${(r.passos ?? []).join(' ')} |`)
  writeFileSync(join(out, `aceite${sufixo}.md`), [`| caso | estado | mira tela/olho | ${colunas.join(' | ')} | abaixou quadril/cabeca cm | passo cm |`, `|${'---|'.repeat(colunas.length + 5)}`, ...linhas, ''].join('\n'))
  if (prints.length > 0) {
    const composer = await opened.context.newPage()
    const folha = await composer.evaluate(async (/** @type {{ nome: string, png: string }[]} */ all) => {
      const across = 4, wide = 500, high = 375, text = 22
      const canvas = document.createElement('canvas')
      canvas.width = across * wide
      canvas.height = Math.ceil(all.length / across) * (high + text)
      const context = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'))
      context.font = '14px sans-serif'
      for (const [k, { nome, png }] of all.entries()) {
        const image = new Image()
        await new Promise((resolve) => { image.onload = resolve; image.src = `data:image/png;base64,${png}` })
        const x = (k % across) * wide, y = Math.floor(k / across) * (high + text)
        context.drawImage(image, x, y + text, wide, high)
        context.fillStyle = '#fff'
        context.fillRect(x, y, wide, text)
        context.fillStyle = '#000'
        context.fillText(nome, x + 4, y + 16)
        if (nome.endsWith('(jogo)')) {
          context.fillStyle = '#e00'
          context.fillRect(x + wide / 2 - 5, y + text + high / 2 - 1, 10, 2)
          context.fillRect(x + wide / 2 - 1, y + text + high / 2 - 5, 2, 10)
        }
      }
      return canvas.toDataURL('image/png').split(',')[1]
    }, prints)
    writeFileSync(join(out, `folha${sufixo}.png`), Buffer.from(/** @type {string} */ (folha), 'base64'))
  }
  const conta = (/** @type {string} */ estado) => resultados.filter((r) => r.estado === estado).length
  console.log(`aceite-golpes: ${conta('PASSOU')} passaram, ${conta('FALHOU')} falharam, ${conta('ERRO')} com erro, ${conta('NAO VALE (roteiro)')} sem valer, ${conta('AINDA NAO LIGADO')} ainda nao ligados; ${out}`)
  if (errors.length > 0) console.log(`aceite-golpes: page errors: ${errors.slice(0, 3).join(' | ')}`)
} finally {
  await browser.close()
}
const arquivo = join(here, 'aceite-divida.json')
/** @type {import('./aceite-divida.mjs').Divida} */
const divida = JSON.parse(readFileSync(arquivo, 'utf8'))
const conta = conferir(resultados, divida, process.env.ACEITE !== 'completa' && !process.env.ACEITE_CASO && lotes === 1)
// a JavaScript error on the page fails the run; a file the page asks for and does not have (sound, manifest: always on this room page) does not
for (const erro of errors.filter((e) => !e.startsWith('Failed to load resource')).slice(0, 3)) conta.reprova.push(`erro na pagina: ${erro}`)
if (resultados.length < casos.length || casos.length === 0) conta.reprova.push(`${resultados.length} de ${casos.length} casos jogados`)
for (const linha of conta.divida) console.log(`aceite-golpes: divida: ${linha}`)
for (const linha of conta.desce) console.log(`aceite-golpes: pode descer (ACEITE_DIVIDA=descer): ${linha}`)
for (const linha of conta.reprova) console.log(`aceite-golpes: REPROVA: ${linha}`)
if (process.env.ACEITE_DIVIDA === 'descer') writeFileSync(arquivo, `${JSON.stringify(descer(resultados, divida), null, 2)}\n`)
process.exit(CONFERE && conta.reprova.length > 0 ? 1 : 0)
