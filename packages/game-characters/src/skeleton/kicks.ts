import { BODY_ANIMATIONS } from './animation-catalogue'
import type { BodyAnimation } from './animation-catalogue'
import { compileSequence, mirrorSequence, samplePose } from './demo-sequences'
import type { SequenceKey } from './demo-sequences'
import { FALL_MEASURED } from './falls'
import { createReachSolver } from './interaction/reach'
import type { ReachPoint, ReachSolver } from './interaction/reach'
import type { Side } from './joints'
import { createPose, createPosedSkeleton, poseSkeleton, poseSlot } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * Kicks from the fighting guard (owner, 2026-12-19: "chutes, com as duas pernas"): the front kick, the side kick and the roundhouse, with the rear leg or the lead leg, and the standing foot
 * sweep. Each is a clip made for a body (its keys solved by the inverse kinematics of both legs on the body's own skeleton, `createReachSolver`) from the guard (`fight_guard`): the knee armed
 * (`strike`), the leg out to the target (`contact`), the knee armed again on the way back (`retraction`) and the foot down on its guard spot. The pelvis stands over the foot the body stands on
 * all through the kick, the standing foot planted where the guard had it (it turns on its ball in the side kick and the roundhouse). Angles are degrees.
 *
 * The numbers the clips are held to were measured on motion capture (only numbers are kept here):
 * - CMU Graphics Lab Motion Capture Database, mocap.cs.cmu.edu;
 * - The 100STYLE Dataset - Ian Mason (CC BY 4.0);
 * - ACCAD Open Motion Project, Ohio State (CC BY 3.0).
 * The front kick takes 0.47 to 0.65 s, the ball of its foot at 0.61 to 0.82 of the stature, reaching about 0.6 of the stature, the toes at 10 to 13 m/s; the side kick about 0.8 s, the heel at
 * about 0.74; the roundhouse 0.74 to 0.83 s, the foot at 0.71 to 0.91, the standing foot turning 27 to 111 degrees. In all of them the leg goes from the knee armed to its extension in about
 * 0.1 s and comes back in 0.3 to 0.6 s. No sweep is in the data: the nearest, ACCAD G12 (a crescent kick), carries the foot at about 0.12 m over the floor at 10.6 m/s.
 */

/**
 * `low` and `stomp` are the kicks at a body on the floor (owner, 2026-12-21: "chutar quem está no chão"): the low kick swings the straight leg from behind and strikes with the instep (a body
 * kicked as a ball is); the stomp raises the knee over the body and drives the heel down onto it. No capture of either is kept here: their numbers are CHOSEN (`KICK_PLAN`), inside the measured
 * timing of the kicks (the extension about 0.1 s, the way back 0.3 to 0.6 s).
 */
export type KickKind = 'front' | 'side' | 'round' | 'sweep' | 'low' | 'stomp'
/** The leg a kick is thrown with, as the guard has it: the one behind (the default) or the one ahead. */
export type KickLimb = 'rear' | 'lead'

/** The kicks proper (the sweep is apart: it goes for the foot, not the trunk). */
export const KICK_KINDS: readonly Exclude<KickKind, 'sweep'>[] = ['front', 'side', 'round']
/** The kicks at a body on the floor (`ground-kick.ts` picks one by the distance to it). */
export const GROUND_KICK_KINDS: readonly Extract<KickKind, 'low' | 'stomp'>[] = ['low', 'stomp']
export const ALL_KICK_KINDS: readonly KickKind[] = ['front', 'side', 'round', 'sweep', 'low', 'stomp']

/** The numbers measured (see the header for the sources): ranges as [least, most]; `about` is a single measure. Heights and reach are shares of the stature; the sweep's height is metres. */
export const KICK_MEASURED = {
  front: { total: [0.47, 0.65], footHeight: [0.61, 0.82], reach: 0.6, toeSpeed: [10, 13] },
  side: { total: 0.8, footHeight: 0.74 },
  round: { total: [0.74, 0.83], footHeight: [0.71, 0.91], pivot: [27, 111] },
  /** From the knee armed to the extension, and the way back (every kick). */
  chamberToExtension: 0.1,
  retraction: [0.3, 0.6],
  /** ACCAD G12, the crescent kick: the foot's height over the floor (metres) and its speed (m/s). */
  sweep: { height: 0.12, speed: 10.6 },
  /** A body swept off the foot it stands on: the pelvis under 45% of the standing height (the stature) this long after the sweep (CMU 90_17 and 90_18, seconds). */
  fall: FALL_MEASURED,
} as const

/**
 * How each kick is made (declared, chosen inside the measured ranges): the seconds of the knee coming up to its armed place (`chamber`), of the leg going out (`extension`) and of the way back
 * to the foot on the floor (`retraction`, the knee armed again at `rechamber` of it); the height of the striking point at the extension (share of the stature; the sweep's in metres); the turn of the
 * pelvis toward the kicking side at the extension (`twist`, degrees: the hip of the kicking leg comes round), how far the standing foot turns on its ball (`pivot`), the pelvis's lateral tilt (`tilt`, toward the
 * kicking side negative: the kicking hip rises, the leg lifts out to the side past the hip's own 40 degrees of abduction), the tilt of the whole body
 * back, away from the kick (`lean`, negative: the hip lifts the leg higher, the spine straightens against part of it), the turn of the chest (`chest`, toward the kicking side: the side kick turns
 * the chest away from it, sideways to the opponent) and the kicking hip's turn about the thigh at the knee armed and at the extension (`hipTurn`, internal rotation: the roundhouse's shin lies
 * level out to the side and whips across, the side kick's foot lies flat as a blade).
 *
 * The hips stay nearly square to the opponent (`twist` 15 to 16 degrees): the skeleton's hip abducts 40 degrees at most (`joints.json`, S8), so a leg raised out to the side stops level with
 * the hip, and the measured heights are reached only with the leg raised in front, in flexion (up to 120). The standing foot still turns on its ball as measured (its hip turns out under the pelvis).
 */
export const KICK_PLAN = {
  front: { chamber: 0.19, extension: 0.11, retraction: 0.32, rechamber: 0.35, height: 0.72, twist: 8, pivot: 8, tilt: 0, lean: -10, chest: 10, hipTurn: [0, 0] },
  side: { chamber: 0.3, extension: 0.1, retraction: 0.4, rechamber: 0.35, height: 0.74, twist: 16, pivot: 55, tilt: 0, lean: -14, chest: -25, hipTurn: [30, 42] },
  round: { chamber: 0.28, extension: 0.1, retraction: 0.4, rechamber: 0.35, height: 0.76, twist: 70, pivot: 70, tilt: -45, lean: -18, chest: 20, hipTurn: [42, 40] },
  sweep: { chamber: 0.2, extension: 0.14, retraction: 0.45, rechamber: 0.25, height: 0.12, twist: 25, pivot: 20, tilt: 0, lean: 4, chest: 15, hipTurn: [-15, 25] },
  low: { chamber: 0.22, extension: 0.1, retraction: 0.38, rechamber: 0.35, height: 0.25, twist: 10, pivot: 10, tilt: 0, lean: -4, chest: 10, hipTurn: [0, 0] },
  stomp: { chamber: 0.3, extension: 0.12, retraction: 0.36, rechamber: 0.3, height: 0.22, twist: 5, pivot: 5, tilt: 0, lean: 6, chest: 5, hipTurn: [0, 0] },
} as const satisfies Readonly<Record<KickKind, { readonly chamber: number; readonly extension: number; readonly retraction: number; readonly rechamber: number; readonly height: number; readonly twist: number; readonly pivot: number; readonly tilt: number; readonly lean: number; readonly chest: number; readonly hipTurn: readonly [number, number] }>>
/** The kicks whose `height` is metres over the floor (the sweep's foot, the ground kicks' instep and heel), not a share of the stature. */
const IN_METRES: ReadonlySet<KickKind> = new Set(['sweep', 'low', 'stomp'])
/** How far ahead of the kicking hip the stomp's heel comes down (share of the stature, CHOSEN: the knee raised over the body, the shin near upright). */
const STOMP_AHEAD = 0.2

/** The seconds a kick takes from the guard back to the guard. */
export const kickDurationOf = (kind: KickKind): number => KICK_PLAN[kind].chamber + KICK_PLAN[kind].extension + KICK_PLAN[kind].retraction

/** The leg a kick with `limb` is thrown with in a guard with its lead on `lead`'s side. */
export const kickLegOf = (limb: KickLimb, lead: Side): Side => (limb === 'lead' ? lead : lead === 'L' ? 'R' : 'L')

/** The id of the clip of a kick of `kind` with the leg of `side` from a guard with its lead on `lead`'s side (an orthodox guard has the left ahead). */
export const kickClipId = (kind: KickKind, side: Side, lead: Side = 'L'): string => `kick_${kind}_${side}${lead === 'L' ? '' : '_southpaw'}`
const CLIP_PATTERN = /^kick_(front|side|round|sweep|low|stomp)_([LR])(_southpaw)?$/
/** What a kick clip's id names, or null for an id that is not one. */
export const kickOfClip = (id: string): { readonly kind: KickKind; readonly side: Side; readonly lead: Side } | null => {
  const match = CLIP_PATTERN.exec(id)
  return match ? { kind: match[1] as KickKind, side: match[2] as Side, lead: match[3] ? 'R' : 'L' } : null
}
export const isKickClip = (id: string): boolean => CLIP_PATTERN.test(id)
/** Every kick clip id, both legs, both guards. */
export const KICK_CLIPS: readonly string[] = (['L', 'R'] as const).flatMap((lead) => ALL_KICK_KINDS.flatMap((kind) => (['R', 'L'] as const).map((side) => kickClipId(kind, side, lead))))

const other = (side: Side): Side => (side === 'L' ? 'R' : 'L')

// ---- the striking point --------------------------------------------------------------------------------------------------------------------------------------------------------

/**
 * The point of the foot each kick strikes with, carried by a joint of the leg of `side` (its reference position, as `ReachPoint` reads it): the ball of the foot (the front kick, the toes
 * pulled back), the heel (the side kick), the instep (the roundhouse, the foot pointed), the inside edge of the foot by the ankle (the sweep).
 */
export const kickPointOf = (skeleton: Skeleton, kind: KickKind, side: Side): ReachPoint => {
  const r = skeleton.reference
  const ankle = skeleton.index.get(`ankle${side}`)! * 3
  const toes = skeleton.index.get(`toes${side}`)! * 3
  const ax = r[ankle]!, ay = r[ankle + 1]!, az = r[ankle + 2]!
  const length = r[toes + 2]! - az
  const inward = side === 'L' ? -1 : 1
  if (kind === 'front') return { joint: `toes${side}`, at: [r[toes]!, r[toes + 1]!, r[toes + 2]!] }
  if (kind === 'side') return { joint: `ankle${side}`, at: [ax, ay * 0.3, az - 0.4 * length] }
  // the stomp's heel, under the ankle and behind it; the low kick's instep, on top of the foot
  if (kind === 'stomp') return { joint: `ankle${side}`, at: [ax, ay * 0.15, az - 0.25 * length] }
  if (kind === 'low') return { joint: `ankle${side}`, at: [ax, ay * 1.05, az + 0.5 * length] }
  if (kind === 'round') return { joint: `ankle${side}`, at: [ax, ay * 1.05, az + 0.5 * length] }
  return { joint: `ankle${side}`, at: [ax + inward * 0.35 * Math.abs(r[toes]! - ax + 0.07), ay * 0.55, az + 0.25 * length] }
}

/** The world position (the posed skeleton's frame) of a point carried by a joint, into `out` at `o`. */
export const carriedPointOf = (skeleton: Skeleton, posed: PosedSkeleton, point: ReachPoint, out: Float64Array, o = 0): void => {
  const j = skeleton.index.get(point.joint)!
  const lx = point.at[0] - skeleton.reference[j * 3]!, ly = point.at[1] - skeleton.reference[j * 3 + 1]!, lz = point.at[2] - skeleton.reference[j * 3 + 2]!
  const q = posed.orientation
  const qx = q[j * 4]!, qy = q[j * 4 + 1]!, qz = q[j * 4 + 2]!, qw = q[j * 4 + 3]!
  const tx = 2 * (qy * lz - qz * ly), ty = 2 * (qz * lx - qx * lz), tz = 2 * (qx * ly - qy * lx)
  out[o] = posed.position[j * 3]! + lx + qw * tx + qy * tz - qz * ty
  out[o + 1] = posed.position[j * 3 + 1]! + ly + qw * ty + qz * tx - qx * tz
  out[o + 2] = posed.position[j * 3 + 2]! + lz + qw * tz + qx * ty - qy * tx
}

// ---- the clips --------------------------------------------------------------------------------------------------------------------------------------------------------------

/** The guard every kick starts and ends on: the first pose of `fight_guard` (orthodox). */
export const kickGuardPoseOf = (skeleton: Skeleton): Float64Array => {
  const guard = BODY_ANIMATIONS.find((animation) => animation.id === 'fight_guard')
  if (!guard) throw new Error('kicks: the catalogue has no fight_guard')
  const pose = createPose(skeleton)
  samplePose(compileSequence(skeleton, guard), 0, pose)
  return pose
}

/** The ankle and the toes of the kicking foot at each stage (degrees): the front kick pulls the toes back and points the foot as it goes out; the side kick keeps the foot flexed (the heel first); the roundhouse points it. */
const FOOT: Readonly<Record<KickKind, { readonly chamber: readonly [number, number]; readonly contact: readonly [number, number] }>> = {
  front: { chamber: [-5, 35], contact: [-35, 45] },
  side: { chamber: [10, 10], contact: [15, 10] },
  round: { chamber: [-40, -10], contact: [-48, -15] },
  sweep: { chamber: [10, 0], contact: [12, 0] },
  low: { chamber: [-30, -10], contact: [-45, -15] },
  stomp: { chamber: [10, 0], contact: [5, 0] },
}
/** How bent the knee of the standing leg is at the kick (degrees, declared: a fighter kicks off a soft knee). */
const SUPPORT_KNEE = 22
/** Where the sweep's foot starts and ends, shares of the stature from the hip (declared): out to the side of the sweeping leg and a hair ahead, then across in front of the body; the leg straight between. */
const SWEEP_OUT = 0.26
const SWEEP_ACROSS = 0.12
/** The share of the way to the knee armed (and back from it) by which the weight is all over the standing foot. */
const WEIGHT_SHIFT = 0.5
/** The in-betweens of the way into the knee armed and of the way back to the guard: one every tenth of the way (the ball of the standing foot slid 2.5 cm between six of them). */
const MIDS = 10
/** The leg reaches out to this share of its straight length at the extension (a hair short of locking the knee). */
const EXTEND = 0.97
/** The low kick's share: its knee about 25 degrees bent at the contact, so the aim can bring the instep nearer or higher. */
const LOW_EXTEND = 0.93

/** How hard the solve holds the standing foot's ankle and ball where the guard had them, against the kicking leg's points (declared: the planted foot does not slide, the leg gives first). */
const SUPPORT_WEIGHT: Readonly<Record<KickKind, number>> = { front: 10, side: 10, round: 10, sweep: 10, low: 10, stomp: 10 }

/** The kicking leg's angles the solve moves (its hip's turn about the thigh is the plan's), and the standing leg's. */
const LEG_SLOTS = (side: Side): string[] => [`hip${side}.flexion`, `hip${side}.abduction`, `knee${side}.flexion`]
const SUPPORT_SLOTS = (side: Side): string[] => [`hip${side}.flexion`, `hip${side}.abduction`, `hip${side}.internalRotation`, `knee${side}.flexion`, `ankle${side}.dorsiflexion`]

/** Copies the angles of `pose` into a key's record by `joint.axis`, the root as given. */
const keyOf = (skeleton: Skeleton, pose: Float64Array, t: number, label?: string, through?: boolean): SequenceKey => {
  const angles: Record<string, number> = {}
  skeleton.defs.forEach((def, i) => {
    def.axes.forEach((axis, k) => {
      const value = pose[skeleton.slot[i]! + k]!
      if (value !== 0) angles[`${def.id}.${axis.name}`] = Math.round(value * 1000) / 1000
    })
  })
  return { t, angles, root: [pose[0]!, 0, pose[2]!], ...(label ? { label } : {}), ...(through ? { through } : {}) }
}

/**
 * The keys of a kick of `kind` thrown with the leg of `side` from the orthodox guard (`guard`, the left ahead), solved for `skeleton`: the guard, the knee armed (`strike`), the leg out at the
 * target height (`contact`), the knee armed again (`retraction`, passed through), the guard. At every key past the guard the pelvis stands over the middle of the standing foot (its ankle and its
 * ball), the standing foot planted where the guard had it, turned on its ball by the share of `pivot` the key has; the kicking leg is solved for its knee and its striking point (`kickPointOf`).
 * A few tens of milliseconds a clip: it is made off the frame (`kickKeysKind`).
 */
export const kickKeysOf = (skeleton: Skeleton, kind: KickKind, side: Side, guard: Float64Array = kickGuardPoseOf(skeleton), misses?: number[]): SequenceKey[] => {
  const plan = KICK_PLAN[kind]
  const stature = skeleton.measures.stature
  const support = other(side)
  // the kicking hip comes round: the right leg turns the body to its left (+), the left to its right
  const turn = side === 'R' ? 1 : -1
  const outward = side === 'R' ? -1 : 1
  const posed = createPosedSkeleton(skeleton)
  poseSkeleton(skeleton, guard, posed)
  const at = (id: string): [number, number, number] => {
    const j = skeleton.index.get(id)! * 3
    return [posed.position[j]!, posed.position[j + 1]!, posed.position[j + 2]!]
  }
  // the standing foot where the guard has it, flat: its ankle and its ball at the heights the flat lead foot of the guard has them
  const flatAnkle = at('ankleL')[1]
  const flatBall = at('toesL')[1]
  const ankle0 = at(`ankle${support}`)
  const ball0 = at(`toes${support}`)
  const point = kickPointOf(skeleton, kind, side)
  // the kicking leg in the guard: where the in-betweens of the way in and of the way back take its knee, its ankle and its striking point from
  const guardLeg = new Float64Array(15)
  guardLeg.set(at(`knee${side}`), 6)
  guardLeg.set(at(`ankle${side}`), 9)
  carriedPointOf(skeleton, posed, point, guardLeg, 12)
  const points: ReachPoint[] = [
    { joint: `ankle${support}`, at: refOf(skeleton, `ankle${support}`) },
    { joint: `toes${support}`, at: refOf(skeleton, `toes${support}`) },
    { joint: `knee${side}`, at: refOf(skeleton, `knee${side}`) },
    { joint: `ankle${side}`, at: refOf(skeleton, `ankle${side}`) },
    point,
    { joint: `toes${side}`, at: refOf(skeleton, `toes${side}`) },
  ]
  const solver: ReachSolver = createReachSolver(skeleton, [...SUPPORT_SLOTS(support), ...LEG_SLOTS(side)], points)
  const targets = new Float64Array(points.length * 3)
  const weights = new Float64Array(points.length)
  const slot = (joint: string, axis: string): number => poseSlot(skeleton, joint, axis)
  const hipRef = refOf(skeleton, `hip${side}`)
  const kneeRef = refOf(skeleton, `knee${side}`)
  const ankleRef = refOf(skeleton, `ankle${side}`)
  const toesRef = refOf(skeleton, `toes${side}`)
  const span = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!)
  // the leg's straight length from the hip to the striking point, the thigh, the shin and the foot, in the reference pose
  const leg = span(hipRef, point.at)
  const thigh = span(hipRef, kneeRef)
  const shin = span(kneeRef, ankleRef)
  const foot = span(ankleRef, toesRef)

  /** A pose of the kick: `share` of the turn, the lean and the pivot; the kicking foot's ankle and toes; the legs solved for the targets `place` writes once the pelvis is where it goes. */
  const stage = (share: number, angles: readonly [number, number], hipTurn: number, place: (hip: readonly [number, number, number], targets: Float64Array, weights: Float64Array) => void, over = 1, seed?: Float64Array): Float64Array => {
    const pose = new Float64Array(guard)
    pose[slot(`hip${side}`, 'internalRotation')] = hipTurn
    pose[slot('pelvis', 'twist')] = guard[slot('pelvis', 'twist')]! * (1 - share) + turn * plan.twist * share
    pose[slot('pelvis', 'flexion')] = guard[slot('pelvis', 'flexion')]! + plan.lean * share
    pose[slot('pelvis', 'lateralFlexion')] = turn * plan.tilt * share
    // the chest turns back toward the opponent (the thoracic spine carries most of it) and the spine straightens against the pelvis's tilt back, so the head stays over the hips
    const chest = -turn * plan.chest * share
    pose[slot('thoracic', 'twist')] = clamp(guard[slot('thoracic', 'twist')]! * (1 - share) + chest * 0.8, -25, 25)
    pose[slot('lumbar', 'twist')] = clamp(chest * 0.2, -5, 5)
    // the spine straightens against the lean, in the pelvis's own frame (the lean is about the world's axis, the pelvis turned by the twist)
    const twisted = ((plan.twist * share) * Math.PI) / 180
    pose[slot('lumbar', 'flexion')] = clamp(-plan.lean * share * 0.45 * Math.cos(twisted), -18, 54)
    pose[slot('thoracic', 'flexion')] = clamp(-plan.lean * share * 0.3 * Math.cos(twisted), -12, 36)
    pose[slot('lumbar', 'lateralFlexion')] = clamp(turn * plan.lean * share * 0.45 * Math.sin(twisted), -15, 15)
    pose[slot('thoracic', 'lateralFlexion')] = clamp(turn * plan.lean * share * 0.3 * Math.sin(twisted), -15, 15)
    pose[slot(`ankle${side}`, 'dorsiflexion')] = angles[0]
    pose[slot(`toes${side}`, 'extension')] = angles[1]
    pose[slot(`toes${support}`, 'extension')] = 0
    pose[slot(`knee${support}`, 'flexion')] = SUPPORT_KNEE
    // the standing foot turns on its ball by its share of the pivot; the pelvis goes over the middle of it
    const pivot = (turn * plan.pivot * share * Math.PI) / 180
    const c = Math.cos(pivot), s = Math.sin(pivot)
    const dx = ankle0[0] - ball0[0], dz = ankle0[2] - ball0[2]
    const ankle: [number, number, number] = [ball0[0] + dx * c + dz * s, flatAnkle, ball0[2] - dx * s + dz * c]
    const ball: [number, number, number] = [ball0[0], flatBall, ball0[2]]
    // the weight goes over the standing foot by `over` (all of it from half way to the knee armed: a body shifted onto its foot in the first frames of the kick jerked sideways)
    pose[0] = guard[0]! * (1 - over) + ((ankle[0] + ball[0]) / 2 - skeleton.reference[0]!) * over
    pose[2] = guard[2]! * (1 - over) + ((ankle[2] + ball[2]) / 2 - skeleton.reference[2]!) * over
    poseSkeleton(skeleton, pose, posed)
    const hip = at(`hip${side}`)
    targets.fill(0)
    weights.fill(0)
    targets.set(ankle, 0)
    targets.set(ball, 3)
    weights[0] = SUPPORT_WEIGHT[kind]
    weights[1] = SUPPORT_WEIGHT[kind]
    place(hip, targets, weights)
    const start = new Float64Array(pose)
    let miss = solver.solve(pose, targets, weights, new Float64Array(pose), undefined, 80)
    // the kicking leg solved again from where the key before left it, the closer of the two kept (from the guard alone, the side kick of a woman stopped with the knee bent 111 degrees)
    if (seed) {
      const again = new Float64Array(start)
      for (const name of LEG_SLOTS(side)) {
        const [joint, axis] = name.split('.') as [string, string]
        again[slot(joint, axis)] = seed[slot(joint, axis)]!
      }
      const other = solver.solve(again, targets, weights, new Float64Array(start), undefined, 80)
      if (other < miss) {
        pose.set(again)
        miss = other
      }
    }
    misses?.push(miss)
    // the angles as the joints hold them
    poseSkeleton(skeleton, pose, posed)
    for (let k = 3; k < pose.length; k++) pose[k] = posed.angles[k]!
    // the standing ball exactly where the guard had it (owner, 2026-12-20: "o pé de apoio desliza"): the solve trades a few centimetres of it for the kicking leg's points, the body's place over the floor takes them back
    poseSkeleton(skeleton, pose, posed)
    const standing = skeleton.index.get(`toes${support}`)! * 3
    pose[0] = pose[0]! + ball[0] - posed.position[standing]!
    pose[2] = pose[2]! + ball[2] - posed.position[standing + 2]!
    return pose
  }

  /** The knee armed: up in front of the hip (the front kick), up ahead with the heel cocked at it (the side kick), up and out to the side with the shin level (the roundhouse); the sweep takes the foot out to the side, low, the leg straight; the stomp raises the knee in front as the front kick does; the low kick cocks the foot back behind the knee. */
  const chamber = (hip: readonly [number, number, number], t: Float64Array, w: Float64Array): void => {
    if (kind === 'sweep') {
      // the foot out to the side, low, the knee on the line to it (the leg straight): the arc to the contact is the sweep
      const p: [number, number, number] = [hip[0] + outward * SWEEP_OUT * stature, plan.height * 1.3, hip[2] + 0.04 * stature]
      t.set(p, 12)
      w[4] = 2
      const along = thigh / (thigh + shin)
      t.set([hip[0] + (p[0] - hip[0]) * along, hip[1] + (p[1] - hip[1]) * along, hip[2] + (p[2] - hip[2]) * along], 6)
      w[2] = 1
      return
    }
    if (kind === 'low') {
      // the knee a little ahead, the foot cocked back behind it (the leg swings from behind)
      const rise = 0.38 * stature - hip[1]
      const kz = hip[2] + Math.sqrt(Math.max(0, thigh * thigh - rise * rise))
      t.set([hip[0], 0.38 * stature, kz], 6)
      w[2] = 3
      t.set([hip[0], 0.38 * stature - shin * 0.6, kz - shin * 0.75], 9)
      w[3] = 2
      return
    }
    const up = kind === 'front' ? 0.58 : kind === 'side' ? 0.55 : kind === 'stomp' ? 0.5 : 0.57
    const out = kind === 'round' ? 0.25 : kind === 'side' ? -0.05 : 0
    const kx = hip[0] + outward * out * thigh
    const ky = up * stature
    const rise = ky - hip[1]
    const kz = hip[2] + Math.sqrt(Math.max(0, thigh * thigh - rise * rise - (out * thigh) ** 2))
    t.set([kx, ky, kz], 6)
    w[2] = 3
    if (kind === 'front' || kind === 'stomp') t.set([kx, ky - shin * 0.97, kz + shin * 0.05], 9)
    else if (kind === 'side') t.set([kx + outward * shin * 0.45, ky - shin * 0.55, kz - shin * 0.6], 9)
    else t.set([kx + outward * shin * 0.9, ky - shin * 0.15, kz - shin * 0.3], 9)
    w[3] = 2
  }
  /** The leg out: the striking point at the plan's height, as far ahead of the hip as the leg reaches, toward the line between the two bodies; the toes as the striking surface wants them. */
  const extension = (hip: readonly [number, number, number], t: Float64Array, w: Float64Array): void => {
    const height = IN_METRES.has(kind) ? plan.height : plan.height * stature
    if (kind === 'stomp') {
      // the heel down ahead of the hip, the knee over it (the shin near upright), the toes ahead
      const heel: [number, number, number] = [hip[0], height, hip[2] + STOMP_AHEAD * stature]
      t.set(heel, 12)
      w[4] = 4
      t.set([heel[0], height + shin * 0.95, heel[2] - shin * 0.1], 6)
      w[2] = 1
      t.set([heel[0], height + foot * 0.15, heel[2] + foot * 0.9], 15)
      w[5] = 0.3
      return
    }
    const x = kind === 'sweep' ? hip[0] - outward * SWEEP_ACROSS * stature : kind === 'front' || kind === 'low' ? hip[0] : hip[0] * 0.8
    // the low kick a little short of straight (`LOW_EXTEND`): a leg locked straight cannot be aimed nearer (the knee's turn moves nothing at 180 degrees)
    const reach = (kind === 'low' ? LOW_EXTEND : EXTEND) * leg
    const dy = height - hip[1]
    const dx = x - hip[0]
    const ahead = Math.sqrt(Math.max(0.01, reach * reach - dy * dy - dx * dx))
    const strike: [number, number, number] = [x, height, hip[2] + ahead]
    t.set(strike, 12)
    w[4] = 4
    // the knee on the line from the hip to the foot (the leg straight, in the plane of the kick; the low kick held to it: left loose its knee came up ahead and the shin dropped, a stomp)
    t.set([hip[0] + dx * 0.5, hip[1] + dy * 0.5, hip[2] + ahead * 0.5], 6)
    w[2] = kind === 'low' ? 3 : 0.5
    // the toes: up and ahead (the front kick, on the ball), level across the body (the side kick's blade, the roundhouse's pointed foot), ahead of the sweeping foot
    if (kind === 'front') t.set([strike[0], strike[1] + foot * 0.3, strike[2] + foot * 0.2], 15)
    else if (kind === 'side') t.set([strike[0] - outward * foot * 0.9, strike[1] + foot * 0.1, strike[2] + foot * 0.1], 15)
    else if (kind === 'round') t.set([strike[0] - outward * foot * 0.6, strike[1] - foot * 0.1, strike[2] - foot * 0.2], 15)
    else if (kind === 'low') t.set([strike[0], strike[1] - foot * 0.35, strike[2] + foot * 0.5], 15)
    else t.set([strike[0] - outward * foot * 0.2, strike[1], strike[2] + foot * 0.6], 15)
    w[5] = 0.3
  }
  const total = kickDurationOf(kind)
  const tStrike = plan.chamber
  const tContact = plan.chamber + plan.extension
  const tBack = tContact + plan.retraction * plan.rechamber
  const armed = stage(0.75, FOOT[kind].chamber, plan.hipTurn[0], chamber)
  const out = stage(1, FOOT[kind].contact, plan.hipTurn[1], extension, 1, armed)
  const back = stage(0.6, FOOT[kind].chamber, plan.hipTurn[0], chamber)
  // the way into the knee armed and the way back to the guard get in-betweens solved the same way (the standing foot planted on its ball, turned by the share of the pivot of that moment): blending
  // the guard and the armed keys alone swings the foot's ball 20 cm along the floor in the kicks that turn it far (the roundhouse, the side kick, the sweep)
  // the kicking leg's knee, ankle and striking point go from where the guard has them to the knee armed by `f` (the in-betweens took the knee armed whole from the first of them: the thigh rose 99
  // degrees in 28 ms, and the standing ball slid between the guard and it)
  const toward = (f: number) => (hip: readonly [number, number, number], t: Float64Array, w: Float64Array): void => {
    chamber(hip, t, w)
    for (let k = 6; k < 15; k++) t[k] = guardLeg[k]! + (t[k]! - guardLeg[k]!) * f
    if (kind === 'sweep') w[4] = 2
  }
  const between = (from: number, to: number, share: number, f: number, angles: readonly [number, number], hipTurn: number): SequenceKey =>
    keyOf(skeleton, stage(share * f, angles, hipTurn * f, toward(f), Math.min(1, f / WEIGHT_SHIFT)), from + (to - from) * f, undefined, true)
  const mids: readonly number[] = plan.pivot > 20 || IN_METRES.has(kind) ? Array.from({ length: MIDS - 1 }, (_, k) => (k + 1) / MIDS) : []
  return [
    keyOf(skeleton, guard, 0, 'setup'),
    ...mids.map((f) => between(0, tStrike, 0.75, f, FOOT[kind].chamber, plan.hipTurn[0])),
    keyOf(skeleton, armed, tStrike, 'strike'),
    keyOf(skeleton, out, tContact, 'contact'),
    keyOf(skeleton, back, tBack, 'retraction', true),
    ...mids.map((f) => between(total, tBack, 0.6, 1 - f, FOOT[kind].chamber, plan.hipTurn[0])),
    keyOf(skeleton, guard, total),
  ]
}

const refOf = (skeleton: Skeleton, id: string): [number, number, number] => {
  const j = skeleton.index.get(id)! * 3
  return [skeleton.reference[j]!, skeleton.reference[j + 1]!, skeleton.reference[j + 2]!]
}
const clamp = (x: number, low: number, high: number): number => Math.min(high, Math.max(low, x))

const NAMES: Readonly<Record<KickKind, { readonly en: string; readonly 'pt-BR': string }>> = {
  front: { en: 'Front kick', 'pt-BR': 'Chute frontal' },
  side: { en: 'Side kick', 'pt-BR': 'Chute lateral' },
  round: { en: 'Roundhouse kick', 'pt-BR': 'Chute circular' },
  sweep: { en: 'Foot sweep', 'pt-BR': 'Rasteira' },
  low: { en: 'Low kick at a body on the floor', 'pt-BR': 'Chute baixo (em quem está no chão)' },
  stomp: { en: 'Stomp', 'pt-BR': 'Pisão' },
}
const SOURCE = 'packages/game-characters/src/skeleton/kicks.ts (CMU Graphics Lab Motion Capture Database, mocap.cs.cmu.edu; The 100STYLE Dataset - Ian Mason, CC BY 4.0; ACCAD Open Motion Project, Ohio State, CC BY 3.0)'

/** The animation of a kick clip from its keys (in the guard of its id: a southpaw's are the orthodox keys of the other leg, mirrored). */
const animationOfKeys = (id: string, kind: KickKind, keys: readonly SequenceKey[]): BodyAnimation => {
  const plan = KICK_PLAN[kind]
  return {
    id,
    name: NAMES[kind],
    duration: kickDurationOf(kind),
    keys,
    category: 'strikes',
    loop: false,
    events: [
      { t: plan.chamber, type: 'phase', data: { label: 'attack_clip.phase.strike' } },
      { t: plan.chamber + plan.extension, type: 'impact', data: { kind: kind === 'sweep' ? 'sweep' : 'kick' } },
      { t: plan.chamber + plan.extension + plan.retraction * plan.rechamber, type: 'phase', data: { label: 'attack_clip.phase.recover' } },
    ],
    source: SOURCE,
  }
}

/** The keys of kick clip `id` for `skeleton`: the orthodox ones solved, a southpaw's mirrored from the orthodox keys of the other leg. */
export const solveKickKeys = (skeleton: Skeleton, id: string): readonly SequenceKey[] => {
  const kick = kickOfClip(id)
  if (!kick) throw new Error(`kicks: ${id} is not a kick clip`)
  if (kick.lead === 'L') return kickKeysOf(skeleton, kick.kind, kick.side)
  const orthodox = kickKeysOf(skeleton, kick.kind, other(kick.side))
  const mirrored = mirrorSequence({ id, name: NAMES[kick.kind], duration: kickDurationOf(kick.kind), keys: orthodox }, id, NAMES[kick.kind].en, NAMES[kick.kind]['pt-BR'])
  return mirrored.keys.map((key) => (key.root ? { ...key, root: [-key.root[0], key.root[1], key.root[2]] as const } : key))
}

const KEYS = new WeakMap<Skeleton, Map<string, readonly SequenceKey[]>>()
const keysOf = (skeleton: Skeleton): Map<string, readonly SequenceKey[]> => {
  let keys = KEYS.get(skeleton)
  if (!keys) KEYS.set(skeleton, (keys = new Map()))
  return keys
}
/** Hands a body the keys of one of its kick clips solved elsewhere (`kickKeysKind` in a worker, for a skeleton of the same measures). Keys already there are kept: they are the same. */
export const seedKickKeys = (skeleton: Skeleton, id: string, keys: readonly SequenceKey[]): void => {
  const all = keysOf(skeleton)
  if (!all.has(id)) all.set(id, keys)
}
/** Whether a kick clip's keys of this body are there (solved or seeded): reading its animation costs nothing. */
export const kickKeysReady = (skeleton: Skeleton, id: string): boolean => keysOf(skeleton).has(id)
/** The animation of kick clip `id` for `skeleton`, its keys solved here on first read when they were not seeded. */
export const kickAnimationOf = (skeleton: Skeleton, id: string): BodyAnimation => {
  const kick = kickOfClip(id)
  if (!kick) throw new Error(`kicks: ${id} is not a kick clip`)
  const all = keysOf(skeleton)
  let keys = all.get(id)
  if (!keys) all.set(id, (keys = solveKickKeys(skeleton, id)))
  return animationOfKeys(id, kick.kind, keys)
}
