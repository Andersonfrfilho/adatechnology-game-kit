import { SALT, unit } from './identity'

/**
 * How a body comes at what it hunts (`CrowdTraits.approach`): each in a way of its own, drawn from its identity, so a pack does not come in on straight lines. Some come straight, some reel from side to
 * side, some come round by a flank: nobody tells them to surround anyone, it is what the three together do. All of them close straight in at the end.
 */
export type ApproachRules = {
  /** The shares of those who reel and of those who come round; the rest come straight. */
  readonly reels: number
  readonly rounds: number
  /** The most each is off the straight way, radians: reeling, coming round, and the little that everyone sways. */
  readonly reelsBy: number
  readonly roundsBy: number
  readonly swaysBy: number
  /** Metres: from the first in they straighten up, and from the second on they come straight. */
  readonly closes: readonly [from: number, until: number]
  /** The share of its speed it goes at, never even, between these two. */
  readonly pace: readonly [least: number, most: number]
  /** Now and then it stands a moment: the chance in each stretch of its walk, and for how much of the stretch. */
  readonly stands: { readonly chance: number; readonly share: number }
  /** Seconds of a stretch. */
  readonly stretch: number
}

/** Radians a second of the two sways that make up a reel: out of step with each other, it never repeats itself. */
const SWAYS = [0.55, 1.27] as const
/** The first of them is the wide one. */
const WIDE = 0.65
const TURN = Math.PI * 2

const smooth = (t: number): number => {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}

/** Writes into `out` the radians off the straight way and the share of its speed that body `identity` goes with at second `clock`, `distance` metres from what it hunts. */
export function approachOf(identity: number, clock: number, distance: number, rules: ApproachRules, out: Float64Array): void {
  const open = smooth((distance - rules.closes[1]) / (rules.closes[0] - rules.closes[1]))
  const drawn = unit(identity, 0, SALT.APPROACH)
  const isReeling = drawn < rules.reels
  const isRounding = !isReeling && drawn < rules.reels + rules.rounds
  const sway = WIDE * Math.sin(clock * SWAYS[0] + TURN * unit(identity, 1, SALT.APPROACH)) + (1 - WIDE) * Math.sin(clock * SWAYS[1] + TURN * unit(identity, 2, SALT.APPROACH))
  const side = unit(identity, 3, SALT.APPROACH) < 0.5 ? -1 : 1
  const round = isRounding ? side * rules.roundsBy * (0.6 + 0.4 * unit(identity, 4, SALT.APPROACH)) : 0
  out[0] = open * (round + sway * (isReeling ? rules.reelsBy : rules.swaysBy))
  // each in stretches of its own: the pace goes from the one of a stretch to the one of the next
  const at = clock / rules.stretch + unit(identity, 5, SALT.APPROACH)
  const stretch = Math.floor(at)
  const [least, most] = rules.pace
  const paceAt = (n: number): number => least + (most - least) * unit(identity, n, SALT.PACE)
  const share = at - stretch
  const pace = paceAt(stretch) + (paceAt(stretch + 1) - paceAt(stretch)) * smooth(share)
  out[1] = open > 0 && share < rules.stands.share && unit(identity, stretch, SALT.STANDS) < rules.stands.chance ? 0 : pace
}
