import { undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { describe, expect, it } from 'vitest'

import { BALANCE, BLINDED, CROWD_PHYSICS_DEFAULTS, MISSING, STATE, createCivilians, createCrowd, createNavGrid } from '../src'
import type { CrowdPack } from '../src'

const DT = 1 / 60
const pack = undeadCrowdPack({ limbCombat: true }) as unknown as CrowdPack
const NO_ARMS = MISSING.ARM_L | MISSING.ARM_R

/** One of the common dead at `z` metres from a target at the middle, turned to it. */
const sceneOf = (z: number, { seed = 3, capacity = 8, numbers = {} }: { readonly seed?: number; readonly capacity?: number; readonly numbers?: Record<string, number> } = {}) => {
  const state = { x: 0, z: 0, y: 0, floor: 0, alive: true, turned: false, crouch: false, bleeding: 0, scentTimer: 0, screamBoost: 0, grabbedBy: -1, blind: 0, burnTimer: 0, yaw: 0 }
  const log: string[] = []
  const target = {
    state,
    grab(by: number) { state.grabbedBy = by; log.push('grab') },
    hurt() { log.push('hurt') },
    knock() {},
    release() { state.grabbedBy = -1; log.push('release') },
  }
  const crowd = createCrowd({ pack, seed, capacity, target, grid: createNavGrid({ size: 64 }), physics: { ...CROWD_PHYSICS_DEFAULTS, worker: 'off' }, numbers })
  const i = crowd.spawn(0, z, crowd.typeIndex('walker'), { age: 'recent', outfit: 'civilian' })
  crowd.store.yaw[i] = crowd.store.renderYaw[i] = Math.PI
  crowd.store.state[i] = STATE.CHASE
  const run = (seconds: number): void => { for (let t = 0; t < seconds; t += DT) crowd.update(DT) }
  return { crowd, store: crowd.store, state, log, i, run }
}

describe('the common dead, whatever befalls its body', () => {
  it('lets go of who it holds when the arm that holds is cut, also in the middle of the bite of that arm', () => {
    for (const at of [STATE.GRAB, STATE.SWING]) {
      const { crowd, store, state, log, i } = sceneOf(0.8)
      state.grabbedBy = i
      store.grabArm[i] = store.strikeArm[i] = 1
      store.state[i] = at
      store.stateTimer[i] = 0.3
      crowd.damage(i, { region: 3, amount: 500, distance: 1, cut: 1 })
      expect(state.grabbedBy).toBe(-1)
      expect(log).toContain('release')
      expect(store.state[i]).toBe(STATE.CHASE)
    }
  })

  it('worn down by rounds in the chest, it does not die of who stands on it: only its head ends it', () => {
    const { crowd, store, i, run } = sceneOf(20)
    store.hp[i] = 1
    store.balance[i] = BALANCE.FALLEN
    store.balanceTimer[i] = -1e6
    const over = crowd.spawn(0, 20, crowd.typeIndex('walker'), { age: 'recent', outfit: 'civilian' })
    const identity = store.identity[i]
    for (let k = 0; k < 120; k++) {
      store.x[over] = store.x[i]!
      store.z[over] = store.z[i]!
      run(DT)
    }
    expect(store.n).toBe(2)
    expect(Array.from(store.identity.subarray(0, 2))).toContain(identity)
  })

  it('without arms it comes on to where its mouth reaches, and bites; without a jaw as well it does no harm', () => {
    const bites = (missing: number, numbers = {}) => {
      const { store, log, i, run } = sceneOf(2, { numbers })
      store.missing[i]! |= missing
      store.armHp[i * 2] = store.armHp[i * 2 + 1] = 0
      run(20)
      return log.filter((line) => line === 'hurt').length
    }
    expect(bites(NO_ARMS)).toBeGreaterThan(2)
    // and a target with a body of its own, which keeps it off
    expect(bites(NO_ARMS, { targetBody: 0.55 })).toBeGreaterThan(2)
    expect(bites(NO_ARMS | MISSING.JAW)).toBe(0)
  })

  it('without eyes, on its way to a sound, it passes who keeps quiet beyond its nose', () => {
    const passes = (aside: number): number => {
      const { store, state, i, run } = sceneOf(3)
      state.x = aside
      store.missing[i]! |= BLINDED
      store.state[i] = STATE.SEEKING_SOUND
      store.wx[i] = 0
      store.wz[i] = -6
      run(DT)
      let chased = 0
      for (let k = 0; k < 6 / DT; k++) {
        run(DT)
        if (store.state[i] === STATE.CHASE) chased++
      }
      return chased
    }
    expect(passes(2.2)).toBe(0)
    expect(passes(0.8)).toBeGreaterThan(0)
  })

  it('without eyes it does not go for a civilian who stands there, and leaves the one it was after', () => {
    for (const isAfter of [false, true]) {
      const { crowd, store, i, run } = sceneOf(20)
      const civilians = createCivilians(crowd, { people: [{ id: 'p', home: '' }], buildings: {}, open: { minX: -30, minZ: -30, maxX: 30, maxZ: 30, onReach() {}, onSick() {} } })
      civilians.place('p', 0, 14)
      const [person] = civilians.list
      if (!person) throw new Error('no civilian')
      store.missing[i]! |= BLINDED
      store.state[i] = isAfter ? STATE.CHASE : STATE.WANDER
      if (isAfter) store.hunts[i] = person.k
      for (let k = 0; k < 60; k++) { run(DT); civilians.update(DT) }
      expect(store.hunts[i]).toBe(-1)
      expect(store.state[i]).toBe(STATE.WANDER)
    }
  })

  it('does not throw itself at anybody with two broken arms', () => {
    let lunges = 0
    for (let seed = 0; seed < 30; seed++) {
      const { store, i, run } = sceneOf(4, { seed, numbers: { attackRange: 0.8, targetBody: 0.22 } })
      store.missing[i]! |= MISSING.ARM_L_BROKEN | MISSING.ARM_R_BROKEN
      store.armHp[i * 2] = store.armHp[i * 2 + 1] = 0
      for (let k = 0; k < 12 / DT; k++) {
        run(DT)
        if (store.lunge[i]! > 0) { lunges++; break }
      }
    }
    expect(lunges).toBe(0)
  })

  it('a fall ends the blow it was at: it does not land as it gets up', () => {
    const { crowd, store, i, run } = sceneOf(0.8)
    run(DT)
    store.state[i] = STATE.SWING
    store.stateTimer[i] = 0.1
    crowd.knockDown(i, { x: 0, z: 4 })
    for (let k = 0; k < 30 && store.balance[i] !== BALANCE.FALLEN; k++) run(DT)
    expect(store.balance[i]).toBe(BALANCE.FALLEN)
    expect(store.state[i]).not.toBe(STATE.SWING)
    expect(store.attackTimer[i]).toBeGreaterThan(0.3)
  })
})
