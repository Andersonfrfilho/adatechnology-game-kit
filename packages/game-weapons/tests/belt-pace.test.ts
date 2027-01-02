import { describe, expect, it } from 'vitest'

import { createArsenal, handBackSeconds } from '../src'
import type { WeaponState } from '../src'

const FRAME = 1 / 120
const FOREVER = 60

/** Seconds a weapon is busy from now on. */
const lasts = (weapon: WeaponState, isBusy: () => boolean): number => {
  let frames = 0
  while (isBusy() && frames * FRAME < FOREVER) {
    weapon.update(FRAME)
    frames++
  }
  return frames * FRAME
}
const reloadOf = (pace: number): number => {
  const weapon = createArsenal().create('glock_17', { reserve: 34 })
  weapon.beltPace = pace
  weapon.trigger([0, 1.5, 0], [0, 0, -1], 0.016, false)
  weapon.update(1)
  expect(weapon.reload()).toBe(true)
  return lasts(weapon, () => weapon.reloading)
}
const fitOf = (pace: number): number => {
  const weapon = createArsenal().create('glock_17')
  weapon.beltPace = pace
  const fitted = weapon.fit('pistol_light')
  return fitted.ok ? fitted.seconds : 0
}

/** The hands on screen take that much longer to go to the belt and back: the rule must last as long, or the gun shoots with the magazine still in the hand. */
describe('a body slow to reach its belt (`beltPace`)', () => {
  it.each([['reloads', reloadOf], ['puts an accessory on', fitOf]] as const)('%s that much slower', (_does, secondsAt) => {
    const usual = secondsAt(1)
    expect(usual).toBeGreaterThan(0.5)
    expect(secondsAt(1.5) / usual).toBeCloseTo(1.5, 1)
  })
})

const TUBE = 'remington_870'
/** Seconds a round of it takes on its feet. */
const LOADS = 0.55
const DIRECTION = [0, 0, -1] as const
const pumpGun = (rounds: number) => {
  const weapon = createArsenal().create(TUBE, { reserve: 20 })
  for (let left = weapon.ammo; left > rounds; left--) {
    weapon.trigger([0, 1.5, 0], [...DIRECTION], FRAME, false)
    weapon.update(2)
  }
  weapon.drain()
  return weapon
}
/** The seconds from now on each event of `type` comes at, until the reload is over. */
const timesOf = (weapon: WeaponState, types: readonly string[], pace: (fed: number) => number): { readonly type: string; readonly at: number }[] => {
  const seen: { type: string; at: number }[] = []
  for (let frames = 1; weapon.reloading && frames * FRAME < FOREVER; frames++) {
    weapon.beltPace = pace(seen.filter(({ type }) => type === 'feed').length)
    weapon.update(FRAME)
    for (const event of weapon.drain()) if (types.includes(event.type)) seen.push({ type: event.type, at: frames * FRAME })
  }
  return seen
}

describe('a tube loaded by a body that lies down, or gets up, half way', () => {
  it.each([[1, 2], [2, 1]] as const)('the round going in keeps its pace (%s), those after it take the new one (%s)', (before, after) => {
    const weapon = pumpGun(1)
    weapon.beltPace = before
    expect(weapon.reload()).toBe(true)
    let frames = 0
    const times = timesOf(weapon, ['feed'], () => (++frames < 10 ? before : after)).map(({ at }) => at)
    const gaps = times.map((at, i) => at - (times[i - 1] ?? 0))
    expect(gaps.length).toBeGreaterThan(3)
    for (const gap of gaps.slice(1)) expect(gap / gaps[0]!).toBeCloseTo(after / before, 1)
  })

  it('the action of an empty gun is worked once its last round is in, and the reload is over after that', () => {
    const weapon = pumpGun(0)
    expect(weapon.reload()).toBe(true)
    const events = timesOf(weapon, ['feed', 'reload_stage'], (fed) => (fed >= 2 ? 2 : 1))
    const lastFeed = events.filter(({ type }) => type === 'feed').at(-1)!, stages = events.filter(({ type }) => type === 'reload_stage')
    expect(events.filter(({ type }) => type === 'feed')).toHaveLength(weapon.capacity)
    expect(stages.at(-1)!.at - lastFeed.at).toBeGreaterThan(0.5)
  })
})

describe('the shot that cuts the loading of a pump gun short', () => {
  /** Seconds to the next shot after one that came `share` into a round. */
  const nextAfter = (pace: number, share: number): number => {
    const weapon = pumpGun(3)
    weapon.beltPace = pace
    expect(weapon.reload()).toBe(true)
    weapon.update(share * pace * LOADS)
    expect(weapon.trigger([0, 1.5, 0], [...DIRECTION], FRAME, false).status).toBe('ok')
    return lasts(weapon, () => weapon.trigger([0, 1.5, 0], [...DIRECTION], 0, false).status !== 'ok')
  }

  it('on its feet, the next comes as soon as after any shot', () => {
    expect(nextAfter(1, 0.45)).toBeCloseTo(nextAfter(1, 0.99), 1)
  })

  it('lying, the action waits for the hand to come back round the flank', () => {
    const atPort = nextAfter(2, 0.95), atBelt = nextAfter(2, 0.43)
    expect(atBelt - atPort).toBeCloseTo(handBackSeconds({ share: 0.43, perRound: LOADS, pace: 2 }), 1)
    expect(atBelt - atPort).toBeGreaterThan(0.3)
  })
})
