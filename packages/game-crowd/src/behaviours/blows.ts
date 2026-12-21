/**
 * What the blows of an outside body (the player's punch, kick, shove) do to a walker of the flow (`PedestrianFlow.strike`): a blow is an impulse (N s: the effective mass of what strikes times its
 * speed), read against the walker's own mass as a shove is (`skeleton.shoveEnergyOf`), then by where it lands. A heavier body takes the same blow less; one that saw it coming stands braced; one
 * already stumbling is unbalanced. A head blow that is hard enough knocks the body out (it goes down limp, by a chance that rises with the force). All of it CHOSEN, nothing measured: one object
 * a game patches (`PedestrianFlowOptions.blows`).
 */
export type BlowZone = 'head' | 'body' | 'legs'

export type BlowRules = {
  /** The share of the energy that moves the body, by where the blow lands. */
  readonly zone: Readonly<Record<BlowZone, number>>
  /** A head blow knocks out with a chance that goes from 0 at `knockoutFrom` to 1 at `knockoutFull` of its energy times `knockoutGain` (the head is the weak place). */
  readonly knockoutGain: number
  readonly knockoutFrom: number
  readonly knockoutFull: number
  /** The spread of the impulse from one blow to the next (a share, plus or minus), drawn from the flow's own seeded stream. */
  readonly spread: number
}

export const BLOW_RULES: BlowRules = Object.freeze({
  zone: Object.freeze({ head: 1.6, body: 1, legs: 0.7 }),
  knockoutGain: 3,
  knockoutFrom: 0.45,
  knockoutFull: 0.75,
  spread: 0.12,
})

/** The chance (0 to 1) that a head blow of `energy` (0 to 1, before the zone) knocks the body out. */
export const knockoutChanceOf = (energy: number, rules: BlowRules = BLOW_RULES): number => Math.max(0, Math.min(1, (energy * rules.knockoutGain - rules.knockoutFrom) / (rules.knockoutFull - rules.knockoutFrom)))
