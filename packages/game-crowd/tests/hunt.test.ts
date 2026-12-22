import { undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { describe, expect, it } from 'vitest'

import { STATE, createCrowd, createNavGrid } from '../src'
import type { CrowdPack, CrowdTarget } from '../src'

const pack = undeadCrowdPack() as unknown as CrowdPack

const targetAt = (x: number, z: number): CrowdTarget => ({
  state: { x, z, y: 0, floor: 0, alive: true, turned: false, crouch: false, bleeding: 0, scentTimer: 0, screamBoost: 0, grabbedBy: -1, blind: 0, burnTimer: 0, yaw: 0 },
  grab: () => undefined,
  hurt: () => undefined,
  knock: () => undefined,
  release: () => undefined,
})

/** A horde of walkers (the common type: no trait that keeps it still) far from the target, out of sight and hearing (85 m from it). */
const hordeOf = (hunt: Parameters<typeof createCrowd>[0]['hunt']) => {
  const crowd = createCrowd({ pack, seed: 7, grid: createNavGrid({ size: 160, border: false }), capacity: 64, ...(hunt ? { hunt } : {}) })
  crowd.target = targetAt(0, 0)
  const walker = crowd.typeIndex('walker')
  for (let k = 0; k < 12; k++) crowd.spawn(-60 + (k % 4), 60 + Math.floor(k / 4), walker)
  return crowd
}

describe('CrowdHunt', () => {
  it('by default an agent out of the senses wanders: the game hunt', () => {
    const crowd = hordeOf(undefined)
    for (let k = 0; k < 60; k++) crowd.update(1 / 30)
    const chasing = Array.from({ length: crowd.store.n }, (_, i) => crowd.store.state[i]).filter((state) => state === STATE.CHASE).length
    expect(chasing).toBe(0)
  })

  it('always: every agent chases the target wherever it is, and comes nearer', () => {
    const crowd = hordeOf({ always: true })
    const store = crowd.store
    const distance = (i: number): number => Math.hypot(store.x[i]!, store.z[i]!)
    const before = Array.from({ length: store.n }, (_, i) => distance(i))
    for (let k = 0; k < 90; k++) crowd.update(1 / 30)
    for (let i = 0; i < store.n; i++) {
      expect(store.state[i]).toBe(STATE.CHASE)
      expect(distance(i)).toBeLessThan(before[i]!)
    }
  })

  it('minChaseSpeed lifts the slow agents to a run and leaves the draws as they were', () => {
    const plain = hordeOf(undefined)
    const fast = hordeOf({ always: true, minChaseSpeed: 3 })
    for (let i = 0; i < plain.store.n; i++) {
      expect(fast.store.chaseSpeed[i]).toBe(Math.max(3, plain.store.chaseSpeed[i]!))
      expect(fast.store.wanderSpeed[i]).toBe(plain.store.wanderSpeed[i])
    }
  })
})

describe('targetBody', () => {
  const hordeAround = (targetBody: number) => {
    const crowd = createCrowd({ pack, seed: 7, grid: createNavGrid({ size: 160, border: false }), capacity: 64, hunt: { always: true, minChaseSpeed: 3 }, numbers: { targetBody } })
    crowd.target = targetAt(0, 0)
    const walker = crowd.typeIndex('walker')
    for (let k = 0; k < 24; k++) crowd.spawn(Math.cos(k) * (3 + (k % 3)), Math.sin(k) * (3 + (k % 3)), walker)
    for (let k = 0; k < 240; k++) crowd.update(1 / 30)
    return crowd
  }
  const nearest = (crowd: ReturnType<typeof hordeAround>): number => Math.min(...Array.from({ length: crowd.store.n }, (_, i) => Math.hypot(crowd.store.x[i]!, crowd.store.z[i]!)))

  it('keeps every agent of the horde pressing on the target out of its body; 0 (the game) lets them through', () => {
    const kept = hordeAround(0.3)
    expect(nearest(kept)).toBeGreaterThanOrEqual(0.3 + kept.numbers.separation * 0.8 - 1e-6)
    expect(nearest(hordeAround(0))).toBeLessThan(0.3 + kept.numbers.separation * 0.8)
  })
})
