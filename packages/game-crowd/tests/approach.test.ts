import { describe, expect, it } from 'vitest'
import { undeadCrowdPack } from '@adatechnology/game-characters-undead'

import { CELL, STATE, createCrowd, createNavGrid } from '../src'

const COUNT = 40
const FROM = 12
/** Everyone comes from the same side: how far each path leaves the straight line, where each gets in from, and how long the first and the last take. */
const comeIn = (isStraight: boolean) => {
  const state = { x: 0, z: 0, y: 0, floor: 0, alive: true, turned: false, crouch: false, bleeding: 0, scentTimer: 0, screamBoost: 0, grabbedBy: -1, blind: 0, burnTimer: 0, yaw: 0 }
  const pack = undeadCrowdPack({ limbCombat: true })
  if (isStraight) for (const type of pack.types) delete (type.traits as { approach?: unknown } | undefined)?.approach
  // one at a time, so that nobody shoves anybody off its way
  return Array.from({ length: COUNT }, (_, seed) => {
    const crowd = createCrowd({ pack, seed, capacity: 1, target: { state, grab() {}, hurt() {}, knock() {}, release() {} } })
    const { store } = crowd
    store.state[crowd.spawn(0, FROM, 0)] = STATE.CHASE
    let off = 0
    let stood = 0
    for (let step = 0; step < 60 * 90; step++) {
      crowd.update(1 / 60)
      const d = Math.hypot(store.x[0]!, store.z[0]!)
      off = Math.max(off, Math.abs(store.x[0]!))
      if (d > 3 && step > 60 && Math.hypot(store.vx[0]!, store.vz[0]!) < 0.05) stood++
      if (d < 1.6) return { off, stood, bearing: Math.abs(Math.atan2(store.x[0]!, store.z[0]!)), seconds: step / 60 }
    }
    return { off, stood, bearing: 0, seconds: Infinity }
  })
}

describe('the dead come in each in a way of its own', () => {
  const ways = comeIn(false)

  it('without the trait they come on a line', () => {
    expect(Math.max(...comeIn(true).map(({ off }) => off))).toBeLessThan(0.1)
    // forty walks of up to 90 s each: 5 s on a machine with nothing else to do
  }, 60_000)

  it('every one of them arrives', () => {
    expect(Math.max(...ways.map(({ seconds }) => seconds))).toBeLessThan(60)
  })

  it('some still come nearly straight, others get in by a flank', () => {
    expect(ways.filter(({ off }) => off < 1).length).toBeGreaterThan(COUNT * 0.12)
    expect(ways.filter(({ bearing }) => bearing > 0.8).length).toBeGreaterThan(COUNT * 0.2)
  })

  it('they stop on the way now and then', () => {
    expect(ways.filter(({ stood }) => stood > 20).length).toBeGreaterThan(COUNT * 0.3)
  })

  it('among things in the way they get there as well as on straight lines, and do not go to and fro before them', () => {
    const cross = (isStraight: boolean) => {
      const state = { x: 0, z: 0, y: 0, floor: 0, alive: true, turned: false, crouch: false, bleeding: 0, scentTimer: 0, screamBoost: 0, grabbedBy: -1, blind: 0, burnTimer: 0, yaw: 0 }
      const pack = undeadCrowdPack({ limbCombat: true })
      if (isStraight) for (const type of pack.types) delete (type.traits as { approach?: unknown } | undefined)?.approach
      let [late, back] = [0, 0]
      for (let seed = 0; seed < 16; seed++) {
        const grid = createNavGrid({ size: 64 })
        // a wide wall, a car and two crates, one behind the other
        for (const [x0, z0, x1, z1] of [[-3, 7, 2, 7.4], [1.5, 4, 3.5, 5.2], [-2.6, 3.6, -1.4, 4.8], [-0.5, 9.5, 0.7, 10.7]] as const) grid.fillRect(x0, z0, x1, z1, CELL.SOLID, 2.5)
        const crowd = createCrowd({ pack, seed, capacity: 1, grid, target: { state, grab() {}, hurt() {}, knock() {}, release() {} } })
        const { store } = crowd
        store.state[crowd.spawn(seed / 4 - 2, 13, 0)] = STATE.CHASE
        let [was, step] = [[0, 0], 0]
        for (; step < 60 * 60; step++) {
          crowd.update(1 / 60)
          const d = Math.hypot(store.x[0]!, store.z[0]!)
          if (step % 30 === 0) {
            const now = [store.vx[0]!, store.vz[0]!]
            // it goes back the way it came half a second ago
            if (now[0]! * was[0]! + now[1]! * was[1]! < -0.03) back++
            was = now
          }
          if (d < 1.6) break
        }
        late = Math.max(late, step / 60)
      }
      return { late, back }
    }
    const [straight, own] = [cross(true), cross(false)]
    expect(own.late).toBeLessThan(straight.late * 1.6)
    expect(own.back).toBeLessThanOrEqual(straight.back)
  })
})
