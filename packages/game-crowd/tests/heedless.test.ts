import { undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { describe, expect, it } from 'vitest'

import { BALANCE, CELL, CROWD_PHYSICS_DEFAULTS, STATE, createCrowd, createNavGrid } from '../src'
import type { CrowdPack, CrowdTarget } from '../src'

const STEP = 1 / 60
const WALL_AT = 4
/** Twenty at a run with a wall between them and who they are after, for ten seconds. */
const rush = (type: string, high: number) => {
  const grid = createNavGrid({ size: 60 })
  grid.fillRect(-4, WALL_AT - 0.1, 4, WALL_AT + 0.1, high > 1.2 ? CELL.SOLID : CELL.LOW_WALL, high)
  const state = { x: 0, z: 0, y: 0, floor: 0, alive: true, turned: false, crouch: false, bleeding: 0, scentTimer: 0, screamBoost: 0, grabbedBy: -1, blind: 0, burnTimer: 0, yaw: 0 }
  const target = { state, grab() {}, hurt() {}, knock() {}, release() {} } as unknown as CrowdTarget
  const crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: true }) as unknown as CrowdPack, seed: 3, capacity: 32, target, grid, numbers: { attackRange: 0.8, targetBody: 0.22 }, physics: { ...CROWD_PHYSICS_DEFAULTS, worker: 'off' } })
  const { store } = crowd
  for (let n = 0; n < 20; n++) {
    const i = crowd.spawn(((n % 5) - 2) * 1.1, WALL_AT + 6 + Math.floor(n / 5) * 1.2, crowd.typeIndex(type), { age: 'recent' })
    store.state[i] = STATE.CHASE
    store.yaw[i] = store.renderYaw[i] = Math.PI
  }
  const [over, fell] = [new Map<number, number>(), new Set<number>()]
  let [mostDown, highest, leap] = [0, 0, 0]
  const was = new Map<number, readonly [number, number]>()
  // how far each one over the wall came down at every step of each of its falls
  const drops: number[][] = []
  const [heights, falling] = [new Map<number, number>(), new Map<number, number[]>()]
  for (let k = 0; k < 10 / STEP; k++) {
    crowd.update(STEP)
    let down = 0
    for (let i = 0; i < store.n; i++) {
      const [x, z] = was.get(i) ?? [store.x[i]!, store.z[i]!]
      if (store.over[i]! > 0) leap = Math.max(leap, Math.hypot(store.x[i]! - x, store.z[i]! - z))
      was.set(i, [store.x[i]!, store.z[i]!])
      const drop = (heights.get(i) ?? store.y[i]!) - store.y[i]!
      heights.set(i, store.y[i]!)
      if (store.over[i]! > 0 && drop > 0) {
        if (!falling.has(i)) falling.set(i, drops[drops.push([]) - 1]!)
        falling.get(i)!.push(drop)
      } else falling.delete(i)
      if (store.over[i]! > 0 && !over.has(i)) over.set(i, k)
      if (store.balance[i] === BALANCE.FALLEN) {
        fell.add(i)
        down++
      }
    }
    mostDown = Math.max(mostDown, down)
    highest = Math.max(highest, crowd.stats.physics!.moundMax)
  }
  let across = 0
  for (let i = 0; i < store.n; i++) if (store.z[i]! < WALL_AT - 0.2) across++
  return { drops, over, fell, leap, mostDown, highest, across, ways: new Set([...over.keys()].map((i) => store.overWay[i])) }
}

describe('a pack that runs without a thought', () => {
  it('goes over a low wall in a heap: the first fall and lie on one another, the next run over them, and they get across', () => {
    const { over, fell, leap, mostDown, highest, across, ways } = rush('runner', 0.95)
    expect(over.size).toBeGreaterThan(7)
    expect(fell.size).toBeGreaterThan(3)
    expect(mostDown).toBeGreaterThan(2)
    expect(highest).toBeGreaterThan(0.5)
    expect(across).toBeGreaterThan(7)
    // thrown over it, never put there: no faster than a fall
    expect(leap / STEP).toBeLessThan(8)
    // not as one, nor all of them the same way
    expect(new Set(over.values()).size).toBeGreaterThan(5)
    // thrown over it by the one way or the other, and over the ones heaped there on all fours
    expect([...ways].some((way) => way < 2)).toBe(true)
    expect([...ways].some((way) => way >= 2)).toBe(true)
  }, 20_000)

  it('is thrown back by one too high to climb, and the ones behind go down over the first', () => {
    const { over, fell, highest } = rush('runner', 3.6)
    expect(over.size).toBe(0)
    expect(fell.size).toBeGreaterThan(7)
    expect(highest).toBeGreaterThan(0.5)
  }, 20_000)

  it('does not brake in the air on the way down from a high wall', () => {
    const { drops } = rush('runner', 2.1)
    const falls = drops.filter((drop) => Math.max(...drop) > 3 * STEP)
    expect(falls.length).toBeGreaterThan(0)
    // (the last step is cut short by what it lands on)
    for (const drop of falls) for (let k = 1; k < drop.length - 1; k++) expect(drop[k]!).toBeGreaterThan(drop[k - 1]! - 1e-3)
  })

  it('is not what the slow ones do: nobody is thrown by a wall', () => {
    expect(rush('walker', 2.6).fell.size).toBe(0)
  }, 20_000)
})
