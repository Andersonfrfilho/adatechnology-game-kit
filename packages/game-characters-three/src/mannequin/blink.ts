/**
 * The spontaneous blink every body does on its own: the lids close fast, stay shut a moment and open slower, at a person's resting rate, never in step with another body.
 *
 * Numbers (declared from the literature): about 17 blinks a minute at rest (Bentivoglio et al. 1997, Movement Disorders 12(6), 1028-1034: 17 +- 13 at rest), so a mean gap of
 * about 3.5 s, spread 1.2 to 7 s; the lid comes down in about 80 ms and goes up in about 170 ms (VanderWerf et al. 2003, J Neurophysiol 89: the down phase is the faster one);
 * one blink in eight is followed at once by a second one.
 */

/** How long the lid takes to close, stays closed and takes to open, seconds. */
export const BLINK_CLOSE = 0.08
export const BLINK_HOLD = 0.03
export const BLINK_OPEN = 0.17
export const BLINK_LENGTH = BLINK_CLOSE + BLINK_HOLD + BLINK_OPEN
/** The gap between two blinks, seconds: shortest, mean and longest. */
export const BLINK_GAP_MIN = 1.2
export const BLINK_GAP_MEAN = 3.5
export const BLINK_GAP_MAX = 7
/** The share of blinks followed at once by another, and the gap to it (seconds, start to start). */
export const DOUBLE_BLINK_SHARE = 0.125
export const DOUBLE_BLINK_GAP = 0.35

/** A small seeded generator (mulberry32): each body its own sequence, the same every run. */
const random = (seed: number): (() => number) => {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** How closed one blink leaves the lid `since` seconds after it began, 0 open to 1 closed. */
export const blinkShapeAt = (since: number): number => {
  if (since <= 0 || since >= BLINK_LENGTH) return 0
  if (since < BLINK_CLOSE) {
    const u = since / BLINK_CLOSE
    return u * u * (3 - 2 * u)
  }
  if (since < BLINK_CLOSE + BLINK_HOLD) return 1
  const u = (since - BLINK_CLOSE - BLINK_HOLD) / BLINK_OPEN
  return 1 - u * u * (3 - 2 * u)
}

export type Blinker = {
  /** How closed the lids are at `seconds` (a clock that only goes forward; a clock that goes back starts the schedule again from there). */
  at(seconds: number): number
}

/** The blinks of one body: `seed` gives it its own schedule (two bodies with different seeds never blink in step). */
export const createBlinker = (seed: number): Blinker => {
  const next = random(seed)
  const gap = (): number => {
    // an exponential gap about the mean, held between the shortest and the longest
    const drawn = -Math.log(1 - next() * 0.999) * (BLINK_GAP_MEAN - BLINK_GAP_MIN) + BLINK_GAP_MIN
    return Math.min(BLINK_GAP_MAX, drawn)
  }
  let start = Number.NaN
  let following = Number.NaN
  let last = Number.NaN
  const plan = (from: number): void => {
    // the first blink of a body falls anywhere in its first gap, so bodies made together do not blink together
    start = from + gap() * next()
    following = next() < DOUBLE_BLINK_SHARE ? start + DOUBLE_BLINK_GAP : Number.NaN
  }
  return {
    at(seconds) {
      if (!(seconds >= last)) plan(seconds)
      last = seconds
      // past the blink planned (and its double): the next one, as many times as the clock jumped over
      for (let end = (Number.isNaN(following) ? start : following) + BLINK_LENGTH; seconds >= end; end = (Number.isNaN(following) ? start : following) + BLINK_LENGTH) {
        start = end + gap()
        following = next() < DOUBLE_BLINK_SHARE ? start + DOUBLE_BLINK_GAP : Number.NaN
      }
      return Math.max(blinkShapeAt(seconds - start), Number.isNaN(following) ? 0 : blinkShapeAt(seconds - following))
    },
  }
}
