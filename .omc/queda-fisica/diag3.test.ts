import { writeFileSync } from 'node:fs'

import { it } from 'vitest'

import { BRACE_KINDS, createActiveFall, getUpStartsOf, skeleton as pure } from '@adatechnology/game-characters'
import type { ActiveFall } from '@adatechnology/game-characters'
import { KIT_WORLD } from '@adatechnology/game-physics'

import { createJoltEngine } from '../../packages/game-physics-jolt/src/index'
import { ground } from '../../packages/game-physics-jolt/tests/scenes'

// arms after the floor (bug 2: arms open up) and the wrists at rest (bug 3: an arm in the air)
const STEP = 1 / 120
const adult = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.75, sex: 'male', age: 30 }))
const starts = getUpStartsOf(adult)
const rows: string[] = []
const ix = (n: string): number => adult.index.get(n)!
const r2 = (v: number): number => Math.round(v * 100) / 100

const run = async (name: string, hit: (f: ActiveFall) => void, seconds = 8, seed = 7): Promise<void> => {
  const engine = await createJoltEngine()
  const world = engine.createWorld(KIT_WORLD)
  ground(world)
  const fall = createActiveFall({ world, skeleton: adult, at: [0, 0], starts, seed })
  hit(fall)
  const posed = pure.createPosedSkeleton(adult)
  let landedAt = -1
  let worstUp = -9
  let worstUpAt = ''
  const trace: string[] = []
  const states: string[] = []
  let restWrist = [0, 0]
  let chestAfter = 0
  let lowChest = 9
  const prev = new Float64Array(adult.count * 4)
  let jump = 0
  let jumpAt = ''
  for (let f = 0; f < 60 * seconds && fall.state !== 'standing' && fall.state !== 'clip' && fall.state !== 'blending'; f++) {
    for (let s = 0; s < 2; s++) {
      fall.beforeStep(STEP)
      world.step(STEP)
    }
    fall.pose(posed)
    if (states[states.length - 1] !== fall.state) states.push(fall.state)
    const y = (n: string): number => posed.position[ix(n) * 3 + 1]!
    const pelvisY = y('pelvis')
    if (landedAt < 0 && pelvisY < 0.45) landedAt = f
    // the hands above the chest when lying: up to the sky
    const chest = Math.max(y('thoracic'), y('pelvis'))
    const up = Math.max(posed.end[ix('wristL') * 3 + 1]!, posed.end[ix('wristR') * 3 + 1]!) - chest
    if (landedAt >= 0 && f - landedAt < 120) {
      if (up > worstUp) {
        worstUp = up
        worstUpAt = `${f - landedAt}f ${fall.state}`
      }
      if ((f - landedAt) % 6 === 0) trace.push(`${f - landedAt}:${fall.state[0]}${r2(up)}`)
    }
    const cy = y('thoracic')
    if (landedAt >= 0 && f - landedAt > 60) { lowChest = Math.min(lowChest, cy); if (cy - lowChest > chestAfter) chestAfter = cy - lowChest }
    if (f > 0) for (let i = 0; i < adult.count; i++) {
      const d = Math.abs(prev[i * 4]! * posed.orientation[i * 4]! + prev[i * 4 + 1]! * posed.orientation[i * 4 + 1]! + prev[i * 4 + 2]! * posed.orientation[i * 4 + 2]! + prev[i * 4 + 3]! * posed.orientation[i * 4 + 3]!)
      const a = (2 * Math.acos(Math.min(1, d)) * 180) / Math.PI
      if (a > jump) { jump = a; jumpAt = `${f}f ${fall.state} ${[...adult.index].find(([, v]) => v === i)?.[0]}` }
    }
    prev.set(posed.orientation)
    if (fall.metrics.restAt < 0 || restWrist[0] === 0) restWrist = [posed.position[ix('wristL') * 3 + 1]!, posed.position[ix('wristR') * 3 + 1]!]
  }
  const m = fall.metrics
  const hd = ix('head')
  const pv = ix('pelvis')
  rows.push(`${name.padEnd(22)} ${m.reaction} first ${m.firstTouch} head ${r2(m.headTouchSpeed)} shift ${r2(m.pelvisShiftM)} rest ${r2(m.restShiftM)} lie(head-pelvis x,z) ${r2(posed.position[hd * 3]! - posed.position[pv * 3]!)},${r2(posed.position[hd * 3 + 2]! - posed.position[pv * 3 + 2]!)} pelvisY ${r2(posed.position[pv * 3 + 1]!)} chestLift ${r2(chestAfter)} maxJump ${Math.round(jump)} at ${jumpAt}`)
  rows.push(`${''.padEnd(22)} states ${states.join('>')} | hand above chest after landing: worst ${r2(worstUp)} at ${worstUpAt} | wrist y at rest L ${r2(restWrist[0]!)} R ${r2(restWrist[1]!)} | ${trace.join(' ')}`)
  fall.dispose()
  world.dispose()
}

it('diag3', async () => {
  const only = process.env.QF_ONLY ?? ''
  for (const st of starts) {
    const p = st.start
    const y = (n: string): number => p.position[ix(n) * 3 + 1]!
    rows.push(`start ${st.id}: wrist end y L ${r2(p.end[ix('wristL') * 3 + 1]!)} R ${r2(p.end[ix('wristR') * 3 + 1]!)} chest ${r2(y('thoracic'))} pelvis ${r2(y('pelvis'))}`)
  }
  const want = (k: string): boolean => !only || only.split(',').includes(k)
  if (want('push')) {
    for (const kind of BRACE_KINDS) await run(`fwd ${kind}`, (f) => f.push([0, 0, kind === 'knees' ? 70 : 160], true, kind))
    await run('back cons', (f) => f.push([0, 0, -160], true))
    await run('left cons', (f) => f.push([160, 0, 0], true))
    await run('right cons', (f) => f.push([-160, 0, 0], true))
    await run('back limp', (f) => f.push([0, 0, -160], false))
    await run('left limp', (f) => f.push([160, 0, 0], false))
    await run('right limp', (f) => f.push([-160, 0, 0], false))
  }
  if (want('sweep')) for (const from of ['behind', 'left', 'right'] as const) { await run(`sweep ${from} cons`, (f) => f.sweep(from, true)); await run(`sweep ${from} limp`, (f) => f.sweep(from, false)) }
  if (want('faint')) for (const seed of [1, 2, 3, 4, 5, 6]) await run(`faint s${seed}`, (f) => f.faint(), 6, seed)
  if (want('winded')) for (const seed of [1, 2, 3]) await run(`winded s${seed}`, (f) => f.winded(), 6, seed)
  if (want('blast')) { await run('blast 2kg 1m', (f) => void f.blast({ point: [0, 0.3, -1], energy: 0, tnt: 2, radius: 30 })); await run('blast 2kg 1m cons', (f) => void f.blast({ point: [0, 0.3, -1], energy: 0, tnt: 2, radius: 30 }, { conscious: true })) }
  if (want('die')) await run('rise and die', (f) => f.riseAndDie(), 16)
  writeFileSync(new URL(`./diag3${only ? '-' + only.replace(/,/g, '-') : ''}.log`, import.meta.url), rows.join('\n') + '\n')
}, 900_000)
