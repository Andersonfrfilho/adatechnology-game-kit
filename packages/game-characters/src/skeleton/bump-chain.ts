/**
 * The chain of a bump (owner, 2026-12-21: "quem cai, cambaleia ou é empurrado vira fonte de esbarrão"): a body that is thrown by a bump (a fall, a stumble) is a moving mass for whoever stands
 * where it goes. Its trunk topples over the feet like a rod of length L about its lower end (the inverted pendulum of a body falling stiff): from the tilt `theta` and rate
 * `omega` it starts with, energy gives omega^2 = omega0^2 + (3 g / L) (cos theta0 - cos theta), so the angular acceleration is (3 g / 2 L) sin theta; a point at the share `s` of the rod is
 * `s L sin theta` from the feet and goes `s L omega cos theta` horizontally, and the end of a rod meets what it hits with the effective mass m / 3 (the moment of inertia m L^2 / 3 over L^2). It meets
 * the next body with that velocity and mass and `bumpOf` decides what that does (mass, angle, whether the one hit saw it coming): there is no count of levels, the chain stops when the push is
 * under what a body feels. What is passed on is less than what was received: the push that starts the fall dies by `decay` for each body it went through, and the rod's mass is a third of the body's.
 * The formulas are the textbook's; the numbers of `CHAIN_RULES` (length, push, decay) are CHOSEN, one exported object a game patches.
 */
import type { BumpReaction } from './bump'
import type { ShoveBase } from './shove'

/** The numbers of a chain. */
export type ChainRules = {
  /** The rod's length L (m): the head's height less the give of the knees, about the feet. */
  readonly length: number
  /** The trunk points that take space while it topples (shares of `length`: hips, chest, head) and the half width of the trunk at each (m). */
  readonly trunkAt: readonly number[]
  readonly trunkRadius: number
  /** The tilt (radians) a fall starts at, and the speed (m/s) the head is thrown at by a push of full energy (a lighter push, less; each body the push went through, times `decay`). */
  readonly startTilt: number
  readonly startSpeed: number
  /** The share of the push a body hit by a thrown one passes on when it is thrown in turn (per body the chain went through): under 1, so what is passed on is less than what was received. */
  readonly decay: number
  /** The share of the body's mass that arrives at the end of the toppling rod (m / 3: the rod's effective mass at its end). */
  readonly trunkMass: number
  /** A stumble carries the body this fast (m/s) along the way it was thrown while its steps last (at full energy, times `decay` per body). */
  readonly staggerSpeed: number
  /** The share of the impulse a pressed body takes up before it moves (`BumpRules.absorb`'s place): a body with another against it on the far side has no slack for its soft tissue and its arms, the push goes through it. Lower than `absorb`. A host decides where bodies are pressed (game-crowd: only a pressed crowd, `crowdedGap` set). */
  readonly pressedAbsorb: number
  /** How near (m, beyond the shoulders touching) another body on the far side makes a body pressed: the arms and the clothes between them. */
  readonly pressedGap: number
  /** The base of a pressed body (see `pressedAbsorb`): it cannot set its feet apart or step, so it stands as on one leg (`ShoveBase`'s margins: 0.28 against 0.5 at ease). */
  readonly pressedBase: ShoveBase
  /** A body reacts to a chain bump at most once in this many seconds: the chain cannot oscillate between two bodies. */
  readonly reactEvery: number
}

export const CHAIN_RULES: ChainRules = Object.freeze({
  length: 1.4,
  trunkAt: Object.freeze([0.35, 0.7, 1]),
  trunkRadius: 0.25,
  startTilt: 0.1,
  startSpeed: 2,
  decay: 0.6,
  trunkMass: 1 / 3,
  staggerSpeed: 1.4,
  pressedAbsorb: 0.2,
  pressedGap: 0.15,
  pressedBase: 'one-leg',
  reactEvery: 1,
})

const GRAVITY = 9.81
/** The step the rod is integrated at (s). */
const STEP = 1 / 240

/** One point of a toppling trunk: where it is (world offset from the feet) and how fast it goes (m/s, world). */
export type TopplingPoint = { readonly offset: readonly [number, number]; readonly velocity: readonly [number, number] }

/** What a toppling body takes space with at a moment (the same object each time for the same toppling: read it before asking again). */
export type TopplingState = { readonly points: readonly TopplingPoint[]; readonly mass: number }

type Scratch = { points: { offset: [number, number]; velocity: [number, number] }[]; mass: number }

/** A body thrown by a bump: how (`fall` or `stagger`), the unit way (world) it goes, how long it lasts (seconds), how many bodies the push went through, and the push (m/s) that started it. */
export type Toppling = {
  readonly kind: 'fall' | 'stagger'
  readonly way: readonly [number, number]
  readonly seconds: number
  readonly generation: number
  readonly speed: number
  /** A fall: the rod's tilt and rate at each `STEP` until it lands (the integral of its motion, made once). */
  readonly tilt: Float32Array
  readonly rate: Float32Array
  readonly scratch: Scratch
}

/**
 * The toppling a reaction starts, for a body the push went through `generation` bodies to reach (0 the first one hit): the way it was thrown (`kick`), its push from the energy it took (never more than
 * the push of the one before, `decay`); none for a jolt or a bump that threw nothing. A fall's duration is the rod's own (from the tilt it starts at to lying), a stumble's `seconds`.
 */
export const topplingOf = (reaction: BumpReaction, seconds: number, rules: ChainRules = CHAIN_RULES, generation = 0): Toppling | null => {
  const kind = reaction.outcome.kind
  if (kind !== 'fall' && kind !== 'stagger') return null
  const length = Math.hypot(reaction.kick[0], reaction.kick[1])
  if (length < 1e-6) return null
  const way: readonly [number, number] = [reaction.kick[0] / length, reaction.kick[1] / length]
  const energy = Math.max(0, Math.min(1, reaction.request.energy))
  const scratch: Scratch = { points: rules.trunkAt.map(() => ({ offset: [0, 0], velocity: [0, 0] })), mass: 1 }
  const lost = rules.decay ** generation
  if (kind === 'stagger') return { kind, way, seconds, generation, speed: rules.staggerSpeed * energy * lost, tilt: new Float32Array(0), rate: new Float32Array(0), scratch: { points: [{ offset: [0, 0], velocity: [0, 0] }], mass: 1 } }
  // the rod from its start tilt, thrown at `speed` at its end: theta'' = (3 g / 2 L) sin theta, until it lies (90 degrees)
  const speed = rules.startSpeed * energy * lost
  let theta = rules.startTilt
  let omega = speed / rules.length
  const pull = (3 * GRAVITY) / (2 * rules.length)
  const tilt: number[] = []
  const rate: number[] = []
  for (let t = 0; theta < Math.PI / 2 && t < 4; t += STEP) {
    tilt.push(theta)
    rate.push(omega)
    // velocity Verlet: second order, so the rod keeps its energy
    const before = pull * Math.sin(theta)
    theta += omega * STEP + 0.5 * before * STEP * STEP
    omega += 0.5 * (before + pull * Math.sin(theta)) * STEP
  }
  return { kind, way, seconds: tilt.length * STEP, generation, speed, tilt: Float32Array.from(tilt), rate: Float32Array.from(rate), scratch }
}

/**
 * Where the toppling body takes space `at` seconds after it began, and the share of its mass that arrives: none once it is down (or its steps are over). A fall: the points of the rod at `s L sin theta`
 * from the feet going `s L omega cos theta` (the head the quickest, none at the end when it lies), with the rod's end mass (`trunkMass`); a stumble moves the body as one at `speed`, slowing as its
 * steps end (the engine moves it only when they end: the trunk is where its steps have taken it). Allocates nothing: the answer is the toppling's own, rewritten each call.
 */
export const topplingAt = (toppling: Toppling, at: number, rules: ChainRules = CHAIN_RULES): TopplingState | null => {
  if (at < 0 || at >= toppling.seconds) return null
  const [wx, wz] = toppling.way
  const scratch = toppling.scratch
  if (toppling.kind === 'stagger') {
    const v = toppling.speed * (1 - at / toppling.seconds)
    // the distance gone is what its slowing speed adds up to
    const gone = toppling.speed * (at - (at * at) / (2 * toppling.seconds))
    const point = scratch.points[0]!
    point.offset[0] = wx * gone
    point.offset[1] = wz * gone
    point.velocity[0] = wx * v
    point.velocity[1] = wz * v
    scratch.mass = 1
    return scratch
  }
  const index = Math.min(toppling.tilt.length - 1, Math.floor(at / STEP))
  const theta = toppling.tilt[index]!
  const omega = toppling.rate[index]!
  for (const [k, share] of rules.trunkAt.entries()) {
    const point = scratch.points[k]!
    const out = share * rules.length * Math.sin(theta)
    const speed = share * rules.length * omega * Math.cos(theta)
    point.offset[0] = wx * out
    point.offset[1] = wz * out
    point.velocity[0] = wx * speed
    point.velocity[1] = wz * speed
  }
  scratch.mass = rules.trunkMass
  return scratch
}
