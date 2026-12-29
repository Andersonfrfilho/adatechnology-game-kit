import { undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { describe, expect, it } from 'vitest'

import type { CrowdHit } from '../src'
import { BLINDED, CROWD_PHYSICS_DEFAULTS, MISSING, STATE, bladeHit, createCrowd, createNavGrid } from '../src'
import { makeTarget } from './physics/scenes'

const DT = 1 / 60
/** One of them at the middle looking along +z, whoever it hunts at `x, z`. */
const sceneOf = (x: number, z: number, missing = 0, capacity = 4) => {
  const { target } = makeTarget(x, z)
  const crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: true }), seed: 3, capacity, grid: createNavGrid({ size: 64 }), target, physics: { ...CROWD_PHYSICS_DEFAULTS, worker: 'off' } })
  const i = crowd.spawn(0, 0, crowd.typeIndex('walker'), { age: 'recent', outfit: 'civilian' })
  crowd.store.missing[i] = missing
  crowd.store.yaw[i] = crowd.store.renderYaw[i] = 0
  crowd.store.wx[i] = 0
  crowd.store.wz[i] = 6
  const run = (seconds: number): void => { for (let t = 0; t < seconds; t += DT) crowd.update(DT) }
  return { crowd, i, run }
}
const round: CrowdHit = { region: 0, amount: 40, distance: 4, impact: { point: [0, 1.6, 0], direction: [1, 0, 0], strength: 0.3 } }

// Owner, 2026-12-28: shot in the eyes they no longer see, and only hear.
describe('the eyes of the dead', () => {
  it('a round across the face takes them and leaves it standing; through the skull it kills', () => {
    const across = sceneOf(0, 20)
    across.crowd.damage(across.i, { ...round, eyes: 3, fatalHit: false })
    expect(across.crowd.store.n).toBe(1)
    expect(across.crowd.store.missing[across.i]! & BLINDED).toBe(BLINDED)
    const through = sceneOf(0, 20)
    through.crowd.damage(through.i, { ...round, eyes: 1, fatalHit: true })
    expect(through.crowd.store.n).toBe(0)
  })

  it('a knife across the face takes the eye and does not kill', () => {
    const { crowd, i } = sceneOf(0, 20)
    bladeHit(crowd, i, { damage: 'slash', energy: 45, mass: 0.3, region: 0, eyes: 2, point: [0, 1.6, 0], direction: [1, 0, 0] })
    expect(crowd.store.n).toBe(1)
    expect(crowd.store.missing[i]! & BLINDED).toBe(MISSING.EYE_R)
  })

  it('without eyes it does not see who stands in front of it, and with them it does', () => {
    const seeing = sceneOf(0, 6)
    seeing.run(1)
    expect(seeing.crowd.store.state[seeing.i]).toBe(STATE.CHASE)
    const blind = sceneOf(0, 6, BLINDED)
    blind.run(1)
    expect(blind.crowd.store.state[blind.i]).toBe(STATE.WANDER)
  })

  it('with one eye it misses who is on that side', () => {
    const at = [8, 8] as const // the left side of a body that looks along +z is +x
    const [left, right] = [sceneOf(...at, MISSING.EYE_L), sceneOf(...at, MISSING.EYE_R)]
    for (const { crowd } of [left, right]) crowd.update(DT)
    for (const { run } of [left, right]) run(0.15)
    expect([left, right].map(({ crowd, i }) => crowd.store.state[i])).toEqual([STATE.WANDER, STATE.CHASE])
  })

  it('blinded, it goes to what it hears, not to who keeps quiet', () => {
    const { crowd, i, run } = sceneOf(0, 14, BLINDED)
    crowd.emitNoise(-8, 0, 30)
    run(0.3)
    expect(crowd.store.state[i]).toBe(STATE.SEEKING_SOUND)
    run(5)
    expect(crowd.store.x[i]).toBeLessThan(-1.5)
    expect(Math.abs(crowd.store.z[i]!)).toBeLessThan(2)
  })

  it('it still smells who is within reach', () => {
    const { crowd, i, run } = sceneOf(0, -1.2, BLINDED)
    run(0.3)
    expect(crowd.store.state[i]).not.toBe(STATE.WANDER)
  })

  it('the most rotten come with an eye less, some with none, the others with both', () => {
    const { crowd } = sceneOf(0, 20, 0, 260)
    const lost = (age: 'fresh' | 'decrepit'): number[] => Array.from({ length: 100 }, (_, n) => crowd.store.missing[crowd.spawn(n % 20, 5 + n / 20, crowd.typeIndex('walker'), { age })]! & BLINDED)
    expect(lost('fresh').every((bits) => bits === 0)).toBe(true)
    const rotten = lost('decrepit')
    const both = rotten.filter((bits) => bits === BLINDED).length
    const some = rotten.filter((bits) => bits !== 0).length - both
    expect(some).toBeGreaterThan(30)
    expect(some).toBeLessThan(70)
    expect(both).toBeLessThan(20)
  })
})
