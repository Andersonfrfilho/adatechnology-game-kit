import { skeleton } from '@adatechnology/game-characters'
import { undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { describe, expect, it } from 'vitest'

import { BALANCE, CELL, CROWD_PHYSICS_DEFAULTS, STATE, createCrowd, createNavGrid } from '../src'
import type { Crowd, CrowdPack, CrowdTarget, NavGrid } from '../src'

const STEP = 1 / 60
const WALL_AT = 4
/** A pack at a run against a wall between them and who they are after, closed at both ends. */
const against = (type: string, high: number, count: number, seconds: number, each: (at: { readonly seconds: number; readonly state: { x: number; z: number }; readonly grid: NavGrid; readonly steps: number; readonly crowd: Crowd }) => void = () => {}, more: (grid: NavGrid) => void = () => {}, seed = 3, shift = 0) => {
  const grid = createNavGrid({ size: 60 })
  const wall = (x0: number, z0: number, x1: number, z1: number, top: number) => grid.fillRect(x0, z0, x1, z1, top > 1.2 ? CELL.SOLID : CELL.LOW_WALL, top)
  wall(-4, WALL_AT - 0.1 + shift, 4, WALL_AT + 0.1 + shift, high)
  for (const side of [-4.2, 4]) wall(side, WALL_AT, side + 0.2, 30, 4)
  more(grid)
  const state = { x: 0, z: 0, y: 0, floor: 0, alive: true, turned: false, crouch: false, bleeding: 0, scentTimer: 0, screamBoost: 0, grabbedBy: -1, blind: 0, burnTimer: 0, yaw: 0 }
  const target = { state, grab() {}, hurt() {}, knock() {}, release() {} } as unknown as CrowdTarget
  const crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: true }) as unknown as CrowdPack, seed, capacity: 64, hunt: { always: true }, target, grid, numbers: { attackRange: 0.8, targetBody: 0.22 }, physics: { ...CROWD_PHYSICS_DEFAULTS, worker: 'off' } })
  const { store } = crowd
  for (let n = 0; n < count; n++) {
    const i = crowd.spawn(((n % 5) - 2) * 1.1, WALL_AT + 4 + Math.floor(n / 5) * 1.2, crowd.typeIndex(type), { age: 'recent' })
    store.state[i] = STATE.CHASE
    store.yaw[i] = store.renderYaw[i] = Math.PI
  }
  const over = new Map<number, number>()
  let [mostSteps, pile, leap] = [0, 0, 0]
  const was = new Float32Array(store.capacity)
  for (let k = 0; k < seconds / STEP; k++) {
    crowd.update(STEP)
    each({ seconds: k * STEP, state, grid, steps: crowd.pileCount(), crowd })
    for (let i = 0; i < store.n; i++) {
      if (store.over[i]! > 0 && !over.has(i)) over.set(i, k * STEP)
      // (who lies is as high as the heap it lies on)
      if (store.balance[i] === BALANCE.STANDING) leap = Math.max(leap, store.y[i]! - was[i]!)
      was[i] = store.y[i]!
    }
    mostSteps = Math.max(mostSteps, crowd.pileCount())
    for (const high of crowd.pile) pile = Math.max(pile, high)
  }
  let across = 0
  for (let i = 0; i < store.n; i++) if (store.z[i]! < WALL_AT - 0.2) across++
  return { over, mostSteps, pile, leap, across }
}

describe('a pack that runs against a wall too high for it', () => {
  it('piles up at its foot until the next get over on their backs', () => {
    const { over, mostSteps, pile, leap, across } = against('runner', 2.7, 30, 40)
    expect(mostSteps).toBeGreaterThan(5)
    expect(pile).toBeGreaterThan(0.9)
    expect(over.size).toBeGreaterThan(4)
    expect(across).toBeGreaterThan(4)
    // it climbs, it does not appear up there
    expect(leap).toBeLessThan(0.1)
  }, 60_000)

  it('never gets over one that is higher than their pile reaches', () => {
    expect(against('runner', 4.5, 30, 20).across).toBe(0)
  }, 60_000)

  it('takes a pack: three do not make a pile', () => {
    expect(against('runner', 2.7, 3, 20).across).toBe(0)
  }, 60_000)

  it('goes up by its hands only where there is a way down the other side, once, and never hangs there', () => {
    const scenes: readonly (readonly [name: string, high: number, more: (grid: NavGrid) => void])[] = [
      ['a wall', 2.1, () => {}], ['a higher one', 2.7, () => {}],
      ['a block too thick to fall over', 2.7, (grid) => grid.fillRect(-4, WALL_AT - 3, 4, WALL_AT, CELL.SOLID, 2.7)],
      ['a wall with another behind it', 2.7, (grid) => grid.fillRect(-4, WALL_AT - 1.2, 4, WALL_AT - 1, CELL.SOLID, 4)],
    ]
    let found = 0
    for (const seed of [3, 7, 11]) for (const [name, high, more] of scenes) {
      const [hangs, drops, was] = [new Map<number, number>(), new Map<number, number>(), new Map<number, number>()]
      let [longest, fastest, hauled] = [0, 0, 0]
      against('runner', high, 30, 20, ({ crowd: { store, hauling } }) => {
        for (let i = 0; i < store.n; i++) {
          const id = store.identity[i]!
          const top = hauling[i]!
          if (top > 0) {
            hauled++
            expect(top, name).toBeLessThanOrEqual(1.5 + 1e-3)
            fastest = Math.max(fastest, Math.abs(store.vy[i]!))
          }
          hangs.set(id, top > 0 ? (hangs.get(id) ?? 0) + STEP : 0)
          longest = Math.max(longest, hangs.get(id)!)
          // it had the top, and is neither over it nor still there
          if ((was.get(id) ?? 0) > 0 && top === 0 && store.over[i] === 0) drops.set(id, (drops.get(id) ?? 0) + 1)
          was.set(id, top)
        }
      }, more, seed)
      expect(longest, name).toBeLessThan((skeleton.UNDEAD_HAUL.from - skeleton.UNDEAD_HAUL.to) / skeleton.UNDEAD_HAUL.pace + skeleton.UNDEAD_HAUL.grips + 0.15)
      expect(fastest, name).toBe(0)
      expect(Math.max(0, ...drops.values()), name).toBeLessThan(3)
      // (between two walls some do find room to come down: not in every pack, one seed in eight finds none)
      if (name === 'a wall with another behind it') {
        found += hauled
        continue
      }
      if (name === 'a block too thick to fall over') expect(hauled, name).toBe(0)
      else expect(hauled, name).toBeGreaterThan(0)
    }
    expect(found).toBeGreaterThan(0)
  }, 60_000)

  it('hangs as far off the wall as its arms have it, wherever the wall is on the grid', () => {
    for (const shift of [0, 0.06, 0.12, 0.18]) {
      const since = new Map<number, number>()
      const off: number[] = []
      let fastest = 0
      const was = new Map<number, number>()
      against('runner', 2.4, 30, 20, ({ crowd: { store, hauling } }) => {
        for (let i = 0; i < store.n; i++) {
          const id = store.identity[i]!
          const isHauling = hauling[i]! > 0
          since.set(id, isHauling ? (since.get(id) ?? 0) + STEP : 0)
          if (isHauling && since.get(id)! > STEP * 1.5) fastest = Math.max(fastest, Math.abs(store.z[i]! - was.get(id)!) / STEP)
          if (since.get(id)! > skeleton.UNDEAD_HAUL.grips) off.push(store.z[i]! - WALL_AT - shift)
          was.set(id, store.z[i]!)
        }
      }, undefined, 3, shift)
      expect(off.length, `${shift}`).toBeGreaterThan(20)
      if (process.env['SHOW']) console.log('OFF', shift, Math.min(...off).toFixed(3), Math.max(...off).toFixed(3), fastest.toFixed(2))
      // (the grid knows where the middle of the wall is to half a cell)
      expect(Math.min(...off), `${shift}`).toBeGreaterThan(skeleton.UNDEAD_HAUL.before - 0.13)
      expect(Math.max(...off), `${shift}`).toBeLessThan(skeleton.UNDEAD_HAUL.before + 0.13)
      expect(fastest, `${shift}`).toBeLessThan(2)
    }
  }, 60_000)

  it('falls beside a prey that has its back to the wall, and does not stay standing in it', () => {
    for (const [off, seed] of [[0.1, 3], [0.5, 7], [0.5, 10]] as const) {
      const inside = new Map<number, number>()
      let longest = 0
      against('runner', 2.1, 30, 20, ({ state, crowd: { store } }) => {
        state.z = WALL_AT - 0.1 - off
        for (let i = 0; i < store.n; i++) {
          const id = store.identity[i]!
          const isIn = store.balance[i] === BALANCE.STANDING && store.y[i]! < 1 && store.z[i]! < WALL_AT - 0.1 && Math.hypot(store.x[i]! - state.x, store.z[i]! - state.z) < 0.3
          inside.set(id, isIn ? (inside.get(id) ?? 0) + STEP : 0)
          longest = Math.max(longest, inside.get(id)!)
        }
      }, undefined, seed)
      expect(longest, `${off} m from it, seed ${seed}`).toBeLessThan(1)
    }
  }, 60_000)

  it('comes down when the wall does, and when who they are after is on their side of it', () => {
    const changes = {
      'the wall falls': (_: { z: number }, grid: NavGrid) => grid.fillRect(-4, WALL_AT - 0.1, 4, WALL_AT + 0.1, CELL.FREE, 0),
      'the prey comes round': (state: { z: number }) => void (state.z = WALL_AT + 14),
    }
    for (const [name, change] of Object.entries(changes)) {
      let changed = -1
      let left = -1
      against('runner', 2.9, 30, 20, ({ seconds, state, grid, steps }) => {
        if (changed < 0 && steps > 2) {
          changed = seconds
          change(state, grid)
        } else if (changed >= 0 && seconds < changed + 1.5) left = steps
      })
      expect(changed, name).toBeGreaterThan(0)
      expect(left, name).toBe(0)
    }
  }, 60_000)

  it('is not what the slow ones do', () => {
    expect(against('walker', 2.7, 30, 20).across).toBe(0)
  }, 60_000)
})
