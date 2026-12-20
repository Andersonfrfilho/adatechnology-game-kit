import { BODY_BLOW_AT, bodyBlowHeightOf, createBodyBlowLayer } from './body-blows'
import { compileSequence, samplePose } from './demo-sequences'
import { DEFENCE_READING, kickAnswerOf, readingOutcomeOf } from './defence-read'
import type { DefenceReading } from './defence-read'
import { createReachSolver } from './interaction/reach'
import type { ReachSolver } from './interaction/reach'
import { frontPoint } from './interaction/shell'
import type { BodyShell } from './interaction/shell'
import { staggerOf } from './falls'
import type { Side } from './joints'
import { KICK_PLAN, carriedPointOf, kickAnimationOf, kickClipId, kickPointOf } from './kicks'
import type { KickKind } from './kicks'
import { createPose, createPosedSkeleton, poseSkeleton, poseSlot } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * Kicks in a fight (owner, 2026-12-19): a kick aimed at the opponent as its clip plays (`createKickLeg`, the leg's own inverse kinematics, as `createStrikeArm` aims a fist), where it goes on the
 * opponent (`kickTargetOf`: the trunk, the ribs for the roundhouse, the thigh when the kicker looks down at it (`kickLooksLow`), the foot it stands on for the sweep), how the opponent meets it (`kickDefencesOf`: the
 * forearm, the shin raised to check it, a step back or out to the side, the foot lifted from a sweep), how a body takes one (`createKickReactionLayer`: folded over the trunk, bent over the ribs,
 * the leg giving under a kick to the thigh, the swept leg kicked out of its place) and what a sweep does to a body (`sweepOutcomeOf`: a trip, or a fall to the floor through the body's ground
 * clips through the generic fall, `fallOf` of `skeleton/falls.ts` with the cause `sweep`). Plain numbers and the body's own data; angles are degrees.
 */

// ---- the aim ----------------------------------------------------------------------------------------------------------------------------------------------------------------

/** The solves of the leg a frame. */
const AIM_ITERATIONS = 12
/**
 * How far the body glides along the floor to bring the striking point to an aim nearer, farther or more to the side than the clip's (metres, declared): a kicker's standing foot skips in, out or
 * across under it (the leg alone cannot pull the foot back at the height of the trunk: its hip is already near the end of its flexion, 120 degrees, S8; nor carry it far across: the hip adducts 20).
 */
export const KICK_GLIDE = 0.15

export type KickLeg = {
  readonly side: Side
  readonly kind: KickKind
  /** How far the striking point goes from the hip at most (metres): the leg straight. */
  readonly reach: number
  /**
   * Takes the kicking leg of `pose` (the clip's, the body stood) toward `aim` (the body's own frame as it stands), `weight` of the way from the clip's striking point at the contact
   * (`contactPoint`, the same frame) to it: the hip and the knee take it there, and what they cannot do along the floor the body glides (the root's place, up to `KICK_GLIDE`), never past the leg's reach. Answers how
   * far the striking point stopped from where it was asked to go (metres).
   */
  aim(pose: Float64Array, aim: ArrayLike<number>, weight: number, contactPoint: ArrayLike<number>): number
  /** Where the striking point is after the last `aim` (or `pointOf`). */
  readonly point: Float64Array
  /** Writes where the striking point of `pose` is (the body stood) into `point`. */
  pointOf(pose: Float64Array): Float64Array
}

/** A kick of the leg of `side` aimed as its clip plays: the hip's flexion and abduction and the knee move (the hip's turn is the clip's), the rest of the pose stays the clip's. Made once per leg and kind. */
export const createKickLeg = (skeleton: Skeleton, side: Side, kind: KickKind): KickLeg => {
  const strike = kickPointOf(skeleton, kind, side)
  const solver: ReachSolver = createReachSolver(skeleton, [`hip${side}.flexion`, `hip${side}.abduction`, `knee${side}.flexion`], [strike], [])
  const posed: PosedSkeleton = createPosedSkeleton(skeleton)
  const hip = skeleton.index.get(`hip${side}`)! * 3
  const r = skeleton.reference
  const reach = 0.99 * Math.hypot(strike.at[0] - r[hip]!, strike.at[1] - r[hip + 1]!, strike.at[2] - r[hip + 2]!)
  const point = new Float64Array(3)
  const target = new Float64Array(3)
  const weights = new Float64Array([1])
  const rest = createPose(skeleton)
  const pointOf = (pose: Float64Array): Float64Array => {
    poseSkeleton(skeleton, pose, posed)
    carriedPointOf(skeleton, posed, strike, point)
    return point
  }
  return {
    side,
    kind,
    reach,
    point,
    pointOf,
    aim(pose, aim, weight, contactPoint) {
      pointOf(pose)
      let x = point[0]! + weight * (aim[0]! - contactPoint[0]!)
      let y = point[1]! + weight * (aim[1]! - contactPoint[1]!)
      let z = point[2]! + weight * (aim[2]! - contactPoint[2]!)
      const wx = x, wy = y, wz = z
      const p = posed.position
      const ox = x - p[hip]!, oy = y - p[hip + 1]!, oz = z - p[hip + 2]!
      const out = Math.hypot(ox, oy, oz)
      if (out > reach) {
        x = p[hip]! + (ox * reach) / out
        y = p[hip + 1]! + (oy * reach) / out
        z = p[hip + 2]! + (oz * reach) / out
      }
      if (weight <= 0) return 0
      target[0] = x
      target[1] = y
      target[2] = z
      rest.set(pose)
      solver.solve(pose, target, weights, rest, undefined, AIM_ITERATIONS)
      pointOf(pose)
      // what the leg could not do along the floor, the body glides (its root's place, at most `KICK_GLIDE`), and the leg is solved again from there
      const ex = wx - point[0]!, ez = wz - point[2]!
      const e = Math.hypot(ex, ez)
      if (e > 0.002) {
        const glide = Math.min(KICK_GLIDE, e) / e
        {
          pose[0] = pose[0]! + ex * glide
          pose[2] = pose[2]! + ez * glide
          target[0] = wx
          target[1] = wy
          target[2] = wz
          rest.set(pose)
          solver.solve(pose, target, weights, rest, undefined, AIM_ITERATIONS)
          pointOf(pose)
        }
      }
      return Math.hypot(point[0]! - wx, point[1]! - wy, point[2]! - wz)
    },
  }
}

// ---- the target -----------------------------------------------------------------------------------------------------------------------------------------------------------

/** Where a kick goes on the opponent: the trunk (the pit of the stomach), the ribs (the roundhouse), the thigh (the kicker looking down), the foot it stands on (the sweep). */
export type KickTarget = 'trunk' | 'ribs' | 'thigh' | 'foot'
/** Where a kick landed, on the side of the opponent's own left (`L`, +x) or right (`R`, -x) when it has one. */
export type KickPlace = 'trunk' | 'ribsL' | 'ribsR' | 'thighL' | 'thighR' | 'footL' | 'footR'

/**
 * Whether the kicker looks low at its opponent: the line of its look (from the eyes at `eyeHeight`, `pitch` degrees, negative down) meets the opponent (`distance` metres away, along the floor)
 * under its hips (`hipHeight`). Read on the two bodies, not on a fixed angle: the trunk of a child is far below the look of an adult that kicks at it.
 */
export const kickLooksLow = (eyeHeight: number, pitch: number, distance: number, hipHeight: number): boolean => eyeHeight + Math.tan((pitch * Math.PI) / 180) * distance < hipHeight

/** The target of a kick of `kind` thrown looking `low` at the opponent (`kickLooksLow`) or not: looking low every kick but the sweep goes for the thigh. */
export const kickTargetOf = (kind: KickKind, low: boolean): KickTarget => (kind === 'sweep' ? 'foot' : low ? 'thigh' : kind === 'round' ? 'ribs' : 'trunk')

/** The side of the opponent a kick of the kicker's leg `leg` lands on when the two face each other: a right leg (on the kicker's -x) comes in on the opponent's left (+x). */
export const kickSideOn = (leg: Side): 1 | -1 => (leg === 'R' ? 1 : -1)

/** The place a kick at `target` lands on, on the opponent's side `side` (+1 its left). */
export const kickPlaceOf = (target: KickTarget, side: number): KickPlace => {
  const s = side >= 0 ? 'L' : 'R'
  return target === 'trunk' ? 'trunk' : target === 'ribs' ? `ribs${s}` : target === 'thigh' ? `thigh${s}` : `foot${s}`
}
const placeSideOf = (place: KickPlace): number => (place.endsWith('L') ? 1 : place.endsWith('R') ? -1 : 0)
/** The target a place was hit at. */
export const kickTargetOfPlace = (place: KickPlace): KickTarget => (place === 'trunk' ? 'trunk' : place.startsWith('ribs') ? 'ribs' : place.startsWith('thigh') ? 'thigh' : 'foot')

/** The ribs a roundhouse goes for: this share of the half breadth of the trunk across from the middle (the side under the arm). */
export const KICK_RIBS_ACROSS = 0.85
/** The thigh a kick goes for: this share of the way from the hip to the knee (its middle). */
export const KICK_THIGH_AT = 0.5

/**
 * The point a kick at `target` goes for on the opponent `on` (posed `onPosed`, its own frame), on its side `side` (+1 its left), into `out` (3 numbers): on the skin of the trunk at the height of
 * the stomach blow (`trunk`) or across to the ribs (`ribs`), on the front of the thigh halfway down (`thigh`), at the ankle of the foot it stands on (`foot`). `ring` is a scratch of 6 numbers.
 */
export function kickTargetPointOf(on: BodyShell, onPosed: PosedSkeleton, target: KickTarget, side: number, out: Float64Array, ring: Float64Array = new Float64Array(6)): void {
  const skeleton = on.skeleton
  const s: Side = side >= 0 ? 'L' : 'R'
  if (target === 'trunk' || target === 'ribs') {
    const height = bodyBlowHeightOf(skeleton, target === 'trunk' ? 'stomach' : 'ribs')
    frontPoint(on, onPosed, height, target === 'trunk' ? 0 : Math.sign(side || 1) * Math.max(KICK_RIBS_ACROSS, BODY_BLOW_AT.ribs.across), ring)
    out[0] = ring[0]!
    out[1] = ring[1]!
    out[2] = ring[2]!
    return
  }
  const p = onPosed.position
  if (target === 'thigh') {
    const hip = skeleton.index.get(`hip${s}`)! * 3
    const knee = skeleton.index.get(`knee${s}`)! * 3
    const half = skeleton.measures.sections.thigh.mid.depth / 2
    // the front of the thigh: off the line of its joints toward where the body faces (its own +z turned by the pelvis)
    const pelvis = skeleton.index.get('pelvis')! * 4
    const q = onPosed.orientation
    const qx = q[pelvis]!, qy = q[pelvis + 1]!, qz = q[pelvis + 2]!, qw = q[pelvis + 3]!
    const fx = 2 * (qx * qz + qw * qy), fz = 1 - 2 * (qx * qx + qy * qy)
    const fl = Math.hypot(fx, fz) || 1
    out[0] = p[hip]! + KICK_THIGH_AT * (p[knee]! - p[hip]!) + (half * fx) / fl
    out[1] = p[hip + 1]! + KICK_THIGH_AT * (p[knee + 1]! - p[hip + 1]!)
    out[2] = p[hip + 2]! + KICK_THIGH_AT * (p[knee + 2]! - p[hip + 2]!) + (half * fz) / fl
    return
  }
  const ankle = skeleton.index.get(`ankle${s}`)! * 3
  out[0] = p[ankle]!
  out[1] = p[ankle + 1]!
  out[2] = p[ankle + 2]!
}

/** The foot a sweep goes for: the one the opponent carries the most weight on (`weightOnFootOf`), the lead foot when even. */
export const sweptFootOf = (skeleton: Skeleton, posed: PosedSkeleton, lead: Side): Side => {
  const left = weightOnFootOf(skeleton, posed, 'L')
  return Math.abs(left - 0.5) < 0.05 ? lead : left > 0.5 ? 'L' : 'R'
}

/** The share of a standing body's weight on its foot of `side` (0 to 1): where its pelvis stands between the two ankles, seen from above. */
export const weightOnFootOf = (skeleton: Skeleton, posed: PosedSkeleton, side: Side): number => {
  const p = posed.position
  const a = skeleton.index.get(`ankle${side}`)! * 3
  const b = skeleton.index.get(`ankle${side === 'L' ? 'R' : 'L'}`)! * 3
  const pelvis = skeleton.index.get('pelvis')! * 3
  const dx = p[a]! - p[b]!, dz = p[a + 2]! - p[b + 2]!
  const length = dx * dx + dz * dz
  if (length < 1e-9) return 0.5
  const u = ((p[pelvis]! - p[b]!) * dx + (p[pelvis + 2]! - p[b + 2]!) * dz) / length
  return Math.min(1, Math.max(0, u))
}

// ---- the defence ----------------------------------------------------------------------------------------------------------------------------------------------------------

/**
 * How a body meets a kick: the shin raised in its way (`check`: the front kick and the low kicks), a step back out of its reach (`back`), the foot lifted off the floor from a sweep (`lift`), the
 * forearm over the trunk or the ribs (`forearm`, the low guard: never what `kickAnswerOf` reads, only the fall back of the body whose check or step clip is not ready yet), or nothing (`take`).
 * A kick is not slipped: the head cannot leave a leg's line as it leaves a fist's.
 */
export type KickDefence = 'forearm' | 'check' | 'back' | 'lift' | 'take'

/**
 * The defences that can meet a kick of `kind` at `target`, the likeliest first (declared from how a fighter is taught to meet each one). `kickAnswerOf` picks the first that is not the `forearm`:
 * the forearm is listed as the answer when the others are not ready (the caller's fall back), never read.
 */
export const kickDefencesOf = (kind: KickKind, target: KickTarget): readonly KickDefence[] => {
  if (kind === 'sweep') return ['lift', 'back']
  if (target === 'thigh') return ['check', 'back']
  if (kind === 'front') return ['check', 'back', 'forearm']
  return ['back', 'forearm']
}

/** The share of kicks an untrained body lets through by misreading them (`DEFENCE_READING.untrained.error`); a trained one's is `DEFENCE_READING.trained.error`. */
export const KICK_TAKEN = DEFENCE_READING.untrained.error

/**
 * The defence of a body against a kick of `kind` at `target`, by what it reads (`kickAnswerOf`: the shin raised to check a front kick or a kick to the thigh, a step back from a kick that comes round,
 * the foot lifted from a sweep) and not by a draw: `roll` in [0, 1) is the body's failing only, a misread kick (below `reading.error`) or one seen too late (`toContact` within `reading.reaction`) is
 * taken. A kick that goes for the trunk or the ribs a check cannot reach is met with the forearm over the body when the step back is not there (the caller's fall back).
 */
export const kickDefenceOf = (kind: KickKind, target: KickTarget, roll: number, reading: DefenceReading = DEFENCE_READING.trained, toContact = Infinity): KickDefence => {
  if (readingOutcomeOf(reading, toContact, roll) !== 'meets') return 'take'
  return kickAnswerOf({ kind, target })
}

/** How high the foot comes off the floor lifted from a sweep, a share of the check (the knee up as in the check, less). */
export const KICK_LIFT_SHARE = 0.6

/**
 * The check of a body: the shin of its leg `side` raised in the way of a kick, the knee armed as for its own front kick (the pose at the end of the chamber of `kick_front`, its foot off the
 * floor and the pelvis over the other foot), into `out`. `lead` is the body's guard (its lead foot). Reads the kick's keys (solved on first use, or seeded).
 */
export const kickCheckPoseOf = (skeleton: Skeleton, side: Side, lead: Side, out: Float64Array): Float64Array => {
  const animation = kickAnimationOf(skeleton, kickClipId('front', side, lead))
  samplePose(compileSequence(skeleton, animation), KICK_PLAN.front.chamber, out)
  return out
}

// ---- taking a kick --------------------------------------------------------------------------------------------------------------------------------------------------------

/**
 * How far a kick moves the body it lands on (metres, declared: the kick's momentum taken on the trunk moves a standing body back about a step's quarter; on the ribs less, on a thigh the
 * leg gives instead) and how long its reaction lasts (seconds).
 */
export const KICK_PUSH: Readonly<Record<KickTarget, number>> = { trunk: 0.28, ribs: 0.12, thigh: 0.04, foot: 0 }
export const KICK_REACTION_SECONDS: Readonly<Record<KickTarget, number>> = { trunk: 0.7, ribs: 0.6, thigh: 0.65, foot: 0.75 }

/** A kick to the trunk folds the body more than a fist to the stomach (the blow carries the body back with it): its fold is this many times the stomach reaction's. */
export const KICK_TRUNK_FOLD = 1.4

/**
 * The leg of a body kicked in the thigh gives (its knee and its hip bend, its ankle with them, the pelvis drops to that side); the leg swept off its foot is carried out ahead and across
 * by the sweep while the other knee bends and the trunk goes back to catch the fall. Degrees, for the leg of the side hit (`hit`) and the other one (`other`); declared.
 */
export const KICK_LEG_REACTION = {
  thigh: { hit: { 'knee.flexion': 28, 'hip.flexion': 12, 'ankle.dorsiflexion': 10 }, other: { 'knee.flexion': 6 }, trunk: { 'lumbar.flexion': 6, 'pelvis.lateralFlexion': 5 } },
  // the swept leg: the stagger of a sweep (`staggerOf`, `skeleton/falls.ts`)
  foot: (() => {
    const stagger = staggerOf({ direction: [1, 0], cause: 'sweep', energy: 1 })!
    return { hit: stagger.hit, other: stagger.other, trunk: stagger.trunk }
  })(),
} as const

/** Lays the reaction to a kick over a pose, `weight` of it. The fold and the bend of the trunk keep both feet where they stand; the leg reactions keep the other foot. Made once per body. */
export type KickReactionLayer = {
  lay(pose: Float64Array, place: KickPlace, weight: number): void
}
export const createKickReactionLayer = (skeleton: Skeleton): KickReactionLayer => {
  const blows = createBodyBlowLayer(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const slots = new Map<string, number>()
  const slotOf = (name: string): number => {
    let slot = slots.get(name)
    if (slot === undefined) {
      const [joint, axis] = name.split('.') as [string, string]
      slots.set(name, (slot = poseSlot(skeleton, joint, axis)))
    }
    return slot
  }
  const add = (pose: Float64Array, name: string, value: number): void => {
    const slot = slotOf(name)
    if (slot >= 0) pose[slot] = pose[slot]! + value
  }
  const ankleAt = (pose: Float64Array, side: Side): [number, number] => {
    poseSkeleton(skeleton, pose, posed)
    const j = skeleton.index.get(`ankle${side}`)! * 3
    return [posed.position[j]!, posed.position[j + 2]!]
  }
  return {
    lay(pose, place, weight) {
      if (weight <= 0) return
      const target = kickTargetOfPlace(place)
      const side = placeSideOf(place)
      if (target === 'trunk') {
        blows.lay(pose, 'stomach', weight * KICK_TRUNK_FOLD)
        return
      }
      if (target === 'ribs') {
        blows.lay(pose, side > 0 ? 'ribsL' : 'ribsR', weight)
        return
      }
      const hit: Side = side > 0 ? 'L' : 'R'
      const stays: Side = hit === 'L' ? 'R' : 'L'
      const reaction = KICK_LEG_REACTION[target]
      const [x0, z0] = ankleAt(pose, stays)
      for (const [name, value] of Object.entries(reaction.hit)) {
        const [joint, axis] = name.split('.') as [string, string]
        add(pose, `${joint}${hit}.${axis}`, value * weight)
      }
      for (const [name, value] of Object.entries(reaction.other)) {
        const [joint, axis] = name.split('.') as [string, string]
        add(pose, `${joint}${stays}.${axis}`, value * weight)
      }
      for (const [name, value] of Object.entries(reaction.trunk)) {
        // the pelvis drops toward the side hit: its lateral flexion signed so that the head goes the other way (+ moves the head to +x)
        add(pose, name, name === 'pelvis.lateralFlexion' ? -side * value * weight : value * weight)
      }
      const [x1, z1] = ankleAt(pose, stays)
      pose[0] = pose[0]! - (x1 - x0)
      pose[2] = pose[2]! - (z1 - z0)
    },
  }
}

// ---- the sweep ------------------------------------------------------------------------------------------------------------------------------------------------------------

/** What a sweep does to a body: it trips (the foot goes, the body catches itself on the other: `staggerOf`) or it falls to the floor (`fallOf` with the cause `sweep`). */
export type SweepOutcome = 'trip' | 'fall'
/** The share of sweeps that only trip a body that stood on the swept foot (its luck, declared). */
export const SWEEP_TRIP_LUCK = 0.25
/** A body with less than this share of its weight on the swept foot only trips: the foot goes, the weight was on the other. */
export const SWEEP_FALL_WEIGHT = 0.5

/** The outcome of a sweep on a body with `weightOnFoot` (0 to 1) of its weight on the swept foot, `luck` a roll in [0, 1): it trips when its weight was off that foot or by luck, else it falls. */
export const sweepOutcomeOf = (weightOnFoot: number, luck: number): SweepOutcome => (weightOnFoot < SWEEP_FALL_WEIGHT || luck < SWEEP_TRIP_LUCK ? 'trip' : 'fall')
