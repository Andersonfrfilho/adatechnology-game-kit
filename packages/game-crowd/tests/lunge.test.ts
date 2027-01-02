import { skeleton } from '@adatechnology/game-characters'
import { undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { describe, expect, it, vi } from 'vitest'

import { CELL, STATE, createCivilians, createCrowd, createNavGrid } from '../src'
import type { CrowdPack, NavGrid } from '../src'

// 5.2 s on a runner, past the 5 s of the default on the slow ones
vi.setConfig({ testTimeout: 20_000 })

const STEP = 1 / 60
const pack = undeadCrowdPack({ limbCombat: true }) as unknown as CrowdPack
const scene = (seed: number, z = 1.7, grid?: NavGrid) => {
  const state = { x: 0, z: 0, y: 0, floor: 0, alive: true, turned: false, crouch: false, bleeding: 0, scentTimer: 0, screamBoost: 0, grabbedBy: -1, blind: 0, burnTimer: 0, yaw: 0 }
  let taken = 0
  const target = { state, grab() { taken++ }, hurt() { taken++ }, knock() {}, release() {} }
  const crowd = createCrowd({ pack, seed, capacity: 16, target, ...(grid ? { grid } : {}), numbers: { attackRange: 0.8, targetBody: 0.22 } })
  const { store } = crowd
  store.state[crowd.spawn(0, z, 0)] = STATE.CHASE
  store.yaw[0] = store.renderYaw[0] = Math.PI
  return { crowd, store, state, get taken() { return taken } }
}
/** From its first lunge on, from 4 m: what `each` does with the second of it. */
const lunges = (seed: number, each: (seconds: number, at: ReturnType<typeof scene>) => void) => {
  const at = scene(seed, 4)
  let was = 0
  let begun = -1
  let fastest = 0
  for (let k = 0; k < 30 / STEP; k++) {
    const { x, z } = { x: at.store.x[0]!, z: at.store.z[0]! }
    at.crowd.update(STEP)
    const now = at.store.lunge[0]!
    if (now > 0 && begun < 0) begun = k * STEP
    if (now > 0) {
      fastest = Math.max(fastest, Math.hypot(at.store.x[0]! - x, at.store.z[0]! - z) / STEP)
      each(now, at)
    }
    if (was > 0 && now === 0) return { begun, fastest, lasted: was, taken: at.taken + (at.store.state[0] === STATE.SWING ? 1 : 0) }
    was = now
    if (at.taken > 0) break
  }
  return null
}

describe('the lunge of the dead', () => {
  const seeds = Array.from({ length: 40 }, (_, k) => k)

  it('some of them throw themselves at whoever stands there, not all, and have hold of them', () => {
    const all = seeds.map((seed) => lunges(seed, () => {})).filter((lunge) => lunge !== null)
    expect(all.length).toBeGreaterThan(8)
    expect(all.length).toBeLessThan(32)
    for (const { taken, lasted, fastest } of all) {
      expect(taken).toBe(1)
      expect(lasted).toBeGreaterThan(skeleton.UNDEAD_LUNGE.reaches - 2 * STEP)
      expect(fastest).toBeGreaterThan(2.5)
      expect(fastest).toBeLessThan(5)
    }
  })

  it('whoever steps aside as it goes is missed: it falls past them and stands still till it is under itself again', () => {
    const all = seeds.map((seed) => lunges(seed, (seconds, { state }) => { if (seconds > skeleton.UNDEAD_LUNGE.goes) state.x = Math.min(1.3, state.x + 4 * STEP) })).filter((lunge) => lunge !== null)
    expect(all.length).toBeGreaterThan(8)
    for (const { taken, lasted } of all) {
      expect(taken).toBe(0)
      expect(lasted).toBeGreaterThan(skeleton.UNDEAD_LUNGE.seconds - 2 * STEP)
    }
  }, 20_000)

  /** How often one kept 1.7 m off tries in six seconds. */
  const tries = (gridOf?: () => NavGrid): number[] =>
    seeds.map((seed) => {
      const { crowd, store } = scene(seed, 1.7, gridOf?.())
      let [count, was] = [0, 0]
      for (let k = 0; k < 6 / STEP; k++) {
        // never let near: it could try the whole time
        if (store.lunge[0] === 0) { store.x[0] = 0; store.z[0] = 1.7 }
        crowd.update(STEP)
        if (store.lunge[0]! > 0 && was === 0) count++
        was = store.lunge[0]!
      }
      crowd.dispose()
      return count
    })

  it('it does not try again at once', () => {
    const all = tries()
    expect(all.filter((count) => count > 0).length).toBeGreaterThan(8)
    expect(Math.max(...all)).toBe(1)
  })

  it('it does not throw itself at a wall with someone behind it', () => {
    const walled = (): NavGrid => {
      const grid = createNavGrid({ size: 64 })
      grid.fillRect(-4, 0.6, 4, 1, CELL.SOLID, 2.5)
      return grid
    }
    expect(Math.max(...tries(walled))).toBe(0)
    // the same ground without the wall
    expect(Math.max(...tries(() => createNavGrid({ size: 64 })))).toBe(1)
  })

  it('a horde round its prey takes turns: one at a time, with a while between two', () => {
    let count = 0
    for (const seed of seeds.slice(0, 12)) {
      const { crowd, store } = scene(seed)
      while (store.n < 14) store.state[crowd.spawn(0, 1.7, 0)] = STATE.CHASE
      const was = new Float32Array(store.n)
      let last = -Infinity
      for (let k = 0; k < 12 / STEP; k++) {
        // all of them at arm's length and a half, ready for it the whole time
        for (let i = 0; i < store.n; i++) {
          if (store.lunge[i]! > 0) continue
          const turn = (i / store.n) * Math.PI * 2
          Object.assign(store.x, { [i]: Math.sin(turn) * 1.8 })
          Object.assign(store.z, { [i]: Math.cos(turn) * 1.8 })
          store.yaw[i] = store.renderYaw[i] = turn + Math.PI
          store.cooldown[i] = 0
        }
        was.set(store.lunge.subarray(0, store.n))
        crowd.update(STEP)
        for (let i = 0; i < store.n; i++) {
          if (!(store.lunge[i]! > 0 && was[i] === 0)) continue
          expect(k * STEP - last).toBeGreaterThan(2.4)
          last = k * STEP
          count++
        }
      }
      crowd.dispose()
    }
    expect(count).toBeGreaterThan(20)
  })

  it('whoever stands behind another of them does not go through it', () => {
    for (const seed of seeds) {
      const { crowd, store } = scene(seed, 1.8)
      const front = crowd.spawn(0, 0.95, 0)
      for (let k = 0; k < 5 / STEP; k++) {
        Object.assign(store.x, { 0: 0, [front]: 0 })
        Object.assign(store.z, { 0: 1.8, [front]: 0.95 })
        crowd.update(STEP)
        expect(store.lunge[0]).toBe(0)
      }
      crowd.dispose()
    }
  })

  it('it throws itself at one of the living too, and catches it in the reach of its hands', () => {
    let caught = 0
    for (const seed of seeds) {
      const grid = createNavGrid({ size: 64 })
      const state = { x: 0, z: 20, y: 0, floor: 0, alive: true, turned: false, crouch: false, bleeding: 0, scentTimer: 0, screamBoost: 0, grabbedBy: -1, blind: 0, burnTimer: 0, yaw: 0 }
      const crowd = createCrowd({ pack, seed, capacity: 2, grid, target: { state, grab() {}, hurt() {}, knock() {}, release() {} } })
      let during = 0
      const people = createCivilians(crowd, { people: [{ id: 'p', home: '' }], buildings: {}, open: { minX: -9, minZ: -9, maxX: 9, maxZ: 9, onReach: () => { if (during > 0) caught++ }, onSick() {} } })
      people.place('p', 0, 0)
      crowd.spawn(0, 1.9, 0)
      crowd.store.yaw[0] = crowd.store.renderYaw[0] = Math.PI
      const [n] = people.list
      for (let k = 0; k < 3 / STEP && n!.state === 'roaming'; k++) {
        Object.assign(n!, { x: 0, z: 0 })
        during = crowd.store.lunge[0]!
        people.update(STEP)
        crowd.update(STEP)
      }
      if (n!.state === 'held') expect(during === 0 || (during > skeleton.UNDEAD_LUNGE.reaches - 2 * STEP && during < skeleton.UNDEAD_LUNGE.misses + STEP)).toBe(true)
    }
    expect(caught).toBeGreaterThan(5)
  })
})
