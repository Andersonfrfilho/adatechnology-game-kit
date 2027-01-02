import { undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { describe, expect, it } from 'vitest'

import { CELL, CROWD_PHYSICS_DEFAULTS, STATE, SWARM_PHASE, SWARM_TOWER_DEFAULTS, createCrowd, createNavGrid } from '../src'
import type { CrowdPack, CrowdTarget } from '../src'

const STEP = 1 / 60
const SILL = 3.9
/** A pack at a run at whoever is behind a wall of six metres, with a tower to make up to a sill. */
const siege = (count: number, each: (crowd: ReturnType<typeof createCrowd>, seconds: number) => void, seconds = 60) => {
  const grid = createNavGrid({ size: 60 })
  grid.fillRect(-8, -0.1, 8, 0.1, CELL.SOLID, 6)
  const state = { x: 0, z: -1.2, y: SILL - 0.9, floor: 1, alive: true, turned: false, crouch: false, bleeding: 0, scentTimer: 0, screamBoost: 0, grabbedBy: -1, blind: 0, burnTimer: 0, yaw: 0 }
  const target = { state, grab() {}, hurt() {}, knock() {}, release() {} } as unknown as CrowdTarget
  const crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: true }) as unknown as CrowdPack, seed: 3, capacity: 64, target, grid, hunt: { always: true }, physics: { ...CROWD_PHYSICS_DEFAULTS, worker: 'off' } })
  const { store } = crowd
  for (let n = 0; n < count; n++) {
    const i = crowd.spawn(((n % 7) - 3) * 0.9, 5 + Math.floor(n / 7) * 1.1, crowd.typeIndex('runner'), { age: 'recent' })
    store.state[i] = STATE.CHASE
    store.yaw[i] = store.renderYaw[i] = Math.PI
  }
  crowd.swarms.open({ x: 0, z: 0.1, nx: 0, nz: 1, y: 0, top: SILL, half: 5 }, { bodies: count })
  const left: { why: string; y: number }[] = []
  crowd.on('swarm', ({ agent, why, y }) => {
    left.push({ why, y })
    // in: the host takes it
    if (why === 'top') tops.push(agent)
  })
  const tops: number[] = []
  for (let k = 0; k < seconds / STEP; k++) {
    crowd.update(STEP)
    for (const i of tops.splice(0).sort((a, b) => b - a)) crowd.remove(i)
    each(crowd, k * STEP)
  }
  return { crowd, left }
}

describe('a pack at the foot of a wall somebody is over', () => {
  it('goes up on itself and in, nobody put anywhere at a blow', () => {
    let [most, highest, leap] = [0, 0, 0]
    const was = new Map<number, readonly number[]>()
    const onBefore = new Set<number>()
    const { left } = siege(35, ({ store, swarms }) => {
      let on = 0
      for (let i = 0; i < store.n; i++) {
        const id = store.identity[i]!
        const now = [store.x[i]!, store.y[i]!, store.z[i]!]
        const before = was.get(id)
        if (swarms.phase[i]! > 0) {
          on++
          highest = Math.max(highest, store.y[i]!)
          // (one that got up did so a step from where it lay)
          if (before && onBefore.has(id)) leap = Math.max(leap, Math.hypot(...now.map((v, c) => v - before[c]!)))
        }
        was.set(id, now)
        if (swarms.phase[i]! > 0) onBefore.add(id)
        else onBefore.delete(id)
      }
      most = Math.max(most, on)
    })
    expect(most).toBeGreaterThan(15)
    expect(highest).toBeGreaterThan(SILL - 1.5)
    expect(left.filter(({ why }) => why === 'top').length).toBeGreaterThan(2)
    expect(leap / STEP).toBeLessThan(SWARM_TOWER_DEFAULTS.pace[1] + 0.1)
  }, 30_000)

  it('comes down where its foot is shot away, falls for as long as it is high, and goes up again', () => {
    let [fell, landed, after] = [0, 0, 0]
    const falling = new Map<number, number>()
    siege(35, (crowd, seconds) => {
      const { store, swarms } = crowd
      if (Math.abs(seconds - 25) < STEP / 2) for (let i = store.n - 1; i >= 0; i--) if (swarms.phase[i] === SWARM_PHASE.HOLDS && store.y[i]! < 0.2) crowd.kill(i)
      for (let i = 0; i < store.n; i++) {
        const id = store.identity[i]!
        if (seconds >= 25 && store.state[i] === STATE.AIRBORNE && !falling.has(id)) {
          falling.set(id, store.y[i]!)
          fell++
        }
        if (falling.has(id) && store.y[i]! < 0.7 && store.state[i] !== STATE.AIRBORNE) {
          falling.delete(id)
          landed++
        }
      }
      if (seconds > 55) after = Math.max(after, swarms.phase.slice(0, store.n).filter((phase) => phase === SWARM_PHASE.HOLDS).length)
    })
    expect(fell).toBeGreaterThan(5)
    expect(landed).toBeGreaterThan(5)
    expect(after).toBeGreaterThan(4)
  }, 30_000)

  it('leaves nobody on it when it is taken away', () => {
    const { crowd } = siege(20, () => {}, 20)
    crowd.swarms.close(crowd.swarms.list[0]!)
    crowd.update(STEP)
    expect(Math.max(...crowd.swarms.phase)).toBe(0)
  }, 30_000)
})
