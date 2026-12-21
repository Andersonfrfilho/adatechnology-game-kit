/**
 * The chain of a bump (owner, 2026-12-21: "quem cai, cambaleia ou é empurrado vira fonte de esbarrão"): a body that is thrown by a bump (a fall, a stumble) is a moving mass for whoever stands
 * where it goes. Its trunk topples over the feet, so it reaches a metre or more from them in a fall; it meets the next body with the velocity it was thrown with and a share of its mass, and
 * `bumpOf` decides what that does (mass, angle, whether the one hit saw it coming): there is no count of levels, the chain stops when the push is under what a body feels. Nothing here is
 * measured (no source opened gives the horizontal speed of a toppling trunk for a game body), every number of `CHAIN_RULES` is CHOSEN and one exported object a game patches.
 */
import type { BumpReaction } from './bump'

/** The numbers of a chain (all CHOSEN). */
export type ChainRules = {
  /** Seconds a fall takes to bring the trunk down (the topple), and the most the head goes from the feet (m: a body of 1.75 m falling about its feet reaches about its height, less the knees' give). */
  readonly fallSeconds: number
  readonly trunkReach: number
  /** The trunk points that take space while it topples (shares of `trunkReach`: hips, chest, head) and the half width of the trunk at each (m). */
  readonly trunkAt: readonly number[]
  readonly trunkRadius: number
  /** The horizontal speed (m/s) of the head as it lands, in a fall thrown at full energy (a lighter fall: `fallSlowest` of it at the least); the rest of the trunk is slower by its share of the reach. */
  readonly trunkSpeed: number
  readonly fallSlowest: number
  /** The share of the body's mass the trunk brings to a body it falls on (the legs stay on the ground). */
  readonly trunkMass: number
  /** A stumble carries the body this fast (m/s) along the way it was thrown while its steps last. */
  readonly staggerSpeed: number
  /** A body reacts to a chain bump at most once in this many seconds: the chain cannot oscillate between two bodies. */
  readonly reactEvery: number
}

export const CHAIN_RULES: ChainRules = Object.freeze({
  fallSeconds: 0.75,
  trunkReach: 1.4,
  trunkAt: Object.freeze([0.35, 0.7, 1]),
  trunkRadius: 0.25,
  trunkSpeed: 5.5,
  fallSlowest: 0.4,
  trunkMass: 0.7,
  staggerSpeed: 1.4,
  reactEvery: 1,
})

/** A body thrown by a bump: how (`fall` or `stagger`), the unit way (world) it goes, the speed it began with (m/s) and for how long (seconds). */
export type Toppling = {
  readonly kind: 'fall' | 'stagger'
  readonly way: readonly [number, number]
  readonly speed: number
  readonly seconds: number
}

/** The toppling a reaction starts: the way it was thrown (`kick`), faster the harder it was hit; none for a jolt or a bump that threw nothing. */
export const topplingOf = (reaction: BumpReaction, seconds: number, rules: ChainRules = CHAIN_RULES): Toppling | null => {
  const kind = reaction.outcome.kind
  if (kind !== 'fall' && kind !== 'stagger') return null
  const length = Math.hypot(reaction.kick[0], reaction.kick[1])
  if (length < 1e-6) return null
  const way: readonly [number, number] = [reaction.kick[0] / length, reaction.kick[1] / length]
  const energy = Math.max(0, Math.min(1, reaction.request.energy))
  if (kind === 'stagger') return { kind, way, speed: rules.staggerSpeed * (0.5 + 0.5 * energy), seconds }
  return { kind, way, speed: rules.trunkSpeed * (rules.fallSlowest + (1 - rules.fallSlowest) * energy), seconds: rules.fallSeconds }
}

/** One point of a toppling trunk: where it is (world offset from the feet) and how fast it goes (m/s, world). */
export type TopplingPoint = { readonly offset: readonly [number, number]; readonly velocity: readonly [number, number] }

/**
 * Where the toppling body takes space `at` seconds after it began, and the share of its mass that arrives: none once it is down (or its steps are over). A fall swings the trunk over the feet like a rod
 * (the farther from the feet, the faster, and faster as it goes: the head is the quickest at the end, `speed` is its speed as it lands); a stumble moves the body as one at `speed`, slowing as its steps end (the engine moves it only when they end, the trunk is where its steps have taken it).
 */
export const topplingAt = (toppling: Toppling, at: number, rules: ChainRules = CHAIN_RULES): { readonly points: readonly TopplingPoint[]; readonly mass: number } | null => {
  if (at < 0 || at >= toppling.seconds) return null
  const done = at / toppling.seconds
  const [wx, wz] = toppling.way
  if (toppling.kind === 'stagger') {
    const v = toppling.speed * (1 - done)
    // the steps carry it along the way it was thrown: the distance gone is what its slowing speed adds up to
    const gone = toppling.speed * (at - (at * at) / (2 * toppling.seconds))
    return { points: [{ offset: [wx * gone, wz * gone], velocity: [wx * v, wz * v] }], mass: 1 }
  }
  const ramp = 0.3 + 0.7 * done
  return {
    points: rules.trunkAt.map((share) => ({ offset: [wx * rules.trunkReach * share * done, wz * rules.trunkReach * share * done] as const, velocity: [wx * toppling.speed * share * ramp, wz * toppling.speed * share * ramp] as const })),
    mass: rules.trunkMass,
  }
}
