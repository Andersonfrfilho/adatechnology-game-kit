import { undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { describe, expect, it } from 'vitest'

import { BALANCE, CELL, CROWD_PHYSICS_DEFAULTS, STATE, createCrowd, createNavGrid } from '../src'
import type { CrowdPack, CrowdTarget } from '../src'

const STEP = 1 / 60
const WALL_AT = 4
/** A pack at a run against a wall between them and who they are after, closed at both ends. */
const against = (type: string, high: number, count: number, seconds: number) => {
  const grid = createNavGrid({ size: 60 })
  const wall = (x0: number, z0: number, x1: number, z1: number, top: number) => grid.fillRect(x0, z0, x1, z1, top > 1.2 ? CELL.SOLID : CELL.LOW_WALL, top)
  wall(-4, WALL_AT - 0.1, 4, WALL_AT + 0.1, high)
  for (const side of [-4.2, 4]) wall(side, WALL_AT, side + 0.2, 30, 4)
  const state = { x: 0, z: 0, y: 0, floor: 0, alive: true, turned: false, crouch: false, bleeding: 0, scentTimer: 0, screamBoost: 0, grabbedBy: -1, blind: 0, burnTimer: 0, yaw: 0 }
  const target = { state, grab() {}, hurt() {}, knock() {}, release() {} } as unknown as CrowdTarget
  const crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: true }) as unknown as CrowdPack, seed: 3, capacity: 64, hunt: { always: true }, target, grid, numbers: { attackRange: 0.8, targetBody: 0.22 }, physics: { ...CROWD_PHYSICS_DEFAULTS, worker: 'off' } })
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

  it('is not what the slow ones do', () => {
    expect(against('walker', 2.7, 30, 20).across).toBe(0)
  }, 60_000)
})
