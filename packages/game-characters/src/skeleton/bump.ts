import { SHOVE_RULES, shoveOutcomeOf, shoveWayOf } from './shove'
import type { ShoveBalance, ShoveBase, ShoveOutcome, ShoveRules, ShoveSide } from './shove'

/**
 * The bump (owner, 2026-12-20: "esbarrões"): two bodies that meet on their feet, shoulder against shoulder walking, or one running into another. Pure data and arithmetic, no drawing: `bumpOf`
 * answers what the contact does to each of the two (the one who bumps feels it too), `bumpOutcomeOf` what a bump of a given energy does to one body, and `falls.ts` turns it into a fall or a
 * stumble (`fallOf` and `staggerOf` of the cause `bump`).
 *
 * What is reused is the shove's (`shove.ts`): a bump is a push that comes from a body instead of two hands, so its threshold is the shove's (the margin of the body's base, by the way it is
 * thrown and by how tired it is: `shoveOutcomeOf`) and its stumble is the shove's steps (`shoveRecoveryOf`). The bump adds what the shove does not have: the push is the momentum the two bodies
 * exchange along the line between them (inelastic, the arms and the soft tissue taking a share), so a heavier body and a body that sees it coming feel less, a grazing contact pushes little and
 * turns the trunk instead, and a light one is a short jolt of the trunk the body walks through (`twist`) instead of a stumble.
 *
 * Nothing here is measured: no source opened gives the force of a shoulder bump for a game body, so every number of `BUMP_RULES` is CHOSEN and one exported object a game patches. The physics is
 * the textbook one (the impulse of two bodies colliding along their normal, the friction along the tangent); its numbers (how much the contact absorbs, the friction) are the choice.
 */

/** What a bump does to a body: nothing it notices (`none`), a jolt of the trunk it walks through (`twist`), a stumble of 1 to 3 steps (`stagger`) or a fall (`fall`). */
export type BumpKind = 'none' | 'twist' | 'stagger' | 'fall'

/** The numbers of a bump (all CHOSEN: see the file's comment). */
export type BumpRules = {
  /** Share of the exchanged impulse the contact takes before it moves the bodies (the arms coming up, the soft tissue of the shoulders, the bodies' own give): 0 a hard inelastic hit, 1 nothing. */
  readonly absorb: number
  /** A body walking or running into the contact carries part of the push off in its stride (it shortens it instead of stepping back): this share of the push at `strideFull` m/s into it. */
  readonly stride: number
  readonly strideFull: number
  /** The friction of cloth on cloth at the shoulders: the tangential impulse is at most this share of the normal one (the share that turns the trunk on a grazing contact). */
  readonly friction: number
  /** The tangential impulse (N s) that turns the trunk the full `twist` angles; less turns it less. */
  readonly twistFull: number
  /** A push under this share of the body's margin is a jolt it walks through (`twist`), not a stumble: the shove's steps start above it. */
  readonly twistBelow: number
  /** Over `twistBelow`, the push over the margin (the ratio) up to which the body takes 1 step, then 2; past the second the shove's `maxSteps` (the steps themselves are the shove's: `shoveRecoveryOf`). */
  readonly stepsUpTo: readonly [number, number]
  /** A push under this energy (0 to 1) is not felt (`none`): two shoulders brushing. */
  readonly feltFrom: number
  /** A body faster than this (m/s) is running: it has no double support, so its base is the shove's `one-leg` unless it sees the contact coming. */
  readonly runFrom: number
  /** The base of a body that sees the contact coming (it braces and turns the shoulder into it). */
  readonly preparedBase: ShoveBase
  /** The jolt at its peak at a full turn (degrees by `joint.axis`): the trunk turns about the spine, the head keeps on the way (the neck turns back), the trunk leans away a little. */
  readonly twist: Readonly<Record<string, number>>
  /** The jolt's lean of the trunk away from the contact at a push at `twistBelow` (degrees, flexion back for a push from the front, the sign follows the push's depth). */
  readonly lean: number
  /** The jolt: up in `twistRise` s, back over the rest of `twistSeconds` (seconds, at the full; a lighter jolt is shorter, down to `twistLeast` of it). */
  readonly twistRise: number
  readonly twistSeconds: number
  readonly twistLeast: number
  /** The speed a body keeps while its jolt plays (share of its own), then it walks on: it recovers its step. */
  readonly twistSlow: number
  /** The one who took a bump looks at the one who bumped it (seconds, from the contact) and, with this chance, stops and stares at it for `stare` seconds (a range). */
  readonly look: number
  readonly stareChance: number
  readonly stare: readonly [number, number]
}

/** The numbers of a bump, chosen (a game patches this object). */
export const BUMP_RULES: BumpRules = Object.freeze({
  absorb: 0.5,
  stride: 0.5,
  strideFull: 4,
  friction: 0.35,
  twistFull: 18,
  twistBelow: 0.5,
  stepsUpTo: Object.freeze([0.7, 0.88] as const),
  feltFrom: 0.015,
  runFrom: 2.5,
  preparedBase: 'guard',
  twist: Object.freeze({ 'thoracic.twist': 18, 'lumbar.twist': 4, 'neck.twist': -10 }),
  lean: 6,
  twistRise: 0.12,
  twistSeconds: 0.55,
  twistLeast: 0.6,
  twistSlow: 0.6,
  look: 1.6,
  stareChance: 0.25,
  stare: Object.freeze([1.2, 2.4] as const),
})

/** A body as it meets another: where it stands (world x and z), its velocity (world, m/s), where it faces (`yaw`, radians: its front is (sin yaw, cos yaw)), its mass (kg), whether it saw the contact coming and how tired it is (0 to 1). */
export type BumpBody = {
  readonly place: readonly [number, number]
  readonly velocity: readonly [number, number]
  readonly yaw: number
  readonly mass: number
  readonly prepared?: boolean
  readonly tiredness?: number
}

/** What a bump does to one body: the outcome (`BumpOutcome`), the request a fall or a stumble is asked with (`fallOf`, `staggerOf` of the cause `bump`), and how long it looks at the other. */
export type BumpReaction = {
  readonly outcome: BumpOutcome
  readonly request: {
    readonly direction: readonly [number, number]
    readonly cause: 'bump'
    readonly energy: number
    readonly balance: ShoveBalance
    readonly spin: number
  }
  /** The speed it changed by (m/s, world): the normal impulse over its mass, the way it was thrown. */
  readonly kick: readonly [number, number]
}

/** What a bump of `energy` does to one body: the kind, the shove's outcome it was read from (its ratio, margin, steps, side), and how much of the full jolt it turns the trunk (`spin`, signed: + its front to its left). */
export type BumpOutcome = {
  readonly kind: BumpKind
  readonly ratio: number
  readonly margin: number
  readonly steps: number
  readonly hard: boolean
  readonly side: ShoveSide
  readonly spin: number
}

/** The answer of `bumpOf`: the two bodies' reactions (`a` the first, `b` the second), the impulses exchanged (N s: along the normal and along the tangent) and the closing speed (m/s). */
export type Bump = {
  readonly a: BumpReaction
  readonly b: BumpReaction
  readonly normalImpulse: number
  readonly tangentImpulse: number
  readonly closing: number
}

/** A world way (x and z of the floor) in the frame of a body facing `yaw`: x its left, z its front (the falls' `direction`). */
export const bumpFrameOf = (way: readonly [number, number], yaw: number): readonly [number, number] => {
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  return [way[0] * c - way[1] * s, way[0] * s + way[1] * c]
}

/** The base a body brings to a bump: braced if it saw it coming (`preparedBase`), turned if it is hit from behind, on one leg if it runs, else at ease. `direction` is the push in its own frame. */
export const bumpBaseOf = (speed: number, direction: readonly [number, number], prepared: boolean, rules: BumpRules = BUMP_RULES): ShoveBase => {
  if (prepared) return rules.preparedBase
  if (shoveWayOf(direction)[1] > 0.5) return 'turned'
  return speed > rules.runFrom ? 'one-leg' : 'standing'
}

/**
 * What a bump of `energy` (0 to 1, the shove's: `shoveEnergyOf`) throwing the body `direction` (its own frame) does to a body that stands as `balance` says: the shove's outcome
 * (`shoveOutcomeOf`) read with the bump's light end. Under `feltFrom` nothing; a push the body would stand firm against (in guard) or under `twistBelow` of its margin is a jolt of the trunk
 * (`twist`); else a stumble of 1 to 3 steps (by `stepsUpTo`; the steps are the shove's) or the shove's fall. `spin` is the trunk's turn (signed share of `BUMP_RULES.twist`), kept as given.
 */
export const bumpOutcomeOf = (
  energy: number,
  direction: readonly [number, number],
  balance: ShoveBalance = { base: 'standing', tiredness: 0 },
  spin = 0,
  rules: BumpRules = BUMP_RULES,
  shove: ShoveRules = SHOVE_RULES,
): BumpOutcome => {
  const outcome: ShoveOutcome = shoveOutcomeOf(energy, direction, balance, shove)
  const base = { ratio: outcome.ratio, margin: outcome.margin, side: outcome.side, spin }
  if (outcome.kind === 'fall') return { ...base, kind: 'fall', steps: 0, hard: outcome.hard }
  if (energy < rules.feltFrom && Math.abs(spin) < 0.05) return { ...base, kind: 'none', steps: 0, hard: false }
  if (outcome.kind === 'resist' || outcome.ratio < rules.twistBelow) return { ...base, kind: 'twist', steps: 0, hard: false }
  const steps = outcome.ratio < rules.stepsUpTo[0] ? 1 : outcome.ratio < rules.stepsUpTo[1] ? 2 : shove.maxSteps
  return { ...base, kind: 'stagger', steps, hard: false }
}

/** The share (0 to 1) of a push a body going `velocity` (world) carries off in its stride: its speed into the contact (`toward`, the unit way to the other body) over `strideFull`, times `stride`. */
const strideShareOf = (velocity: readonly [number, number], toward: readonly [number, number], rules: BumpRules): number => {
  const into = velocity[0] * toward[0] + velocity[1] * toward[1]
  return into <= 0 ? 0 : rules.stride * Math.min(1, into / rules.strideFull)
}

/**
 * What two bodies that touch do to each other (`a` and `b`, any order: the answer is symmetric). The impulse is the inelastic one along the line from `a` to `b` (the reduced mass times the
 * closing speed), less the share the contact absorbs (`absorb`); each body's push is that impulse over its own mass (the heavier feels less) as a shove's energy, less what its stride carries off
 * when it walks into it (`stride`), read against its base (`bumpBaseOf`: braced if it saw it coming). Friction along the tangent turns the trunk (`spin`, a grazing contact more than a frontal
 * one). Bodies moving apart do nothing to each other (`none`).
 */
export const bumpOf = (a: BumpBody, b: BumpBody, rules: BumpRules = BUMP_RULES, shove: ShoveRules = SHOVE_RULES): Bump => {
  const dx = b.place[0] - a.place[0]
  const dz = b.place[1] - a.place[1]
  const length = Math.hypot(dx, dz)
  // bodies on top of each other: the line is a's front
  const n: readonly [number, number] = length > 1e-9 ? [dx / length, dz / length] : [Math.sin(a.yaw), Math.cos(a.yaw)]
  const rvx = a.velocity[0] - b.velocity[0]
  const rvz = a.velocity[1] - b.velocity[1]
  const closing = Math.max(0, rvx * n[0] + rvz * n[1])
  const reduced = (a.mass * b.mass) / Math.max(1e-6, a.mass + b.mass)
  const normalImpulse = closing * reduced * (1 - rules.absorb)
  // the tangent: what is left of the relative velocity once the closing is taken out; friction caps the impulse along it
  const tx = rvx - closing * n[0]
  const tz = rvz - closing * n[1]
  const slide = Math.hypot(tx, tz)
  const tangentImpulse = Math.min(rules.friction * normalImpulse, slide * reduced * (1 - rules.absorb))
  const t: readonly [number, number] = slide > 1e-9 ? [tx / slide, tz / slide] : [0, 0]
  const reactionOf = (body: BumpBody, away: readonly [number, number], drag: readonly [number, number]): BumpReaction => {
    const direction = bumpFrameOf(away, body.yaw)
    const toward: readonly [number, number] = [-away[0], -away[1]]
    const share = strideShareOf(body.velocity, toward, rules)
    const energy = Math.min(1, (normalImpulse / Math.max(1e-6, body.mass) / shove.fullSpeed) * (1 - share))
    const speed = Math.hypot(body.velocity[0], body.velocity[1])
    const balance: ShoveBalance = { base: bumpBaseOf(speed, direction, body.prepared === true, rules), tiredness: body.tiredness ?? 0 }
    // the torque about the spine of the friction at the shoulder that touches (the side toward the other, r = toward x shoulder): its sign turns the front left (+) or right (-)
    const r = bumpFrameOf(toward, body.yaw)
    const f = bumpFrameOf(drag, body.yaw)
    const torque = r[1] * f[0] - r[0] * f[1]
    const spin = Math.max(-1, Math.min(1, (Math.sign(torque) * tangentImpulse) / rules.twistFull))
    const outcome = bumpOutcomeOf(energy, direction, balance, spin, rules, shove)
    const dv = normalImpulse / Math.max(1e-6, body.mass)
    return { outcome, request: { direction, cause: 'bump', energy, balance, spin }, kick: [away[0] * dv, away[1] * dv] }
  }
  // a is thrown back along -n and dragged against the tangent; b along n and with it
  return {
    a: reactionOf(a, [-n[0], -n[1]], [-t[0], -t[1]]),
    b: reactionOf(b, n, t),
    normalImpulse,
    tangentImpulse,
    closing,
  }
}

/** The jolt of a bump as a body plays it: the angles laid over its pose at the peak (degrees by `joint.axis`) and how long it lasts. */
export type BumpTwist = { readonly angles: Readonly<Record<string, number>>; readonly rise: number; readonly seconds: number }

/**
 * The jolt of a bump that does not stumble the body: the trunk turns about the spine by the outcome's `spin` (the head turns back to keep on the way) and leans away from the push by its ratio
 * (back for a push from the front, forward for one from behind), up in `twistRise` s and back by `seconds` (shorter for a lighter jolt).
 */
export const bumpTwistOf = (direction: readonly [number, number], outcome: Pick<BumpOutcome, 'ratio' | 'spin'>, rules: BumpRules = BUMP_RULES): BumpTwist => {
  const z = shoveWayOf(direction)[1]
  const share = Math.min(1, outcome.ratio / rules.twistBelow)
  // the lean: back (negative flexion) when thrown back (z < 0), forward from behind, half of it across
  const sign = z <= -0.2 ? 1 : z >= 0.2 ? -1 : 0.5
  const angles: Record<string, number> = {}
  for (const [name, value] of Object.entries(rules.twist)) angles[name] = value * outcome.spin
  angles['thoracic.flexion'] = (angles['thoracic.flexion'] ?? 0) - rules.lean * share * sign * 0.6
  angles['lumbar.flexion'] = (angles['lumbar.flexion'] ?? 0) - rules.lean * share * sign * 0.4
  const strength = Math.max(share, Math.abs(outcome.spin))
  return { angles, rise: rules.twistRise, seconds: rules.twistSeconds * (rules.twistLeast + (1 - rules.twistLeast) * strength) }
}

const smooth = (u: number): number => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u))

/** The weight (0 to 1) of a jolt `seconds` after the contact: up in its `rise`, back to 0 by its `seconds`. */
export const bumpTwistWeightAt = (twist: Pick<BumpTwist, 'rise' | 'seconds'>, seconds: number): number =>
  seconds <= 0 || seconds >= twist.seconds ? 0 : seconds < twist.rise ? smooth(seconds / twist.rise) : 1 - smooth((seconds - twist.rise) / (twist.seconds - twist.rise))
