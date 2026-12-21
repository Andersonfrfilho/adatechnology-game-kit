/**
 * The input of a fighter's blows (owner, 2026-12-21: "estou clicando com o mouse várias vezes com o golpe e ele não parte para o combo"): a press while a blow plays is not lost, it is
 * kept and throws the next blow when the one playing opens its way to the next (`window`: the end of its way back to the guard, so the next one's drive meets the fist coming back and the
 * guard is not reached in between); presses in a row chain the steps of a combo, and a pause longer than the combo's `reset` after a blow is back on its guard starts it over. The first
 * press during a blow counts, the ones after it are let go (`keep`): mashing the button never piles up blows. Pure, no allocation per call; the numbers are `STRIKE_CHAIN_DEFAULTS`.
 *
 * Chosen, not measured: the share of the way back (40 %) the next blow may start in, and the single press kept. A boxer's combination starts the next punch as the hand coming back passes
 * the chin (the retraction is 120 to 210 ms in the wearable-sensor study the strikes' timing comes from, Sensors 2021, 21(23), 7882), not from a still guard.
 */

export type StrikeChainRules = {
  /** Share of a blow's recovery (from its impact to its end, back on the guard), counted back from the end, in which the next blow may start; a press before it waits for it. */
  readonly window: number
  /** Presses kept while a blow plays before its window: the first ones count, the rest are let go. */
  readonly keep: number
}

export const STRIKE_CHAIN_DEFAULTS: StrikeChainRules = { window: 0.4, keep: 1 }

/** What a press does: throws a blow `now`, is `kept` for the window of the one playing, or is `dropped` (one already kept). */
export type StrikePress = 'now' | 'kept' | 'dropped'

export type StrikeChain = {
  /** A press at `now` (seconds of the caller's clock). */
  press(now: number): StrikePress
  /** A blow was thrown at `now`: `impactIn` seconds to its impact, `recovery` from its impact to its end (0: a blow over at its impact). */
  thrown(now: number, impactIn: number, recovery: number): void
  /** Whether a kept press throws its blow at `now` (the window of the one playing is open): true once per kept press. */
  due(now: number): boolean
  /** The step of a combo of `length` steps the blow thrown at `now` is: the next one while the blow before is less than `reset` seconds back on its guard, else the first. Advances the chain. */
  step(now: number, length: number, reset: number): number
  /** When the window of the blow playing opens (the next blow may start), on the caller's clock; -Infinity before the first. */
  readonly opensAt: number
  /** Presses kept now. */
  readonly kept: number
  /** Lets the kept presses go and starts the chain over (the combo turned off, the hands taken by something else); the blow playing still opens its window when it does. */
  clear(): void
}

export const createStrikeChain = (rules: Partial<StrikeChainRules> = {}): StrikeChain => {
  const { window, keep } = { ...STRIKE_CHAIN_DEFAULTS, ...rules }
  let opensAt = -Infinity
  let endsAt = -Infinity
  let kept = 0
  let next = 0
  return {
    press(now) {
      if (now >= opensAt && kept === 0) return 'now'
      if (kept >= keep) return 'dropped'
      kept++
      return 'kept'
    },
    thrown(now, impactIn, recovery) {
      const impact = now + Math.max(0, impactIn)
      const back = Math.max(0, recovery)
      endsAt = impact + back
      opensAt = impact + back * (1 - Math.min(1, Math.max(0, window)))
    },
    due(now) {
      if (kept === 0 || now < opensAt) return false
      kept--
      return true
    },
    step(now, length, reset) {
      if (length <= 0) return 0
      const index = now - endsAt > reset ? 0 : next % length
      next = (index + 1) % length
      return index
    },
    get opensAt() {
      return opensAt
    },
    get kept() {
      return kept
    },
    clear() {
      kept = 0
      next = 0
      endsAt = -Infinity
    },
  }
}
