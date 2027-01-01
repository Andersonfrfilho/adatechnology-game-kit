import { undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { describe, expect, it } from 'vitest'

import { CROWD_PHYSICS_DEFAULTS, STATE, createCrowd, createNavGrid } from '../src'
import type { CrowdPack } from '../src'

const STEP = 1 / 60
const UP = 9
const made = () => {
  const crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: true }) as unknown as CrowdPack, seed: 3, capacity: 8, grid: createNavGrid({ size: 40 }), hunt: { always: true }, physics: { ...CROWD_PHYSICS_DEFAULTS, worker: 'off' } })
  for (const x of [0, 0.3, 4]) crowd.store.state[crowd.spawn(x, 0, crowd.typeIndex('runner'), { age: 'recent' })] = STATE.CHASE
  return crowd
}
const WAY = [{ x: 0, y: UP + 1, z: -0.5, over: true }, { x: 0, y: UP, z: -1.2 }, { x: 3, y: UP, z: -1.2 }]

describe('agents led along a way on another floor', () => {
  it('goes along it, over the sill and then on the floor, and stays at its end', () => {
    const crowd = made()
    const { store, led } = crowd
    store.y[0] = UP
    let [ends, leap, isOver] = [0, 0, 0]
    led.lead(0, WAY, 3, () => { ends++ })
    for (let n = 0; n < 240; n++) {
      const was = [store.x[0]!, store.y[0]!, store.z[0]!]
      crowd.update(STEP)
      isOver += led.over[0]!
      leap = Math.max(leap, Math.hypot(store.x[0]! - was[0]!, store.y[0]! - was[1]!, store.z[0]! - was[2]!))
    }
    expect([store.x[0], store.y[0], store.z[0]].map((v) => +v!.toFixed(3))).toEqual([3, UP, -1.2])
    expect(ends).toBe(1)
    expect(isOver).toBeGreaterThan(5)
    expect(leap / STEP).toBeLessThan(3.1)
    expect(store.renderSpeed[0]).toBeLessThan(0.1)
  })

  it('falls no lower than its floor once it is shot down, and the store may move it about', () => {
    const crowd = made()
    const { store, led } = crowd
    store.y[2] = UP
    led.lead(2, [{ x: 4, y: UP, z: -2 }, { x: 4, y: UP, z: -9 }], 2)
    const id = store.identity[2]
    for (let n = 0; n < 30; n++) crowd.update(STEP)
    crowd.remove(0)
    expect(store.identity[0]).toBe(id)
    expect([led.has(0), led.has(2)]).toEqual([true, false])
    crowd.knockDown(0, { x: 0, z: -1 })
    for (let n = 0; n < 60; n++) crowd.update(STEP)
    expect(store.y[0]).toBeCloseTo(UP, 1)
  })
})
