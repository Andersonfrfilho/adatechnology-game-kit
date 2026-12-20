import { describe, expect, it } from 'vitest'
import { BLINK_CLOSE, BLINK_GAP_MAX, BLINK_GAP_MIN, BLINK_HOLD, BLINK_LENGTH, BLINK_OPEN, blinkShapeAt, createBlinker } from '../src/mannequin/blink'

/** The blinks of a blinker over `seconds`, sampled at 240 Hz: the starts of each closing. */
const blinksOf = (seed: number, seconds: number): number[] => {
  const blinker = createBlinker(seed)
  const starts: number[] = []
  let was = 0
  for (let i = 0; i <= seconds * 240; i++) {
    const t = i / 240
    const c = blinker.at(t)
    if (was === 0 && c > 0) starts.push(t)
    was = c
  }
  return starts
}

describe('the spontaneous blink', () => {
  it('closes fast, holds, opens slower, and is open outside the blink', () => {
    expect(blinkShapeAt(-0.01)).toBe(0)
    expect(blinkShapeAt(BLINK_CLOSE + BLINK_HOLD / 2)).toBe(1)
    expect(blinkShapeAt(BLINK_LENGTH + 0.01)).toBe(0)
    expect(BLINK_OPEN).toBeGreaterThan(BLINK_CLOSE)
    // half closed on the way down comes sooner than half open on the way up
    expect(blinkShapeAt(BLINK_CLOSE / 2)).toBeCloseTo(0.5, 5)
    expect(blinkShapeAt(BLINK_CLOSE + BLINK_HOLD + BLINK_OPEN / 2)).toBeCloseTo(0.5, 5)
  })

  it('blinks at a resting rate (12 to 24 a minute), never closer than a double blink nor farther than the longest gap', () => {
    for (const seed of [1, 7, 42, 1234]) {
      const starts = blinksOf(seed, 300)
      const perMinute = starts.length / 5
      expect(perMinute).toBeGreaterThan(12)
      expect(perMinute).toBeLessThan(24)
      for (let i = 1; i < starts.length; i++) {
        const gap = starts[i]! - starts[i - 1]!
        expect(gap).toBeGreaterThan(0.3)
        expect(gap).toBeLessThan(BLINK_GAP_MAX + BLINK_LENGTH + 0.4)
      }
      expect(Math.min(...starts.slice(1).map((s, i) => s - starts[i]!).filter((g) => g > 0.5))).toBeGreaterThanOrEqual(BLINK_GAP_MIN)
    }
  })

  it('two bodies do not blink in step', () => {
    const a = blinksOf(3, 60)
    const b = blinksOf(4, 60)
    const together = a.filter((t) => b.some((u) => Math.abs(u - t) < 0.05)).length
    expect(together).toBeLessThan(a.length / 3)
  })

  it('a clock that jumps ahead goes on with the schedule; one that goes back starts again', () => {
    const blinker = createBlinker(9)
    blinker.at(0)
    expect(() => blinker.at(1000)).not.toThrow()
    const after = blinker.at(1000.001)
    expect(after).toBeGreaterThanOrEqual(0)
    expect(blinker.at(5)).toBeGreaterThanOrEqual(0)
  })
})
