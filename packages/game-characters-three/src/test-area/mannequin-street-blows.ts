import { skeleton as pure } from '@adatechnology/game-characters'
import type { PedestrianBlow } from '@adatechnology/game-crowd'

/**
 * How hard the player's blows land on the walkers of the street (owner, 2026-12-21: "estou batendo neles e nada está acontecendo"): the force of `PedestrianFlow.strike` (0 to 1 of the shove's
 * scale: a standing body falls at 0.5) of a punch, a kick and a shove. The blow is read as a bump is: a light one jolts, a firm one stumbles, a hard one throws down. All of it CHOSEN (nothing
 * measured), one object a game patches.
 */
export const STREET_BLOWS = Object.freeze({
  /** A punch: the strength the play gives each (`BLOW_STRENGTH`, 0 to 1) times this, and a head blow times `head` more. A jab stumbles, a cross or a hook to the head throws down. */
  punch: 0.6,
  head: 1.2,
  /** A kick by where it goes (the force of the whole kick): the trunk and the ribs stumble hard, the thigh jolts. The sweep (the foot) always throws down. */
  kick: Object.freeze({ trunk: 0.45, ribs: 0.4, thigh: 0.25, foot: 0 } as const),
})

/** The force of a punch of `strength` (0 to 1) at the head or the body. */
export const punchBlowOf = (strength: number, zone: 'head' | 'body', rules: typeof STREET_BLOWS = STREET_BLOWS): Omit<PedestrianBlow, 'away'> => ({ energy: Math.min(1, strength * rules.punch * (zone === 'head' ? rules.head : 1)) })

/** The force of a kick at `target`; the sweep (the foot) throws the body down. */
export const kickBlowOf = (target: pure.KickTarget, rules: typeof STREET_BLOWS = STREET_BLOWS): Omit<PedestrianBlow, 'away'> => (target === 'foot' ? { fell: true } : { energy: rules.kick[target] })

/** The force of the player's shove: its impulse (N s), read against the walker's own mass. */
export const shoveBlowOf = (impulse: number): Omit<PedestrianBlow, 'away'> => ({ impulse })
