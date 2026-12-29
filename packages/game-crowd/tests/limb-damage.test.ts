import { undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { describe, expect, it } from 'vitest'

import { BALANCE, CROWD_PHYSICS_DEFAULTS, LIMB_CUT_BITS, MISSING, bladeHit, createCrowd, createNavGrid, roundOnLimb, tornShareOf } from '../src'
import type { LimbHit, Region } from '../src'
import { makeTarget } from './physics/scenes'

/** The table the owner of the kit approved: hits on the same arm / leg till it breaks and till it is off, on a body dead for some days. `null`: never. */
const ROUNDS = [
  { name: '.380', joules: 270, grams: 6.2, breaks: [4, 5], off: [10, 13] },
  { name: '9 mm', joules: 500, grams: 7.5, breaks: [3, 4], off: [8, 10] },
  { name: '.45', joules: 481, grams: 14.9, breaks: [3, 4], off: [8, 10] },
  { name: '.357', joules: 800, grams: 10.2, breaks: [3, 4], off: [6, 8] },
  { name: '.50', joules: 2143, grams: 19.4, breaks: [2, 3], off: [3, 4] },
  { name: '5.56', joules: 1748, grams: 4, breaks: [2, 3], off: [4, 5] },
  { name: '7.62x39', joules: 2102, grams: 8, breaks: [2, 2], off: [3, 4] },
] as const
const BLOWS = [
  { name: 'katana', damage: 'slash', energy: 230, mass: 1.1, breaks: [null, null], off: [2, 3] },
  { name: 'hatchet', damage: 'slash', energy: 180, mass: 0.8, breaks: [null, null], off: [3, 4] },
  { name: 'bat', damage: 'blunt', energy: 170, mass: 1.2, breaks: [3, 4], off: [null, null] },
  { name: 'baton', damage: 'blunt', energy: 70, mass: 0.6, breaks: [3, 4], off: [null, null] },
  { name: 'knife', damage: 'slash', energy: 45, mass: 0.3, breaks: [null, null], off: [null, null] },
  { name: 'fist', damage: 'blunt', energy: 70, mass: 0.6, isHard: false, breaks: [null, null], off: [null, null] },
] as const
const LIMBS = [[2, MISSING.ARM_L, MISSING.ARM_L_BROKEN], [3, MISSING.ARM_R, MISSING.ARM_R_BROKEN], [4, MISSING.LEG_L, MISSING.LEG_L_BROKEN], [5, MISSING.LEG_R, MISSING.LEG_R_BROKEN]] as const

const crowdOf = (age: 'fresh' | 'recent' | 'decrepit') => {
  const { target } = makeTarget(0, 20)
  const crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: true }), seed: 3, capacity: 4, grid: createNavGrid({ size: 64 }), target, physics: { ...CROWD_PHYSICS_DEFAULTS, worker: 'off' } })
  const i = crowd.spawn(0, 0, 0, { age, outfit: 'civilian' })
  return { crowd, i }
}
/** Hits the limb till it is off, 30 times at most: which hit broke it and which took it off. */
const countOf = (region: Region, hit: (crowd: ReturnType<typeof crowdOf>['crowd'], i: number) => void, age: 'fresh' | 'recent' | 'decrepit' = 'recent') => {
  const { crowd, i } = crowdOf(age)
  const [, off, broken] = LIMBS[region - 2]!
  const events: boolean[] = []
  crowd.on('effect', (event) => { if (event.effect === 'limb') events.push(event.severed === true) })
  let breaks: number | null = null
  let gone: number | null = null
  for (let n = 1; n <= 30 && gone === null; n++) {
    hit(crowd, i)
    const missing = crowd.store.missing[i]!
    if (breaks === null && missing & broken) breaks = n
    if (missing & off) gone = n
  }
  const isAlive = crowd.store.n === 1
  const left = crowd.store.missing[i]!
  crowd.dispose()
  return { breaks, gone, isAlive, events, left }
}
const byRound = (region: Region, limb: LimbHit) => (crowd: ReturnType<typeof crowdOf>['crowd'], i: number) =>
  void crowd.damage(i, { region, amount: 25, distance: 4, limb, impact: { point: [0, 1, 0], direction: [0, 0, 1], strength: 0.3 } })

describe('a limb comes apart hit by hit', () => {
  for (const { name, joules, grams, breaks, off } of ROUNDS) {
    it(`${name}: breaks, then is off`, () => {
      for (const [region] of LIMBS) {
        const count = countOf(region, byRound(region, roundOnLimb(joules, grams)))
        const which = region >= 4 ? 1 : 0
        expect([count.breaks, count.gone], `limb ${region}`).toEqual([breaks[which], off[which]])
        // told once each, and the body lives on without it
        expect(count.events).toEqual([false, true])
        expect(count.isAlive).toBe(true)
        expect(count.left & LIMBS[region - 2]![2]).toBe(0)
      }
    })
  }

  for (const { name, breaks, off, ...blow } of BLOWS) {
    it(`${name}: ${off[0] === null ? 'never takes it off' : 'takes it off'}`, () => {
      for (const [region] of LIMBS) {
        const count = countOf(region, (crowd, i) => void bladeHit(crowd, i, { ...blow, region, point: [0, 1, 0], direction: [1, 0, 0] }))
        const which = region >= 4 ? 1 : 0
        expect([count.breaks, count.gone], `limb ${region}`).toEqual([breaks[which], off[which]])
        expect(count.isAlive).toBe(true)
      }
    })
  }

  it('a charge of buckshot close by breaks it and takes it off at once; a few pellets of it from farther take two', () => {
    const pellet = roundOnLimb(300, 3.5, 2)
    const charge = (pellets: number, region: Region) => countOf(region, (crowd, i) => { for (let n = 0; n < pellets; n++) byRound(region, pellet)(crowd, i) })
    expect(charge(7, 2).gone).toBe(1)
    expect(charge(7, 4).gone).toBe(1)
    expect(charge(4, 2)).toMatchObject({ breaks: 1, gone: 2 })
    expect(charge(3, 4)).toMatchObject({ breaks: 2, gone: 3 })
  })

  it('the rotten one falls apart sooner, the fresh one holds longer', () => {
    const nine = roundOnLimb(500, 7.5)
    expect(countOf(2, byRound(2, nine), 'decrepit').gone).toBe(5)
    expect(countOf(2, byRound(2, nine), 'fresh').gone).toBe(10)
  })

  it('a broken leg takes it down; the same leg off afterwards does not make it fall again', () => {
    const { crowd, i } = crowdOf('recent')
    const run = (seconds: number) => { for (let k = 0; k < seconds * 60; k++) crowd.update(1 / 60, { bandCentre: [0, 0] }) }
    run(0.2)
    for (let n = 0; n < 4; n++) byRound(4, roundOnLimb(500, 7.5))(crowd, i)
    run(0.2)
    expect(crowd.store.balance[i]).toBe(BALANCE.FALLEN)
    expect(tornShareOf(crowd.store, i, 4)).toBeGreaterThan(0.3)
    run(9)
    expect(crowd.store.crawl[i]).toBe(1)
    for (let n = 0; n < 6; n++) byRound(4, roundOnLimb(500, 7.5))(crowd, i)
    expect(crowd.store.missing[i]! & MISSING.LEG_L).toBe(MISSING.LEG_L)
    run(0.3)
    expect(crowd.store.balance[i]).toBe(BALANCE.STANDING)
    crowd.dispose()
  })

  it('the next body in the same row of the store has whole limbs', () => {
    const { crowd, i } = crowdOf('recent')
    byRound(2, roundOnLimb(500, 7.5))(crowd, i)
    crowd.remove(i)
    const next = crowd.spawn(1, 0, 0)
    expect(tornShareOf(crowd.store, next, 2)).toBe(0)
    crowd.dispose()
  })
})

// Owner, 2026-12-26 and 28: only the head ends one of them, and a blow with the butt of a pistol has to break it.
describe('a blunt blow on the head', () => {
  const killsAfter = (joules: number, isHard = true): number | null => {
    const { crowd, i } = crowdOf('recent')
    for (let blow = 1; blow <= 30; blow++)
      if (bladeHit(crowd, i, { damage: 'blunt', energy: joules, mass: 1, isHard, region: 0, point: [0, 1.6, 0], direction: [0, 0, 1] }).died) return blow
    return null
  }
  it('a pistol butt takes some, a bat fewer, and never the first of a pistol', () => {
    const butt = killsAfter(46)!
    expect(butt).toBeGreaterThanOrEqual(2)
    expect(butt).toBeLessThanOrEqual(4)
    expect(killsAfter(170)!).toBeLessThan(butt)
  })
  it('a bare hand never does', () => {
    expect(killsAfter(70, false)).toBeNull()
  })
})

// Owner, 2026-12-28: rounds in the foot alone take the foot off, not the thigh.
describe('a limb comes apart in pieces', () => {
  const shootPiece = (region: 2 | 3 | 4 | 5, segment: 0 | 1 | 2, stopAt = 30) => {
    const { crowd, i } = crowdOf('recent')
    for (let hits = 1; hits <= stopAt; hits++) {
      crowd.damage(i, { region, segment, amount: 5, distance: 3, limb: roundOnLimb(500, 7.5) })
      const lost = LIMB_CUT_BITS[region].map((bit) => (crowd.store.missing[i]! & bit) !== 0)
      if (lost.includes(true)) return { hits, lost, crowd, i }
    }
    throw new Error('nothing came off')
  }
  it.each([2, 3, 4, 5] as const)('limb %i: each piece hit is the one that comes off, the lower the sooner', (region) => {
    const [whole, mid, end] = [shootPiece(region, 0), shootPiece(region, 1), shootPiece(region, 2)]
    expect([whole.lost, mid.lost, end.lost]).toEqual([[true, false, false], [false, true, false], [false, false, true]])
    expect(end.hits).toBeLessThan(mid.hits)
    expect(mid.hits).toBeLessThanOrEqual(whole.hits)
    expect(end.hits).toBeGreaterThanOrEqual(3)
  })
  it('with the foot off the shin can still go, by hits of its own, and then the thigh', () => {
    const { crowd, i } = shootPiece(4, 2)
    expect(crowd.store.crawl[i]).toBe(1)
    expect(tornShareOf(crowd.store, i, 4, 0)).toBe(0)
    // the foot is not there any more: what is left of the shin takes the hit
    crowd.damage(i, { region: 4, segment: 2, amount: 1, distance: 3, limb: { breaks: 0, tears: 999 } })
    expect(crowd.store.missing[i]! & MISSING.SHIN_L).toBeTruthy()
    expect(crowd.store.missing[i]! & MISSING.LEG_L).toBeFalsy()
    crowd.damage(i, { region: 4, segment: 2, amount: 1, distance: 3, limb: { breaks: 0, tears: 999 } })
    expect(crowd.store.missing[i]! & MISSING.LEG_L).toBeTruthy()
  })
})

describe('a whole side of the chest', () => {
  const chest = (limb: LimbHit, segment?: 0 | 1 | 2) => (crowd: ReturnType<typeof crowdOf>['crowd'], i: number) =>
    void crowd.damage(i, { region: 1, amount: 25, distance: 4, limb, ...(segment === undefined ? {} : { segment }), impact: { point: [0, 1.3, 0], direction: [0, 0, 1], strength: 0.3 } })
  const roundsTillOff = (joules: number, grams: number, segment: 0 | 1 | 2, times = 1) => {
    const { crowd, i } = crowdOf('recent')
    const limbs: { region: number | undefined; severed: boolean | undefined }[] = []
    crowd.on('effect', (event) => { if (event.effect === 'limb') limbs.push({ region: event.region, severed: event.severed }) })
    let gone: number | null = null
    for (let n = 1; n <= 60 && gone === null; n++) {
      chest(roundOnLimb(joules, grams, times), segment)(crowd, i)
      if (crowd.store.missing[i]! & (MISSING.SIDE_L | MISSING.SIDE_R)) gone = n
    }
    const { missing, armHp, hp } = crowd.store
    const result = { gone, missing: missing[i]!, arms: [armHp[i * 2]!, armHp[i * 2 + 1]!], isAlive: crowd.store.n === 1 && hp[i]! > 0, limbs }
    crowd.dispose()
    return result
  }

  it('comes off with its arm after many rounds on that side, and it goes on', () => {
    for (const [segment, side, arm, other, region] of [[1, MISSING.SIDE_L, MISSING.ARM_L, MISSING.ARM_R, 2], [2, MISSING.SIDE_R, MISSING.ARM_R, MISSING.ARM_L, 3]] as const) {
      const { gone, missing, arms, isAlive, limbs } = roundsTillOff(500, 7.5, segment)
      expect(gone).toBeGreaterThanOrEqual(14)
      expect(gone).toBeLessThanOrEqual(24)
      expect(missing & side).toBe(side)
      expect(missing & arm).toBe(arm)
      expect(missing & other).toBe(0)
      expect(arms[segment - 1]).toBeLessThanOrEqual(0)
      expect(arms[2 - segment]).toBeGreaterThan(0)
      expect(isAlive).toBe(true)
      expect(limbs).toEqual([{ region, severed: true }])
    }
  })

  it('never comes off by the middle, nor by rounds shared between the two sides before one has its own', () => {
    expect(roundsTillOff(500, 7.5, 0).gone).toBe(null)
    const { crowd, i } = crowdOf('recent')
    for (let n = 0; n < 24; n++) chest(roundOnLimb(500, 7.5), n % 2 ? 1 : 2)(crowd, i)
    expect(crowd.store.missing[i]! & (MISSING.SIDE_L | MISSING.SIDE_R)).toBe(0)
    expect(tornShareOf(crowd.store, i, 1, 1)).toBeGreaterThan(0.4)
    crowd.dispose()
  })

  it('takes what was left of an arm that had gone before', () => {
    const { crowd, i } = crowdOf('recent')
    crowd.damage(i, { region: 2, segment: 1, amount: 1, distance: 1, limb: { breaks: 999, tears: 999 } })
    chest({ breaks: 0, tears: 999 }, 1)(crowd, i)
    expect(crowd.store.missing[i]! & (MISSING.SIDE_L | MISSING.ARM_L | MISSING.FOREARM_L)).toBe(MISSING.SIDE_L | MISSING.ARM_L | MISSING.FOREARM_L)
    crowd.dispose()
  })
})
