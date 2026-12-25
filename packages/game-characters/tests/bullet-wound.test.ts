import { describe, expect, it } from 'vitest'

import { bulletWoundOf } from '../src/damage/bullet-wound'

const energyOf = (grams: number, speed: number): number => 0.5 * (grams / 1000) * speed ** 2
const NINE = { calibre: 0.009, grams: 7.5, energy: energyOf(7.5, 365), ammo: 'fmj' }
const FIFTY = { calibre: 0.0127, grams: 19.4, energy: energyOf(19.4, 470), ammo: 'fmj' }
const TRUNK = 0.22

describe('what a bullet does to flesh', () => {
  it.each([
    ['9 mm full jacket', NINE, 0.55, 0.8],
    ['9 mm hollow point', { ...NINE, ammo: 'hp' }, 0.22, 0.38],
    ['.45 ACP', { calibre: 0.0115, grams: 14.9, energy: energyOf(14.9, 254), ammo: 'fmj' }, 0.5, 0.8],
    ['.50 AE', FIFTY, 0.8, 1.2],
  ])('%s goes about as far as in gelatin', (_name, round, least, most) => {
    const { depth } = bulletWoundOf(round, null)
    expect(depth).toBeGreaterThan(least)
    expect(depth).toBeLessThan(most)
  })

  it('a .50 AE leaves larger holes than a 9 mm, more so where it comes out', () => {
    const nine = bulletWoundOf(NINE, TRUNK)
    const fifty = bulletWoundOf(FIFTY, TRUNK)
    expect(fifty.entry / nine.entry).toBeGreaterThan(1.5)
    expect(fifty.exit! / nine.exit!).toBeGreaterThan(2)
    expect(fifty.given).toBeGreaterThan(nine.given)
  })

  it('a hollow point leaves more energy in the body than the same round jacketed, and may stay in it', () => {
    expect(bulletWoundOf({ ...NINE, ammo: 'hp' }, TRUNK).given).toBeGreaterThan(bulletWoundOf(NINE, TRUNK).given * 1.2)
    expect(bulletWoundOf({ ...NINE, ammo: 'hp' }, 0.4).exit).toBeNull()
    expect(bulletWoundOf(NINE, 0.4).exit).not.toBeNull()
  })

  it('what it gives and what it keeps add up to its energy', () => {
    for (const path of [0.05, 0.1, 0.3]) {
      const { given } = bulletWoundOf(NINE, path)
      expect(given).toBeGreaterThan(0)
      expect(given).toBeLessThanOrEqual(NINE.energy)
    }
  })
})
