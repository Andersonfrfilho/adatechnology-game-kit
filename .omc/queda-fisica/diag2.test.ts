import { writeFileSync } from 'node:fs'

import { it } from 'vitest'

import { blastBodySpeed } from '../../packages/game-contracts/src/index'
import { BRACE_KINDS, createActiveFall, getUpStartsOf, skeleton as pure } from '@adatechnology/game-characters'
import type { ActiveFall } from '@adatechnology/game-characters'
import { KIT_WORLD } from '@adatechnology/game-physics'

import { createJoltEngine } from '../../packages/game-physics-jolt/src/index'
import { ground } from '../../packages/game-physics-jolt/tests/scenes'

const STEP = 1 / 120
const adult = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.75, sex: 'male', age: 30 }))
const starts = getUpStartsOf(adult)
const rows: Record<string, unknown>[] = []
const r2 = (v: number): number => Math.round(v * 100) / 100

const run = async (name: string, hit: (f: ActiveFall) => void, seconds = 10): Promise<void> => {
  const engine = await createJoltEngine()
  const world = engine.createWorld(KIT_WORLD)
  ground(world)
  const fall = createActiveFall({ world, skeleton: adult, at: [0, 0], starts, seed: 7 })
  hit(fall)
  const posed = pure.createPosedSkeleton(adult)
  const states: string[] = []
  const jumps: string[] = []
  const prev = new Float64Array(adult.count * 4)
  let had = false
  for (let f = 0; f < 60 * seconds && fall.state !== 'standing'; f++) {
    for (let s = 0; s < 2; s++) {
      fall.beforeStep(STEP)
      world.step(STEP)
    }
    fall.pose(posed)
    if (states[states.length - 1] !== fall.state) states.push(fall.state)
    if (had && (fall.state === 'dying' || fall.state === 'dead') && jumps.length < 40) {
      let w = 0
      let wi = 0
      for (let i = 0; i < adult.count; i++) {
        const d = Math.abs(prev[i * 4]! * posed.orientation[i * 4]! + prev[i * 4 + 1]! * posed.orientation[i * 4 + 1]! + prev[i * 4 + 2]! * posed.orientation[i * 4 + 2]! + prev[i * 4 + 3]! * posed.orientation[i * 4 + 3]!)
        const a = (2 * Math.acos(Math.min(1, d)) * 180) / Math.PI
        if (a > w) {
          w = a
          wi = i
        }
      }
      jumps.push(`${fall.state[1]}${Math.round(w)}${jumps.length < 3 ? [...adult.index].find(([, v]) => v === wi)?.[0] : ''}`)
    }
    prev.set(posed.orientation)
    had = true
  }
  const m = fall.metrics
  const hd = adult.index.get('head')!
  const pv = adult.index.get('pelvis')!
  const lie = [Math.round((posed.position[hd * 3]! - posed.position[pv * 3]!) * 100) / 100, Math.round((posed.position[hd * 3 + 2]! - posed.position[pv * 3 + 2]!) * 100) / 100]
  rows.push({ name, lie, take: Math.round(m.takeoverDeg), jumps: jumps.join(' '), states: states.join('>'), reaction: m.reaction, first: m.firstTouch, head: r2(m.headTouchSpeed), shift: r2(m.pelvisShiftM), rest: r2(m.restShiftM), clip: m.clip, jump: Object.fromEntries(Object.entries(m.jumpDeg).map(([k, v]) => [k, Math.round(v as number)])), pred: r2(m.predictedSpeed), launch: r2(m.launchSpeed), peak: r2(m.peakHeight), land: r2(m.landingDistance) })
  fall.dispose()
  world.dispose()
}

it('diag2', async () => {
  if (process.env.QF_ONLY === 'winded') {
    for (const side of ['L', 'R'] as const) for (const support of [false, true]) await run(`winded ${side} ${support}`, (f) => f.winded({ side, support, hands: 2 }), 5)
    writeFileSync(new URL('./diag2b.log', import.meta.url), rows.map((r) => JSON.stringify(r)).join('\n'))
    return
  }
  if (process.env.QF_ONLY === 'faint') {
    for (const way of ['back', 'L', 'R'] as const) await run(`faint ${way}`, (f) => f.faint(way), 4)
    writeFileSync(new URL('./diag2b.log', import.meta.url), rows.map((r) => JSON.stringify(r)).join('\n'))
    return
  }
  if (process.env.QF_ONLY === 'fwd') {
    for (const kind of BRACE_KINDS) await run(`fwd ${kind}`, (f) => f.push([0, 0, kind === 'knees' ? 70 : 160], true, kind))
    writeFileSync(new URL('./diag2b.log', import.meta.url), rows.map((r) => JSON.stringify(r)).join('\n'))
    return
  }
  if (process.env.QF_ONLY) {
    if (process.env.QF_ONLY === 'die') { await run('rise and die', (f) => f.riseAndDie(), 14); writeFileSync(new URL('./diag2b.log', import.meta.url), rows.map((r) => JSON.stringify(r)).join('\n')); return }
    for (const i of [60, 80, 100]) await run(`knees ${i}`, (f) => f.push([0, 0, i], true, 'knees'))
    for (const i of [100, 160]) await run(`two ${i}`, (f) => f.push([0, 0, i], true, 'two-hands'))
    await run('rise and die', (f) => f.riseAndDie(), 14)
    writeFileSync(new URL('./diag2b.log', import.meta.url), rows.map((r) => JSON.stringify(r)).join('\n'))
    return
  }
  for (const kind of BRACE_KINDS) await run(`fwd ${kind}`, (f) => f.push([0, 0, 160], true, kind))
  await run('fwd auto', (f) => f.push([0, 0, 160], true))
  for (const from of ['behind', 'left', 'right'] as const) {
    await run(`sweep ${from} cons`, (f) => f.sweep(from, true))
    await run(`sweep ${from} limp`, (f) => f.sweep(from, false))
  }
  for (const way of ['back', 'L', 'R'] as const) await run(`faint ${way}`, (f) => f.faint(way))
  await run('winded', (f) => f.winded())
  await run('winded 2 R hand', (f) => f.winded({ hands: 2, side: 'R', support: true }))
  await run('rise and die', (f) => f.riseAndDie(), 14)
  for (const tnt of [0.5, 2, 8]) for (const d of [1, 2.5, 5]) await run(`blast ${tnt}kg ${d}m (chest ${r2(blastBodySpeed(tnt, Math.hypot(d, 0.8), 70))})`, (f) => void f.blast({ point: [0, 0.3, -d], energy: 0, tnt, radius: 30 }), 8)
  writeFileSync(new URL('./diag2.log', import.meta.url), rows.map((r) => JSON.stringify(r)).join('\n'))
}, 600_000)
