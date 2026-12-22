// The falls of the street (owner, 2026-12-21): "meu personagem correndo e trombando não está caindo, mas os outros sim"; "quando eles caem, pessoas atravessam parte deles"; "quando ele sobe,
// totalmente pisca e teletransporta para um local perto de onde caiu". Recorded in the browser (CLAUDE.md §5) and measured:
//   measure: the player running (Shift+W) at walkers, head on and into their backs, many times: what the flow read (the player's outcome, its energy) and what the room did with it (pushPlayer's answer, down or not);
//   player:  the player running into a walker until it goes down, first and third person;
//   lying:   a body down on a street of walkers from above, the walkers stepping round it (and the deepest any went into it, cm);
//   rise:    a walker getting up, its pelvis as drawn frame by frame through the end of the getting up (the largest leap a frame, cm);
//   turn:    a walker run into from behind, the frames around lying → getting up one by one, first and third person, its drawn pelvis (the largest leap from one print to the next, cm);
//   jump:    the player running and jumping into the pressed crowd, from the side: the frames its axis is inside a drawn body;
//   surprise: "cai se pego de surpresa": the player running backwards (Shift+S facing away) into a walker falls, running at it head on (Shift+W) it stumbles; first and third person, and the rate;
//   avatarRise: the player getting up after a fall, its pelvis as drawn frame by frame (no slide back to where it fell: the most a frame and a second later, cm).
// Prints go to .omc/multidao-quedas/shots (or MULTIDAO_OUT/shots), the numbers to shots/index.json. Phases: MULTIDAO_PHASES=measure,player,lying,rise,turn,jump,surprise,avatarRise (default all).
// Run: node build.mjs && node multidao-quedas.mjs. File:// with the network blocked.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const root = process.env.MULTIDAO_OUT ?? join(here, '../../.omc/multidao-quedas')
const out = join(root, 'shots')
const phases = new Set((process.env.MULTIDAO_PHASES ?? 'measure,player,lying,rise,turn,jump,surprise,avatarRise').split(','))
if (!existsSync(page)) {
  console.log('multidao-quedas: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('multidao-quedas: playwright not found: skipped')
  process.exit(0)
}

const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area' })
const { page: tab } = opened
/** @type {{ file: string, note: string, numbers?: unknown }[]} */
const prints = []
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)
/** @param {string} file @param {string} note @param {unknown} [numbers] */
const shot = async (file, note, numbers) => {
  await tab.screenshot({ path: join(out, file) })
  prints.push({ file, note, numbers })
  console.log(`multidao-quedas: ${file} — ${note}${numbers ? ` ${JSON.stringify(numbers)}` : ''}`)
}
const pause = () => run(() => /** @type {any} */ (window).__testRoom.pause())
const resume = () => run(() => /** @type {any} */ (window).__testRoom.resume())
/** @param {'first' | 'third'} mode */
const camera = async (mode) => {
  await run((m) => /** @type {any} */ (window).__testRoom.setCameraMode(m), mode)
  await tab.waitForTimeout(500)
}
const clearDebug = () => run(() => /** @type {any} */ (window).__testRoom.setDebugCamera(null))
const frames = async () => {
  await run(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(undefined)))))
  await tab.waitForTimeout(250)
}
/** @param {[number, number, number]} position @param {[number, number, number]} target @param {number} [fov] */
const debugCamera = async (position, target, fov = 55) => {
  await run(([p, t, f]) => /** @type {any} */ (window).__testRoom.setDebugCamera({ position: p, target: t, fov: f }), [position, target, fov])
  await frames()
}
/** Waits for `test` (run in the page each frame) and holds the room there. @param {(...args: any[]) => any} test @param {any} [arg] @param {number} [timeout] */
const until = (test, arg, timeout = 60000) =>
  tab.waitForFunction(
    (/** @type {[string, unknown]} */ [source, a]) => {
      const w = /** @type {any} */ (window)
      // eslint-disable-next-line no-new-func
      if (!new Function('w', 'a', `return (${source})(w, a)`)(w, a)) return false
      w.__testRoom.pause()
      return true
    },
    [test.toString(), arg],
    { timeout, polling: 'raf' },
  )
const stats = () => run(() => /** @type {any} */ (window).__mannequin.street.stats)
/** @param {number} id */
const walker = (id) => run((i) => /** @type {any} */ (window).__mannequin.street.walker(i), id)
/** @param {number} count @param {[number, number]} centre @param {number} [away] @param {number} [seed] */
const street = async (count, centre, away = 9, seed = 1) => {
  await run(([n, c, a, s]) => {
    const w = /** @type {any} */ (window)
    w.__testRoom.bench('mannequin_area').set('street', String(n))
    w.__mannequin.street.start(n, { seed: s, centre: c })
    w.__testRoom.look([c[0], 1.6, c[1] - 3.5 - a], [c[0], 1.2, c[1]])
  }, [count, centre, away, seed])
  await run(() => /** @type {any} */ (window).__mannequin.street.ready())
}
const CENTRE = /** @type {[number, number]} */ ([0, 14])
/**
 * A street of ten walkers: one (with `heavy` the first of the heaviest kind, `full_m`, else walker 0) on the player's line 1.5 m in front of it walking toward it (`toward`) or away from it, distracted
 * (it does not step aside) or not; the others cross far behind it. The player chases it running (Shift+W) until the flow counts its bump; answers what the flow read and what the room did.
 * With `backwards` the player faces away from it and runs backwards (Shift+S): it does not see it coming.
 * @param {{ toward: boolean, distracted: boolean, offset: number, seed: number, heavy?: boolean, backwards?: boolean }} stage
 */
const runAt = async (stage) => {
  // with `heavy`, the first seed from `seed` whose street has a body of the heaviest kind
  for (let seed = stage.seed; seed < stage.seed + 30; seed++) {
    await street(10, CENTRE, 3, seed)
    if (!stage.heavy || (await run(() => /** @type {any} */ (window).__mannequin.street.flow.agents.some((/** @type {any} */ a) => a.kind.id === 'full_m')))) break
  }
  const target = await run(([cx, cz, st]) => {
    const w = /** @type {any} */ (window)
    const agents = w.__mannequin.street.flow.agents
    const heavy = st.heavy ? agents.findIndex((/** @type {any} */ a) => a.kind.id === 'full_m') : -1
    const chosen = heavy >= 0 ? heavy : 0
    const place = (/** @type {number} */ i, /** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ gx, /** @type {number} */ gz, /** @type {boolean} */ distracted) => {
      const one = agents[i]
      const yaw = Math.atan2(gx - x, gz - z)
      w.__mannequin.street.flow.moveBy(i, x - one.x, z - one.z)
      Object.assign(one, { goal: [gx, gz], yaw, vx: Math.sin(yaw) * one.cruise, vz: Math.cos(yaw) * one.cruise, state: 'walking', hold: 0, held: 0, reaction: null, look: 0, lookAt: null, distracted: distracted ? 1000 : 0, nextRoll: 1000, shift: [0, 0] })
    }
    place(chosen, cx + st.offset, cz - 1.5, cx + st.offset, st.toward ? cz - 30 : cz + 30, st.distracted)
    let k = 0
    for (let i = 0; i < agents.length; i++) if (i !== chosen) place(i, cx + (k % 2 === 0 ? 6 : -6), cz + 3 + 0.8 * k++, cx + (k % 2 === 0 ? -9 : 9), cz + 3 + 0.8 * k, false)
    // what the room did with each push of the street: pushPlayer's answer
    w.__pushes = []
    const play = w.__mannequin.play
    if (!play.__wrapped) {
      const original = play.pushPlayer.bind(play)
      play.pushPlayer = (/** @type {any} */ push) => {
        const kind = original(push)
        w.__pushes.push({ kind, energy: push.energy, base: push.balance?.base })
        return kind
      }
      play.__wrapped = true
    }
    // the speed the flow reads the player at the contact
    const flow = w.__mannequin.street.flow
    const set = flow.setExternal.bind(flow)
    w.__impact = 0
    flow.setExternal = (/** @type {any} */ e) => {
      if (e) w.__impact = Math.max(w.__impact, Math.hypot(e.impact?.[0] ?? e.vx, e.impact?.[1] ?? e.vz))
      set(e)
    }
    return chosen
  }, [CENTRE[0], CENTRE[1], stage])
  await run(([t, back]) => {
    const w = /** @type {any} */ (window)
    w.__chase = t
    w.__chaseBack = back
    if (!w.__chaseLoop) {
      w.__chaseLoop = true
      const go = () => {
        if (w.__chase !== null && !w.__testRoom.paused) {
          const p = w.__testRoom.playerPosition
          const one = w.__mannequin.street.walker(w.__chase)
          // backwards it looks away from the walker (its back to it)
          if (one) w.__testRoom.look([p[0], p[1], p[2]], w.__chaseBack ? [2 * p[0] - one.x, p[1] - 0.25, 2 * p[2] - one.z] : [one.x, p[1] - 0.25, one.z])
        }
        requestAnimationFrame(go)
      }
      requestAnimationFrame(go)
    }
  }, [target, stage.backwards === true])
  await resume()
  const before = (await stats()).flow.playerBumps
  const key = stage.backwards ? 'KeyS' : 'KeyW'
  await tab.keyboard.down('ShiftLeft')
  await tab.keyboard.down(key)
  const reached = await tab.waitForFunction((/** @type {number} */ n) => /** @type {any} */ (window).__mannequin.street.stats.flow.playerBumps > n, before, { timeout: 20000, polling: 'raf' }).then(() => true).catch(() => false)
  await tab.keyboard.up(key)
  await tab.keyboard.up('ShiftLeft')
  await run(() => void (/** @type {any} */ (window).__chase = null))
  await tab.waitForTimeout(1500)
  const seen = await run(() => {
    const w = /** @type {any} */ (window)
    const hit = w.__mannequin.street.stats.bumps.filter((/** @type {any} */ b) => b.b === 'player').pop()
    return { hit, pushes: w.__pushes, impact: w.__impact, down: w.__mannequin.play.playerDown }
  })
  const kind = await run((t) => /** @type {any} */ (window).__mannequin.street.flow.agents[t].kind.id, target)
  return { reached, kind, ...seen }
}

const report = /** @type {Record<string, unknown>} */ ({})
try {
  await run(() => {
    const w = /** @type {any} */ (window)
    const canvas = document.querySelector('canvas')
    const app = document.getElementById('app')
    if (app) for (const element of app.querySelectorAll('*')) if (element !== canvas && !element.contains(canvas)) /** @type {HTMLElement} */ (element).style.visibility = 'hidden'
    if (w.__testRoom.paused) w.__testRoom.resume()
    w.__testRoom.environment.set({ nightFactor: 0, rain: 0, windX: 0, windZ: 0, windSpeed: 0, gust: 0, wetness: 0 })
  })
  await tab.waitForTimeout(1500)
  await run(async () => {
    const w = /** @type {any} */ (window)
    w.__testRoom.bench('mannequin_area').act('play')
    const play = w.__mannequin.play
    for (let i = 0; i < 600 && play.status.includes('montando'); i++) await new Promise((resolve) => setTimeout(resolve, 50))
    await play.ready()
  })
  await camera('third')

  if (phases.has('measure')) {
    // ---- the player running at walkers: head on (distracted: it does not step aside; and not), into their backs
    /** @type {unknown[]} */
    const rows = []
    for (const toward of [true, false]) {
      for (const distracted of toward ? [true, false] : [true]) {
        for (const [k, [offset, heavy]] of /** @type {[number, boolean][]} */ ([[0, false], [0.12, false], [-0.2, false], [0, true], [0.12, true]]).entries()) {
          const seen = /** @type {any} */ (await runAt({ toward, distracted, offset, heavy, seed: 11 + k }))
          const row = { toward, distracted, offset, kind: seen.kind, reached: seen.reached, impact: +seen.impact.toFixed(2), flow: seen.hit ? { kinds: seen.hit.kinds, energies: seen.hit.energies.map((/** @type {number} */ e) => +e.toFixed(3)), closing: +seen.hit.closing.toFixed(2) } : null, room: seen.pushes, down: seen.down }
          rows.push(row)
          console.log(`multidao-quedas: measure ${JSON.stringify(row)}`)
          await run(() => /** @type {any} */ (window).__mannequin.street.stop())
          // up again before the next run
          await tab.waitForFunction(() => /** @type {any} */ (window).__mannequin.play.playerDown === null, null, { timeout: 30000, polling: 'raf' }).catch(() => undefined)
        }
      }
    }
    report.measure = rows
  }

  if (phases.has('player')) {
    // ---- the player running head on into a distracted walker until it goes down: first and third person, the contact and the fall
    for (const mode of /** @type {const} */ (['third', 'first'])) {
      let downAt = null
      for (let attempt = 0; attempt < 6 && downAt === null; attempt++) {
        await camera(mode)
        const seen = /** @type {any} */ (await runAt({ toward: true, distracted: true, heavy: true, offset: 0.05 * attempt, seed: 21 + attempt }))
        if (seen.down) downAt = { attempt, kinds: seen.hit?.kinds, room: seen.pushes }
        else await run(() => /** @type {any} */ (window).__mannequin.street.stop())
      }
      if (!downAt) {
        console.log(`multidao-quedas: the player did not go down in ${mode} person`)
        continue
      }
      for (const [tag, phase] of /** @type {const} */ ([['queda', 'fall'], ['chao', 'lie']])) {
        await until((w, p) => w.__mannequin.play.playerDown === p, phase, 20000).catch(() => undefined)
        if (mode === 'third') {
          const me = await run(() => /** @type {any} */ (window).__testRoom.playerPosition)
          await debugCamera([me[0] + 3.2, 1.6, me[2] - 1.2], [me[0], 0.6, me[2]], 55)
        } else await frames()
        await shot(`01-jogador-cai-${tag}-${mode === 'first' ? '1a' : '3a'}.png`, `the player running into a walker goes down (${phase}), ${mode} person`, downAt)
        await clearDebug()
        await resume()
      }
      await tab.waitForFunction(() => /** @type {any} */ (window).__mannequin.play.playerDown === null, null, { timeout: 30000, polling: 'raf' }).catch(() => undefined)
      await run(() => /** @type {any} */ (window).__mannequin.street.stop())
    }
    await camera('third')
  }

  if (phases.has('lying')) {
    // ---- a body down on a street of 30 walkers, from above: the walkers step round it; the deepest any capsule went into a body down (cm)
    await street(30, CENTRE, 12, 3)
    const ids = await run(([cx, cz]) => {
      const w = /** @type {any} */ (window)
      const flow = w.__mannequin.street.flow
      const near = [...flow.agents].sort((a, b) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz)).slice(0, 2).map((a) => a.id)
      for (const id of near) flow.strike(id, { away: [1, 0], fell: true })
      w.__deepest = 0
      w.__near = new Set()
      const depthIn = (/** @type {any} */ fp, /** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ r) => {
        const bx = fp.to[0] - fp.from[0]
        const bz = fp.to[1] - fp.from[1]
        const l2 = bx * bx + bz * bz
        const t = l2 > 1e-12 ? Math.max(0, Math.min(1, ((x - fp.from[0]) * bx + (z - fp.from[1]) * bz) / l2)) : 0
        return Math.max(0, r + fp.radius - Math.hypot(x - fp.from[0] - bx * t, z - fp.from[1] - bz * t))
      }
      const under = new Set()
      let first = true
      const watch = () => {
        for (const a of flow.agents) {
          if (near.includes(a.id)) continue
          for (const id of near) {
            const fp = flow.footprintOf(id)
            if (!fp) continue
            const d = depthIn(fp, a.x, a.z, a.kind.radius)
            if (first && depthIn(fp, a.x, a.z, a.kind.radius + 0.03) > 0) under.add(a.id)
            if (under.has(a.id)) continue
            if (depthIn(fp, a.x, a.z, a.kind.radius + 0.6) > 0) w.__near.add(a.id)
            w.__deepest = Math.max(w.__deepest, d)
          }
        }
        first = false
        if (w.__mannequin.street.active) requestAnimationFrame(watch)
      }
      requestAnimationFrame(watch)
      return near
    }, CENTRE)
    await resume()
    for (const [k, wait] of [4000, 6000].entries()) {
      await tab.waitForTimeout(wait)
      await pause()
      const one = await walker(ids[0])
      const numbers = await run(() => { const w = /** @type {any} */ (window); return { deepestCm: +(w.__deepest * 100).toFixed(1), near: w.__near.size, trips: w.__mannequin.street.stats.flow.trips } })
      await debugCamera([one.x, 5.5, one.z - 1.2], [one.x, 0, one.z], 60)
      await shot(`02-corpo-no-chao-cima-${k + 1}.png`, `a body down on a street of 30 walkers, from above (${k + 1})`, numbers)
      await debugCamera([one.x + 3.5, 1.7, one.z - 3], [one.x, 0.4, one.z], 55)
      await shot(`02-corpo-no-chao-lado-${k + 1}.png`, `a body down, the walkers going round it, from the side (${k + 1})`, numbers)
      await clearDebug()
      await resume()
    }
    report.lying = await run(() => { const w = /** @type {any} */ (window); return { deepestCm: +(w.__deepest * 100).toFixed(1), near: w.__near.size, trips: w.__mannequin.street.stats.flow.trips } })
    await run(() => /** @type {any} */ (window).__mannequin.street.stop())
  }

  if (phases.has('rise')) {
    // ---- a walker getting up: its drawn pelvis every frame through the end of the getting up (the largest leap a frame and how far from where it rose it stands a second later, cm)
    await street(1, CENTRE, 4, 5)
    const rise = await run(async () => {
      const w = /** @type {any} */ (window)
      const s = w.__mannequin.street
      const agent = s.flow.agents[0]
      Object.assign(agent, { vx: 0, vz: 0, cruise: 0, distracted: 1000, nextRoll: 1000 })
      s.flow.strike(0, { away: [0, 1], fell: true })
      /** @type {number[][]} */
      const trace = []
      let ended = -1
      let wasDown = false
      for (let f = 0; f < 60 * 16; f++) {
        await new Promise((resolve) => requestAnimationFrame(resolve))
        const one = s.walker(0)
        trace.push([one.pelvis[0], one.pelvis[2]])
        if (one.down) wasDown = true
        else if (wasDown && ended < 0) ended = trace.length - 1
        if (ended >= 0 && trace.length > ended + 60) break
      }
      let leap = 0
      for (let k = Math.max(1, ended - 10); k < trace.length; k++) leap = Math.max(leap, Math.hypot(trace[k][0] - trace[k - 1][0], trace[k][1] - trace[k - 1][1]))
      const last = trace[trace.length - 1]
      return { ended, leapCm: +(leap * 100).toFixed(2), driftCm: ended >= 0 ? +(Math.hypot(last[0] - trace[ended][0], last[1] - trace[ended][1]) * 100).toFixed(2) : null }
    })
    report.rise = rise
    console.log(`multidao-quedas: rise ${JSON.stringify(rise)}`)
    const one = await walker(0)
    await pause()
    await debugCamera([one.x + 2.6, 1.4, one.z - 2], [one.x, 0.9, one.z], 50)
    await shot('03-levanta-no-lugar.png', 'a walker up again where it got up', rise)
    await clearDebug()
    await resume()
    await run(() => /** @type {any} */ (window).__mannequin.street.stop())
  }

  if (phases.has('turn')) {
    // ---- "pisca e teletransporta": felled by a runner into its back it falls prone; each frame from the last lying to the getting up
    /** @type {Record<string, unknown>} */
    const turns = {}
    for (const mode of /** @type {const} */ (['third', 'first'])) {
      const tag = mode === 'first' ? '1a' : '3a'
      await camera(mode)
      let id = -1
      for (let attempt = 0; attempt < 8 && id < 0; attempt++) {
        await runAt({ toward: false, distracted: true, offset: 0.03 * attempt, seed: 41 + attempt })
        id = await run(() => /** @type {any} */ (window).__mannequin.street.flow.agents.findIndex((/** @type {any} */ a) => /** @type {any} */ (window).__mannequin.street.walker(a.id).down?.startsWith('shove_fall_prone')))
        if (id < 0) await run(() => /** @type {any} */ (window).__mannequin.street.stop())
      }
      if (id < 0) {
        console.log(`multidao-quedas: no walker fell prone in ${mode} person`)
        continue
      }
      const one = await walker(id)
      if (mode === 'third') await run(([x, z]) => /** @type {any} */ (window).__testRoom.setDebugCamera({ position: [x + 3, 1.3, z], target: [x, 0.4, z], fov: 55 }), [one.pelvis[0], one.pelvis[2]])
      else await run(([x, z]) => { const room = /** @type {any} */ (window).__testRoom; const p = room.playerPosition; room.look([p[0], p[1], p[2]], [x, 0.2, z]) }, [one.pelvis[0], one.pelvis[2]])
      // the pelvis every frame from here to its feet, the room held at the first frame of the getting up
      await run((i) => {
        const w = /** @type {any} */ (window)
        w.__turn = { trace: [], leap: 0, at: '' }
        const s = w.__mannequin.street
        const go = () => {
          const now = s.walker(i)
          if (!now) return
          const last = w.__turn.last
          const d = last ? Math.hypot(now.pelvis[0] - last[0], now.pelvis[2] - last[1]) : 0
          if (d > w.__turn.leap) Object.assign(w.__turn, { leap: d, at: now.down ?? now.state })
          w.__turn.last = [now.pelvis[0], now.pelvis[2]]
          if (now.down) requestAnimationFrame(go)
          else w.__turn.done = true
        }
        go()
      }, id)
      await until((w, i) => w.__mannequin.street.walker(i).down?.endsWith(':lie'), id, 20000)
      await shot(`06-virada-${tag}-0-deitado.png`, `a walker lying after a push from behind, ${mode} person`, { pelvis: (await walker(id)).pelvis })
      await resume()
      await until((w, i) => w.__mannequin.street.walker(i).down?.endsWith(':rise'), id, 20000)
      for (let k = 1; k <= 4; k++) {
        const seen = await walker(id)
        await shot(`06-virada-${tag}-${k}.png`, `getting up, frame ${k}, ${mode} person`, { pelvis: seen.pelvis, down: seen.down })
        await run(() => new Promise((resolve) => { const room = /** @type {any} */ (window).__testRoom; room.resume(); requestAnimationFrame(() => requestAnimationFrame(() => { room.pause(); resolve(undefined) })) }))
      }
      await resume()
      await tab.waitForTimeout(1200)
      await pause()
      await shot(`06-virada-${tag}-5-meio.png`, `half way up, ${mode} person`)
      await resume()
      await tab.waitForFunction(() => /** @type {any} */ (window).__turn.done, null, { timeout: 30000, polling: 'raf' })
      const turn = await run(() => ({ leapCm: +(/** @type {any} */ (window).__turn.leap * 100).toFixed(2), at: /** @type {any} */ (window).__turn.at }))
      turns[tag] = turn
      console.log(`multidao-quedas: turn ${tag} ${JSON.stringify(turn)}`)
      await clearDebug()
      await run(() => /** @type {any} */ (window).__mannequin.street.stop())
    }
    report.turn = turns
  }

  if (phases.has('jump')) {
    // ---- "pulei na multidão espremida e atravessei": running and jumping into the pressed crowd, seen from the side
    await camera('third')
    await run(([x, z]) => {
      const w = /** @type {any} */ (window)
      w.__testRoom.bench('mannequin_area').set('street', 'dense')
      w.__mannequin.street.start(36, { seed: 1, centre: [x, z], pressed: true })
      w.__testRoom.look([x, 1.6, z - 4.5], [x, 1.4, z])
    }, CENTRE)
    await run(() => /** @type {any} */ (window).__mannequin.street.ready())
    await run(([x, z]) => /** @type {any} */ (window).__testRoom.setDebugCamera({ position: [x + 5, 2, z - 1], target: [x, 0.8, z - 0.8], fov: 55 }), CENTRE)
    await run(() => {
      const w = /** @type {any} */ (window)
      w.__inside = { frames: 0, seen: 0, highest: 0, first: null }
      const s = w.__mannequin.street
      const go = () => {
        if (!s.active) return
        const p = w.__testRoom.playerPosition
        const feet = p[1] - 1.6
        w.__inside.seen++
        w.__inside.highest = Math.max(w.__inside.highest, feet)
        for (const agent of s.flow.agents) {
          const drawn = s.walker(agent.id)
          const floor = drawn.down ? s.flow.footprintOf(agent.id) : null
          let near = Math.hypot(drawn.x - p[0], drawn.z - p[2])
          if (floor) {
            const [ax, az] = floor.from
            const bx = floor.to[0] - ax
            const bz = floor.to[1] - az
            const t = Math.max(0, Math.min(1, ((p[0] - ax) * bx + (p[2] - az) * bz) / (bx * bx + bz * bz || 1)))
            near = Math.hypot(p[0] - ax - bx * t, p[2] - az - bz * t)
          }
          if (near < 0.25 && feet < (floor?.height ?? 1.7) - 0.2) {
            w.__inside.frames++
            w.__inside.first ??= { down: drawn.down, state: drawn.state, feet: +feet.toFixed(2), height: floor?.height ?? 1.7, near: +near.toFixed(2) }
          }
        }
        requestAnimationFrame(go)
      }
      go()
    })
    await tab.keyboard.down('ShiftLeft')
    await tab.keyboard.down('KeyW')
    for (let k = 1; k <= 6; k++) {
      await tab.waitForTimeout(k === 1 ? 350 : 250)
      await tab.keyboard.down('Space')
      await tab.waitForTimeout(150)
      await tab.keyboard.up('Space')
      await pause()
      await shot(`07-pulo-na-multidao-${k}.png`, `the player jumping into the pressed crowd, from the side (${k})`, await run(() => /** @type {any} */ (window).__inside))
      await resume()
    }
    await tab.keyboard.up('KeyW')
    await tab.keyboard.up('ShiftLeft')
    await tab.waitForTimeout(3000)
    report.jump = await run(() => /** @type {any} */ (window).__inside)
    console.log(`multidao-quedas: jump ${JSON.stringify(report.jump)}`)
    await clearDebug()
    await run(() => /** @type {any} */ (window).__mannequin.street.stop())
  }

  if (phases.has('surprise')) {
    // ---- "cai se pego de surpresa": backwards into a walker it falls, head on it stumbles (first person: the body faces the view, so Shift+S runs backwards); the rate over a few runs
    await camera('first')
    /** @type {unknown[]} */
    const rows = []
    for (const backwards of [true, false]) {
      for (let k = 0; k < 4; k++) {
        const seen = /** @type {any} */ (await runAt({ toward: true, distracted: true, offset: 0.04 * k, seed: 31 + k, backwards }))
        const row = { backwards, kind: seen.kind, reached: seen.reached, impact: +seen.impact.toFixed(2), flow: seen.hit ? seen.hit.kinds : null, room: seen.pushes, down: seen.down !== null }
        rows.push(row)
        console.log(`multidao-quedas: surprise ${JSON.stringify(row)}`)
        await run(() => /** @type {any} */ (window).__mannequin.street.stop())
        await tab.waitForFunction(() => /** @type {any} */ (window).__mannequin.play.playerDown === null, null, { timeout: 30000, polling: 'raf' }).catch(() => undefined)
      }
    }
    report.surprise = rows
    // the prints: backwards (it goes down) and head on (it stumbles), each held at its moment, in the first person and then over the shoulder
    for (const backwards of [true, false]) {
      for (const mode of /** @type {const} */ (['first', 'third'])) {
        await camera('first')
        await run((b) => {
          const w = /** @type {any} */ (window)
          w.__held = null
          const play = w.__mannequin.play
          // held some frames into the fall (or the stumble), the body on its way
          let into = 0
          const hold = () => {
            if (b ? play.playerDown !== null : play.playerStumble !== null) into++
            if (w.__held === null && into >= (b ? 14 : 10)) {
              w.__held = true
              w.__testRoom.pause()
            } else if (w.__held === null) requestAnimationFrame(hold)
          }
          requestAnimationFrame(hold)
        }, backwards)
        const seen = /** @type {any} */ (await runAt({ toward: true, distracted: true, offset: 0, seed: 31, backwards }))
        const held = await run(() => /** @type {any} */ (window).__held === true)
        if (mode === 'third') {
          await run(() => /** @type {any} */ (window).__testRoom.setCameraMode('third'))
          const me = await run(() => /** @type {any} */ (window).__testRoom.playerPosition)
          await debugCamera([me[0] + 2.8, 1.5, me[2] - 1.4], [me[0], 0.8, me[2]], 55)
        } else await frames()
        const tag = backwards ? 'costas-cai' : 'frente-cambaleia'
        await shot(`04-surpresa-${tag}-${mode === 'first' ? '1a' : '3a'}.png`, `the player running ${backwards ? 'backwards into a walker: down' : 'head on into a walker: stumbles'} (${mode} person)`, { held, flow: seen.hit?.kinds ?? null, room: seen.pushes })
        await clearDebug()
        await resume()
        await run(() => /** @type {any} */ (window).__mannequin.street.stop())
        await tab.waitForFunction(() => /** @type {any} */ (window).__mannequin.play.playerDown === null, null, { timeout: 30000, polling: 'raf' }).catch(() => undefined)
      }
    }
    await camera('third')
  }

  if (phases.has('avatarRise')) {
    // ---- the player getting up: its pelvis as drawn frame by frame from the end of the fall to a second after it is up (no slide back to where it fell), and a print on its feet
    await camera('third')
    const rise = await run(async () => {
      const w = /** @type {any} */ (window)
      const play = w.__mannequin.play
      // a run into a walker from its side (`pure.bumpOf` at 4.5 m/s, the player on one leg): the room's own fall
      const yaw = w.__testRoom.avatar.root.rotation.y
      const kind = play.pushPlayer({ away: [-Math.sin(yaw), -Math.cos(yaw)], energy: 0.9, cause: 'bump', spin: 0, balance: { base: 'one-leg', tiredness: 0 }, give: 1 })
      const pelvisAt = () => {
        const me = w.__testRoom.avatar
        const i = me.skeleton.index.get('pelvis') * 3
        const p = me.drawn.position
        const c = Math.cos(me.root.rotation.y)
        const s = Math.sin(me.root.rotation.y)
        return [me.root.position.x + p[i] * c + p[i + 2] * s, me.root.position.z - p[i] * s + p[i + 2] * c]
      }
      /** @type {number[][]} */
      const trace = []
      let ended = -1
      let wasDown = false
      for (let f = 0; f < 60 * 16; f++) {
        await new Promise((resolve) => requestAnimationFrame(resolve))
        trace.push(pelvisAt())
        if (play.playerDown !== null) wasDown = true
        else if (wasDown && ended < 0) ended = trace.length - 1
        if (ended >= 0 && trace.length > ended + 60) break
      }
      let leap = 0
      for (let k = Math.max(1, ended - 10); k < trace.length; k++) leap = Math.max(leap, Math.hypot(trace[k][0] - trace[k - 1][0], trace[k][1] - trace[k - 1][1]))
      const last = trace[trace.length - 1]
      const p = w.__testRoom.playerPosition
      return { kind, ended, leapCm: +(leap * 100).toFixed(2), driftCm: ended >= 0 ? +(Math.hypot(last[0] - trace[ended][0], last[1] - trace[ended][1]) * 100).toFixed(2) : null, playerOffCm: +(Math.hypot(p[0] - last[0], p[2] - last[1]) * 100).toFixed(2) }
    })
    report.avatarRise = rise
    console.log(`multidao-quedas: avatarRise ${JSON.stringify(rise)}`)
    await pause()
    const me = await run(() => /** @type {any} */ (window).__testRoom.playerPosition)
    await debugCamera([me[0] + 2.6, 1.4, me[2] - 2], [me[0], 0.9, me[2]], 50)
    await shot('05-jogador-levanta-no-lugar.png', 'the player up again where it got up (no slide back)', rise)
    await clearDebug()
    await resume()
  }

  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`multidao-quedas: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, 'index.json'), `${JSON.stringify({ prints, ...report }, null, 2)}\n`)
  console.log(`multidao-quedas: ${prints.length} prints in ${out}`)
} finally {
  await opened.browser.close()
}
