import { undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { describe, expect, it } from 'vitest'

import { BALANCE, CROWD_PHYSICS_DEFAULTS, FALL_SIDE, STATE, createCrowd, createNavGrid } from '../src'
import { STEP, makeTarget } from './physics/scenes'

/** One that gets up: the others make room for it while it rises, and it turns to whoever it is after before it bites. */
const sceneOf = (targetAt: readonly [number, number], isAlive: boolean) => {
  const { target } = makeTarget(...targetAt)
  target.state.alive = isAlive
  const crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: true }), seed: 9, capacity: 4, grid: createNavGrid({ size: 64 }), target, physics: { ...CROWD_PHYSICS_DEFAULTS, worker: 'off' } })
  const step = (): void => crowd.update(STEP, { bandCentre: [0, 0] })
  const rise = (i: number): void => {
    crowd.store.fallSide[i] = FALL_SIDE.back
    crowd.store.balance[i] = BALANCE.GETTING_UP
    crowd.store.balanceTimer[i] = 0
    crowd.store.riseWay[i] = 0
  }
  return { crowd, target, step, rise }
}

describe('a body that gets up', () => {
  it('finds its place free, and nobody jumps as it stands', () => {
    // where it will stand, seen from one that gets up alone
    const alone = sceneOf([20, 20], false)
    const lone = alone.crowd.spawn(0, 0, 0)
    alone.crowd.store.yaw[lone] = alone.crowd.store.renderYaw[lone] = 0
    alone.rise(lone)
    while (alone.crowd.store.balance[lone] === BALANCE.GETTING_UP) alone.step()
    const place = [alone.crowd.store.x[lone]!, alone.crowd.store.z[lone]!] as const
    alone.crowd.dispose()

    const { crowd, step, rise } = sceneOf([20, 20], false)
    const { store } = crowd
    const i = crowd.spawn(0, 0, 0)
    store.yaw[i] = store.renderYaw[i] = 0
    const other = crowd.spawn(place[0] + 0.05, place[1] + 0.05, 0)
    store.pause[other] = 60
    rise(i)
    let jump = 0
    while (store.balance[i] === BALANCE.GETTING_UP) {
      const was = [store.x[other]!, store.z[other]!] as const
      step()
      jump = Math.max(jump, Math.hypot(store.x[other]! - was[0], store.z[other]! - was[1]))
    }
    expect(Math.hypot(store.x[i]! - store.x[other]!, store.z[i]! - store.z[other]!)).toBeGreaterThan(0.45)
    for (let k = 0; k < 30; k++) {
      const was = [store.x[other]!, store.z[other]!] as const
      step()
      jump = Math.max(jump, Math.hypot(store.x[other]! - was[0], store.z[other]! - was[1]))
    }
    expect(jump).toBeLessThan(0.03)
    crowd.dispose()
  })

  it('turns to whom it is after before it strikes', () => {
    const { crowd, step } = sceneOf([0, 0.6], true)
    const { store } = crowd
    const i = crowd.spawn(0, 0, 0)
    store.state[i] = STATE.CHASE
    store.attackTimer[i] = 0
    // its back to the target
    store.renderYaw[i] = Math.PI
    let steps = 0
    while (store.state[i] !== STATE.SWING && store.state[i] !== STATE.GRAB && steps++ < 600) step()
    expect(steps).toBeLessThan(600)
    expect(steps).toBeGreaterThan(10)
    expect(Math.cos(store.renderYaw[i]!)).toBeGreaterThan(0.8)
    crowd.dispose()
  })
})
