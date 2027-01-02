import { undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { describe, expect, it } from 'vitest'

import { BALANCE, CELL, CROWD_PHYSICS_DEFAULTS, STATE, createCrowd, createNavGrid } from '../src'
import type { CrowdPack, CrowdTarget } from '../src'

/** Runners at a low wall across their way, each told apart by where it is once it is over: how many fell there, and how many ran over them. */
const atTheWall = (count: number, seconds = 7, stopAt = 0, apart = 1.8) => {
  const grid = createNavGrid({ size: 64 })
  grid.fillRect(-14, 0.05, 14, 0.2, CELL.LOW_WALL, 0.9)
  if (stopAt) grid.fillRect(-14, stopAt, 14, stopAt + 1, CELL.SOLID, 3)
  const state = { x: 0, z: 9, y: 0, floor: 0, alive: true, turned: false, crouch: false, bleeding: 0, scentTimer: 0, screamBoost: 0, grabbedBy: -1, blind: 0, burnTimer: 0, yaw: 0 }
  const crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: true }) as unknown as CrowdPack, seed: 9, capacity: count, hunt: { always: true }, target: { state, grab() {}, hurt() {}, knock() {}, release() {} } as unknown as CrowdTarget, grid, physics: { ...CROWD_PHYSICS_DEFAULTS, worker: 'off' } })
  const { store } = crowd
  for (let n = 0; n < count; n++) store.state[crowd.spawn(((n % 8) - 3.5) * apart, -5 - Math.floor(n / 8) * apart, crowd.typeIndex('runner'), { age: 'recent' })] = STATE.CHASE
  const [ran, fell, leftWhileUp] = [new Set<number>(), new Set<number>(), [] as number[]]
  const rises: { way: number; speed: number; lay: number }[] = []
  const lay = new Float32Array(count)
  let through = 0
  let felledMidway = 0
  const order = { ran: [] as number[], fell: [] as number[] }
  for (let step = 0; step < seconds * 60; step++) {
    const was = Array.from({ length: store.n }, (_, i) => (store.over[i]! > 0 ? store.overWay[i]! : -1))
    const places = Float32Array.from(store.z.subarray(0, store.n))
    const balances = Array.from(store.balance.subarray(0, store.n))
    crowd.update(1 / 60)
    for (let i = 0; i < store.n; i++) if (store.over[i]! > 0 && store.overWay[i]! >= 2 && store.balance[i] !== BALANCE.STANDING && store.balance[i] !== BALANCE.STAGGERING) felledMidway++
    for (let i = 0; i < store.n; i++) {
      if (balances[i] === BALANCE.GETTING_UP && stopAt && Math.abs(store.x[i]!) < 13 && places[i]! < stopAt && store.z[i]! >= stopAt) through++
      if (balances[i] === BALANCE.GETTING_UP && store.balance[i] === BALANCE.STANDING) rises.push({ way: store.riseWay[i]!, speed: Math.hypot(store.vx[i]!, store.vz[i]!), lay: lay[i]! })
      lay[i] = store.balance[i] === BALANCE.FALLEN && store.rolling[i] === 0 ? lay[i]! + 1 / 60 : store.balance[i] === BALANCE.GETTING_UP ? lay[i]! : 0
      if (was[i]! < 0 && store.over[i]! > 0) (store.overWay[i]! >= 2 ? order.ran : order.fell).push(step)
      if (was[i]! < 0 || store.over[i]! > 0) continue
      if (was[i]! >= 2) {
        ran.add(store.identity[i]!)
        leftWhileUp.push(store.balance[i]!, store.z[i]!)
      } else {
        fell.add(store.identity[i]!)
      }
    }
  }
  return { felledMidway, order, ran, fell, leftWhileUp, rises, through }
}

describe('runners at a low wall', () => {
  const { felledMidway, order, ran, fell, leftWhileUp, rises } = atTheWall(64, 9, 0, 0.8)
  it('the first fall over it, and the next run over the ones that lie there', () => {
    expect(ran.size).toBeGreaterThanOrEqual(4)
    expect(fell.size).toBeGreaterThanOrEqual(8)
    expect(Math.min(...order.fell)).toBeLessThan(Math.min(...order.ran))
  })
  it('one alone never goes over it but by falling', () => {
    const alone = atTheWall(1)
    expect(alone.ran.size).toBe(0)
  })
  it('the ones that run over them are on their way still past the wall', () => {
    let up = 0
    for (let n = 0; n < leftWhileUp.length; n += 2) {
      if (leftWhileUp[n] === BALANCE.STANDING) up++
      expect(leftWhileUp[n + 1]).toBeGreaterThan(1)
    }
    // what runs into them does not put them down while they have all fours on it; on landing it may
    expect(felledMidway).toBe(0)
    expect(up).toBeGreaterThanOrEqual(leftWhileUp.length / 4)
  })
  it('the ones that fell are up at a run, in many ways, and none as a slow one', () => {
    expect(rises.length).toBeGreaterThanOrEqual(6)
    for (const { way, speed } of rises) {
      expect(way).toBeGreaterThan(3)
      expect(speed).toBeGreaterThan(2)
    }
    expect(new Set(rises.map(({ way }) => way)).size).toBeGreaterThanOrEqual(4)
  })
  it('a wall ahead stops the one that gets up running', () => {
    const { rises: all, through } = atTheWall(32, 7, 4)
    expect(all.length).toBeGreaterThan(0)
    expect(through).toBe(0)
  })
})
