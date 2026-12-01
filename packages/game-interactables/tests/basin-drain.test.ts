import { describe, expect, it } from 'vitest'

import { CLOGGED, createBasinDrain } from '../src/basin-drain'
import type { BasinDrain, BasinDrainState } from '../src/basin-drain'
import type { BasinSpec, DrainSpec, ObjectSpec, World, WorldState } from '../src/types'
import { createWorld } from '../src/world'

const DRAIN: DrainSpec = { weir: 0.06, trap: 0.05, carries: 0.5, siphon: 3, prime: 0.02, refill: 20 }
const BOWL: BasinSpec = { id: 'bowl', from: [-0.12, 0.26, 0], to: [0.12, 0.36, 0.24], shape: 'round', soils: true, drain: DRAIN }
const STILL_LEVEL = DRAIN.weir
const RIM_LEVEL = 0.1
const DT = 1 / 60

/** Runs the drain for `seconds`, keeping every state and the litres that went over the rim. */
const run = (drain: BasinDrain, seconds: number): { states: BasinDrainState[]; spilled: number; swallowed: string[] } => {
  const states: BasinDrainState[] = []
  let spilled = 0
  const swallowed: string[] = []
  for (let t = 0; t < seconds; t += DT) {
    const step = drain.update(DT)
    spilled += step.spilled
    swallowed.push(...step.swallowed)
    states.push(drain.state())
  }
  return { states, spilled, swallowed }
}

const maxLevel = (states: readonly BasinDrainState[]): number => Math.max(...states.map((s) => s.level))
const minLevel = (states: readonly BasinDrainState[]): number => Math.min(...states.map((s) => s.level))

describe('createBasinDrain', () => {
  it('stands still at the weir until something comes', () => {
    const drain = createBasinDrain(BOWL, DRAIN)
    const { states, spilled } = run(drain, 5)
    expect(states.at(-1)?.phase).toBe('still')
    expect(states.at(-1)?.level).toBeCloseTo(STILL_LEVEL, 5)
    expect(spilled).toBe(0)
  })

  it('a flush rises over the weir, primes the siphon, swirls the bowl down under the weir and refills it back', () => {
    const drain = createBasinDrain(BOWL, DRAIN)
    drain.flush(6)
    const { states, spilled } = run(drain, 30)
    expect(maxLevel(states)).toBeGreaterThanOrEqual(STILL_LEVEL + DRAIN.prime - 1e-3)
    expect(states.some((s) => s.phase === 'siphon')).toBe(true)
    expect(Math.max(...states.map((s) => s.swirl))).toBeGreaterThan(0.6)
    expect(minLevel(states)).toBeLessThan(STILL_LEVEL - 0.02)
    expect(spilled).toBe(0)
    expect(states.at(-1)?.phase).toBe('still')
    expect(states.at(-1)?.level).toBeCloseTo(STILL_LEVEL, 3)
  })

  it('the siphon takes what is in the bowl down the trap, swirling', () => {
    const drain = createBasinDrain(BOWL, DRAIN)
    drain.add({ kind: 'feces', kg: 0.2, size: [0.12, 0.035, 0.035] })
    drain.add({ kind: 'paper', kg: 0.008, size: [0.06, 0.03, 0.03] })
    drain.add({ kind: 'object', kg: 0.01, size: [0.03, 0.01, 0.02], objectId: 'coin' })
    drain.flush(6)
    const { states, swallowed } = run(drain, 30)
    expect(states.some((s) => s.contents.some((c) => c.stage === 'going'))).toBe(true)
    expect(states.at(-1)?.contents).toHaveLength(0)
    expect(swallowed).toEqual(['coin'])
    expect(states.at(-1)?.clog).toBe(0)
  })

  it('a thing wider than the trap lodges in it, and the next flush rises over the rim', () => {
    const drain = createBasinDrain(BOWL, DRAIN)
    drain.add({ kind: 'object', kg: 0.3, size: [0.15, 0.08, 0.07], objectId: 'phone_case' })
    drain.flush(6)
    const first = run(drain, 25)
    expect(first.states.at(-1)?.cause).toBe('object')
    expect(first.states.at(-1)?.clog).toBeGreaterThanOrEqual(CLOGGED)
    expect(first.swallowed).toEqual([])
    drain.flush(6)
    const second = run(drain, 10)
    expect(maxLevel(second.states)).toBeCloseTo(RIM_LEVEL, 3)
    expect(second.spilled).toBeGreaterThan(2)
  })

  it('more soft waste than one flush carries packs the trap', () => {
    const drain = createBasinDrain(BOWL, DRAIN)
    for (let i = 0; i < 3; i++) drain.add({ kind: 'feces', kg: 0.2, size: [0.12, 0.035, 0.035] })
    drain.flush(6)
    const { states } = run(drain, 25)
    expect(states.at(-1)?.cause).toBe('packed')
    expect(states.at(-1)?.clog).toBeGreaterThanOrEqual(CLOGGED)
  })

  it('the plunger breaks a packed clog and the high water goes down to the weir', () => {
    const drain = createBasinDrain(BOWL, DRAIN)
    for (let i = 0; i < 3; i++) drain.add({ kind: 'feces', kg: 0.2, size: [0.12, 0.035, 0.035] })
    drain.flush(6)
    run(drain, 25)
    drain.flush(6)
    run(drain, 6)
    expect(drain.state().level).toBeGreaterThan(STILL_LEVEL + 0.02)
    let strokes = 0
    while (drain.state().clog > 0 && strokes < 10) {
      expect(drain.plunge()).toBe(true)
      strokes++
    }
    expect(strokes).toBeLessThanOrEqual(5)
    expect(drain.state().cause).toBe('none')
    const after = run(drain, 20)
    expect(after.states.at(-1)?.level).toBeCloseTo(STILL_LEVEL, 2)
  })

  it('the plunger pulls a lodged thing back up into the bowl instead of through', () => {
    const drain = createBasinDrain(BOWL, DRAIN)
    drain.add({ kind: 'object', kg: 0.3, size: [0.15, 0.08, 0.07], objectId: 'phone_case' })
    drain.flush(6)
    run(drain, 25)
    for (let i = 0; i < 6 && drain.state().clog > 0; i++) drain.plunge()
    const back = drain.state().contents.find((c) => c.objectId === 'phone_case')
    expect(back?.stage).toBe('afloat')
    expect(drain.state().clog).toBe(0)
  })

  it('urine raises the water and goes with the siphon', () => {
    const drain = createBasinDrain(BOWL, DRAIN)
    const before = drain.state().litres
    drain.add({ kind: 'urine', kg: 0.3, litres: 0.3, size: [0.02, 0.02, 0.02] })
    expect(drain.state().litres).toBeCloseTo(before + 0.3, 5)
    run(drain, 10)
    expect(drain.state().contents.some((c) => c.kind === 'urine')).toBe(true)
    drain.flush(6)
    run(drain, 30)
    expect(drain.state().contents).toHaveLength(0)
  })

  it('a flush right after another gives only what the cistern refilled', () => {
    const drain = createBasinDrain(BOWL, DRAIN)
    expect(drain.flush(6)).toBeCloseTo(6)
    run(drain, 5)
    expect(drain.flush(6)).toBeCloseTo(6 * (5 / DRAIN.refill), 1)
  })
})

describe('a basin drain in the world', () => {
  const TOILET: ObjectSpec = { type: 'toilet', basins: [BOWL] }
  const clogged = (world: World): void => {
    const drain = world.drain('toilet', 'bowl')
    if (!drain) throw new Error('the world keeps no drain for the bowl')
    drain.add({ kind: 'object', kg: 0.3, size: [0.15, 0.08, 0.07], objectId: 'phone_case' })
    drain.add({ kind: 'feces', kg: 0.2, size: [0.12, 0.035, 0.035] })
    drain.flush(6)
    run(drain, 25)
  }

  it('is kept by the world: a clogged bowl saved and loaded comes back clogged, with its water and what is in it and stuck in the trap', () => {
    const world = createWorld({ locale: 'en' })
    world.add('toilet', TOILET, { x: 0, y: 0, z: 0, ry: 0 })
    clogged(world)
    const before = world.drain('toilet', 'bowl')?.state()
    expect(before?.clog).toBeGreaterThanOrEqual(CLOGGED)
    expect(before?.contents.some((c) => c.objectId === 'phone_case' && c.stage === 'lodged')).toBe(true)

    const saved = JSON.parse(JSON.stringify(world.serialize())) as WorldState
    const loaded = createWorld({ locale: 'en' })
    loaded.add('toilet', TOILET, { x: 0, y: 0, z: 0, ry: 0 })
    expect(loaded.drain('toilet', 'bowl')?.state().clog).toBe(0)
    loaded.load(saved)
    expect(loaded.drain('toilet', 'bowl')?.state()).toEqual(before)

    // it goes on from there: the next flush rises over the rim, as the saved one would have
    const drain = loaded.drain('toilet', 'bowl') as BasinDrain
    drain.flush(6)
    expect(run(drain, 6).spilled).toBeGreaterThan(0)
  })
})

describe('a still basin drain read every frame', () => {
  it('builds nothing while nothing changes: the same state and the same step come back', () => {
    const drain = createBasinDrain(BOWL, DRAIN)
    drain.add({ kind: 'feces', kg: 0.2, size: [0.12, 0.035, 0.035] })
    run(drain, 2)
    const state = drain.state()
    const step = drain.update(DT)
    expect(drain.update(DT)).toBe(step)
    expect(drain.state()).toBe(state)
    drain.flush(6)
    expect(drain.state()).not.toBe(state)
  })
})
