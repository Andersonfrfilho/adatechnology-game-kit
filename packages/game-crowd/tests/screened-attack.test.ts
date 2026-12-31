import { describe, expect, it } from 'vitest'

import { STATE, createCrowd } from '../src'
import { undeadCrowdPack } from '@adatechnology/game-characters-undead'

const attackersOf = (places: ReadonlyArray<readonly [number, number]>): number[] => {
  const state = { x: 0, z: 0, y: 0, floor: 0, alive: true, turned: false, crouch: false, bleeding: 0, scentTimer: 0, screamBoost: 0, grabbedBy: -1, blind: 0, burnTimer: 0, yaw: 0 }
  const target = { state, grab() {}, hurt() {}, knock() {}, release() {} }
  const crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: true }), seed: 3, capacity: places.length, target })
  for (const [x, z] of places) crowd.store.state[crowd.spawn(x, z, 0)] = STATE.CHASE
  const attacked = new Set<number>()
  for (let step = 0; step < 90; step++) {
    places.forEach(([x, z], i) => {
      crowd.store.x[i] = x
      crowd.store.z[i] = z
    })
    crowd.update(1 / 60)
    places.forEach((_, i) => {
      if (crowd.store.state[i] === STATE.SWING || crowd.store.state[i] === STATE.GRAB) attacked.add(i)
    })
  }
  return [...attacked].sort()
}

describe('a pack that fights by limbs cannot attack through a body', () => {
  it('lets the one in front attack and keeps the one behind it waiting', () => {
    expect(attackersOf([[0, 0.6], [0, 1.05]])).toEqual([0])
  })

  it('lets both attack from different sides', () => {
    expect(attackersOf([[0, 0.8], [0.8, 0]])).toEqual([0, 1])
  })
})
