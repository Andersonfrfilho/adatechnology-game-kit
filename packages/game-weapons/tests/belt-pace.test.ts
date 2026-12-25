import { describe, expect, it } from 'vitest'

import { createArsenal } from '../src'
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
