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
//   under:   the player jumps on a walker lying down and is thrown down there as that one starts to get up: it slides off to the floor, it is not taken up (its height, m), first and third person.
// Prints go to .omc/multidao-quedas/shots (or MULTIDAO_OUT/shots), the numbers to shots/index.json. Phases: MULTIDAO_PHASES=measure,player,lying,rise,turn,jump,surprise,avatarRise,under (default all).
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
const phases = new Set((process.env.MULTIDAO_PHASES ?? 'measure,player,lying,rise,turn,jump,surprise,avatarRise,under').split(','))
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
  await tab.screenshot({ path: join(out, file), timeout: 180000 })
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
/** Waits `seconds` of the street's own time (a slow page runs the room in slow motion). @param {number} seconds */
const streetTime = async (seconds) => {
  const from = await run(() => /** @type {any} */ (window).__mannequin.street.flow.time)
  await tab.waitForFunction((/** @type {number} */ t) => /** @type {any} */ (window).__mannequin.street.flow.time >= t, from + seconds, { timeout: 180000, polling: 'raf' })
}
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
      // four times a second: `look` puts the player where it is drawn, behind where it walked to, and every frame that held it in place
      let aimed = 0
      const go = () => {
        if (w.__chase !== null && !w.__testRoom.paused && performance.now() - aimed > 250) {
          aimed = performance.now()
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
  await streetTime(1)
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
    // ---- "pisca e teletransporta": felled by a runner into its back it falls prone; each frame from the last lying to the getting up, the same fall from the side and from the player's eyes
    await camera('third')
    let id = -1
    for (let attempt = 0; attempt < 8 && id < 0; attempt++) {
      const ran = /** @type {any} */ (await runAt({ toward: false, distracted: true, offset: 0.03 * attempt, seed: 41 + attempt }))
      id = await run(() => /** @type {any} */ (window).__mannequin.street.flow.agents.findIndex((/** @type {any} */ a) => /** @type {any} */ (window).__mannequin.street.walker(a.id).down?.match(/^shove_fall_prone:(fall|lie)/)))
      console.log(`multidao-quedas: turn attempt ${attempt} ${JSON.stringify({ reached: ran.reached, kinds: ran.hit?.kinds, id })}`)
      if (id < 0) await run(() => /** @type {any} */ (window).__mannequin.street.stop())
    }
    if (id < 0) throw new Error('turn: no walker fell prone: nothing was measured')
    await pause()
    // the pelvis every frame from here to its feet
    await run((i) => {
      const w = /** @type {any} */ (window)
      w.__turn = { leap: 0, at: '' }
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
    const first = await walker(id)
    const [bx, , bz] = first.pelvis
    const eyes = await run(() => [.../** @type {any} */ (window).__testRoom.playerPosition])
    /** The room held: the frame from the side, then from the player's eyes. @param {string} tag @param {string} note */
    const both = async (tag, note) => {
      const seen = await walker(id)
      const numbers = { pelvis: seen.pelvis.map((/** @type {number} */ v) => +v.toFixed(4)), down: seen.down }
      await debugCamera([bx + 3, 1.3, bz], [bx, 0.4, bz])
      await shot(`06-virada-3a-${tag}.png`, `${note}, from the side`, numbers)
      await debugCamera(/** @type {[number, number, number]} */ (eyes), [bx, 0.2, bz], 75)
      await shot(`06-virada-1a-${tag}.png`, `${note}, from the player's eyes`, numbers)
      await clearDebug()
    }
    await camera('first')
    await resume()
    await until((w, i) => w.__mannequin.street.walker(i).down?.endsWith(':lie'), id, 180000)
    await both('0-deitado', 'a walker lying after a push from behind')
    await resume()
    await until((w, i) => w.__mannequin.street.walker(i).down?.endsWith(':rise'), id, 180000)
    for (let k = 1; k <= 4; k++) {
      await both(String(k), `getting up, print ${k}`)
      await run(() => new Promise((resolve) => { const room = /** @type {any} */ (window).__testRoom; room.resume(); requestAnimationFrame(() => requestAnimationFrame(() => { room.pause(); resolve(undefined) })) }))
    }
    await resume()
    await streetTime(1.2)
    await pause()
    await both('5-meio', 'half way up')
    await resume()
    await tab.waitForFunction(() => /** @type {any} */ (window).__turn.done, null, { timeout: 300000, polling: 'raf' })
    report.turn = await run(() => ({ leapCm: +(/** @type {any} */ (window).__turn.leap * 100).toFixed(2), at: /** @type {any} */ (window).__turn.at }))
    console.log(`multidao-quedas: turn ${JSON.stringify(report.turn)}`)
    await run(() => /** @type {any} */ (window).__mannequin.street.stop())
    await camera('third')
  }

  if (phases.has('jump')) {
    // ---- "pulei na multidão espremida e atravessei": running and jumping into the pressed crowd, seen from the side
    /** @type {Record<string, any>} */
    const jumps = {}
    for (const mode of /** @type {const} */ (['third', 'first'])) {
      const tag = mode === 'first' ? '1a' : '3a'
      // the play mode afresh: a player thrown down before stays lying until it is told to get up
      await run(async () => {
        const play = /** @type {any} */ (window).__mannequin.play
        play.exit()
        play.enter(undefined, { crowd: false })
        await play.ready()
      })
      await camera(mode)
      await run(([x, z]) => {
        const w = /** @type {any} */ (window)
        w.__testRoom.bench('mannequin_area').set('street', 'dense')
        w.__mannequin.street.start(36, { seed: 1, centre: [x, z], pressed: true })
        w.__testRoom.look([x, 1.6, z - 3.8], [x, 1.4, z])
      }, CENTRE)
      await run(() => /** @type {any} */ (window).__mannequin.street.ready())
      await run(() => {
        const w = /** @type {any} */ (window)
        const start = w.__testRoom.playerPosition[1]
        w.__inside = { frames: 0, closest: Infinity, nearest: Infinity, longest: 0, seen: 0, highest: 0, first: null, last: null }
        const s = w.__mannequin.street
        let time = -1
        /** Since when each body has the player in it (s of the street). @type {Map<number, number>} */
        const since = new Map()
        const go = () => {
          if (!s.active) return
          requestAnimationFrame(go)
          // a frame of the room, not of the screen: held for a print, it draws the same one again and again
          if (s.flow.time === time) return
          time = s.flow.time
          const p = w.__testRoom.playerPosition
          const feet = p[1] - start
          // the player's axis over its feet: standing, or down (a ball on the floor)
          const top = w.__mannequin.play.playerDown === null ? 1.5 : 0.3
          w.__inside.seen++
          w.__inside.highest = Math.max(w.__inside.highest, feet)
          for (const agent of s.flow.agents) {
            const drawn = s.walker(agent.id)
            const floor = drawn.down ? s.flow.footprintOf(agent.id) : null
            const height = floor?.height ?? 1.7
            const from = floor?.from ?? [drawn.x, drawn.z]
            const to = floor?.to ?? from
            // how far the player's axis is from the body as drawn: from its feet on the floor to its head, `height` up
            let gap = Infinity
            for (let k = 0; k <= 40; k++) {
              const x = from[0] + ((to[0] - from[0]) * k) / 40 - p[0]
              const z = from[1] + ((to[1] - from[1]) * k) / 40 - p[2]
              const y = (height * k) / 40
              gap = Math.min(gap, Math.hypot(x, z, Math.max(feet + 0.3 - y, 0, y - feet - top)))
              w.__inside.nearest = Math.min(w.__inside.nearest, Math.hypot(x, z))
            }
            w.__inside.closest = Math.min(w.__inside.closest, gap)
            if (gap >= 0.25) since.delete(agent.id)
            else {
              if (!since.has(agent.id)) since.set(agent.id, time)
              w.__inside.longest = Math.max(w.__inside.longest, time - (since.get(agent.id) ?? time))
              w.__inside.frames++
              const now = { time: +time.toFixed(2), id: agent.id, down: drawn.down, state: drawn.state, player: w.__mannequin.play.playerDown, feet: +feet.toFixed(2), height: +height.toFixed(2), gap: +gap.toFixed(2) }
              w.__inside.first ??= now
              w.__inside.last = now
            }
          }
        }
        go()
      })
      // running with the jump held (it jumps again as it lands); a pause lets the keys go, so they are pressed again after each print
      const keys = ['ShiftLeft', 'KeyW', 'Space']
      const press = async () => { for (const key of keys) { await tab.keyboard.up(key); await tab.keyboard.down(key) } }
      await press()
      for (let k = 1; k <= 6; k++) {
        // the first print as it reaches the crowd, the others a third of a second of it apart
        if (k === 1) await tab.waitForFunction(() => /** @type {any} */ (window).__inside.nearest < 0.9, null, { timeout: 30000, polling: 'raf' }).catch(() => undefined)
        else await streetTime(0.25)
        await pause()
        const numbers = await run(() => ({ .../** @type {any} */ (window).__inside }))
        if (mode === 'first') await shot(`07-pulo-1a-${k}.png`, `the player jumping into the pressed crowd, first person (${k})`, numbers)
        else {
          // from the side with the room held only: with the debug camera on the room does not read the keys
          await debugCamera([CENTRE[0] + 5, 2, CENTRE[1] - 1], [CENTRE[0], 0.8, CENTRE[1] - 0.8])
          await shot(`07-pulo-3a-${k}.png`, `the player jumping into the pressed crowd, from the side (${k})`, numbers)
          await clearDebug()
        }
        await resume()
        await press()
      }
      await streetTime(4)
      for (const key of keys) await tab.keyboard.up(key)
      jumps[tag] = await run(() => ({ .../** @type {any} */ (window).__inside, falls: /** @type {any} */ (window).__mannequin.street.stats.flow.falls, bumps: /** @type {any} */ (window).__mannequin.street.stats.flow.playerBumps }))
      console.log(`multidao-quedas: jump ${tag} ${JSON.stringify(jumps[tag])}`)
      await run(() => /** @type {any} */ (window).__mannequin.street.stop())
      await tab.waitForFunction(() => /** @type {any} */ (window).__mannequin.play.playerDown === null, null, { timeout: 30000, polling: 'raf' }).catch(() => undefined)
      if (!(jumps[tag].highest > 0.3)) throw new Error(`jump ${tag}: the player never left the floor (${jumps[tag].highest} m): nothing was measured`)
      if (!(jumps[tag].bumps > 0)) throw new Error(`jump ${tag}: the player never reached the crowd: nothing was measured`)
      // at the ten to twenty frames a second of this page the heels of a falling body touch the player for a frame or two before the box pushes it; staying inside is the defect
      if (jumps[tag].longest > 0.2) throw new Error(`jump ${tag}: ${jumps[tag].longest.toFixed(2)} s inside a drawn body (${jumps[tag].frames} frames)`)
    }
    report.jump = jumps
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

  if (phases.has('under')) {
    // ---- the player down on top of a walker getting up: it slides off to the side and ends on the floor; the walker gets up
    /** @type {Record<string, any>} */
    const under = {}
    for (const mode of /** @type {const} */ (['third', 'first'])) {
      const tag = mode === 'first' ? '1a' : '3a'
      // the play mode afresh: a player thrown down before stays lying until it is told to get up
      await run(async () => {
        const play = /** @type {any} */ (window).__mannequin.play
        play.exit()
        play.enter(undefined, { crowd: false })
        await play.ready()
      })
      await camera(mode)
      await street(1, CENTRE, 4, 5)
      await run(() => {
        const w = /** @type {any} */ (window)
        const s = w.__mannequin.street
        const start = w.__testRoom.playerPosition[1]
        Object.assign(s.flow.agents[0], { vx: 0, vz: 0, cruise: 0, distracted: 1000, nextRoll: 1000 })
        s.flow.strike(0, { away: [1, 0], fell: true })
        w.__under = { on: -1, thrown: -1, highest: 0, late: 0, floorAt: null, feet: 0, down: null, up: false }
        const u = w.__under
        const go = () => {
          if (!s.active) return
          requestAnimationFrame(go)
          const p = w.__testRoom.playerPosition
          const time = s.flow.time
          const one = s.walker(0)
          const mid = one.pelvis
          u.feet = +(p[1] - start).toFixed(3)
          u.down = one.down
          if (u.on < 0 && Math.hypot(mid[0] - p[0], mid[2] - p[2]) < 0.35 && u.feet > 0.15) u.on = time
          if (u.on >= 0 && u.thrown < 0 && one.down?.endsWith(':rise')) {
            const yaw = w.__testRoom.avatar.root.rotation.y
            u.kind = w.__mannequin.play.pushPlayer({ away: [-Math.sin(yaw), -Math.cos(yaw)], energy: 0.9, cause: 'bump', spin: 0, balance: { base: 'one-leg', tiredness: 0 }, give: 1 })
            u.thrown = time
            u.thrownFrom = u.feet
          }
          if (u.thrown < 0) return
          u.highest = Math.max(u.highest, u.feet)
          if (time > u.thrown + 1) u.late = Math.max(u.late, u.feet)
          if (u.feet > 0.03) u.floorAt = null
          else u.floorAt ??= +(time - u.thrown).toFixed(2)
          if (!one.down) u.up = true
        }
        go()
      })
      await resume()
      await tab.waitForFunction(() => /** @type {any} */ (window).__under.down?.endsWith(':lie'), null, { timeout: 60000, polling: 'raf' })
      // a jump away from the hips, across the body
      await run(() => {
        const w = /** @type {any} */ (window)
        const mid = w.__mannequin.street.walker(0).pelvis
        w.__testRoom.look([mid[0], 1.6, mid[2] - 1.6], [mid[0], 1.2, mid[2]])
      })
      await tab.keyboard.down('KeyW')
      await tab.keyboard.down('Space')
      await tab.waitForFunction(() => { const u = /** @type {any} */ (window).__under; return u.on >= 0 || u.down === null }, null, { timeout: 60000, polling: 'raf' })
      await tab.keyboard.up('Space')
      await tab.keyboard.up('KeyW')
      await tab.waitForFunction(() => { const u = /** @type {any} */ (window).__under; return u.thrown >= 0 || u.down === null }, null, { timeout: 60000, polling: 'raf' })
      for (let k = 1; k <= 5; k++) {
        if (k > 1) await streetTime(k === 5 ? 2 : 0.45)
        await pause()
        const numbers = await run(() => ({ .../** @type {any} */ (window).__under }))
        if (mode === 'first') await frames()
        else {
          const [x, , z] = (await walker(0)).pelvis
          await debugCamera([x + 2.6, 1.5, z - 2.4], [x, 0.4, z])
        }
        await shot(`08-em-cima-${tag}-${k}.png`, `the player thrown down on top of a walker getting up, ${mode} person (${k})`, numbers)
        await clearDebug()
        await resume()
      }
      await tab.waitForFunction(() => /** @type {any} */ (window).__under.up, null, { timeout: 60000, polling: 'raf' }).catch(() => undefined)
      const seen = await run(() => ({ .../** @type {any} */ (window).__under }))
      under[tag] = seen
      console.log(`multidao-quedas: under ${tag} ${JSON.stringify(seen)}`)
      await run(() => /** @type {any} */ (window).__mannequin.street.stop())
      if (seen.thrown < 0) throw new Error(`under ${tag}: the player never lay on the body: nothing was measured`)
      if (seen.late > 0.6 || seen.floorAt === null || !seen.up) throw new Error(`under ${tag}: taken up with the body, or one of them never got off (${JSON.stringify(seen)})`)
    }
    report.under = under
  }

  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`multidao-quedas: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, 'index.json'), `${JSON.stringify({ prints, ...report }, null, 2)}\n`)
  console.log(`multidao-quedas: ${prints.length} prints in ${out}`)
} finally {
  await opened.browser.close()
}
