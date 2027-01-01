/**
 * What a fighter does with the other right against it (owner, 2026-12-23: "quando ficar muito próximo nas lutas a pessoa ou agarra ou dá um pulo para trás e continua"): hops back (`createBackHop`),
 * grabs, or nothing. Pure: the caller keeps one `CloseState` per pair, advances it every frame (`closeStateAfter`), asks (`closeActionOf`) and says what it did (`closeStateActed`).
 * It draws no luck of its own: `roll` is the caller's seeded number. Nothing is measured: every number of `CLOSE_QUARTERS` is CHOSEN, and a game passes its own.
 */
export type CloseTemperament = 'fighter' | 'defensive' | 'untrained'

export type CloseQuartersRules = {
  /** The bodies are against each other from this near, place to place (over the 0.5 m a host keeps bodies apart by; two that fight seldom get under 0.54), and until they are this far apart (metres). */
  readonly near: number
  readonly clear: number
  /** Seconds against each other before a body does something about it, and seconds after it did before it does again. */
  readonly dwell: number
  readonly cooldown: number
  /** Seconds between two hops of a body: with the other on it again sooner, it grabs. */
  readonly hopEvery: number
  /** How far apart a hop leaves the two, the shortest hop worth making and the longest, and what is left free behind the body once it lands (metres). */
  readonly apart: number
  readonly shortest: number
  readonly longest: number
  readonly behind: number
  /** The share of a fresh fighter's answers that is a hop (the rest is a grab), by temperament; it fades with tiredness, and from `spent` on there is no hop. */
  readonly hopShare: Readonly<Record<CloseTemperament, number>>
  readonly spent: number
}

export const CLOSE_QUARTERS: CloseQuartersRules = Object.freeze({
  near: 0.6,
  clear: 0.7,
  dwell: 0.25,
  cooldown: 1.5,
  hopEvery: 8,
  apart: 0.9,
  shortest: 0.25,
  longest: 0.75,
  behind: 0.15,
  hopShare: Object.freeze({ fighter: 0.65, defensive: 0.85, untrained: 0.5 }),
  spent: 0.85,
})

/** Whether the two are against each other, for how long, how long since the body last hopped or grabbed, and since it last hopped (left out: it never did) (seconds). */
export type CloseState = { readonly close: boolean; readonly seconds: number; readonly since: number; readonly sinceHop?: number }
export const CLOSE_STATE_START: CloseState = Object.freeze({ close: false, seconds: 0, since: Infinity })

/** The state `dt` seconds on, the bodies `distance` metres apart: close from `near` on, and until they are past `clear`. */
export const closeStateAfter = (params: { readonly state: CloseState; readonly distance: number; readonly dt: number; readonly rules?: CloseQuartersRules }): CloseState => {
  const { state, distance, dt, rules = CLOSE_QUARTERS } = params
  const close = distance <= (state.close ? rules.clear : rules.near)
  return { close, seconds: close && state.close ? state.seconds + dt : 0, since: state.since + dt, sinceHop: (state.sinceHop ?? Infinity) + dt }
}
/** The state after the body hopped or grabbed: it does neither again for `cooldown` seconds, and the bodies have to be against each other for `dwell` again. After a hop (`did`) the next one waits for `hopEvery`. */
export const closeStateActed = (state: CloseState, did?: 'hop' | 'grab'): CloseState => ({ close: state.close, seconds: 0, since: 0, sinceHop: did === 'hop' ? 0 : (state.sinceHop ?? Infinity) })

export type CloseInput = {
  readonly state: CloseState
  /** Place to place, metres. */
  readonly distance: number
  /** Free floor behind the body, metres: to the wall or the body in the way (Infinity: none). */
  readonly room: number
  /** 0 fresh to 1 spent (`FightVitals.tiredness()`). */
  readonly tiredness: number
  readonly temperament: CloseTemperament
  /** In the middle of a blow, a defence, a reaction, a fall or a rise: it does nothing else. */
  readonly busy: boolean
  /** 0 to 1, the caller's own luck. */
  readonly roll: number
  /** The longest hop of this body (`backHopLongestOf`), metres; none: the rules' alone. */
  readonly longest?: number
  /** Whether it may grab (default true): with no grab to play, it hops or does nothing. */
  readonly canGrab?: boolean
}
export type CloseAction = { readonly kind: 'none' } | { readonly kind: 'grab' } | { readonly kind: 'hop'; readonly distance: number }

const NONE: CloseAction = Object.freeze({ kind: 'none' })
const GRAB: CloseAction = Object.freeze({ kind: 'grab' })

/** How far the body would hop: what the two lack to be `apart`, no longer than it makes nor than the floor behind it; 0 when that is no hop worth making. */
export const closeHopOf = (input: Pick<CloseInput, 'distance' | 'room' | 'longest'>, rules: CloseQuartersRules = CLOSE_QUARTERS): number => {
  const most = Math.min(rules.longest, input.longest ?? Infinity, input.room - rules.behind)
  const hop = Math.min(most, Math.max(rules.shortest, rules.apart - input.distance))
  return hop >= rules.shortest ? hop : 0
}

/** Whether the body has a hop in it: not spent, and `hopEvery` since its last one. */
export const closeHopReady = (state: CloseState, tiredness: number, rules: CloseQuartersRules = CLOSE_QUARTERS): boolean => tiredness < rules.spent && (state.sinceHop ?? Infinity) >= rules.hopEvery

/** What the body does now. */
export const closeActionOf = (input: CloseInput, rules: CloseQuartersRules = CLOSE_QUARTERS): CloseAction => {
  const { state, tiredness } = input
  if (input.busy || !state.close || state.seconds < rules.dwell || state.since < rules.cooldown) return NONE
  const canGrab = input.canGrab ?? true
  const hop = closeHopReady(state, tiredness, rules) ? closeHopOf(input, rules) : 0
  if (hop > 0 && (!canGrab || input.roll < rules.hopShare[input.temperament] * (1 - tiredness / rules.spent))) return { kind: 'hop', distance: hop }
  return canGrab ? GRAB : NONE
}
