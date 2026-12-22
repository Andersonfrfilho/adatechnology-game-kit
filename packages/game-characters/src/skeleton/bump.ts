import { SHOVE_RULES, shoveOutcomeOf, shoveWayOf } from './shove'
import type { ShoveBalance, ShoveBase, ShoveOutcome, ShoveRecovery, ShoveRules, ShoveSide } from './shove'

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
  /** The same for a runner (`running` base): it has no planted foot to walk a jolt through, so a push over this share of its margin (under `twistBelow`) already costs it a step. */
  readonly runTwistBelow: number
  /** Over `twistBelow`, the push over the margin (the ratio) up to which the body takes 1 step, then 2; past the second the shove's `maxSteps` (the steps themselves are the shove's: `shoveRecoveryOf`). */
  readonly stepsUpTo: readonly [number, number]
  /** A push under this energy (0 to 1) is not felt (`none`): two shoulders brushing. */
  readonly feltFrom: number
  /** A body faster than this (m/s) is running: it has no double support, so its base is the shove's `one-leg` unless it sees the contact coming. */
  readonly runFrom: number
  /** The base of a body that sees the contact coming (it braces and turns the shoulder into it). */
  readonly preparedBase: ShoveBase
  /**
   * The base of a body that sees the contact coming but runs (faster than `runFrom`; owner, 2026-12-21: "o jogador correndo que vê o outro de frente só gira"): a runner has no double support to plant
   * in guard, it can brace only to the margin of a body at ease (`running`) and a jolt that costs it a step starts sooner (`runTwistBelow`), so a run into someone it sees costs it its footing where a walk costs it a jolt.
   */
  readonly runPreparedBase: ShoveBase
  /** The most of a push a running body carries off in its stride (share): it has no step to shorten, only the walker's small share is left it, so a run feels the contact's whole weight (`stride` is for walking). */
  readonly strideRun: number
  /** The turn of the chest at the peak (degrees, the lumbar, thoracic and pelvis joints together about the spine): `turn[0]` for the lightest bump, `turn[1]` at the shove's margin (a shoulder bump turns the chest 25 to 45). */
  readonly turn: readonly [number, number]
  /** What the lumbar and the thoracic joints can take of that turn (their limits less a margin); the rest is the pelvis's. */
  readonly lumbarMax: number
  readonly thoracicMax: number
  /** The arm on the side of the contact folds in and goes back (degrees by `joint.axis`, the joint's base name: both sides are named by the caller), the other swings a little forward with the turn. Never out to the side: the arms open only in a hard stumble. */
  readonly armContact: Readonly<Record<string, number>>
  readonly armFree: Readonly<Record<string, number>>
  /**
   * A bump from behind (the push throws the body forward: the other walked into its back, or it backed into the other) is a jolt in the back, not a shoulder turned back: the trunk goes forward over a
   * recovery step and the arms stay by the body, a little ahead of it (`armBehind`), the arm of the free side the only one that comes out a little for balance, low (`armBalance`). Never open in a cross.
   */
  readonly armBehind: Readonly<Record<string, number>>
  readonly armBalance: Readonly<Record<string, number>>
  /** A push that throws the body forward at least this much (the unit way's front share) is a bump from behind. */
  readonly behindFrom: number
  /** A body that saw the bump coming sets its trunk against the turn: it keeps this share of the turn off (the one who did not see it is the one spun). */
  readonly braceTurn: number
  /**
   * A light bump a body shrugs off without turning its trunk (`none`): a push under `shrugBelow` of its margin (times its `give`, `BumpBody.give`) with a turn under `shrugSpin` (share of the full). So
   * of two bodies that meet, sometimes the one turns, sometimes the other, sometimes both: by the energy each takes, who walked into whom, who saw it, and how loose each one is. When both would shrug
   * a contact that is felt, the one it reached the more takes it (`bumpOf`): a felt bump never passes with neither turning.
   */
  readonly shrugBelow: number
  readonly shrugSpin: number
  /** The head turns to the one who bumped it, late (`headDelay` s after the contact), by `joint.axis` at the peak. */
  readonly head: Readonly<Record<string, number>>
  readonly headDelay: number
  /**
   * The jolt runs up the body, not all at once (the overlap of the parts): the pelvis and the legs first, then the lumbar, the thoracic and the arms, each this many seconds after the contact (the head
   * last, `headDelay`). Chosen: 50 ms apart, so each part reaches its fastest a few frames after the one under it.
   */
  readonly lags: Readonly<Record<BumpTwistGroup, number>>
  /** From behind the trunk is thrown forward, not round: the chest turns only this share of the turn (`turn`), the rest goes into a forward lean (`behindLean`, degrees over thoracic and lumbar) and a knee that gives (`behindGive`, on the side of the contact). */
  readonly behindTurn: number
  readonly behindLean: number
  readonly behindGive: Readonly<Record<string, number>>
  /** A body that shrugs a bump off still looks at the other, late: its head's turn (`head`) times this. */
  readonly shrugLook: number
  /** The jolt's lean of the trunk away from the contact at a push at `twistBelow` (degrees, flexion back for a push from the front, the sign follows the push's depth). */
  readonly lean: number
  /** The jolt: up in `twistRise` s, back over the rest of `twistSeconds` (seconds, at the full; a lighter jolt is shorter, down to `twistLeast` of it). */
  readonly twistRise: number
  readonly twistSeconds: number
  readonly twistLeast: number
  /** The speed a body keeps while its jolt plays (share of its own), then it walks on: it recovers its step. */
  readonly twistSlow: number
  /** The one who took a bump looks at the one who bumped it (seconds, from the contact). What it does after (stop and complain, complain and walk on, walk on) is `aftermath.ts` of game-crowd. */
  readonly look: number
}

/** The numbers of a bump, chosen (a game patches this object). */
export const BUMP_RULES: BumpRules = Object.freeze({
  absorb: 0.5,
  stride: 0.5,
  strideFull: 4,
  friction: 0.35,
  twistFull: 18,
  twistBelow: 0.5,
  runTwistBelow: 0.35,
  stepsUpTo: Object.freeze([0.7, 0.88] as const),
  feltFrom: 0.015,
  runFrom: 2.5,
  preparedBase: 'guard',
  runPreparedBase: 'running',
  strideRun: 0.2,
  turn: Object.freeze([25, 45] as const),
  lumbarMax: 5,
  thoracicMax: 24,
  armContact: Object.freeze({ 'shoulder.flexion': -22, 'shoulder.abduction': -8, 'elbow.flexion': 6 }),
  armFree: Object.freeze({ 'shoulder.flexion': 10, 'shoulder.abduction': -2, 'elbow.flexion': 14 }),
  armBehind: Object.freeze({ 'shoulder.flexion': 20, 'shoulder.abduction': -4, 'elbow.flexion': 24 }),
  armBalance: Object.freeze({ 'shoulder.flexion': 24, 'shoulder.abduction': 10, 'elbow.flexion': 30 }),
  behindFrom: 0.5,
  braceTurn: 0.5,
  shrugBelow: 0.15,
  shrugSpin: 0.12,
  head: Object.freeze({ 'neck.twist': 24, 'head.twist': 10 }),
  headDelay: 0.2,
  lags: Object.freeze({ legs: 0, pelvis: 0, lumbar: 0.05, thoracic: 0.1, arms: 0.15 }),
  behindTurn: 0.4,
  behindLean: 9,
  behindGive: Object.freeze({ 'hip.flexion': 5, 'knee.flexion': 12, 'ankle.dorsiflexion': 6 }),
  shrugLook: 0.6,
  lean: 6,
  twistRise: 0.15,
  twistSeconds: 0.8,
  twistLeast: 0.6,
  twistSlow: 0.6,
  look: 1.6,
})

/**
 * A body as it meets another: where it stands (world x and z), its velocity (world, m/s), where it faces (`yaw`, radians: its front is (sin yaw, cos yaw)), its mass (kg), whether it saw the contact
 * coming and how tired it is (0 to 1). `give` (0 to 1, default 1) is how loose its trunk is at that moment: the share of the turn it lets in, and of a light push it notices (a flow draws it from its
 * seed per contact, so the same street gives the same bodies turning). Over 1 it notices a push it would shrug off (`bumpOf` gives it so to the one a contact reached the more when both would shrug).
 */
export type BumpBody = {
  readonly place: readonly [number, number]
  readonly velocity: readonly [number, number]
  readonly yaw: number
  readonly mass: number
  readonly prepared?: boolean
  readonly tiredness?: number
  readonly give?: number
  /** The base it stands on when the bump finds it, if it is not the one `bumpBaseOf` reads (a body pressed by another has no room for its feet: on one leg). */
  readonly base?: ShoveBase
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
    readonly give: number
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
  if (prepared) return speed > rules.runFrom ? rules.runPreparedBase : rules.preparedBase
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
  give = 1,
): BumpOutcome => {
  const outcome: ShoveOutcome = shoveOutcomeOf(energy, direction, balance, shove)
  const base = { ratio: outcome.ratio, margin: outcome.margin, side: outcome.side, spin }
  if (outcome.kind === 'fall') return { ...base, kind: 'fall', steps: 0, hard: outcome.hard }
  if (energy < rules.feltFrom && Math.abs(spin) < 0.05) return { ...base, kind: 'none', steps: 0, hard: false }
  if (outcome.kind === 'resist' || outcome.ratio < (balance.base === 'running' ? rules.runTwistBelow : rules.twistBelow)) {
    // a light one with little turn in it is shrugged off: the trunk does not turn (the other body may)
    if (outcome.ratio * give < rules.shrugBelow && Math.abs(spin) < rules.shrugSpin) return { ...base, kind: 'none', steps: 0, hard: false }
    return { ...base, kind: 'twist', steps: 0, hard: false }
  }
  const steps = outcome.ratio < rules.stepsUpTo[0] ? 1 : outcome.ratio < rules.stepsUpTo[1] ? 2 : shove.maxSteps
  return { ...base, kind: 'stagger', steps, hard: false }
}

/** The share (0 to 1) of a push a body going `velocity` (world) carries off in its stride: its speed into the contact (`toward`, the unit way to the other body) over `strideFull`, times `stride`; a runner's is at most `strideRun`. */
const strideShareOf = (velocity: readonly [number, number], toward: readonly [number, number], rules: BumpRules): number => {
  const into = velocity[0] * toward[0] + velocity[1] * toward[1]
  if (into <= 0) return 0
  const share = rules.stride * Math.min(1, into / rules.strideFull)
  return Math.hypot(velocity[0], velocity[1]) > rules.runFrom ? Math.min(share, rules.strideRun) : share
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
  const reactionOf = (body: BumpBody, away: readonly [number, number], drag: readonly [number, number], loose = false): BumpReaction => {
    const direction = bumpFrameOf(away, body.yaw)
    const toward: readonly [number, number] = [-away[0], -away[1]]
    const share = strideShareOf(body.velocity, toward, rules)
    const energy = Math.min(1, (normalImpulse / Math.max(1e-6, body.mass) / shove.fullSpeed) * (1 - share))
    const speed = Math.hypot(body.velocity[0], body.velocity[1])
    const balance: ShoveBalance = { base: body.base ?? bumpBaseOf(speed, direction, body.prepared === true, rules), tiredness: body.tiredness ?? 0 }
    // the torque about the spine of the friction at the shoulder that touches (the side toward the other, r = toward x shoulder): its sign turns the front left (+) or right (-)
    const r = bumpFrameOf(toward, body.yaw)
    const f = bumpFrameOf(drag, body.yaw)
    const torque = r[1] * f[0] - r[0] * f[1]
    // what of the turn the body lets in: its own give, less what its stride carries through (the one who walked into the other keeps its line) and less when it braced for it
    // a runner's trunk is never held: a run into another is no light brush to shrug off
    const own = loose || speed > rules.runFrom ? 1 : Math.max(0, Math.min(1, body.give ?? 1))
    const keep = own * (1 - share) * (body.prepared === true ? 1 - rules.braceTurn : 1)
    const spin = Math.max(-1, Math.min(1, (Math.sign(torque) * tangentImpulse) / rules.twistFull)) * keep
    // taken loose (the other shrugged it off too): its give lifts the push just over the shrug, so it turns
    const ratio = shoveOutcomeOf(energy, direction, balance, shove).ratio
    const give = loose ? Math.max(1, (rules.shrugBelow / Math.max(1e-6, ratio)) * 1.001) : own
    const outcome = bumpOutcomeOf(energy, direction, balance, spin, rules, shove, give)
    const dv = normalImpulse / Math.max(1e-6, body.mass)
    return { outcome, request: { direction, cause: 'bump', energy, balance, spin, give }, kick: [away[0] * dv, away[1] * dv] }
  }
  // a is thrown back along -n and dragged against the tangent; b along n and with it
  let ra = reactionOf(a, [-n[0], -n[1]], [-t[0], -t[1]])
  let rb = reactionOf(b, n, t)
  // both shrugged it off: the one it reached the more (its push over its margin, then its turn) takes it as loose as it can (give 1), so a contact felt turns at least one of the two
  if (ra.outcome.kind === 'none' && rb.outcome.kind === 'none' && Math.max(ra.request.energy, rb.request.energy) >= rules.feltFrom) {
    const strengthOf = (r: BumpReaction): number => r.outcome.ratio * r.request.give + Math.abs(r.outcome.spin)
    if (strengthOf(ra) >= strengthOf(rb)) ra = reactionOf(a, [-n[0], -n[1]], [-t[0], -t[1]], true)
    else rb = reactionOf(b, n, t, true)
  }
  return {
    a: ra,
    b: rb,
    normalImpulse,
    tangentImpulse,
    closing,
  }
}

/** The jolt of a bump as a body plays it: the angles laid over its pose at the peak (degrees by `joint.axis`; the chest's turn, the arms folded, the lean), the head's own angles (it turns late, `lateBy` s after the contact) and how long it lasts. */
/** The parts of the body a jolt runs through, in order (`BumpRules.lags`); the head is the jolt's `late`. */
export type BumpTwistGroup = 'legs' | 'pelvis' | 'lumbar' | 'thoracic' | 'arms'
/** One part of a jolt: its angles at the peak and how late it starts (seconds after the contact). */
export type BumpTwistPart = { readonly group: BumpTwistGroup; readonly angles: Readonly<Record<string, number>>; readonly lateBy: number }
/**
 * The jolt of a bump as a body plays it: all its angles at the peak (`angles`) and the same angles split into the parts that play them one after the other (`parts`, each `lateBy` its lag), the head's own
 * angles (`late`, `lateBy` s after the contact) and how long it lasts. Play it by `bumpTwistLayersAt`.
 */
export type BumpTwist = {
  readonly angles: Readonly<Record<string, number>>
  readonly parts: readonly BumpTwistPart[]
  readonly late: Readonly<Record<string, number>>
  readonly lateBy: number
  readonly rise: number
  readonly seconds: number
}

/** The part a joint of a jolt belongs to (`joint.axis`, either side). */
const twistGroupOf = (name: string): BumpTwistGroup => {
  const joint = name.slice(0, name.indexOf('.')).replace(/[LR]$/, '')
  if (joint === 'pelvis' || joint === 'lumbar' || joint === 'thoracic') return joint
  if (joint === 'hip' || joint === 'knee' || joint === 'ankle') return 'legs'
  return 'arms'
}

/** The angles of a jolt split into its parts (`BumpRules.lags`), in the order they move. */
const twistPartsOf = (angles: Readonly<Record<string, number>>, rules: BumpRules): BumpTwistPart[] => {
  const by = new Map<BumpTwistGroup, Record<string, number>>()
  for (const [name, value] of Object.entries(angles)) {
    if (Math.abs(value) < 1e-9) continue
    const group = twistGroupOf(name)
    let part = by.get(group)
    if (!part) by.set(group, (part = {}))
    part[name] = value
  }
  return [...by.entries()].map(([group, part]) => ({ group, angles: part, lateBy: rules.lags[group] })).sort((a, b) => a.lateBy - b.lateBy)
}

/** The side of the contact in the body's frame: +1 its left, -1 its right (the side the other body is on: where the friction turned the trunk, else where the push came from). */
export const bumpSideOf = (direction: readonly [number, number], spin: number): 1 | -1 => (Math.abs(spin) > 0.05 ? (spin > 0 ? 1 : -1) : direction[0] > 0.05 ? -1 : 1)

/** The chest's turn (degrees, total) of a bump whose push is `ratio` of the body's margin: `turn[0]` for the lightest to `turn[1]` at the margin (from behind, `behindTurn` of it). */
export const bumpTurnOf = (ratio: number, rules: BumpRules = BUMP_RULES): number => rules.turn[0] + (rules.turn[1] - rules.turn[0]) * Math.max(0, Math.min(1, ratio))

/** `joint.axis` of a base name for one side of a body (`L` its left): `shoulder.flexion` -> `shoulderL.flexion`. */
const sidedName = (name: string, side: 'L' | 'R'): string => name.replace('.', `${side}.`)

/** Whether a push throwing the body `direction` (its frame) is a bump from behind (`BUMP_RULES.behindFrom`). */
export const bumpFromBehind = (direction: readonly [number, number], rules: BumpRules = BUMP_RULES): boolean => shoveWayOf(direction)[1] >= rules.behindFrom

/**
 * The angles of the shoulder bump's chest: the turn split over lumbar, thoracic and pelvis (`side` + the front to the left: the shoulder of the contact goes back), and the arms by `share` (0 to 1). From
 * `behind` the arms are the jolt in the back's (`armBehind`, the free side's `armBalance`): by the body and a little ahead of it, never back nor open.
 */
const shoulderAnglesOf = (turn: number, side: 1 | -1, share: number, rules: BumpRules, behind = false): Record<string, number> => {
  const lumbar = Math.min(rules.lumbarMax, turn * 0.2)
  const thoracic = Math.min(rules.thoracicMax, turn - lumbar)
  const angles: Record<string, number> = { 'lumbar.twist': side * lumbar, 'thoracic.twist': side * thoracic, 'pelvis.twist': side * (turn - lumbar - thoracic) }
  const scale = 0.6 + 0.4 * share
  const hit: 'L' | 'R' = side > 0 ? 'L' : 'R'
  const free: 'L' | 'R' = side > 0 ? 'R' : 'L'
  for (const [name, value] of Object.entries(behind ? rules.armBehind : rules.armContact)) angles[sidedName(name, hit)] = value * scale
  for (const [name, value] of Object.entries(behind ? rules.armBalance : rules.armFree)) angles[sidedName(name, free)] = value * scale
  return angles
}

/**
 * The shoulder bump of a body (owner, 2026-12-20: "ombros e torcendo, empurrando"): the chest turns about the spine 25 to 45 degrees by the push (`bumpTurnOf`), the shoulder of the contact going back
 * and the other forward; the arm of the contact folds in, the other swings forward a little with the turn, both stay by the body; the trunk leans away by its ratio (back for a push from the front, forward
 * for one from behind); the head turns to the other late (`late`, `headDelay`). Up in `twistRise` s and back by `seconds` (shorter for a lighter jolt).
 */
export const bumpTwistOf = (direction: readonly [number, number], outcome: Pick<BumpOutcome, 'ratio' | 'spin'>, rules: BumpRules = BUMP_RULES): BumpTwist => {
  const z = shoveWayOf(direction)[1]
  const share = Math.min(1, outcome.ratio / rules.twistBelow)
  // the lean: back (negative flexion) when thrown back (z < 0), forward from behind, half of it across
  const sign = z <= -0.2 ? 1 : z >= 0.2 ? -1 : 0.5
  const side = bumpSideOf(direction, outcome.spin)
  const behind = bumpFromBehind(direction, rules)
  const angles = shoulderAnglesOf(bumpTurnOf(outcome.ratio, rules) * (behind ? rules.behindTurn : 1), side, Math.min(1, outcome.ratio), rules, behind)
  // from behind the turn taken off goes into the trunk thrown forward and a knee of the side of the contact giving under it
  const lean = rules.lean + (behind ? rules.behindLean : 0)
  angles['thoracic.flexion'] = -lean * share * sign * 0.6
  angles['lumbar.flexion'] = -lean * share * sign * 0.4
  if (behind) for (const [name, value] of Object.entries(rules.behindGive)) angles[sidedName(name, side > 0 ? 'L' : 'R')] = value * share
  const late: Record<string, number> = {}
  for (const [name, value] of Object.entries(rules.head)) late[name] = value * side
  const strength = Math.max(share, Math.abs(outcome.spin))
  return { angles, parts: twistPartsOf(angles, rules), late, lateBy: rules.headDelay, rise: rules.twistRise, seconds: rules.twistSeconds * (rules.twistLeast + (1 - rules.twistLeast) * strength) }
}

/**
 * The jolt of a body that shrugs a bump off (`none`): no part of it turns, the head alone looks at the other, late (`shrugLook` of the jolt's head turn, `headDelay` after the contact), over a light
 * jolt's time. `direction` and `spin` say where the other is (`bumpSideOf`).
 */
export const bumpShrugOf = (direction: readonly [number, number], spin: number, rules: BumpRules = BUMP_RULES): BumpTwist => {
  const side = bumpSideOf(direction, spin)
  const late: Record<string, number> = {}
  for (const [name, value] of Object.entries(rules.head)) late[name] = value * side * rules.shrugLook
  return { angles: {}, parts: [], late, lateBy: rules.headDelay, rise: rules.twistRise, seconds: rules.twistSeconds * rules.twistLeast + rules.headDelay }
}

/**
 * The recovery of a stumble from a bump (the shove's steps and lean kept, `shoveRecoveryOf`) with the shoulder bump's chest and arms where the shove's arms opened: a bump stumble keeps the arms by the
 * body (the open arms are a hard stumble's, not a bump's). The chest's turn and the arms are laid with the recovery's weight.
 */
export const bumpRecoveryOf = (recovery: ShoveRecovery, direction: readonly [number, number], outcome: Pick<BumpOutcome, 'ratio' | 'spin'>, rules: BumpRules = BUMP_RULES): ShoveRecovery => {
  const side = bumpSideOf(direction, outcome.spin)
  const behind = bumpFromBehind(direction, rules)
  const all = shoulderAnglesOf(bumpTurnOf(outcome.ratio, rules) * (behind ? rules.behindTurn : 1), side, Math.min(1, outcome.ratio), rules, behind)
  const arms: Record<string, number> = {}
  const trunk: Record<string, number> = { ...recovery.trunk }
  for (const [name, value] of Object.entries(all)) (name.startsWith('shoulder') || name.startsWith('elbow') ? arms : trunk)[name] = value
  return { ...recovery, arms, trunk }
}

const smooth = (u: number): number => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u))

/** The weight (0 to 1) of a jolt `seconds` after the contact: up in its `rise`, back to 0 by its `seconds`. */
export const bumpTwistWeightAt = (twist: Pick<BumpTwist, 'rise' | 'seconds'>, seconds: number): number =>
  seconds <= 0 || seconds >= twist.seconds ? 0 : seconds < twist.rise ? smooth(seconds / twist.rise) : 1 - smooth((seconds - twist.rise) / (twist.seconds - twist.rise))

/** The weight (0 to 1) of the head's turn a jolt's `seconds` after the contact: it starts `lateBy` s late and is back with the rest by `seconds`. */
export const bumpLateWeightAt = (twist: Pick<BumpTwist, 'rise' | 'seconds' | 'lateBy'>, seconds: number): number =>
  bumpTwistWeightAt({ rise: twist.rise, seconds: twist.seconds - twist.lateBy }, seconds - twist.lateBy)

/** The layers of a jolt `seconds` after the contact: each part's angles with its weight (it starts its `lateBy` late and is back with the rest by `seconds`), the head last; the weights 0 left out. */
export const bumpTwistLayersAt = (twist: BumpTwist, seconds: number): { readonly angles: Readonly<Record<string, number>>; readonly weight: number }[] => {
  const layers: { readonly angles: Readonly<Record<string, number>>; readonly weight: number }[] = []
  for (const part of twist.parts) {
    const weight = bumpLateWeightAt({ rise: twist.rise, seconds: twist.seconds, lateBy: part.lateBy }, seconds)
    if (weight > 0.001) layers.push({ angles: part.angles, weight })
  }
  const head = bumpLateWeightAt(twist, seconds)
  if (head > 0.001) layers.push({ angles: twist.late, weight: head })
  return layers
}
