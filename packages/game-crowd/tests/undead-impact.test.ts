import { undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { describe, expect, it } from 'vitest'

import { BALANCE, CROWD_PHYSICS_DEFAULTS, STATE, createCrowd, shootCrowd } from '../src'

const DOWN_RANGE = [0, 0, -1] as const

const walker = () => {
  const crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: true }), seed: 5, capacity: 4, physics: { ...CROWD_PHYSICS_DEFAULTS, worker: 'off' } })
  const i = crowd.spawn(0, 0, crowd.typeIndex('walker'))
  crowd.store.hp[i] = 1e6
  crowd.store.renderYaw[i] = 0
  const shoot = (energy: number, mass: number) => shootCrowd(crowd, { origin: [0, 1.2, 5], direction: [...DOWN_RANGE], energy, mass })
  return { crowd, i, shoot }
}

describe('a round on a body that feels no pain', () => {
  it('sets it back and stops the blow it was throwing, without a stagger', () => {
    const { crowd, i, shoot } = walker()
    crowd.store.state[i] = STATE.SWING
    crowd.store.stateTimer[i] = 5
    expect(shoot(500, 7.5)?.agent).toBe(i)
    expect(crowd.store.state[i]).toBe(STATE.CHASE)
    expect(crowd.store.balance[i]).toBe(BALANCE.STANDING)
    expect(crowd.store.pushZ[i]).toBeLessThan(-0.3)
    crowd.store.state[i] = STATE.STUNNED
    crowd.store.stateTimer[i] = 5
    for (let n = 0; n < 60; n++) crowd.update(1 / 60)
    expect(crowd.store.z[i]).toBeLessThan(-0.05)
    expect(crowd.store.z[i]).toBeGreaterThan(-0.3)
  })

  it('goes down under a whole load of buckshot', () => {
    const { crowd, i, shoot } = walker()
    for (let pellet = 0; pellet < 9; pellet++) shoot(230, 3.5)
    for (let n = 0; n < 6; n++) crowd.update(1 / 60)
    expect(crowd.store.balance[i]).toBe(BALANCE.FALLEN)
  })

  it('never dies of the trunk, however many it takes there', () => {
    const { crowd, i, shoot } = walker()
    crowd.store.hp[i] = 50
    for (let n = 0; n < 30; n++) expect(shoot(500, 7.5)?.died).toBe(false)
    expect(crowd.store.n).toBe(1)
    expect(crowd.store.hp[i]).toBeGreaterThan(0)
  })

  it('tells who was met before it is hurt, while its row is still its own', () => {
    const { crowd, i } = walker()
    crowd.store.headHp[i] = 1
    let count = -1
    const hit = shootCrowd(crowd, { origin: [0, crowd.store.height[i]! * 1.68, 5], direction: [...DOWN_RANGE], energy: 5000 }, { onHit: () => (count = crowd.store.n) })
    expect(hit?.died).toBe(true)
    expect(count).toBe(1)
    expect(crowd.store.n).toBe(0)
  })
})
