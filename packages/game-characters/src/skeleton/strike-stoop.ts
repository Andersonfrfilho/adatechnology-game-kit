import { timeScaleOf } from './ground/clips'
import { centreOfMass } from './interaction/check'
import type { ReachPoint } from './interaction/reach'
import { bodyShellOf, depthIn } from './interaction/shell'
import type { Side } from './joints'
import { createLegWithin, KNEE_MAX } from './leg-within'
import { aimInConeOf, STRIKE_AIM_CONE, STRIKE_AIM_CONE_ACROSS, strikeTrunkTurnOf } from './strike-arm'
import { createPose, createPosedSkeleton, multiply, poseJoints, poseSkeleton } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * A body that stoops to land a blow low (owner, 2026-12-22: "eu mirei em baixo e não abaixamos para acertar lá", "quando ele está no chão e apertamos para bater ele não abaixa para acertar"). A layer over
 * the pose of any blow (or of the guard it comes back to): the pelvis goes down and back, the knees bend over feet that stay where the pose has them, the trunk leans and turns with the shoulder
 * that strikes, the head looks at the target. How far is one continuous number, the depth: 0 for a target at the chest or higher (the pose is not touched), a slight bend for the belly and the hips, a crouch
 * for the thigh and the knee, the deep crouch on the balls of the feet for a body lying on the floor.
 *
 * It does not know what strikes: the caller names the point (`ReachPoint`: a knuckle, the tip of a knife, a heel) and the limb is the one that carries it. It does not move that limb: the arm's
 * or the leg's own aiming (`createStrikeArm`, `createKickLeg`) runs after it, with `contact` as the point at the contact, and has the target within its reach.
 *
 * The depth is planned at the start of the blow, on its pose at the contact (a few poses of the skeleton); a frame costs one pose and the closed form of two legs, and allocates nothing.
 * Proportions and angles here are declared (no opened source measures a blow at a low target); the joints' ranges are those of `joints.json`.
 */

const DEG = Math.PI / 180
const SIDES: readonly Side[] = ['L', 'R']

/** The heights (shares of the striking shoulder's own height at the contact) where the stoop starts, between the belly and the chest, and where it is whole: a body lying on the floor. */
const START_HEIGHT = 0.88
const FULL_HEIGHT = 0.13
/** How softly the stoop comes in under `START_HEIGHT` (a share of the depth). */
const START_SOFTNESS = 0.03
/** The pelvis at the whole depth: how far it goes down, a share of the hip height. */
const DROP = .44
/** The trunk's lean at the whole depth, degrees, by joint: most of it at the hips, not at the waist. */
const LEAN = { pelvis: 24, lumbar: 21, thoracic: 15 } as const
/** What the trunk adds when the legs are as low as they go and the target is still out of reach, degrees. */
const FOLD = { pelvis: 8, lumbar: 18, thoracic: 10 } as const
/** The turn that brings the striking shoulder forward and the bend that lowers it, at the whole depth, degrees. */
const TURN = 12
const SIDE_BEND = 5
/** The hips a blow turned come square to the target by this share as the body goes down (a thigh does not fold across the body), the chest keeping what it can of the turn. */
const SQUARE = 0.8
/** An arm striking on the side of the foot in front goes inside that knee: the trunk leans to the other side by this at the whole depth, degrees. */
const INSIDE = 30
/** The lean goes to the target's side at most this far from the body's front, degrees. */
const BEARING_MAX = 60
/** The trunk leans to the target's side by this share of the target's own angle; the arm takes the rest. */
const LEAN_SIDE = 0.3
/** How much of the limb's straight reach the target is brought within, so the elbow keeps a bend. */
const REACH_SHARE = 0.94
/** The target stays at least this far ahead of the striking shoulder, metres: an arm does not strike back under its own chest. */
const AHEAD = 0.16
/** A low target is struck at least this far past the ball of the foot in front, metres. */
const PAST_FOOT = 0.15
/** The depth of the stoop from which a target counts as low for that: from the thigh down. */
const PAST_FOOT_DEPTH = 0.4
/** How far the weight goes toward a target out of reach, and back from one too near, metres at a hip height of 1 m. */
const WEIGHT_FORWARD = 0.09
const WEIGHT_BACK = 0.1
/** The share of a joint's range (and of a swing's cone) the stoop uses. */
const RANGE_SHARE = 0.97
/** The foot behind the other comes up on its toes past this depth, so its knee goes down by the floor (half a kneel); how far behind it must be (a share of the hip height), and the toes' bend at the end, degrees. */
const KNEEL_DEPTH = 0.5
const KNEEL_BEHIND = 0.3
const KNEEL_TOES = 66
/** That foot also turns on its ball to point ahead (its heel comes out from under it, as a rear foot's does in a cross), whole at this depth. */
const PIVOT_DEPTH = 1
/** How far the foot in front turns out on its ball as the body goes down, degrees: the knee goes out over it. */
const FOOT_OUT = 10
/** How much that foot also points to where its hip went (by the hip's way from it, a share of the hip height), against straight ahead. */
const FOOT_UNDER_HIP = 2
/** From this depth on the weight is over the line between the feet, not where the blow alone had it. */
const BALANCE_DEPTH = 0.15
/** How much of the way to the middle of that line the weight goes: enough to stand inside the feet, without the body sliding off to the side (past it the leg behind has no ankle for it). */
const ACROSS = 0.4
/** The chest turns to a target to the side whole from this depth on. */
const CHEST_DEPTH = 0.1
/** How far to the side of the chest's front a target is before the chest turns to it, degrees: on the arm's own side, and across the chest, where a long arm ends sooner. */
const CHEST_CONE = 50
const CHEST_ACROSS = 5
/** The head looks at the target whole from this depth on; its pitch and yaw over the chest stop here, degrees. */
const LOOK_DEPTH = 0.25
const LOOK_PITCH = 40
const LOOK_YAW = 50
const NECK_SHARE = 0.64
/** How long the body stays down past the contact, seconds. */
const HOLD = 0.05
/** A plan this much shallower than the body is now is not a way up. */
const SETTLED = 0.02
/** A target that moved less than this keeps the plan (metres), and a plan holds at least this long (seconds): the arm's own aiming takes the rest, every frame. */
const RETARGET = 0.03
const PLAN_HOLDS = 0.05
/** The blow keeps its plan when it is nearer than this to its contact, seconds: the body does not lunge after a target in the last moment. */
const COMMIT = 0.12
/** How far the weight stays behind the ball of the foot in front, metres. */
const BALL_MARGIN = 0.05
/** How deep a thigh presses into the belly at most, metres (soft on soft): a big belly ends the stoop before the joints do. The scale makes a depth past it a share, as the joints' are. */
const PRESS = 0.06
const PRESS_SCALE = 0.1
const TORSO = { torso: true } as const
/** How much nearer the whole fold brings the shoulder to a target on the floor, metres at a hip height of 1 m. */
const FOLD_REACH = 0.3
/** The passes that settle the plan: the depth with the weight, the search for what the legs allow, and the weight alone again. */
const PLAN_PASSES = 6
const FIT_PASSES = 9
const SETTLE_PASSES = 3
/** What is left of the stoop each time the last settling of the weight took the legs past their range. */
const EASE_OFF = 0.97
/** The legs are planned to this share of their range short of its end, so the last settling of the weight does not go past it. */
const FIT_MARGIN = 0.01
/** The depth is asked for whole when the target is this far under the shoulder (metres), and less nearer to its height: going down brings nothing there. */
const UNDER = 0.25

/** The seconds a body takes to go down to `depth` and to come up from it without hurry: about half a second for the whole depth; an older body takes longer (`timeScaleOf`). */
export const stoopSecondsOf = (skeleton: Skeleton, depth: number): { readonly down: number; readonly up: number } => {
  const scale = timeScaleOf(skeleton.measures)
  return { down: (0.18 + 0.34 * depth) * scale, up: (0.25 + 0.4 * depth) * scale }
}

/** How deep the body stoops for a target at `height` when the striking shoulder is at `shoulder` (metres over the floor): 0 at the chest and higher, 1 for a body lying on the floor, continuous. */
export const stoopDepthOf = (height: number, shoulder: number): number => {
  const x = (START_HEIGHT - height / shoulder) / (START_HEIGHT - FULL_HEIGHT)
  return x <= 0 ? 0 : Math.min(1, (x * x * (1 + START_SOFTNESS)) / (x + START_SOFTNESS))
}

export type StoopRequest = {
  /** What strikes, in the reference pose: a point carried by a joint of an arm or a leg (the middle knuckle, a knife's tip carried by the wrist, the heel). */
  readonly point: ReachPoint
  /** The blow's own pose at its contact (copied). */
  readonly contactPose: Float64Array
  /** Where it goes, the body's frame as it stands (its root's place and turn taken off, y over the floor), metres. */
  readonly target: ArrayLike<number>
  /** Seconds to the contact, and from the contact to the end of the blow. */
  readonly contactIn: number
  readonly recoverIn: number
  /** How much shorter than the limb held straight it is as the blow has it with its elbow or its knee straight, metres (a palm bent back on its wrist); 0 when left out. */
  readonly bent?: number
  /** This very blow (point, pose, target, `bent`) as the stoop of the same skeleton planned it already (`StrikeStoop.planned`): it is not planned again. */
  readonly planned?: StoopPlanned
}

/** What a plan found, to begin the same blow from again. */
export type StoopPlanned = { readonly numbers: Float64Array; readonly fits: boolean }

export type StoopPlan = {
  /** How deep the body goes, 0 to 1. */
  readonly depth: number
  /**
   * The seconds the way from where the body is now to there asks for: a blow whose contact comes sooner looks hurried, and the caller may hold its start by the difference. A body that has to come up (a high
   * blow right after a low one) takes them whatever the blow's own time is, and is still a little down at the contact (`contact` and `shortBy` say where).
   */
  readonly down: number
  /** How far the target stays out of the limb's reach with the body down, metres: 0 within reach; the step to take before the blow. */
  readonly shortBy: number
  /** How far the body has to step back before the blow, metres: a low target nearer than the foot in front is struck through the body's own leg. 0 past that foot, for a high target, and for a leg. */
  readonly nearBy: number
  /** How far past that place in front of the foot the target is, metres: one that much nearer still has the body step back for nothing. Infinity for a leg. */
  readonly roomBy: number
  /**
   * How far the body has to turn before the blow, degrees, left positive: what the target lies past the side the arm goes to with the trunk turned all it can (`createStrikeArm` stops at that edge, and the
   * fist misses by the rest). 0 inside it, and for a leg.
   */
  readonly turnBy: number
  /** Whether the legs had the range for all the stoop the target asks; false: the body stays shallower, as low as the feet allow (a target well to the side: turn the body to it first). */
  readonly fits: boolean
}

export type StrikeStoop = {
  /** Starts the stoop of a blow from wherever the body is (standing, or coming up from the last one). */
  begin(request: StoopRequest): StoopPlan
  /** The plan of the last `begin`, copied: for a stoop of the same skeleton to begin the same blow from (`StoopRequest.planned`). */
  planned(): StoopPlanned
  /** The target as it is now: followed until just before the contact. */
  retarget(target: ArrayLike<number>): void
  /** Advances its clock (a frame's seconds; 0 while the blow is held at its impact). */
  step(dt: number): void
  /** The blow was interrupted: the body comes up from where it is, without a jump in its place or its speed. */
  release(): void
  /**
   * Lays the stoop on `pose` (in place), the body stood by `stand` as `poseSkeleton` is told. Answers whether it touched the pose: with nothing to stoop for the bytes are those of the blow. In the
   * air it does nothing.
   */
  apply(pose: Float64Array, stand: boolean | 'airborne'): boolean
  /** Where the striking point is at the contact with the body down (the body's frame): the `contactKnuckle` or `contactPoint` of the limb's own aiming. */
  readonly contact: Float64Array
  /** The limb's own root (an arm's shoulder, a leg's hip) at the contact with the body down (the body's frame). */
  readonly root: Float64Array
  /** Where the trunk takes `point` (the body's frame, the body standing as its blow has it at the contact) with the body down, into `out`: the guard a fist leaves from and comes back to. */
  carry(point: ArrayLike<number>, out: Float64Array): void
  /** How deep the body is now. */
  readonly depth: number
}

// ---- quaternions in flat arrays (x, y, z, w), nothing allocated -----------------------------------------------------------------------------------------------------------------

/** out[o..] = conj(a[i..]) * b[j..]. */
const mulInverse = (out: Float64Array, o: number, a: Float64Array, i: number, b: Float64Array, j: number): void => {
  const ax = -a[i]!, ay = -a[i + 1]!, az = -a[i + 2]!, aw = a[i + 3]!
  const bx = b[j]!, by = b[j + 1]!, bz = b[j + 2]!, bw = b[j + 3]!
  out[o] = aw * bx + ax * bw + ay * bz - az * by
  out[o + 1] = aw * by - ax * bz + ay * bw + az * bx
  out[o + 2] = aw * bz + ax * by - ay * bx + az * bw
  out[o + 3] = aw * bw - ax * bx - ay * by - az * bz
}
/** out[o..] = the vector v[k..] turned by q[i..] (the skeleton's `rotateAdd` takes the vector as numbers, which are boxed every call). */
export const turn = (out: Float64Array, o: number, q: Float64Array, i: number, v: Float64Array, k: number): void => {
  const qx = q[i]!, qy = q[i + 1]!, qz = q[i + 2]!, qw = q[i + 3]!
  const x = v[k]!, y = v[k + 1]!, z = v[k + 2]!
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x)
  out[o] = x + qw * tx + qy * tz - qz * ty
  out[o + 1] = y + qw * ty + qz * tx - qx * tz
  out[o + 2] = z + qw * tz + qx * ty - qy * tx
}
const smooth = (x: number): number => {
  const u = Math.max(0, Math.min(1, x))
  return u * u * (3 - 2 * u)
}
const normalize = (v: Float64Array, o: number): void => {
  const l = Math.sqrt(v[o]! * v[o]! + v[o + 1]! * v[o + 1]! + v[o + 2]! * v[o + 2]!) || 1
  v[o] = v[o]! / l
  v[o + 1] = v[o + 1]! / l
  v[o + 2] = v[o + 2]! / l
}
/** The three axes of an orthonormal frame into f[0..8]: the first along f[0..2], the second the part of f[3..5] square to it. */
const frameOf = (f: Float64Array): void => {
  normalize(f, 0)
  const d = f[0]! * f[3]! + f[1]! * f[4]! + f[2]! * f[5]!
  f[3] = f[3]! - d * f[0]!
  f[4] = f[4]! - d * f[1]!
  f[5] = f[5]! - d * f[2]!
  normalize(f, 3)
  f[6] = f[1]! * f[5]! - f[2]! * f[4]!
  f[7] = f[2]! * f[3]! - f[0]! * f[5]!
  f[8] = f[0]! * f[4]! - f[1]! * f[3]!
}
const M = new Float64Array(9)
/** The turn that takes the frame `a` onto the frame `b`, a unit quaternion into `out`. */
const frameTurn = (out: Float64Array, a: Float64Array, b: Float64Array): void => {
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) M[r * 3 + c] = b[r]! * a[c]! + b[3 + r]! * a[3 + c]! + b[6 + r]! * a[6 + c]!
  const trace = M[0]! + M[4]! + M[8]!
  if (trace > 0) {
    const s = 2 * Math.sqrt(trace + 1)
    out[0] = (M[7]! - M[5]!) / s
    out[1] = (M[2]! - M[6]!) / s
    out[2] = (M[3]! - M[1]!) / s
    out[3] = s / 4
    return
  }
  // the largest of the diagonal carries the turn
  const x = M[0]! > M[4]! && M[0]! > M[8]! ? 0 : M[4]! > M[8]! ? 1 : 2
  const y = (x + 1) % 3
  const z = (x + 2) % 3
  const s = 2 * Math.sqrt(1 + M[x * 4]! - M[y * 4]! - M[z * 4]!)
  out[x] = s / 4
  out[y] = (M[x * 3 + y]! + M[y * 3 + x]!) / s
  out[z] = (M[x * 3 + z]! + M[z * 3 + x]!) / s
  out[3] = (M[z * 3 + y]! - M[y * 3 + z]!) / s
}

// ---- the legs ---------------------------------------------------------------------------------------------------------------------------------------------------------------

/** The fields of what a leg laid on its foot found. */
const KNEE = 0, SWING_A = 1, SWING_B = 2, CONE = 3, TWIST = 4, PAST = 5
/** What a leg is laid with: the foot's turn on its ball, its heel's lift, the knee's swing about the line from the hip to the ankle (radians), and the least lift asked. In an array: a number passed to a call is boxed. */
const PIVOT = 0, HEEL = 1, SWIVEL = 2, RAISE = 3
/** The heel's lift is found to this share of the ankle's range, and the foot's turn on the shank to this many radians. */
const HEEL_TOLERANCE = 1e-4
const HEEL_STEP = 0.2
const HEEL_PASSES = 20
const SWIVEL_TOLERANCE = 1e-7
const SWIVEL_PASSES = 8

type Leg = { readonly hip: number; readonly knee: number; readonly ankle: number; readonly toes: number }

/** The legs of a body solved in closed form under a pelvis put elsewhere, each foot kept on its ball where `base` has it: the heel comes up only as far as the ankle's range asks. */
export const createPlantedLegs = (skeleton: Skeleton) => {
  const { slot, axis, min, max, offset } = skeleton
  const legs: readonly Leg[] = SIDES.map((side) => ({ hip: skeleton.index.get(`hip${side}`)!, knee: skeleton.index.get(`knee${side}`)!, ankle: skeleton.index.get(`ankle${side}`)!, toes: skeleton.index.get(`toes${side}`)! }))
  const foot = new Float64Array(4)
  const pitch = new Float64Array(4)
  const yaw = new Float64Array(4)
  const ankleAt = new Float64Array(3)
  const own = new Float64Array(9)
  const world = new Float64Array(9)
  const hinge = new Float64Array(3)
  const thigh = new Float64Array(4)
  const shank = new Float64Array(4)
  const bend = new Float64Array(4)
  const local = new Float64Array(4)
  const X = Float64Array.of(1, 0, 0)
  /** What the last `lay` found: the knee's bend (radians), the ankle's two angles (degrees), the share of its cone they take, the foot's turn left on the shank (radians), by which share the knee is past its range or the foot past the leg's length. */
  const found = new Float64Array(6)
  const ask = new Float64Array(4)

  /** The rotation vector (degrees) of the swing in `local`, along the two axes of joint `j`, into `found[SWING_A]!` and `found[SWING_B]!`. */
  const swingAngles = (j: number): void => {
    const s = Math.sqrt(local[0]! * local[0]! + local[1]! * local[1]! + local[2]! * local[2]!)
    const k = (s > 1e-12 ? (2 * Math.atan2(s, local[3]!)) / s : 2) / DEG
    const o = j * 9
    found[SWING_A] = k * (local[0]! * axis[o]! + local[1]! * axis[o + 1]! + local[2]! * axis[o + 2]!)
    found[SWING_B] = k * (local[0]! * axis[o + 3]! + local[1]! * axis[o + 4]! + local[2]! * axis[o + 5]!)
  }
  /** The share of the cone of joint `j` the two angles at `o` take, into `cone` (answered, each call V8 leaves out of line would make a number anew). */
  const cone = new Float64Array(1)
  const readCone = (j: number, angles: Float64Array, o: number): void => {
    const a = angles[o]!, b = angles[o + 1]!
    const ra = a / (a >= 0 ? max[j * 3]! : min[j * 3]!)
    const rb = b / (b >= 0 ? max[j * 3 + 1]! : min[j * 3 + 1]!)
    cone[0] = Math.sqrt(ra * ra + rb * rb)
  }
  /** Lays the leg from its hip (in `now`) to its foot, as `ask` says. */
  const lay = (leg: Leg, base: PosedSkeleton, now: PosedSkeleton): void => {
    const pivot = ask[PIVOT]!, heel = ask[HEEL]!, swivel = ask[SWIVEL]!
    pitch[0] = Math.sin(heel / 2)
    pitch[3] = Math.cos(heel / 2)
    multiply(foot, base.orientation, leg.ankle * 4, pitch, 0, 0)
    yaw[1] = Math.sin(pivot / 2)
    yaw[3] = Math.cos(pivot / 2)
    multiply(foot, yaw, 0, foot, 0, 0)
    turn(ankleAt, 0, foot, 0, offset, leg.toes * 3)
    const h = leg.hip * 3, u = leg.knee * 3, w = leg.ankle * 3
    for (let k = 0; k < 3; k++) world[k] = base.position[leg.toes * 3 + k]! - ankleAt[k]! - now.position[h + k]!
    const d2 = world[0]! * world[0]! + world[1]! * world[1]! + world[2]! * world[2]!
    const ux = offset[u]!, uy = offset[u + 1]!, uz = offset[u + 2]!, wx = offset[w]!, wy = offset[w + 1]!, wz = offset[w + 2]!
    // the knee's bend that puts the ankle that far from the hip: |u + Rx(k) w| = d
    const cos = (d2 - (ux * ux + uy * uy + uz * uz) - (wx * wx + wy * wy + wz * wz) - 2 * ux * wx) / (2 * Math.sqrt((uy * uy + uz * uz) * (wy * wy + wz * wz)))
    const lead = Math.atan2(uz, uy) - Math.atan2(wz, wy)
    found[KNEE] = Math.acos(Math.max(-1, Math.min(1, cos))) + lead
    found[PAST] = Math.max(found[KNEE]! / (KNEE_MAX * DEG) - 1, cos - 1)
    if (found[KNEE]! > KNEE_MAX * DEG) found[KNEE] = KNEE_MAX * DEG
    const c = Math.cos(found[KNEE]!), s = Math.sin(found[KNEE]!)
    own[0] = ux + wx
    own[1] = uy + wy * c - wz * s
    own[2] = uz + wy * s + wz * c
    own[3] = 1
    own[4] = 0
    own[5] = 0
    frameOf(own)
    // the knee's hinge as the pose has it, swung about the line from the hip to the ankle
    normalize(world, 0)
    turn(hinge, 0, base.orientation, leg.knee * 4, X, 0)
    bend[0] = world[0]! * Math.sin(swivel / 2)
    bend[1] = world[1]! * Math.sin(swivel / 2)
    bend[2] = world[2]! * Math.sin(swivel / 2)
    bend[3] = Math.cos(swivel / 2)
    turn(world, 3, bend, 0, hinge, 0)
    frameOf(world)
    frameTurn(thigh, own, world)
    bend[0] = Math.sin(found[KNEE]! / 2)
    bend[1] = 0
    bend[2] = 0
    bend[3] = Math.cos(found[KNEE]! / 2)
    multiply(shank, thigh, 0, bend, 0, 0)
    mulInverse(local, 0, shank, 0, foot, 0)
    if (local[3]! < 0) for (let k = 0; k < 4; k++) local[k] = -local[k]!
    found[TWIST] = 2 * Math.atan2(local[1]!, local[3]!)
    swingAngles(leg.ankle)
    readCone(leg.ankle, found, SWING_A)
    found[CONE] = cone[0]!
  }
  /** The leg with its heel up as asked and the knee over the foot: the swivel that leaves the foot no turn on the shank (the ankle has none to give), by secants. */
  const settle = (leg: Leg, base: PosedSkeleton, now: PosedSkeleton): void => {
    let at = 0
    ask[SWIVEL] = at
    lay(leg, base, now)
    let miss = found[TWIST]!
    let next = 0.05
    for (let pass = 0; pass < SWIVEL_PASSES && Math.abs(miss) > SWIVEL_TOLERANCE; pass++) {
      ask[SWIVEL] = next
      lay(leg, base, now)
      const slope = (found[TWIST]! - miss) / (next - at)
      if (Math.abs(slope) < 1e-9) break
      at = next
      miss = found[TWIST]!
      next = at - Math.max(-0.5, Math.min(0.5, miss / slope))
    }
  }

  /** Lays the leg with its heel up by what the ankle lacks, and at least `ask[RAISE]` if the ankle still follows; the lift is left in `ask[HEEL]`. */
  const plant = (leg: Leg, base: PosedSkeleton, now: PosedSkeleton): void => {
    const ankleSlot = slot[leg.ankle]!
    readCone(leg.ankle, base.angles, ankleSlot)
    const limit = Math.max(RANGE_SHARE, cone[0]!)
    let heel = 0
    ask[HEEL] = heel
    settle(leg, base, now)
    if (found[CONE]! > limit && found[SWING_A]! > 0) {
      // up by steps until it is enough, then false position between the last two; as far as the toes bend
      const most = Math.max(0, (max[leg.toes * 3]! - 1 - base.angles[slot[leg.toes]!]!) * DEG)
      let low = 0, lowMiss = found[CONE]! - limit
      let high = 0, highMiss = lowMiss
      while (highMiss > 0 && high < most) {
        low = high
        lowMiss = highMiss
        high = Math.min(most, high + HEEL_STEP)
        ask[HEEL] = high
        settle(leg, base, now)
        highMiss = found[SWING_A]! > 0 ? found[CONE]! - limit : -1
      }
      // the toes end first: the ankle's range takes the rest from the foot (`fits` says so, and a plan does not go there)
      if (highMiss > 0) return
      heel = high
      for (let pass = 0; pass < HEEL_PASSES; pass++) {
        heel = (low * highMiss - high * lowMiss) / (highMiss - lowMiss)
        ask[HEEL] = heel
        settle(leg, base, now)
        // past the neutral ankle the cone grows again: any pointed foot is simply "enough"
        const miss = found[SWING_A]! > 0 ? found[CONE]! - limit : -1
        if (Math.abs(miss) < HEEL_TOLERANCE) break
        if (miss > 0) {
          low = heel
          lowMiss = miss
          highMiss /= 2
        } else {
          high = heel
          highMiss = miss
          lowMiss /= 2
        }
      }
    }
    const raise = ask[RAISE]!
    if (raise <= heel) return
    // up on the toes by choice (the knee going down): as far as it is asked and the ankle, now pointed, still follows
    let low = heel, high = raise
    ask[HEEL] = high
    settle(leg, base, now)
    if (found[CONE]! <= limit) return
    for (let pass = 0; pass < HEEL_PASSES && high - low > HEEL_TOLERANCE; pass++) {
      heel = (low + high) / 2
      ask[HEEL] = heel
      settle(leg, base, now)
      if (found[CONE]! > limit) high = heel
      else low = heel
    }
    ask[HEEL] = low
    settle(leg, base, now)
  }

  /**
   * Writes both legs of `pose` for the pelvis and the hips posed in `now`, each heel at least `raise` radians up and each foot turned `pivot` radians on its ball. Answers
   * by which share the joint worst off is past its range (0 or less: every joint had the range for it).
   * `only`: one leg alone (0 the left, 1 the right).
   */
  return (pose: Float64Array, base: PosedSkeleton, now: PosedSkeleton, raise: Float64Array, pivot: Float64Array, only = -1): number => {
    let over = -1
    for (let side = 0; side < 2; side++) {
      if (only >= 0 && side !== only) continue
      const leg = legs[side]!
      const ankleSlot = slot[leg.ankle]!
      const toesSlot = slot[leg.toes]!
      ask[PIVOT] = pivot[side]!
      ask[RAISE] = raise[side]!
      plant(leg, base, now)
      over = Math.max(over, found[PAST]!, found[CONE]! - 1)
      pose[ankleSlot] = found[SWING_A]!
      pose[ankleSlot + 1] = found[SWING_B]!
      pose[toesSlot] = base.angles[toesSlot]! + ask[HEEL]! / DEG
      pose[slot[leg.knee]!] = found[KNEE]! / DEG
      // the hip: the thigh in the pelvis, its turn about the bone (y) first, then the swing
      const parent = skeleton.parent[leg.hip]!
      mulInverse(local, 0, now.orientation, parent * 4, thigh, 0)
      const twist = 2 * Math.atan2(local[1]!, local[3]!)
      const wrapped = twist - 2 * Math.PI * Math.round(twist / (2 * Math.PI))
      bend[0] = 0
      bend[1] = -Math.sin(wrapped / 2)
      bend[2] = 0
      bend[3] = Math.cos(wrapped / 2)
      multiply(local, local, 0, bend, 0, 0)
      if (local[3]! < 0) for (let k = 0; k < 4; k++) local[k] = -local[k]!
      swingAngles(leg.hip)
      const hipSlot = slot[leg.hip]!
      const turned = (wrapped / DEG) * axis[leg.hip * 9 + 7]!
      pose[hipSlot] = found[SWING_A]!
      pose[hipSlot + 1] = found[SWING_B]!
      pose[hipSlot + 2] = turned
      readCone(leg.hip, found, SWING_A)
      over = Math.max(over, cone[0]! - 1, turned / (turned >= 0 ? max[leg.hip * 3 + 2]! : min[leg.hip * 3 + 2]!) - 1)
    }
    return over
  }
}

// ---- the body ---------------------------------------------------------------------------------------------------------------------------------------------------------------

/** What moves smoothly from one blow to the next: the depth, the pelvis' way over the floor (x, z), the turn, the trunk's own share, the chest's turn to a target well to the side (degrees), the side the lean goes to, and the point looked
 * at. */
const DEPTH = 0, SHIFT_X = 1, SHIFT_Z = 2, TURNED = 3, FOLDED = 4, CHEST = 5, BEARING = 6, LOOK = 7
const CHANNELS = 10

/** The stoop of one body, whatever it strikes with. Made once per body. */
export const createStrikeStoop = (skeleton: Skeleton): StrikeStoop => {
  const { slot, min, max, reference, measures } = skeleton
  const joint = (id: string): number => skeleton.index.get(id)!
  const [pelvis, lumbar, thoracic, neck, head] = [joint('pelvis'), joint('lumbar'), joint('thoracic'), joint('neck'), joint('head')]
  const hips = Int32Array.of(pelvis, joint('hipL'), joint('hipR'))
  const feet = Int32Array.of(joint('toesL'), joint('toesR'))
  const knees = Int32Array.of(joint('kneeL'), joint('kneeR'))
  const shell = bodyShellOf(skeleton)
  const { proximal, distal } = measures.sections.thigh
  const thighTop = Math.min(proximal.breadth, proximal.depth) / 2
  const thighEnd = Math.min(distal.breadth, distal.depth) / 2
  const heels = Int32Array.of(joint('ankleL'), joint('ankleR'))
  const raise = new Float64Array(2)
  const pivot = new Float64Array(2)
  const spine = Int32Array.of(lumbar, thoracic)
  const headChain = Int32Array.of(neck, head)
  const unfingered = Int32Array.from(skeleton.defs.flatMap(({ id }, j) => (/^(index|ring|little|thumb)/.test(id) ? [] : [j])))
  const limbs = new Set([joint('shoulderL'), joint('shoulderR'), joint('hipL'), joint('hipR')])
  const plantLegs = createPlantedLegs(skeleton)
  const within = SIDES.map((side) => createLegWithin(skeleton, side))
  const base = createPosedSkeleton(skeleton)
  const now = createPosedSkeleton(skeleton)
  const contactPose = createPose(skeleton)
  const work = createPose(skeleton)
  const contact = new Float64Array(3)
  const root = new Float64Array(3)
  /** The trunk standing at the contact and with the body down there: its place and its turn. */
  const trunkFrom = new Float64Array(3), trunkTo = new Float64Array(3), trunkTurn = new Float64Array(4), trunkBack = new Float64Array(4)
  const target = new Float64Array(3)
  const planned = new Float64Array(3)
  const held = new Float64Array(3)
  const com = new Float64Array(3)
  const weight = new Float64Array(2)
  const comBefore = new Float64Array(3)
  const ray = new Float64Array(3)
  const local = new Float64Array(3)
  const goal = new Float64Array(CHANNELS)
  const value = new Float64Array(CHANNELS)
  const speed = new Float64Array(CHANNELS)
  const push = new Float64Array(CHANNELS)
  // the quintic each channel is on: its value, speed and acceleration when it set off
  const from = new Float64Array(CHANNELS)
  const fromSpeed = new Float64Array(CHANNELS)
  const fromPush = new Float64Array(CHANNELS)
  let elapsed = 0
  let span = 0
  /** The seconds left to the contact, and since the last plan. */
  let contactIn = 0
  let planAge = 0
  let phase: 'rest' | 'down' | 'held' | 'up' = 'rest'
  let recoverIn = 0
  let limb = -1
  let striker = -1
  /** The joints a plan reads: all but the fingers the weight is not counted by (null: every one, for a blow with one of those). */
  let read: Int32Array | null = null
  const carried = new Float64Array(3)
  let reach = 0
  let beyond = 0
  let shortBy = 0
  let nearBy = 0
  let turnBy = 0
  let roomBy = Infinity
  /** The turn the chest could give of what the last `lay` asked, degrees. */
  let chest = 0
  let fitted = true

  /** Adds a swing (`a`, `b`) to the two swing angles of joint `j` in `pose`, kept inside its cone. */
  const swing = (pose: Float64Array, j: number, a: number, b: number): void => {
    const s = slot[j]!
    const na = pose[s]! + a
    const nb = pose[s + 1]! + b
    const ra = na / (na >= 0 ? max[j * 3]! : min[j * 3]!)
    const rb = nb / (nb >= 0 ? max[j * 3 + 1]! : min[j * 3 + 1]!)
    const cone = Math.sqrt(ra * ra + rb * rb)
    const fit = cone > RANGE_SHARE ? RANGE_SHARE / cone : 1
    pose[s] = na * fit
    pose[s + 1] = nb * fit
  }
  /** Adds a twist to joint `j`, inside its range; answers what it could. */
  const twist = (pose: Float64Array, j: number, by: number): number => {
    const s = slot[j]! + 2
    const lo = Math.min(pose[s]!, min[j * 3 + 2]! * RANGE_SHARE)
    const hi = Math.max(pose[s]!, max[j * 3 + 2]! * RANGE_SHARE)
    const before = pose[s]!
    pose[s] = Math.max(lo, Math.min(hi, before + by))
    return pose[s]! - before
  }

  /** The legs as they are drawn: one asked past its range is laid inside it, near the foot asked, from where the frame before had it. */
  const drawLegs = (pose: Float64Array): number => {
    let over = -1
    for (let k = 0; k < 2; k++) {
      const past = plantLegs(pose, base, now, raise, pivot, k)
      const leg = within[k]!
      if (past > 0) leg.lay(pose, base, now, (pose[slot[feet[k]!]!]! - base.angles[slot[feet[k]!]!]!) * DEG, pivot[k]!)
      leg.keep(pose)
      over = Math.max(over, past)
    }
    return over
  }

  /** Lays the channels `c` on `pose`; `base` holds it as it was, `now` the body after; `posed`: `base` holds it already. Answers by which share the legs are past their range. */
  const lay = (pose: Float64Array, c: Float64Array, stand: boolean, posed = false, drawn = false): number => {
    if (!posed) poseSkeleton(skeleton, pose, base, stand)
    const depth = c[DEPTH]!
    const eased = depth * (1.35 - 0.35 * depth)
    const side = c[TURNED]!
    const leanPelvis = LEAN.pelvis * eased + FOLD.pelvis * c[FOLDED]!
    const leanLumbar = LEAN.lumbar * eased + FOLD.lumbar * c[FOLDED]!
    const leanThoracic = LEAN.thoracic * eased + FOLD.thoracic * c[FOLDED]!
    const toward = c[BEARING]! * DEG
    pose[0] = pose[0]! + c[SHIFT_X]!
    pose[1] = base.position[pelvis * 3 + 1]! - reference[pelvis * 3 + 1]! - DROP * measures.hipHeight * depth
    pose[2] = pose[2]! + c[SHIFT_Z]!
    // the lean goes toward the target; each joint swings in the frame its parents already turned
    const s = slot[pelvis]!
    pose[s] = pose[s]! + leanPelvis * Math.cos(toward)
    pose[s + 1] = pose[s + 1]! + leanPelvis * Math.sin(toward)
    const square = SQUARE * smooth(depth * 1.5) * pose[s + 2]!
    pose[s + 2] = pose[s + 2]! - square
    let turned = pose[s + 2]! * DEG
    swing(pose, lumbar, leanLumbar * Math.cos(toward - turned), leanLumbar * Math.sin(toward - turned) - SIDE_BEND * side)
    turned += pose[slot[lumbar]! + 2]! * DEG
    swing(pose, thoracic, leanThoracic * Math.cos(toward - turned), leanThoracic * Math.sin(toward - turned) - SIDE_BEND * side)
    twist(pose, thoracic, square + TURN * c[TURNED]!)
    // the upper joint first, then the lower
    chest = twist(pose, thoracic, c[CHEST]!)
    chest += twist(pose, lumbar, c[CHEST]! - chest)
    now.clamped.fill(0)
    poseJoints(skeleton, pose, now, hips, 0, hips.length)
    const kneel = smooth((depth - KNEEL_DEPTH) / (1 - KNEEL_DEPTH))
    for (let k = 0; k < 2; k++) {
      const own = feet[k]! * 3, other = feet[1 - k]! * 3
      const behind = (base.position[other]! - base.position[own]!) * Math.sin(toward) + (base.position[other + 2]! - base.position[own + 2]!) * Math.cos(toward)
      const rear = smooth(behind / (KNEEL_BEHIND * measures.hipHeight))
      const heel = heels[k]! * 3
      // ahead, and to where its hip goes: a foot under a leg that leans across it has no ankle for it
      const hipAt = hips[k + 1]! * 3
      const wayX = (FOOT_UNDER_HIP * rear * (now.position[hipAt]! - base.position[own]!)) / measures.hipHeight
      const wayZ = 1 + (FOOT_UNDER_HIP * rear * (now.position[hipAt + 2]! - base.position[own + 2]!)) / measures.hipHeight
      const off = Math.atan2(wayX, wayZ) - Math.atan2(base.position[own]! - base.position[heel]!, base.position[own + 2]! - base.position[heel + 2]!)
      const out = (1 - rear) * (k === 0 ? FOOT_OUT : -FOOT_OUT) * DEG
      pivot[k] = smooth(depth / PIVOT_DEPTH) * (rear * (off - 2 * Math.PI * Math.round(off / (2 * Math.PI))) + out)
      raise[k] = kneel * rear * Math.max(0, KNEEL_TOES - base.angles[slot[feet[k]!]!]!) * DEG
    }
    const over = drawn ? drawLegs(pose) : plantLegs(pose, base, now, raise, pivot)
    // the head: the neck and the head turned, between them, from where the pose has them to the line from the head to the target
    poseJoints(skeleton, pose, now, spine, 0, spine.length)
    poseJoints(skeleton, pose, now, headChain, 0, headChain.length)
    for (let k = 0; k < 3; k++) ray[k] = c[LOOK + k]! - now.position[head * 3 + k]!
    const q = thoracic * 4
    const o = now.orientation
    const x = -o[q]!, y = -o[q + 1]!, z = -o[q + 2]!, w = o[q + 3]!
    const tx = 2 * (y * ray[2]! - z * ray[1]!), ty = 2 * (z * ray[0]! - x * ray[2]!), tz = 2 * (x * ray[1]! - y * ray[0]!)
    local[0] = ray[0]! + w * tx + y * tz - z * ty
    local[1] = ray[1]! + w * ty + z * tx - x * tz
    local[2] = ray[2]! + w * tz + x * ty - y * tx
    const flat = Math.sqrt(local[0]! * local[0]! + local[2]! * local[2]!)
    const down = Math.max(-LOOK_PITCH, Math.min(LOOK_PITCH, Math.atan2(-local[1]!, flat) / DEG))
    const aside = Math.max(-LOOK_YAW, Math.min(LOOK_YAW, Math.atan2(local[0]!, Math.max(0.05, local[2]!)) / DEG))
    const look = smooth(depth / LOOK_DEPTH)
    for (let k = 0; k < 2; k++) {
      const at = slot[headChain[k]!]!
      const part = k === 0 ? NECK_SHARE : 1 - NECK_SHARE
      pose[at] = pose[at]! + look * (part * down - pose[at]!)
      pose[at + 1] = pose[at + 1]! * (1 - look)
      pose[at + 2] = pose[at + 2]! + look * (part * aside - pose[at + 2]!)
    }
    return over
  }

  /** The chest's front in `work`, as the arm's aiming reads it: the trunk's own twist, degrees. */
  const frontOf = (): number => work[slot[lumbar]! + 2]! + work[slot[thoracic]! + 2]!
  /** How deep the thighs press into the trunk in `now`, metres. */
  const pressed = (): number => {
    const p = now.position
    let deepest = 0
    for (let k = 0; k < 2; k++) {
      const h = hips[k + 1]! * 3, n = knees[k]! * 3
      for (let u = 0.5; u <= 1; u += 0.125) {
        deepest = Math.max(deepest, depthIn(shell, now, p[h]! + u * (p[n]! - p[h]!), p[h + 1]! + u * (p[n + 1]! - p[h + 1]!), p[h + 2]! + u * (p[n + 2]! - p[h + 2]!), TORSO, thighTop + u * (thighEnd - thighTop)))
      }
    }
    return deepest
  }
  /** Lays `goal` on the blow's pose at the contact (`base`), the body in `now` (`read`). */
  const tryGoal = (): number => {
    work.set(contactPose)
    const over = lay(work, goal, true, true)
    poseSkeleton(skeleton, work, now, true, read)
    return Math.max(over, (pressed() - PRESS) / PRESS_SCALE)
  }
  /**
   * Where the weight goes over the floor into `weight`, `bias` metres farther toward the target (`ax`, `az` its way): over the line from the ball of the foot behind to the middle of the one in front, the
   * blow's own place of it (`comBefore`) as long as the body hardly stoops. Feet side by side: between them.
   */
  const weigh = (ax: number, az: number, bias: number, depth: number): void => {
    const p = base.position
    const along = (j: number): number => p[j * 3]! * ax + p[j * 3 + 2]! * az
    const front = along(feet[0]!) >= along(feet[1]!) ? 0 : 1
    const ball = feet[front]! * 3, heel = heels[front]! * 3, back = feet[1 - front]! * 3
    const fx = (p[ball]! + p[heel]!) / 2, fz = (p[ball + 2]! + p[heel + 2]!) / 2
    const bx = p[back]!, bz = p[back + 2]!
    const gap = (fx - bx) * ax + (fz - bz) * az
    const at = Math.min(comBefore[0]! * ax + comBefore[2]! * az + bias, along(feet[front]!) - BALL_MARGIN)
    const u = Math.max(0, Math.min(1, (at - bx * ax - bz * az) / Math.max(0.05, gap)))
    // across the way to the target (the left of it)
    const cross = (x: number, z: number): number => x * az - z * ax
    const middle = (cross(fx, fz) + cross(bx, bz)) / 2
    const side = middle + smooth(gap / (KNEEL_BEHIND * measures.hipHeight)) * (cross(bx, bz) + u * (cross(fx, fz) - cross(bx, bz)) - middle)
    const k = smooth(depth / BALANCE_DEPTH)
    const own = cross(comBefore[0]!, comBefore[2]!)
    const reached = own + ACROSS * k * (side - own)
    const forward = comBefore[0]! * ax + comBefore[2]! * az + bias
    const onward = forward + k * (at - forward)
    weight[0] = ax * onward + az * reached
    weight[1] = az * onward - ax * reached
  }
  /** Plans the depth, the weight's way and the turn for `target` from the blow's pose at the contact. */
  const plan = (): void => {
    poseSkeleton(skeleton, contactPose, base, true)
    const b = base.position
    const anchor = limb * 3
    const isArm = skeleton.defs[limb]!.base === 'shoulder'
    planned.set(target)
    goal.fill(0)
    for (let k = 0; k < 3; k++) goal[LOOK + k] = target[k]!
    const dx = target[0]! - b[pelvis * 3]!
    const dz = target[2]! - b[pelvis * 3 + 2]!
    const far = Math.hypot(dx, dz) || 1
    const bearing = Math.max(-BEARING_MAX, Math.min(BEARING_MAX, Math.atan2(dx, dz) / DEG))
    const side = skeleton.defs[limb]!.side === 'R' ? 1 : -1
    // how much the striking side's foot is the one in front, 0 to 1
    const inFront = smooth(((b[feet[0]! * 3]! - b[feet[1]! * 3]!) * dx + (b[feet[0]! * 3 + 2]! - b[feet[1]! * 3 + 2]!) * dz) / far * -side / (KNEEL_BEHIND * measures.hipHeight))
    centreOfMass(skeleton, base, comBefore)
    const hip = measures.hipHeight
    const forward = WEIGHT_FORWARD * hip
    let bias = 0
    /** What the target still lacks, metres, with the weight as far forward as it goes. */
    let lack = 0
    /**
     * Lays the goal at `depth`, the lean to the side `share` of the target's own, and takes the weight a step nearer to where it goes: over the feet where the blow has it, a little toward a target out of
     * reach or away from one under the chest. Answers by which share the legs are past their range. Every step is continuous in the target, and so is what the passes settle on.
     */
    const pass = (depth: number, share: number): number => {
      goal[DEPTH] = depth
      goal[TURNED] = isArm ? side * depth : 0
      const inside = side * LEAN_SIDE * bearing
      goal[BEARING] = share * (LEAN_SIDE * bearing + (isArm ? side * inFront * depth * INSIDE * (1 - smooth(inside / INSIDE)) : 0))
      const over = tryGoal()
      // the chest turns to a target past the side the arm goes to, before the arm's own aiming would (it turns the trunk about the body's place, not about the pelvis the stoop moved)
      if (isArm) goal[CHEST] = smooth(depth / CHEST_DEPTH) * strikeTrunkTurnOf(target, CHEST_CONE, frontOf() - chest, side, CHEST_ACROSS)
      const x = target[0]! - now.position[anchor]!, y = target[1]! - now.position[anchor + 1]!, z = target[2]! - now.position[anchor + 2]!
      const gap = Math.sqrt(x * x + y * y + z * z) - reach * REACH_SHARE
      const under = smooth(-y / UNDER)
      if (isArm) {
        const wanted = Math.min(Math.max(0, bias + gap), bias + (x * dx + z * dz) / far - AHEAD)
        lack = under * (Math.max(0, bias + gap) - forward)
        bias = Math.max(-WEIGHT_BACK * hip, Math.min(forward, wanted))
        weigh(dx / far, dz / far, bias, depth)
      } else lack = under * gap
      shortBy = Math.max(0, gap + reach * (REACH_SHARE - 1))
      centreOfMass(skeleton, now, com)
      const moved = isArm || depth > 0 ? 1 : 0
      goal[SHIFT_X] = goal[SHIFT_X]! + moved * (weight[0]! - com[0]!)
      goal[SHIFT_Z] = goal[SHIFT_Z]! + moved * (weight[1]! - com[2]!)
      return over
    }
    /** The largest share of the stoop the legs go to, found between none and `depth` whole (which is `over`). */
    const fit = (depth: number, over: number): number => {
      let low = 0, lowOver = -0.5
      let high = 1, highOver = over
      for (let k = 0; k < FIT_PASSES; k++) {
        const at = (low * highOver - high * lowOver) / (highOver - lowOver)
        // the weight settles first: what the legs answer on the way there is not the answer at that depth
        pass(at * depth, at)
        const miss = pass(at * depth, at) + FIT_MARGIN
        if (miss > 0) {
          high = at
          highOver = miss
          lowOver /= 2
        } else {
          low = at
          lowOver = miss
          highOver /= 2
        }
      }
      return low
    }
    weight[0] = comBefore[0]!
    weight[1] = comBefore[2]!
    fitted = true
    // a point past the hand (a blade) reaches lower by itself; a leg stoops only for what it does not reach
    const least = isArm ? stoopDepthOf(target[1]! + 0.7 * beyond, b[anchor + 1]!) : 0
    if (least === 0 && isArm) {
      tryGoal()
      const x = target[0]! - b[anchor]!, y = target[1]! - b[anchor + 1]!, z = target[2]! - b[anchor + 2]!
      shortBy = Math.max(0, Math.sqrt(x * x + y * y + z * z) - reach)
    } else {
      // out of reach with the weight all the way forward: lower
      let depth = least
      let over = 0
      for (let k = 0; k < PLAN_PASSES; k++) {
        over = pass(depth, 1)
        if (k > 0 && k < PLAN_PASSES - 1) depth = Math.max(least, Math.min(1, depth + lack / (DROP * hip)))
      }
      // no deeper than the legs go with the feet where they are, and where the legs end, the trunk
      let share = 1
      if (over + FIT_MARGIN > 0) share = fit(depth, over + FIT_MARGIN)
      for (let k = 0; k < SETTLE_PASSES; k++) over = pass(share * depth, share)
      if (isArm && lack > 0) {
        goal[FOLDED] = Math.min(1, lack / (FOLD_REACH * hip))
        for (let k = 0; k < SETTLE_PASSES; k++) over = pass(share * depth, share)
        if (over + FIT_MARGIN > 0) {
          depth *= share
          share = fit(depth, over + FIT_MARGIN)
          for (let k = 0; k < SETTLE_PASSES; k++) over = pass(share * depth, share)
        }
      }
      // the last word is the joints'
      for (let k = 0; k < FIT_PASSES && (over = tryGoal()) > 0; k++) for (let c = DEPTH; c < LOOK; c++) goal[c] = goal[c]! * EASE_OFF
      fitted = share > 0.995
    }
    turnBy = 0
    nearBy = 0
    roomBy = Infinity
    if (isArm) {
      const front = Math.max(b[feet[0]! * 3]! * dx + b[feet[0]! * 3 + 2]! * dz, b[feet[1]! * 3]! * dx + b[feet[1]! * 3 + 2]! * dz) / far
      nearBy = smooth((goal[DEPTH]! - PAST_FOOT_DEPTH) / 0.25) * Math.max(0, front + PAST_FOOT - (target[0]! * dx + target[2]! * dz) / far)
      roomBy = (target[0]! * dx + target[2]! * dz) / far - front - PAST_FOOT
      const facing = frontOf()
      const asked = strikeTrunkTurnOf(target, STRIKE_AIM_CONE, facing, side, STRIKE_AIM_CONE_ACROSS)
      const way = Math.sign(asked)
      const range = way < 0 ? min : max
      const given = Math.min(Math.abs(asked), way * (range[lumbar * 3 + 2]! + range[thoracic * 3 + 2]! - facing))
      aimInConeOf(target, held, STRIKE_AIM_CONE, facing + way * given, side, STRIKE_AIM_CONE_ACROSS)
      const left = Math.atan2(target[0]!, target[2]!) - Math.atan2(held[0]!, held[2]!)
      turnBy = (left - 2 * Math.PI * Math.round(left / (2 * Math.PI))) / DEG
      if (Math.abs(turnBy) < 1e-6) turnBy = 0
    }
    strikerAt()
  }
  /** Where the striking point and its limb's root are in `now`, and how the trunk went there from `base`. */
  const strikerAt = (): void => {
    turn(contact, 0, now.orientation, striker * 4, carried, 0)
    for (let k = 0; k < 3; k++) {
      contact[k] = contact[k]! + now.position[striker * 3 + k]!
      root[k] = now.position[limb * 3 + k]!
      trunkFrom[k] = base.position[thoracic * 3 + k]!
      trunkTo[k] = now.position[thoracic * 3 + k]!
      trunkBack[k] = -base.orientation[thoracic * 4 + k]!
    }
    trunkBack[3] = base.orientation[thoracic * 4 + 3]!
    multiply(trunkTurn, now.orientation, thoracic * 4, trunkBack, 0, 0)
  }

  /** What a plan leaves for the blow, in this order after its four numbers. */
  const plannedIn = [goal, contact, root, trunkFrom, trunkTo, trunkTurn] as const
  const lastPlan = new Float64Array(4 + plannedIn.reduce((sum, part) => sum + part.length, 0))
  /** The plan as it is made: a body still coming up at the contact leaves other numbers there (`goThere`). */
  const keep = (): void => {
    lastPlan[0] = shortBy
    lastPlan[1] = nearBy
    lastPlan[2] = turnBy
    lastPlan[3] = roomBy
    let at = 4
    for (const part of plannedIn) for (let k = 0; k < part.length; k++) lastPlan[at++] = part[k]!
  }
  const restore = ({ numbers, fits }: StoopPlanned): void => {
    planned.set(target)
    fitted = fits
    shortBy = numbers[0]!
    nearBy = numbers[1]!
    turnBy = numbers[2]!
    roomBy = numbers[3]!
    let at = 4
    for (const part of plannedIn) for (let k = 0; k < part.length; k++) part[k] = numbers[at++]!
  }

  const setOff = (seconds: number): void => {
    from.set(value)
    fromSpeed.set(speed)
    fromPush.set(push)
    elapsed = 0
    span = Math.max(1e-3, seconds)
  }
  const rise = (seconds: number): void => {
    phase = 'up'
    // the side and the point looked at stay: they fade with the depth
    goal[DEPTH] = 0
    goal[SHIFT_X] = 0
    goal[SHIFT_Z] = 0
    goal[TURNED] = 0
    goal[FOLDED] = 0
    goal[CHEST] = 0
    setOff(Math.max(seconds, stoopSecondsOf(skeleton, value[DEPTH]!).up))
  }
  /** The channels at `elapsed`: each on the quintic from where it set off to its goal at rest (minimum jerk from rest), its place, speed and acceleration without a break. */
  const follow = (): void => {
    const u = Math.min(1, elapsed / span)
    const u2 = u * u, u3 = u2 * u
    for (let k = 0; k < CHANNELS; k++) {
      const v = fromSpeed[k]! * span
      const a = fromPush[k]! * span * span
      const d = goal[k]! - from[k]!
      const c3 = 10 * d - 6 * v - 1.5 * a
      const c4 = -15 * d + 8 * v + 1.5 * a
      const c5 = 6 * d - 3 * v - 0.5 * a
      value[k] = from[k]! + v * u + (a / 2) * u2 + u3 * (c3 + c4 * u + c5 * u2)
      speed[k] = (v + a * u + u2 * (3 * c3 + 4 * c4 * u + 5 * c5 * u2)) / span
      push[k] = (a + u * (6 * c3 + 12 * c4 * u + 20 * c5 * u2)) / (span * span)
    }
    value[DEPTH] = Math.max(0, Math.min(1, value[DEPTH]!))
  }
  /** Sets off to the plan, there by the contact; coming up, no sooner than a body does. Answers the seconds it asks for. */
  const goThere = (): number => {
    const way = goal[DEPTH]! - value[DEPTH]!
    const seconds = way < 0 ? stoopSecondsOf(skeleton, -way).up : stoopSecondsOf(skeleton, way).down
    setOff(way < -SETTLED ? Math.max(contactIn, seconds) : contactIn)
    planAge = 0
    if (span <= contactIn || contactIn <= 0) return seconds
    // the body still on its way up at the contact: the blow leaves from there
    elapsed = contactIn
    follow()
    work.set(contactPose)
    lay(work, value, true)
    poseSkeleton(skeleton, work, now, true)
    strikerAt()
    const p = now.position, a = limb * 3
    shortBy = Math.max(0, Math.hypot(target[0]! - p[a]!, target[1]! - p[a + 1]!, target[2]! - p[a + 2]!) - reach)
    elapsed = 0
    follow()
    return seconds
  }

  return {
    contact,
    root,
    carry(point, out) {
      for (let k = 0; k < 3; k++) local[k] = point[k]! - trunkFrom[k]!
      turn(out, 0, trunkTurn, 0, local, 0)
      for (let k = 0; k < 3; k++) out[k] = out[k]! + trunkTo[k]!
    },
    get depth() {
      return value[DEPTH]!
    },
    begin(request) {
      for (let k = 0; k < 3; k++) if (!Number.isFinite(request.target[k])) throw new Error(`stoop: the target is not a place (${request.target[0]}, ${request.target[1]}, ${request.target[2]})`)
      const j = skeleton.index.get(request.point.joint)
      if (j === undefined) throw new Error(`stoop: no joint ${request.point.joint}`)
      striker = j
      read = unfingered.includes(j) ? unfingered : null
      limb = j
      while (limb >= 0 && !limbs.has(limb)) limb = skeleton.parent[limb]!
      if (limb < 0) throw new Error(`stoop: ${request.point.joint} is not on an arm or a leg`)
      for (let k = 0; k < 3; k++) {
        carried[k] = request.point.at[k]! - reference[j * 3 + k]!
        target[k] = request.target[k]!
      }
      const lengthTo = (x: number, y: number, z: number): number => Math.hypot(x - reference[limb * 3]!, y - reference[limb * 3 + 1]!, z - reference[limb * 3 + 2]!)
      reach = lengthTo(request.point.at[0], request.point.at[1], request.point.at[2]) - (request.bent ?? 0)
      const fist = joint(`middleMCP${skeleton.defs[limb]!.side!}`) * 3
      beyond = skeleton.defs[limb]!.base === 'shoulder' ? Math.max(0, reach + (request.bent ?? 0) - lengthTo(reference[fist]!, reference[fist + 1]!, reference[fist + 2]!)) : 0
      contactPose.set(request.contactPose)
      if (request.planned) restore(request.planned)
      else plan()
      keep()
      // from standing there is nothing to carry over: the side and the look start at the target
      if (value[DEPTH]! < 1e-6) {
        for (let k = BEARING; k < CHANNELS; k++) {
          value[k] = goal[k]!
          speed[k] = 0
          push[k] = 0
        }
      }
      recoverIn = request.recoverIn
      phase = 'down'
      contactIn = request.contactIn
      const down = goThere()
      return { depth: goal[DEPTH]!, down, shortBy, nearBy, roomBy, turnBy, fits: fitted }
    },
    planned() {
      return { numbers: lastPlan.slice(), fits: fitted }
    },
    retarget(at) {
      if (phase !== 'down' || contactIn < COMMIT || planAge < PLAN_HOLDS) return
      // a target that is not a place (NaN) fails the comparison too
      const moved = Math.hypot(at[0]! - planned[0]!, at[1]! - planned[1]!, at[2]! - planned[2]!)
      if (!(moved >= RETARGET && moved < Infinity)) return
      for (let k = 0; k < 3; k++) target[k] = at[k]!
      plan()
      goThere()
    },
    step(dt) {
      if (phase === 'rest') return
      elapsed += dt
      contactIn -= dt
      planAge += dt
      if (phase === 'held') {
        if (elapsed < HOLD) return
        const over = elapsed - HOLD
        rise(recoverIn - HOLD)
        elapsed = over
      }
      follow()
      if (elapsed < span) return
      if (phase === 'down') {
        phase = 'held'
        elapsed -= span
      } else {
        phase = 'rest'
        value.fill(0)
        speed.fill(0)
        push.fill(0)
      }
    },
    release() {
      if (phase === 'down' || phase === 'held') rise(0)
    },
    apply(pose, stand) {
      if (stand === 'airborne' || value[DEPTH]! < 1e-6) {
        for (const leg of within) leg.forget()
        return false
      }
      lay(pose, value, stand, false, true)
      return true
    },
  }
}
