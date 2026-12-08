/**
 * How the body gets a hand to a point (owner, 2026-12-08; CLAUDE.md §17: one path for every hand interaction, a control worked, a drawer pulled, a thing taken off a shelf or
 * the floor, an arrow picked up): from where the point is against the reach of the arm from the shoulder standing. Far, the body steps up to it (`REACH.standOff`, walked by
 * the gesture); low, it bends and crouches as deep as the point needs (nothing for a thing at table height, a bend at the knee, a full squat for the floor); high, the arm
 * stretches and the body rises on its toes; out of reach even so (far above the head) the hand does not go and the player is told why.
 *
 * `planReach` decides once, from the shoulder standing; `createReachPosture` carries the body there and back at a body's own pace, so the stand-up after a low take is a phase
 * of its own and never a snap.
 */
import { GESTURE_ARM_REACH } from './gesture'
import type { Vec3Tuple } from './hand-math'

export const REACH = {
  /** Shoulder to the middle of the closed hand, metres (the gesture's arm, `GESTURE_ARM_REACH`). */
  arm: GESTURE_ARM_REACH,
  /** How far the body's middle stands from the point on the floor once it stepped up to it: an arm out before the chest, not against the thing. */
  standOff: 0.5,
  /** The same for a point above the shoulder: the body stands close under a high shelf, the arm up rather than out. */
  standOffHigh: 0.3,
  /** How much farther a hand gets down without crouching, metres: the trunk leans a little over a table. */
  lean: 0.15,
  /** How much farther the hand gets down at the deepest crouch, metres (the shoulder goes down and the trunk over the knees: a full squat, a knee on the floor). */
  crouch: 0.8,
  /** How far the body rises on its toes, metres (a heel raise). */
  tiptoe: 0.1,
} as const

/** Why the hand does not go: the point is above what the arm reaches stretched on tiptoe. */
export type ReachRefusal = 'too_high'

export interface ReachPlan {
  readonly ok: boolean
  readonly reason: ReachRefusal | null
  /** How deep the body crouches for it, 0 standing to 1 the deepest. */
  readonly crouch: number
  /** How much of the lean over a thing below the arm it takes, 0..1 (`REACH.lean`). */
  readonly lean: number
  /** How far the body rises on its toes for it, metres. */
  readonly rise: number
}

export interface ReachInput {
  /** The shoulder of the hand that goes, with the body standing, world space. */
  readonly shoulder: Vec3Tuple
  /** The point the hand goes to, world space. */
  readonly at: Vec3Tuple
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value))

/** How far the body's middle stands from a point on the floor to work it: closer under one above the shoulder. */
export const reachStandOff = (shoulderY: number, pointY: number): number => (pointY > shoulderY ? REACH.standOffHigh : REACH.standOff)

/** The body for a point: how deep it crouches, how far it leans or rises, or why the hand cannot get there. */
export function planReach(input: ReachInput): ReachPlan {
  const { shoulder, at } = input
  // the body steps up to a far point: the shoulder ends no farther from it on the floor than the body stands
  const flat = Math.min(Math.hypot(at[0] - shoulder[0], at[2] - shoulder[2]), reachStandOff(shoulder[1], at[1]))
  const up = at[1] - shoulder[1]
  const short = Math.hypot(flat, up) - REACH.arm
  if (short <= 0) return { ok: true, reason: null, crouch: 0, lean: 0, rise: 0 }
  if (up > 0) return short > REACH.tiptoe ? { ok: false, reason: 'too_high', crouch: 0, lean: 0, rise: 0 } : { ok: true, reason: null, crouch: 0, lean: 0, rise: REACH.tiptoe }
  return { ok: true, reason: null, crouch: clamp01((short - REACH.lean) / REACH.crouch), lean: clamp01(short / REACH.lean), rise: 0 }
}

/** Seconds a body takes down to its deepest crouch, and back up from it: getting up is slower than going down. */
export const REACH_POSTURE_SECONDS = { down: 0.4, up: 0.55 } as const

export interface ReachPosture {
  /** How deep the body is crouched now, 0..1. */
  readonly crouch: number
  /** How far it is risen on its toes now, metres. */
  readonly rise: number
  /** Where the body goes: the plan's crouch and rise at `weight` (0 standing, 1 the whole plan). */
  aim(plan: ReachPlan | null, weight: number): void
  /** Moves the body toward where it goes, no faster than a body does (`REACH_POSTURE_SECONDS`), easing in and out. */
  step(dt: number): void
  /** True when the body is where it goes. */
  readonly settled: boolean
}

/** The body going to and from the posture a reach asks for, at its own pace: a crouch eases down, and the stand-up after is a phase of its own. */
export function createReachPosture(): ReachPosture {
  let crouch = 0
  let rise = 0
  let crouchTo = 0
  let riseTo = 0
  /** Moves `now` toward `to` by at most `rate * dt`, slowing over the last 15% (no jolt at either end). */
  const toward = (now: number, to: number, rate: number, dt: number): number => {
    const gap = to - now
    const most = rate * dt * Math.min(1, 0.25 + Math.abs(gap) / 0.15)
    return Math.abs(gap) <= most ? to : now + Math.sign(gap) * most
  }
  return {
    get crouch() {
      return crouch
    },
    get rise() {
      return rise
    },
    get settled() {
      return crouch === crouchTo && rise === riseTo
    },
    aim(plan, weight) {
      const k = Math.min(1, Math.max(0, weight))
      crouchTo = plan ? plan.crouch * k : 0
      riseTo = plan ? plan.rise * k : 0
    },
    step(dt) {
      crouch = toward(crouch, crouchTo, 1 / (crouchTo > crouch ? REACH_POSTURE_SECONDS.down : REACH_POSTURE_SECONDS.up), dt)
      rise = toward(rise, riseTo, REACH.tiptoe / (riseTo > rise ? REACH_POSTURE_SECONDS.down : REACH_POSTURE_SECONDS.up), dt)
    },
  }
}
