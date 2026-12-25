import { describe, expect, it } from 'vitest'

import { DISARM, createSeizing, knockOutcome } from '../src/disarm'

const FRAME = 1 / 60
/** Seconds until it is over, with `tugs` a second. */
const played = (hands: 1 | 2, tugs = 0, braced = false) => {
  const seizing = createSeizing()
  let t = 0
  for (let owed = 0; !seizing.outcome && t < 10; t += FRAME) {
    for (owed += tugs * FRAME; owed >= 1; owed--) seizing.tug()
    seizing.update(FRAME, { hands, braced })
  }
  return { outcome: seizing.outcome, t }
}

describe('a gun seized', () => {
  it('is lost if nothing is done, sooner with one hand on it', () => {
    const [two, one] = [played(2), played(1)]
    expect([two.outcome, one.outcome]).toEqual(['taken', 'taken'])
    expect(one.t).toBeLessThan(two.t)
    expect(played(2, 0, true).t).toBeGreaterThan(two.t)
  })
  it('is kept by pulling it back, which takes more with one hand', () => {
    expect(played(2, 3).outcome).toBe('kept')
    expect(played(1, 3).outcome).toBe('taken')
    expect(played(1, 9).outcome).toBe('kept')
  })
  it('is let go by whoever is hurt, and what is over stays as it ended', () => {
    const seizing = createSeizing()
    seizing.hurt()
    expect(seizing.outcome).toBe('kept')
    const lost = createSeizing()
    lost.update(10, { hands: 1 })
    lost.hurt()
    lost.tug()
    expect(lost.outcome).toBe('taken')
  })
})

describe('a blow on the hand', () => {
  it('knocks the gun out of one hand more often than out of two', () => {
    const between = (DISARM.knock.two + DISARM.knock.one) / 2
    expect(knockOutcome({ hands: 1 }, between)).toBe('dropped')
    expect(knockOutcome({ hands: 2 }, between)).toBe('kept')
    expect(knockOutcome({ hands: 2 }, 0)).toBe('dropped')
    expect(knockOutcome({ hands: 1 }, 0.999)).toBe('kept')
  })
})
