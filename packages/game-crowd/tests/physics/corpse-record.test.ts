import { describe, expect, it } from 'vitest'

import { BALANCE, createCrowd, createNavGrid, fallSideOf } from '../../src'
import type { Crowd } from '../../src'
import { COMPRESS_STEPS, STEP, createChainScene, mortarAt, packWithBalance, physicsOptions, runSteps } from './scenes'

/** The ledger says how a body died: whose it was, how it stood and since when, and the one side it lies on, whoever draws it and whenever. */
const crowdOf = (): Crowd => {
  const crowd = createCrowd({ pack: packWithBalance(), seed: 3, grid: createNavGrid({ size: 128 }), capacity: 20, flow: { cellsPerStep: 20000, clock: () => 0 }, physics: physicsOptions() })
  for (let k = 0; k < 8; k++) crowd.spawn(k * 3 - 12, 0, 0)
  return crowd
}
const run = (crowd: Crowd, seconds: number): void => {
  for (let step = 0; step < Math.round(seconds / STEP); step++) crowd.update(STEP, { bandCentre: [0, 0], flowTarget: [0, 60] })
}

describe('what the ledger keeps of a death', () => {
  it('on its feet: the side its motion throws it to', () => {
    const crowd = crowdOf()
    run(crowd, 1)
    const { store } = crowd
    const i = store.n - 1
    store.pushX[i] = 3
    const identity = store.identity[i]!
    const side = fallSideOf(store.vx[i]! + 3, store.vz[i]! + store.pushZ[i]!, store.renderYaw[i]!, identity)
    crowd.kill(i)
    expect(crowd.corpses.entries[0]!.data).toMatchObject({ identity, side, balance: BALANCE.STANDING })
  })

  it('already down: the side it went down to and for how long it had been down, not the motion it has now', () => {
    const crowd = crowdOf()
    run(crowd, 1)
    const { store } = crowd
    for (let i = 0; i < store.n; i++) crowd.knockDown(i, { x: 5 * Math.cos(i), z: 5 * Math.sin(i) })
    run(crowd, 0.5)
    const sides = Array.from(store.fallSide.subarray(0, store.n))
    expect(new Set(sides).size).toBeGreaterThan(1)
    for (let i = store.n - 1; i >= 0; i--) {
      expect(store.balance[i]).toBe(BALANCE.FALLEN)
      store.pushX[i] = -store.pushX[i]! - 2
      const seconds = store.balanceTimer[i]!
      expect(seconds).toBeGreaterThan(0.4)
      crowd.kill(i)
      expect(crowd.corpses.entries.at(-1)!.data).toMatchObject({ side: sides[i], balance: BALANCE.FALLEN, balanceSeconds: seconds })
    }
  })

  it('from a flight, dead in the air or on the floor after it: it came down lying', () => {
    const scene = createChainScene()
    const { crowd } = scene
    runSteps(scene, COMPRESS_STEPS)
    const before = crowd.corpses.count
    crowd.blast(mortarAt(crowd))
    const carried = new Set<number>()
    const flew = new Set<number>()
    runSteps(scene, 120, () => {
      for (let slot = 0; slot < crowd.thrown.size; slot++) {
        if (crowd.thrown.agent[slot] === -1) carried.add(crowd.thrown.identity[slot]!)
        if (crowd.thrown.agent[slot]! >= 0) flew.add(crowd.thrown.identity[slot]!)
      }
    })
    const ofFlight = crowd.corpses.entries.slice(before).filter(({ data }) => carried.has(data.identity!))
    expect(ofFlight.length).toBeGreaterThan(3)
    for (const { data } of ofFlight) expect(data.balance).toBe(BALANCE.THROWN)
    const { store } = crowd
    let landed = 0
    for (let i = store.n - 1; i >= 0; i--) {
      if (!flew.has(store.identity[i]!) || store.balance[i] !== BALANCE.FALLEN || !store.landed[i]) continue
      landed++
      crowd.kill(i)
      expect(crowd.corpses.entries.at(-1)!.data.balance).toBe(BALANCE.THROWN)
    }
    expect(landed + ofFlight.length).toBeGreaterThan(3)
  })
})
