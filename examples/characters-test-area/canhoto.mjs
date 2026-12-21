// Right-handed and left-handed fighters (owner, 2026-12-20: "lutadores destros e canhotos de verdade"), recorded in the browser, first and third person (CLAUDE.md §5): the guard of the
// right-handed (orthodox) against the left-handed (southpaw) side by side, the jab, the cross and the roundhouse kick of each, and a bout of a left-handed against a right-handed fighter. The room is
// stepped by hand (`update(1/60)` in one task, then held), so the frames are exact. CT_URL opens a page served here; prints go to CT_OUT (default .omc/destro-canhoto/shots), index.json beside them.
// CT_ONLY=a,b runs those scenarios. Run: node build.mjs && node canhoto.mjs (file://, the network blocked).
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

/** @typedef {{ id: string, x: number, z: number, yaw: number, pair: boolean }} Other */
/** @typedef {{ place: { x: number, z: number }, phase: string, move: string | null }} Fighter */
/**
 * The part of `window.__mannequin` this script drives.
 * @typedef {{
 *   others: Other[], status: string, ready(): Promise<void>, act(id: string): boolean, kick(kind: string): boolean, shove(options?: { impulse?: number }): boolean,
 *   setKickRoll(roll: (() => number) | null): void, setHandedness(hand: string): void, cast(id: string, temperament: string, style?: string, hand?: string): boolean,
 *   strikeReach(id: string): number, toggleBout(): void, npcOf(id: string): { leadSide: string },
 *   bout: { stage: string, fighters: Fighter[] },
 *   avatar: { root: { position: { x: number, z: number } }, eye(): { y: number }, guard(on: boolean): void, fight: { fistOf(id: string): { hand: string, knuckle: ArrayLike<number> } | null, phasesOf(id: string): { impact: number } | null, strike: string | null } },
 * }} Play
 */
/** @typedef {{ view?: unknown, paused: boolean, resume(): void, pause(): void, update(dt: number): void, look(from: number[], to: number[]): void, setDebugCamera(view: unknown): void, setCameraMode(mode: string): void, environment: { set(values: Record<string, number>): void }, bench(id: string): { act(id: string): void } }} Room */
/** @typedef {Window & { __testRoom: Room, __mannequin: { play: Play } }} RoomWindow */

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.CT_OUT ?? join(here, '../../.omc/destro-canhoto/shots')
const url = process.env.CT_URL
const only = process.env.CT_ONLY ? new Set(process.env.CT_ONLY.split(',')) : null
if (url === undefined && !existsSync(page)) {
  console.log('canhoto: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return undefined } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('canhoto: playwright not found: skipped')
  process.exit(0)
}

const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area', ...(url ? { url } : {}) })
const { page: tab } = opened
const WHO = 'average_f'
/** @type {{ file: string, note: string, numbers?: unknown }[]} */
const prints = []
/** @template A, R @param {(arg: A) => R | Promise<R>} fn @param {A} [arg] @returns {Promise<R>} */
const run = (fn, arg) => tab.evaluate(fn, /** @type {A} */ (arg))
/** Lets go of the scripted view (`room.look` holds it, and an eye lowered by more than 4 cm hides the whole own body): one frame of W, as at the start of the script. */
const release = async () => {
  await tab.keyboard.down('KeyW')
  await frames(1)
  await tab.keyboard.up('KeyW')
}
/** Steps the room to the impact of blow `id` (its clip's contact key or impact event, read from the page), the stretch of the blow. @param {string} id */
const toImpact = async (id) => {
  const seconds = await run((who) => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.avatar.fight.phasesOf(who)?.impact ?? 0.3, id)
  await frames(Math.max(1, Math.round(seconds * 60)))
  return seconds
}
/** The knuckle of the hand strike `id` at its contact, in the body frame, per player hand: the mirror check at the end. @type {Record<string, Record<string, number[]>>} */
const knuckles = {}
/** @param {string} file @param {string} note @param {unknown} [numbers] */
const shot = async (file, note, numbers) => {
  await tab.screenshot({ path: join(out, file) })
  prints.push({ file, note, numbers })
  console.log(`canhoto: ${file} — ${note}${numbers ? ` ${JSON.stringify(numbers)}` : ''}`)
}
/** @param {'first' | 'third'} mode */
const camera = async (mode) => {
  await run((m) => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.setCameraMode(m), mode)
  await tab.waitForTimeout(500)
}
const clearDebug = () => run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.setDebugCamera(null))
/** Steps the room `count` frames of 1/60 s in one task (the room held before and after). @param {number} count */
const frames = (count) =>
  run((n) => {
    const room = /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom
    room.resume()
    for (let i = 0; i < n; i++) room.update(1 / 60)
    room.pause()
  }, count)
/** Steps frame by frame until `test` (run in the page) holds, at most `limit` frames; answers the frames stepped. @param {(w: RoomWindow, a: unknown) => boolean} test @param {unknown} arg @param {number} limit */
const framesUntil = (test, arg, limit) =>
  run(
    (/** @type {[string, unknown, number]} */ [source, a, max]) => {
      const w = /** @type {RoomWindow} */ (/** @type {unknown} */ (window))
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
    (/** @type {[string, number, number, number]} */ [who, a, dist, h]) => {
      const w = /** @type {RoomWindow} */ (/** @type {unknown} */ (window))
      const body = w.__mannequin.play.others.find((other) => other.id === who && !other.pair)
      if (!body) throw new Error(`no body ${who}`)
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
    (/** @type {[string, number, number]} */ [who, b, dist]) => {
      const w = /** @type {RoomWindow} */ (/** @type {unknown} */ (window))
      const body = w.__mannequin.play.others.find((other) => other.id === who && !other.pair)
      if (!body) throw new Error(`no body ${who}`)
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
    (/** @type {[string, string]} */ [who, k]) => {
      const w = /** @type {RoomWindow} */ (/** @type {unknown} */ (window))
      const me = w.__mannequin.play.avatar.root.position
      const body = w.__mannequin.play.others.find((other) => other.id === who && !other.pair)
      if (!body) throw new Error(`no body ${who}`)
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
/** Writes `text` (the hand and the blow) on the print. @param {string} text */
const caption = (text) =>
  run((t) => {
    let label = document.getElementById('canhoto-label')
    if (!label) {
      label = document.createElement('div')
      label.id = 'canhoto-label'
      label.style.cssText = 'position:fixed;left:12px;top:12px;padding:6px 12px;background:rgba(0,0,0,.75);color:#fff;font:600 22px monospace;z-index:99999;visibility:visible'
      document.body.appendChild(label)
    }
    label.textContent = t
  }, text)
/**
 * Prints of the moment, the room held: the debug views, then the third and the first person. `tag` is the file's stem.
 * @param {string} tag @param {string} note @param {('side' | 'npcFront' | 'playerFront' | 'top')[]} views @param {unknown} [numbers] @param {boolean} [firstToo] @param {string} [label] written on the print: the hand and the blow
 */
const moment = async (tag, note, views, numbers, firstToo = true, label = note) => {
  await caption(label)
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
    console.log(`canhoto: scenario ${name} failed: ${error instanceof Error ? error.message.split('\n')[0] : error}`)
    prints.push({ file: '', note: `scenario ${name} failed`, numbers: String(error) })
  } finally {
    await clearDebug()
  }
}
/** The player squares up to the body: a jab out of its reach, then close to it, the body's guard up. @param {number} d */
const squareUp = async (d) => {
  await comeAround(0, 3.2, 1.3)
  await frames(2)
  await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.act('jab'))
  await frames(45)
  await comeAround(0, d, 1.3)
  await frames(60)
}
const roll = (/** @type {number | null} */ value) => run((v) => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.setKickRoll(v === null ? null : () => v), value)
/** The hands of the two: the player's and the body's (`right` orthodox, `left` southpaw). @param {'right' | 'left'} player @param {'right' | 'left'} body @param {'fighter' | 'untrained' | 'defensive'} [temperament] */
const hands = async (player, body, temperament = 'untrained') => {
  await run(
    ([p, b, t, who]) => {
      const play = /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play
      play.setHandedness(p)
      play.cast(who, t, 'block', b)
    },
    [player, body, temperament, WHO],
  )
  await frames(240)
  await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.ready())
  await frames(120)
}
/** A debug camera on the two fighters of the bout: `side` across the line between them, `top` from above. @param {'side' | 'top'} kind */
const boutView = (kind) =>
  run((k) => {
    const w = /** @type {RoomWindow} */ (/** @type {unknown} */ (window))
    const [a, b] = w.__mannequin.play.bout.fighters.map((f) => f.place)
    const ax = b.x - a.x
    const az = b.z - a.z
    const length = Math.hypot(ax, az) || 1
    const mx = (a.x + b.x) / 2
    const mz = (a.z + b.z) / 2
    w.__testRoom.setDebugCamera(k === 'top' ? { position: [mx, 4, mz + 0.3], target: [mx, 0.9, mz], fov: 45 } : { position: [mx - (az / length) * 3, 1.2, mz + (ax / length) * 3], target: [mx, 1.0, mz], fov: 50 })
  }, kind)

const NAMES = /** @type {const} */ ({ right: 'destro', left: 'canhoto' })
/** @type {[('right' | 'left'), ('right' | 'left')][]} */
const PAIRS = [['right', 'left'], ['left', 'right']]

try {
  await run(() => {
    const w = /** @type {RoomWindow} */ (/** @type {unknown} */ (window))
    const canvas = document.querySelector('canvas')
    for (const element of document.body.querySelectorAll('*')) if (canvas && element !== canvas && !element.contains(canvas)) /** @type {HTMLElement} */ (element).style.visibility = 'hidden'
    if (w.__testRoom.paused) w.__testRoom.resume()
    w.__testRoom.environment.set({ nightFactor: 0, rain: 0, windX: 0, windZ: 0, windSpeed: 0, gust: 0, wetness: 0 })
  })
  await tab.waitForTimeout(1500)
  await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__testRoom.bench('mannequin_area')?.act('play'))
  await run(async () => {
    const play = /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play
    for (let i = 0; i < 600 && play.status.includes('montando'); i++) await new Promise((resolve) => setTimeout(resolve, 50))
    await play.ready()
  })
  await tab.keyboard.down('KeyW')
  await tab.waitForTimeout(250)
  await tab.keyboard.up('KeyW')
  // nobody but the woman fights: the others stay out of it
  await run(() => {
    const play = /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play
    for (const other of play.others) if (!other.pair) play.cast(other.id, other.id === 'average_f' ? 'fighter' : 'untrained', 'block')
  })
  await frames(900)
  const reach = await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.strikeReach('jab'))
  const near = reach - 0.1
  console.log(`canhoto: the jab reaches ${reach.toFixed(2)} m; the player stands ${near.toFixed(2)} m from the body`)

  // ---- 1. the guards side by side: the player and the body face to face, the right-handed against the left-handed and the other way round ------------------------------------------------
  for (const [player, body] of PAIRS) {
    await scenario(`guardas-${NAMES[player]}-${NAMES[body]}`, async () => {
      await hands(player, body, 'fighter')
      await squareUp(near + 0.35)
      await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.avatar.guard(true))
      await frames(60)
      const lead = await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.npcOf('average_f').leadSide)
      await moment(`guardas-${NAMES[player]}-${NAMES[body]}`, `the guards: the player ${NAMES[player]}, the body ${NAMES[body]} (lead ${lead})`, ['top', 'side', 'npcFront'], { player, body, lead }, true, `jogador ${NAMES[player].toUpperCase()} x corpo ${NAMES[body].toUpperCase()} | guarda`)
      await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.avatar.guard(false))
      await frames(120)
    })
  }

  // ---- 2. the jab and the cross of each: the body takes it (untrained), 0.3 s after the throw ------------------------------------------------------------------------------------------------
  for (const [strike, label] of /** @type {const} */ ([['jab', 'jab'], ['punch_right', 'direto'], ['hook', 'gancho'], ['uppercut', 'uppercut']])) {
    for (const player of /** @type {const} */ (['right', 'left'])) {
      await scenario(`${label}-${NAMES[player]}`, async () => {
        await hands(player, player === 'right' ? 'left' : 'right')
        await comeAround(0, near, 1.1)
        await frames(60)
        await release()
        const hand = await run((id) => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.avatar.fight.fistOf(id)?.hand, strike)
        ;(knuckles[strike] ??= {})[player] = await run((id) => Array.from(/** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.avatar.fight.fistOf(id)?.knuckle ?? []), strike)
        await run((id) => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.act(id), strike)
        const impact = await toImpact(strike)
        await moment(`${label}-${NAMES[player]}`, `the ${label} of the ${NAMES[player]} player at the impact, ${impact.toFixed(2)} s after it is thrown (the ${hand} hand)`, ['top', 'side'], { hand }, true, `${NAMES[player].toUpperCase()} | ${label} | mao ${hand === 'L' || hand === 'left' ? 'esquerda' : 'direita'}`)
        await frames(240)
      })
    }
  }

  // ---- 3. the roundhouse kick of each ---------------------------------------------------------------------------------------------------------------------------------------------------
  for (const player of /** @type {const} */ (['right', 'left'])) {
    await scenario(`circular-${NAMES[player]}`, async () => {
      await hands(player, player === 'right' ? 'left' : 'right')
      await roll(0.99)
      await comeAround(0, 1.0, 1.1)
      await frames(60)
      await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.kick('round'))
      const leg = await run(() => {
        const avatar = /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.avatar
        return avatar.fight.strike
      })
      if (leg) await toImpact(leg)
      await moment(`circular-${NAMES[player]}`, `the roundhouse kick of the ${NAMES[player]} player at the impact (${leg})`, ['top', 'side'], { clip: leg }, true, `${NAMES[player].toUpperCase()} | chute circular | ${leg}`)
      await roll(null)
      await frames(180)
    })
  }

  // ---- 3b. the front kick and the shove of each ------------------------------------------------------------------------------------------------------------------------------------------
  for (const player of /** @type {const} */ (['right', 'left'])) {
    await scenario(`frontal-${NAMES[player]}`, async () => {
      await hands(player, player === 'right' ? 'left' : 'right')
      await roll(0.99)
      await comeAround(0, 1.0, 1.1)
      await frames(60)
      await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.kick('front'))
      const leg = await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.avatar.fight.strike)
      if (leg) await toImpact(leg)
      await moment(`frontal-${NAMES[player]}`, `the front kick of the ${NAMES[player]} player at the impact (${leg})`, ['top', 'side'], { clip: leg }, true, `${NAMES[player].toUpperCase()} | chute frontal | ${leg}`)
      await roll(null)
      await frames(180)
    })
    await scenario(`empurrao-${NAMES[player]}`, async () => {
      await hands(player, player === 'right' ? 'left' : 'right')
      await comeAround(0, near, 1.3)
      await frames(60)
      await release()
      await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.shove({ impulse: 30 }))
      await frames(Math.round(0.25 * 60))
      await moment(`empurrao-${NAMES[player]}`, `the shove of the ${NAMES[player]} player`, ['top', 'side'], undefined, true, `${NAMES[player].toUpperCase()} | empurrao com as duas maos`)
      await frames(300)
    })
  }

  // ---- 3c. the aim: high, straight and low (the player looks at the head, the chest, the belly), the jab of each hand ---------------------------------------------------------------------
  for (const player of /** @type {const} */ (['right', 'left'])) {
    for (const [aim, h] of /** @type {const} */ ([['alta', 1.65], ['reta', 1.3], ['baixa', 0.95]])) {
      await scenario(`mira-${aim}-${NAMES[player]}`, async () => {
        await hands(player, player === 'right' ? 'left' : 'right')
        await comeAround(0, near, h)
        await frames(60)
        await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.act('jab'))
        await toImpact('jab')
        await moment(`mira-${aim}-${NAMES[player]}`, `the jab of the ${NAMES[player]} player aimed ${aim}`, ['side'], { aim, h }, true, `${NAMES[player].toUpperCase()} | jab mira ${aim.toUpperCase()}`)
        await frames(240)
      })
    }
  }

  // ---- 3d. walking in guard, each hand ----------------------------------------------------------------------------------------------------------------------------------------------------
  for (const player of /** @type {const} */ (['right', 'left'])) {
    await scenario(`andando-${NAMES[player]}`, async () => {
      await hands(player, 'right')
      await comeAround(0, 4.5, 1.3)
      await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.avatar.guard(true))
      await tab.keyboard.down('KeyW')
      await frames(40)
      await moment(`andando-${NAMES[player]}`, `walking, ${NAMES[player]}`, ['side'], undefined, true, `${NAMES[player].toUpperCase()} | andando em guarda`)
      await tab.keyboard.up('KeyW')
      await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.avatar.guard(false))
      await frames(120)
    })
  }

  // ---- 3e. a left-handed fighter in guard defending (an adult) against the right-handed player's jab -------------------------------------------------------------------------------------
  await scenario('defesa-canhoto', async () => {
    await hands('right', 'left', 'defensive')
    await squareUp(near + 0.1)
    await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.act('jab'))
    await toImpact('jab')
    await moment('defesa-canhoto', 'the left-handed body defending the right-handed player jab', ['npcFront', 'side'], undefined, true, 'NPC CANHOTO (adulto) defendendo | jogador DESTRO jab')
    await frames(240)
  })

  // ---- 4. a bout of a left-handed fighter against a right-handed one ---------------------------------------------------------------------------------------------------------------------
  await scenario('bout', async () => {
    await run(() => {
      const play = /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play
      play.setHandedness('right')
      play.cast('tall_m', 'fighter', 'block', 'right')
      play.cast('average_f', 'fighter', 'dodge', 'left')
    })
    await frames(600)
    await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.toggleBout())
    await framesUntil((w) => w.__mannequin.play.bout?.stage === 'fighting', null, 3000)
    // the fighters walk to the middle and square up: the prints are of the blows, a few tenths of a second after each one is thrown
    await framesUntil((w) => w.__mannequin.play.bout.fighters.every((f) => f.phase !== 'walk'), null, 3000)
    await camera('third')
    for (let n = 1; n <= 4; n++) {
      const waited = await framesUntil((w) => w.__mannequin.play.bout.fighters.some((f) => f.move !== null), null, 1800)
      if (waited >= 1800) break
      await frames(14)
      const moves = await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.bout.fighters.map((f) => f.move ?? f.phase))
      await caption(`BOUT | NPC average_f CANHOTO x tall_m DESTRO | golpe ${n}: ${moves.join(' / ')}`)
      for (const view of /** @type {const} */ (['side', 'top'])) {
        await boutView(view)
        await tab.waitForTimeout(500)
        await shot(`3a-bout-${n}-${view}.png`, `the bout of a left-handed (average_f) against a right-handed fighter (tall_m), blow ${n} thrown 0.23 s ago, ${view}`, moves)
      }
      await frames(90)
    }
    await clearDebug()
    await run(() => /** @type {RoomWindow} */ (/** @type {unknown} */ (window)).__mannequin.play.toggleBout())
    await frames(60)
  })
  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`canhoto: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  // the mirror in numbers: the knuckle of each hand blow at its contact, the right-handed player's against the left-handed one's with x negated (a southpaw is the mirror image of the orthodox)
  for (const [strike, byPlayer] of Object.entries(knuckles)) {
    const a = byPlayer.right
    const b = byPlayer.left
    if (!a || !b || a.length < 3 || b.length < 3) continue
    const diff = [-b[0], b[1], b[2]].map((v, k) => Number((v - /** @type {number} */ (a[k])).toFixed(4)))
    console.log(`canhoto: mirror ${strike}: destro knuckle ${a.map((v) => v.toFixed(3))} canhoto (x negated) ${[-b[0], b[1], b[2]].map((v) => v.toFixed(3))} difference ${diff}`)
    prints.push({ file: '', note: `mirror of the ${strike} knuckle at the contact: destro against canhoto with x negated`, numbers: { destro: a, canhoto: b, difference: diff } })
  }
  // a run of some scenarios (CT_ONLY) keeps the prints of the others
  const indexFile = join(out, 'index.json')
  /** @type {{ file: string, note: string, numbers?: unknown }[]} */
  const before = existsSync(indexFile) ? JSON.parse(readFileSync(indexFile, 'utf8')) : []
  const names = new Set(prints.map((entry) => entry.file))
  writeFileSync(indexFile, JSON.stringify([...before.filter((entry) => !names.has(entry.file)), ...prints], null, 2))
} finally {
  await opened.browser.close()
}
