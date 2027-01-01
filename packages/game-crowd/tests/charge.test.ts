import { skeleton } from '@adatechnology/game-characters'
import { undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { describe, expect, it } from 'vitest'

import { BALANCE, CELL, CROWD_PHYSICS_DEFAULTS, STATE, createCrowd, createNavGrid } from '../src'
import type { CrowdPack, NavGrid } from '../src'

const STEP = 1 / 60
const pack = undeadCrowdPack({ limbCombat: true }) as unknown as CrowdPack
const rules = pack.types.find(({ id }) => id === 'runner')!.traits!.charge!
type Ram = { readonly by: number; readonly away: readonly [number, number]; readonly speed: number; readonly isSquare: boolean; /** How much of the way to the prey it went. */ readonly along: number }
/** A runner that comes straight at whoever stands at the middle from 9 m. */
const scene = (seed: number, grid?: NavGrid) => {
  const state = { x: 0, z: 0, y: 0, floor: 0, alive: true, turned: false, crouch: false, bleeding: 0, scentTimer: 0, screamBoost: 0, grabbedBy: -1, blind: 0, burnTimer: 0, yaw: 0 }
  const rams: Ram[] = []
  const target = { state, grab() {}, hurt() {}, knock() {}, release() {}, rammed(ram: Omit<Ram, 'along'>) {
    const [dx, dz] = [state.x - crowd.store.x[ram.by]!, state.z - crowd.store.z[ram.by]!]
    rams.push({ ...ram, along: (dx * ram.away[0] + dz * ram.away[1]) / Math.hypot(dx, dz) })
  } }
  const crowd = createCrowd({ pack, seed, capacity: 32, target, ...(grid ? { grid } : {}), numbers: { attackRange: 0.8, targetBody: 0.22 }, physics: { ...CROWD_PHYSICS_DEFAULTS, worker: 'off' } })
  const add = (type: string, x: number, z: number): number => {
    const i = crowd.spawn(x, z, crowd.typeIndex(type), { age: 'recent' })
    crowd.store.state[i] = STATE.CHASE
    crowd.store.yaw[i] = crowd.store.renderYaw[i] = Math.PI
    return i
  }
  return { crowd, store: crowd.store, state, rams, add }
}
type Scene = ReturnType<typeof scene>
/** The first charge of a runner from 9 m off: `each` in every step of it, and what came of it once it stands again. */
const charge = (seed: number, each: (seconds: number, at: Scene) => void = () => {}, set: (at: Scene) => void = () => {}, grid?: NavGrid) => {
  const at = scene(seed, grid)
  const { store } = at
  at.add('runner', 0, 9)
  set(at)
  let begun = false
  let braked = 0
  const fell = new Set<number>()
  for (let k = 0; k < 8 / STEP; k++) {
    at.crowd.update(STEP)
    for (let i = 0; i < store.n; i++) if (store.balance[i] === BALANCE.FALLEN) fell.add(i)
    braked = Math.max(braked, store.brake[0]!)
    if (store.charge[0]! > 0) {
      begun = true
      each(store.charge[0]!, at)
    } else if (begun && store.brake[0] === 0) return { ...at, braked, fell }
  }
  return null
}
const seeds = Array.from({ length: 30 }, (_, k) => k)
const all = (...of: [each?: Parameters<typeof charge>[1], set?: Parameters<typeof charge>[2], grid?: NavGrid]) => seeds.map((seed) => charge(seed, ...of)).filter((one) => one !== null)

describe('the charge of a runner', () => {
  it('runs down whoever stands there: some do, not all, in full and at more than a run', () => {
    const charges = all()
    expect(charges.length).toBeGreaterThan(8)
    expect(charges.length).toBeLessThan(30)
    for (const { rams } of charges) {
      expect(rams).toHaveLength(1)
      expect(rams[0]!.isSquare).toBe(true)
      expect(rams[0]!.speed).toBeGreaterThan(5)
      expect(rams[0]!.along).toBeGreaterThan(0.8)
    }
  }, 30_000)

  it('misses whoever steps aside once it is on its way, and takes its two steps to stop past them', () => {
    const charges = all((seconds, { state }) => { if (seconds > rules.warns) state.x = Math.min(1.4, state.x + 4 * STEP) })
    const missed = charges.filter(({ rams }) => rams.length === 0)
    expect(charges.length).toBeGreaterThan(8)
    // (one that begins at 3 m is on them before they are out of the way)
    expect(missed.length / charges.length).toBeGreaterThan(0.6)
    for (const { braked, store } of missed) {
      expect(braked).toBeGreaterThan(skeleton.UNDEAD_BRAKE.seconds - 2 * STEP)
      expect(store.z[0]!).toBeLessThan(-1)
    }
  }, 30_000)

  it('ends against who it ran into, never inside them', () => {
    for (const seed of seeds) {
      const at = scene(seed)
      at.add('runner', 0, 9)
      let nearest = Infinity
      for (let k = 0; k < 8 / STEP; k++) {
        at.crowd.update(STEP)
        if (at.store.brake[0]! > 0 && at.rams.length) nearest = Math.min(nearest, Math.hypot(at.store.x[0]! - at.state.x, at.store.z[0]! - at.state.z))
      }
      expect(nearest, `${seed}`).toBeGreaterThan(0.4)
    }
  }, 30_000)

  it('does not go through a thing that stands in its way', () => {
    for (const seed of seeds) {
      const at = scene(seed)
      at.crowd.setMovables([{ id: 'sofa', minX: -1, minZ: 1.6, maxX: 1, maxZ: 2.4, top: 0.9 }])
      at.add('runner', 0, 9)
      for (let k = 0; k < 6 / STEP; k++) {
        at.crowd.update(STEP)
        if (at.store.charge[0]! > 0 || at.store.brake[0]! > 0) expect(at.store.z[0]! > 2.4 || at.store.z[0]! < 1.6 || Math.abs(at.store.x[0]!) > 1, `${seed}`).toBe(true)
      }
    }
  }, 30_000)

  it('only brushes whoever is half out of its way', () => {
    const charges = all((seconds, { state }) => { if (seconds > rules.warns) state.x = Math.min(0.42, state.x + 3 * STEP) })
    expect(charges.some(({ rams }) => rams.some(({ isSquare }) => !isSquare))).toBe(true)
  }, 30_000)

  it('goes down itself on a wall', () => {
    const grid = createNavGrid()
    // a wall behind the prey, which steps aside
    grid.fillRect(-4, -2, 4, -1.2, CELL.SOLID, 3)
    const charges = all((seconds, { state }) => { if (seconds > rules.warns) state.x = Math.min(1.6, state.x + 5 * STEP) }, () => {}, grid)
    expect(charges.filter(({ rams, fell }) => rams.length === 0 && fell.has(0)).length).toBeGreaterThan(3)
  }, 30_000)

  it('fells the slow one in its way', () => {
    const charges = all(() => {}, (at) => void at.add('walker', 0.1, 2.2))
    expect(charges.filter(({ fell }) => fell.has(1)).length).toBeGreaterThan(3)
  }, 30_000)

  it('of a pack one goes at a time', () => {
    for (const seed of [1, 2, 3, 4]) {
      const at = scene(seed)
      for (let k = 0; k < 12; k++) at.add('runner', (k % 6) - 2.5, 9 + Math.floor(k / 6) * 1.5)
      const begun: number[] = []
      const was = new Float32Array(12)
      for (let f = 0; f < 12 / STEP; f++) {
        // they run after somebody who runs
        at.state.z -= 4.5 * STEP
        at.crowd.update(STEP)
        for (let i = 0; i < 12; i++) {
          if (at.store.charge[i]! > 0 && was[i] === 0) begun.push(f * STEP)
          was[i] = at.store.charge[i]!
        }
      }
      expect(begun.length).toBeGreaterThan(1)
      for (let k = 1; k < begun.length; k++) expect(begun[k]! - begun[k - 1]!).toBeGreaterThan(rules.apart - 2 * STEP)
    }
  }, 30_000)
})
