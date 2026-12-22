// The acceptance of the blows (owner, 2026-12-22), played on the real page with the keyboard and the mouse: each case aims at a region with the mouse, presses the key (or the button) of the blow and
// reads what is drawn (`aceite-medidas.mjs`): the body and the region hit, how far the fist is from the skin at the contact, how deep the player's hand, forearm, elbow and shoulder go into the other body
// and into its own, how the other body answers and from which frame, the sounds asked for, how much the body goes down. Only the placing is scripted (where the player stands, the other's temperament).
// Nothing here says "passed" for what is not wired yet (`ligado: false`): those are played and measured, and counted apart.
//   node build.mjs && node aceite-golpes.mjs              the short round: the cases that decide
//   ACEITE=completa node aceite-golpes.mjs                every blow x region x distance x camera x body
//   ACEITE_LOTE=2/6 ...                                   one of six independent parts (files with the part in the name)
//   ACEITE_CASO=jab ...                                   the cases whose name has the text
// Writes aceite<part>.json, aceite<part>.md and folha<part>.png to shots/aceite-golpes/ (or ACEITE_OUT). ACEITE_CHECK=1 fails the run when a wired case fails.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'
import { installMeasures } from './aceite-medidas.mjs'

/**
 * @typedef {'cabeca' | 'peito' | 'barriga' | 'quadril' | 'coxa' | 'canela'} Regiao
 * @typedef {'soco1' | 'soco2' | 'soco3' | 'soco4' | 'clique' | 'sequencia' | 'K' | 'KK' | 'ShiftK' | 'AltK' | 'J' | 'empurrao'} Golpe
 * @typedef {{ golpe: Golpe, regiao: Regiao, distancia: number, camera: '1a' | '3a', alvo: 'elder_m' | 'strong_m', situacao?: 'guarda' | 'vazio' | 'chao', ligado: boolean }} Caso
 */

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.ACEITE_OUT ?? join(here, 'shots/aceite-golpes')
if (!existsSync(page)) {
  console.log('aceite-golpes: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('aceite-golpes: playwright not found: skipped')
  process.exit(0)
}

// ---- the limits: what "goes through", "answers" and "lands" mean, in numbers ---------------------------------------------------------------------------------------------------------------------------
/** A skin is let into another this much (mm): a pressed fist, not a hand inside a face. */
const FUNDO_MAX = 10
/** The knuckles are on the skin at the contact within this (mm). */
const PELE_MAX = 30
/** What anybody sees: the head turned, the trunk turned or moved, the forearm of a guard pushed. */
const VISIVEL = { cabecaGraus: 8, troncoGraus: 6, troncoCm: 3, bracoCm: 3 }
/** The answer begins with the contact: at most this many frames (60 a second) after it. */
const COMECA_MAX = 3

/** @param {Golpe} golpe @param {Regiao} regiao @param {number} distancia @param {'1a' | '3a'} camera @param {'elder_m' | 'strong_m'} alvo @param {Partial<Caso>} [more] @returns {Caso} */
const caso = (golpe, regiao, distancia, camera, alvo, more = {}) => ({ golpe, regiao, distancia, camera, alvo, ligado: true, ...more })
/** @type {Caso[]} */
const CURTA = [
  caso('soco1', 'cabeca', 0.5, '1a', 'elder_m'),
  caso('soco1', 'peito', 0.5, '3a', 'elder_m'),
  caso('soco2', 'cabeca', 0.5, '3a', 'strong_m'),
  caso('soco2', 'barriga', 0.7, '1a', 'elder_m'),
  caso('soco3', 'cabeca', 0.7, '1a', 'elder_m'),
  caso('soco3', 'barriga', 0.5, '3a', 'strong_m'),
  caso('soco4', 'barriga', 0.5, '1a', 'elder_m'),
  caso('soco4', 'cabeca', 0.7, '3a', 'strong_m'),
  caso('clique', 'barriga', 1, '1a', 'strong_m'),
  caso('sequencia', 'cabeca', 0.5, '1a', 'elder_m'),
  caso('soco1', 'cabeca', 0.7, '3a', 'elder_m', { situacao: 'guarda' }),
  caso('soco1', 'cabeca', 0.7, '1a', 'elder_m', { situacao: 'vazio' }),
  // not wired yet: measured, never counted as passed
  caso('soco1', 'quadril', 0.7, '3a', 'elder_m', { ligado: false }),
  caso('K', 'coxa', 0.7, '3a', 'strong_m', { ligado: false }),
  caso('soco1', 'peito', 0.7, '3a', 'elder_m', { ligado: false, situacao: 'chao' }),
]
/** @returns {Caso[]} */
const completa = () => {
  /** @type {Caso[]} */
  const all = []
  const alvos = /** @type {const} */ (['elder_m', 'strong_m'])
  const cameras = /** @type {const} */ (['1a', '3a'])
  for (const alvo of alvos)
    for (const camera of cameras) {
      for (const distancia of [0.5, 0.7, 1]) {
        for (const golpe of /** @type {const} */ (['soco1', 'soco2', 'soco3', 'soco4']))
          for (const regiao of /** @type {const} */ (['cabeca', 'peito', 'barriga', 'quadril', 'coxa', 'canela'])) all.push(caso(golpe, regiao, distancia, camera, alvo, { ligado: ['cabeca', 'peito', 'barriga'].includes(regiao) }))
        for (const regiao of /** @type {const} */ (['cabeca', 'peito', 'barriga'])) all.push(caso('clique', regiao, distancia, camera, alvo), caso('sequencia', regiao, distancia, camera, alvo))
        for (const golpe of /** @type {const} */ (['K', 'KK', 'ShiftK', 'AltK', 'J'])) for (const regiao of /** @type {const} */ (['cabeca', 'barriga', 'coxa', 'canela'])) all.push(caso(golpe, regiao, distancia, camera, alvo, { ligado: false }))
        all.push(caso('empurrao', 'peito', distancia, camera, alvo))
        all.push(caso('soco1', 'cabeca', distancia, camera, alvo, { situacao: 'guarda' }), caso('soco2', 'barriga', distancia, camera, alvo, { situacao: 'guarda' }))
      }
      for (const golpe of /** @type {const} */ (['soco1', 'soco4', 'clique', 'K', 'empurrao'])) {
        all.push(caso(golpe, 'cabeca', 0.7, camera, alvo, { situacao: 'vazio', ligado: golpe !== 'K' }))
        all.push(caso(golpe, 'peito', 0.7, camera, alvo, { situacao: 'chao', ligado: false }))
      }
    }
  return all
}
/** @param {Caso} c */
const nomeDe = (c) => [c.golpe, c.regiao, `${Math.round(c.distancia * 100)}cm`, c.camera, c.alvo === 'elder_m' ? 'idoso' : 'adulto', c.situacao].filter(Boolean).join('-')

const [lote, lotes] = (process.env.ACEITE_LOTE ?? '1/1').split('/').map(Number)
if (!(lote >= 1 && lotes >= lote)) throw new Error(`ACEITE_LOTE=${process.env.ACEITE_LOTE}: use n/total`)
const rodada = process.env.ACEITE === 'completa' ? completa() : CURTA
const casos = rodada.filter((c) => nomeDe(c).includes(process.env.ACEITE_CASO ?? '')).filter((_, k) => k % lotes === lote - 1)
const sufixo = lotes > 1 ? `-${lote}de${lotes}` : ''

/**
 * What a blow aimed at a region may land on: the region itself, or for a hook and an uppercut the nearest of those they take (`punch-regions.ts`: a hook goes to the side, an uppercut under).
 * @type {Record<string, Partial<Record<Regiao, readonly string[]>>>}
 */
const ACEITAS = {
  jab: { cabeca: ['head'], peito: ['chest'], barriga: ['stomach'] },
  punch_right: { cabeca: ['head'], peito: ['chest'], barriga: ['stomach'] },
  hook: { cabeca: ['head'], peito: ['ribsL', 'ribsR', 'upperArmL', 'upperArmR'], barriga: ['ribsL', 'ribsR'] },
  uppercut: { cabeca: ['head'], peito: ['ribsL', 'ribsR', 'stomach'], barriga: ['stomach'] },
}

const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area&mira=1' })
const { page: tab, browser, errors } = opened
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
/** The room draws the frame as it stands now. */
const drawn = () => run(() => new Promise((done) => {
  const renderer = /** @type {any} */ (window).__testRoom.webgl
  const from = renderer.info.render.frame
  const poll = () => (renderer.info.render.frame >= from + 2 ? done(undefined) : requestAnimationFrame(poll))
  poll()
}))
/** @type {{ nome: string, png: string }[]} */
const prints = []
/** The frame held, from the side and by the camera of the game. @param {string} nome @param {string} quando @param {'L' | 'R'} lado the side the fist is on */
const fotografar = async (nome, quando, lado) => {
  const clip = { x: (size.width - 1000) / 2, y: (size.height - 750) / 2, width: 1000, height: 750 }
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
      return w.__testRoom.setDebugCamera({ position: [mx - s * az * 1.9, 1.45, mz + s * ax * 1.9], target: [mx, 1.15, mz], fov: 50 })
    }, [atual, vista === 'lado', lado === 'L' ? 1 : -1])
    await drawn()
    const file = `${nome}-${quando}-${vista}.png`
    const png = await tab.screenshot({ path: join(out, file), clip })
    prints.push({ nome: `${nome} ${quando} (${vista})`, png: png.toString('base64') })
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
/** Moves the mouse until the crosshair of the camera that draws is on the region; answers how far it passes (metres). @param {Regiao} regiao */
const mirar = async (regiao) => {
  let miss = Infinity
  for (let turn = 0; turn < 14; turn++) {
    const off = await run((region) => {
      const w = /** @type {any} */ (window)
      const p = w.__aceite.pointOf(region)
      const m = w.__aceite.cameraNow()
      const eye = w.__testRoom.camera.position
      const v = [p[0] - m[12], p[1] - m[13], p[2] - m[14]]
      const across = v[0] * m[0] + v[1] * m[1] + v[2] * m[2]
      const up = v[0] * m[4] + v[1] * m[5] + v[2] * m[6]
      return { across, up, flat: Math.hypot(p[0] - eye.x, p[2] - eye.z), far: Math.hypot(p[0] - eye.x, p[1] - eye.y, p[2] - eye.z) }
    }, regiao)
    miss = Math.hypot(off.across, off.up)
    if (miss < 0.006) break
    const limit = (/** @type {number} */ angle) => Math.max(-0.35, Math.min(0.35, angle))
    await moveMouse(limit(off.across / Math.max(0.2, off.flat)) / PIXEL, -limit(off.up / Math.max(0.2, off.far)) / PIXEL)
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
    await idle(20)
  } else if (c.situacao === 'chao') {
    // swept down first, by the key: the luck set to fall
    for (let tries = 0; tries < 3; tries++) {
      await stand(0.8, 'canela')
      await idle(5)
      await run(() => /** @type {any} */ (window).__mannequin.play.setKickRoll(() => 0.99))
      await tab.keyboard.press('KeyJ')
      let down = null
      for (let k = 0; k < 40 && down !== 'lie'; k++) {
        await idle(6)
        down = await run((who) => /** @type {any} */ (window).__mannequin.play.npcOf(who)?.kick.down, atual)
      }
      if (down === 'lie') break
    }
    await run(([who, d]) => {
      const w = /** @type {any} */ (window)
      const p = w.__aceite.pointOf('peito')
      const me = w.__testRoom.playerPosition
      const l = Math.hypot(me[0] - p[0], me[2] - p[2]) || 1
      w.__testRoom.look([p[0] + ((me[0] - p[0]) / l) * d, w.__mannequin.play.avatar.eye().y, p[2] + ((me[2] - p[2]) / l) * d], p)
      return who
    }, [atual, c.distancia])
    await idle(3)
    mira = await mirar(c.regiao)
  } else {
    await stand(c.distancia, c.regiao)
    await idle(3)
    mira = await mirar(c.regiao)
  }
  const antes = await run(() => ({ distancia: /** @type {any} */ (window).__aceite.distance(), linha: /** @type {any} */ (window).__aceite.aims(), mostrador: /** @type {HTMLElement | null} */ (document.querySelector('[data-testid="mannequin-aim"]'))?.dataset.region ?? null }))
  await run(() => /** @type {any} */ (window).__aceite.start())
  const lado = /** @type {'L' | 'R'} */ (c.golpe === 'soco2' || c.golpe === 'soco4' ? 'R' : 'L')
  let tocou = false
  if (c.golpe === 'sequencia') {
    // eight clicks, five a second, whatever the body is doing
    for (let k = 0; k < 8; k++) {
      await bater(c.golpe)
      const touched = await step(12, !tocou)
      if (touched && !tocou) await fotografar(nome, 'contato1', lado)
      tocou = touched || tocou
    }
    await fotografar(nome, 'clique8', lado)
  } else {
    await bater(c.golpe)
    tocou = await step(90, true)
    await fotografar(nome, tocou ? 'contato' : 'sem-contato', lado)
    await step(5)
    if (c.ligado && c.situacao !== 'vazio') await fotografar(nome, '5-quadros-depois', lado)
  }
  await step(35)
  const lido = await run(() => /** @type {any} */ (window).__aceite.finish())
  return { caso: nome, ...c, sossegado, miraPassaA: mira, ...antes, tocou, ...lido }
}

/** The verdict of a case, criterion by criterion: null where it does not apply. @param {any} r */
const julgar = (r) => {
  /** @type {Record<string, { ok: boolean, valor: string } | null>} */
  const v = { regiao: null, contato: null, atravessaAlvo: null, atravessaProprio: null, reacao: null, som: null }
  const impactos = r.sons.filter((/** @type {string} */ id) => /^(punch|kick|shove)/.test(id) && !/_swing$/.test(id))
  if (r.situacao === 'vazio') {
    v.som = { ok: impactos.length === 0 && r.sons.length > 0, valor: r.sons.join(' ') || 'nenhum som' }
    v.contato = { ok: r.contatos.every((/** @type {any} */ t) => !t.pegou), valor: r.contatos.map((/** @type {any} */ t) => (t.pegou ? 'pegou' : 'no ar')).join(' ') || 'sem quadro de contato' }
  } else {
    /** @type {any[]} */
    const socos = r.contatos
    const aceitas = (/** @type {any} */ t) => ACEITAS[t.golpe]?.[/** @type {Regiao} */ (r.regiao)]
    v.regiao = { ok: socos.length > 0 && socos.every((t) => t.corpo === r.alvo && (aceitas(t)?.includes(t.regiao) ?? false)), valor: socos.map((t) => `${t.golpe}:${t.regiao}`).join(' ') || 'nenhum golpe' }
    v.contato = { ok: socos.length > 0 && socos.every((t) => t.pegou && (t.pele === null || t.pele.mm <= PELE_MAX)), valor: socos.map((t) => `${t.pegou ? 'pegou' : 'NAO pegou'} q${t.quadro} ${t.pele ? `${t.pele.mm}mm ${t.pele.joint} h${t.pele.altura}` : ''}`).join('; ') || 'nenhum' }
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
  /** @param {Record<string, { mm: number, em: string, quadro: number }>} parts */
  const fundo = (parts) => ({ ok: Object.values(parts).every((part) => part.mm <= FUNDO_MAX), valor: Object.entries(parts).map(([part, d]) => `${part} ${d.mm}mm em ${d.em} q${d.quadro}`).join(', ') || '0' })
  v.atravessaAlvo = fundo(r.profundidade.alvo)
  v.atravessaProprio = fundo(r.profundidade.proprio)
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
  // the page takes the mouse with the first click, as the player's
  await tab.mouse.move(mouse.x, mouse.y)
  await tab.mouse.click(mouse.x, mouse.y)
  await tab.waitForTimeout(800)
  const presa = await run(() => document.pointerLockElement !== null)
  if (!presa) throw new Error('aceite-golpes: the page did not take the mouse (no pointer lock): nothing would be aimed as the player aims')
  await run(() => { const room = /** @type {any} */ (window).__testRoom; if (room.cameraMode !== 'third') room.setCameraMode('third') })
  await tab.waitForTimeout(500)
  await run(() => /** @type {any} */ (window).__testRoom.pause())
  const lidas = await run(installMeasures, { target: atual })
  console.log(`aceite-golpes: ${casos.length} casos, corpo lido por ${lidas.mine} pecas e ${lidas.points} pontos`)
  await run(() => /** @type {any} */ (window).__aceite.choose('elder_m'))
  // the stagings the blows need are asked for by a first blow, and solved off the frame
  await stand(0.8, 'cabeca')
  await idle(30)
  await tab.keyboard.press('Digit1')
  await idle(120)
  await run(() => /** @type {any} */ (window).__mannequin.play.ready())
  for (const c of casos) {
    const from = Date.now()
    try {
      const r = await jogar(c)
      const veredito = julgar(r)
      const falhas = Object.entries(veredito).filter(([, value]) => value && !value.ok).map(([key]) => key)
      const estado = !c.ligado ? 'AINDA NAO LIGADO' : falhas.length === 0 ? 'PASSOU' : 'FALHOU'
      resultados.push({ ...r, estado, falhas, veredito })
      console.log(`aceite-golpes: ${estado} ${r.caso} ${falhas.join(',')} (${((Date.now() - from) / 1000).toFixed(0)} s)`)
    } catch (error) {
      resultados.push({ caso: nomeDe(c), ...c, estado: 'ERRO', falhas: ['erro'], erro: String(error) })
      console.log(`aceite-golpes: ERRO ${nomeDe(c)}: ${String(error).slice(0, 400)}`)
    }
    writeFileSync(join(out, `aceite${sufixo}.json`), JSON.stringify({ limites: { FUNDO_MAX, PELE_MAX, VISIVEL, COMECA_MAX }, resultados, errors }, null, 1))
  }
  const colunas = ['regiao', 'contato', 'atravessaAlvo', 'atravessaProprio', 'reacao', 'som']
  const linhas = resultados.map((r) => `| ${r.caso} | ${r.estado} | ${r.linha ? `${r.linha.tela}/${r.linha.olho}` : ''} | ${colunas.map((key) => { const value = r.veredito?.[key]; return value ? `${value.ok ? '' : '**X** '}${value.valor}` : (r.erro ?? '-') }).join(' | ')} | ${r.abaixou ? `${r.abaixou.quadrilCm}/${r.abaixou.cabecaCm}` : ''} |`)
  writeFileSync(join(out, `aceite${sufixo}.md`), [`| caso | estado | mira tela/olho | ${colunas.join(' | ')} | abaixou quadril/cabeca cm |`, `|${'---|'.repeat(colunas.length + 4)}`, ...linhas, ''].join('\n'))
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
  console.log(`aceite-golpes: ${conta('PASSOU')} passaram, ${conta('FALHOU')} falharam, ${conta('ERRO')} com erro, ${conta('AINDA NAO LIGADO')} ainda nao ligados; ${out}`)
  if (errors.length > 0) console.log(`aceite-golpes: page errors: ${errors.slice(0, 3).join(' | ')}`)
} finally {
  await browser.close()
}
if (process.env.ACEITE_CHECK === '1' && resultados.some((r) => r.estado === 'FALHOU' || r.estado === 'ERRO')) process.exit(1)
process.exit(0)
