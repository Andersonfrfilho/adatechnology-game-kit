import { skeleton as pure } from '@adatechnology/game-characters'
import type { PedestrianBlow } from '@adatechnology/game-crowd'

/**
 * How hard the player's blows land on the walkers of the street (owner, 2026-12-21: "estou batendo neles e nada está acontecendo"): each blow is an impulse (N s) = the effective mass of what
 * strikes (the fist with the forearm behind it, the leg) times its speed at the contact, read by `PedestrianFlow.strike` against the walker's own mass, as the shove's is. A head blow hard
 * enough knocks the body out (a chance that rises with the force, `BLOW_RULES`). All CHOSEN (nothing measured), one object a game patches.
 */
export const STREET_BLOWS = Object.freeze({
  /** A punch: the effective mass (kg) and the speed (m/s) at the contact of each of the player's strikes (the jab is the light one). */
  fist: Object.freeze({ mass: 4, speed: Object.freeze({ jab: 6.5, punch_right: 9, hook: 8.5, uppercut: 8 }) as Readonly<Record<string, number>>, fallback: 8 }),
  /** A kick: the effective mass of the leg (kg) and the speed of the foot (m/s) by the kick, the thigh kick (the player looking down) a half of it. */
  leg: Object.freeze({ mass: 7, speed: Object.freeze({ front: 8, side: 9, round: 10.5 }) as Readonly<Record<string, number>>, thigh: 0.5 }),
})

type Force = Omit<PedestrianBlow, 'from'>

/** The force of the player's punch `id` at the head or the body. */
export const punchBlowOf = (id: string, zone: 'head' | 'body', rules: typeof STREET_BLOWS = STREET_BLOWS): Force => ({ impulse: rules.fist.mass * (rules.fist.speed[id] ?? rules.fist.fallback), zone })

/** The force of a kick of `kind` at `target`; the sweep (the foot) throws the body down. */
export const kickBlowOf = (kind: pure.KickKind, target: pure.KickTarget, rules: typeof STREET_BLOWS = STREET_BLOWS): Force => {
  if (target === 'foot') return { fell: true, zone: 'legs' }
  const impulse = rules.leg.mass * (rules.leg.speed[kind] ?? rules.leg.speed.front!) * (target === 'thigh' ? rules.leg.thigh : 1)
  return { impulse, zone: target === 'thigh' ? 'legs' : 'body' }
}

/** The force of the player's shove: its impulse (N s), read against the walker's own mass. */
export const shoveBlowOf = (impulse: number): Force => ({ impulse, zone: 'body' })
