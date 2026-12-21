/**
 * The input of a fighter's blows (owner, 2026-12-21: "estou clicando com o mouse várias vezes com o golpe e ele não parte para o combo"): a press while a blow plays is not lost, it is
 * kept and throws the next blow when the one playing opens its way to the next (`window`: by default from its contact, as a boxer's combination: the next punch leaves as the first
 * lands, its hand coming back while the other goes); presses in a row chain the steps of a combo, and a pause longer than the combo's `reset` after a blow is back on its guard starts it
 * over. The first press during a blow counts, the ones after it are let go (`keep`): mashing the button never piles up blows. The one rule for every body that chains blows (the test
 * room's clicks, the mannequin's fighting layer). Pure, no allocation per call; the numbers are `STRIKE_CHAIN_DEFAULTS`.
 *
 * Measured: the retraction of a punch is 120 to 210 ms (the wearable-sensor study the strikes' timing comes from, Sensors 2021, 21(23), 7882), so a blow chained at the contact has the
 * hand of the one before back by the time it lands. Chosen, not measured: the single press kept.
 */

export type StrikeChainRules = {
  /** Share of a blow's recovery (from its impact to its end, back on the guard), counted back from the end, in which the next blow may start (1: from the impact); a press before it waits for it. */
  readonly window: number
  /** Presses kept while a blow plays before its window: the first ones count, the rest are let go. */
  readonly keep: number
}

export const STRIKE_CHAIN_DEFAULTS: StrikeChainRules = { window: 1, keep: 1 }

/** When a blow that lands at `impact` and is back on its guard at `end` (seconds on any clock) lets the next one start: the rule of `createStrikeChain`, for a caller that counts its own clock. */
export const opensAtOf = (impact: number, end: number, rules: Pick<StrikeChainRules, 'window'> = STRIKE_CHAIN_DEFAULTS): number =>
  impact + Math.max(0, end - impact) * (1 - Math.min(1, Math.max(0, rules.window)))

/** What a press does: throws a blow `now`, is `kept` for the window of the one playing, or is `dropped` (one already kept). */
export type StrikePress = 'now' | 'kept' | 'dropped'

export type StrikeChain = {
  /** A press at `now` (seconds of the caller's clock). */
  press(now: number): StrikePress
  /** A blow was thrown at `now`: `impactIn` seconds to its impact, `recovery` from its impact to its end (0: a blow over at its impact). */
  thrown(now: number, impactIn: number, recovery: number): void
  /** Whether a kept press throws its blow at `now` (the window of the one playing is open): true once per kept press. */
  due(now: number): boolean
  /** Puts back the kept press `due` gave when its blow could not be thrown then (the tool's own pace, a fist's rate): `due` gives it again on the next call in the window. */
  putBack(): void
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
      endsAt = impact + Math.max(0, recovery)
      opensAt = opensAtOf(impact, endsAt, { window })
    },
    due(now) {
      if (kept === 0 || now < opensAt) return false
      kept--
      return true
    },
    putBack() {
      kept = Math.min(keep, kept + 1)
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
