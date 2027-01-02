import type { BodySkin } from './body-skin'
import { centreOfMass } from './interaction/check'
import type { ReachPoint } from './interaction/reach'
import type { Side } from './joints'
import { carriedPointOf } from './kicks'
import type { KickKind } from './kicks'
import { createPose, createPosedSkeleton, poseJoints, poseSkeleton, poseSlot } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * A kick that goes to a point of another body with the standing foot where it is (owner, 2026-12-22: "socos por região, chutes e todos golpes manuais"; "o pé de apoio desliza"). `createKickLeg` slides the body to
 * bring the foot to its aim; here the body stays on its foot and the whole of it goes for the point, as a kicker does: the pelvis over the standing leg (which bends, turns and leans), the hips
 * turned, the trunk leaning against them, and the kicking leg from its hip to its toes. The posture of the contact is solved apart from the clip (`attempt`, a damped least squares on the angles, the
 * joints' ranges kept), with the leg out of the other body and the weight over the foot, and is followed every frame (`lay`) while the other body moves. What is laid on the pose is the difference
 * from the clip's own contact, by the weight of the moment: the clip's timing and its way stay, and no limb jumps.
 *
 * Between two bodies too near for the foot the kick lands with the shin, as a real one does: each kind has the parts it strikes with, the first one first (`KICK_SURFACES`).
 */

/** The parts of the leg a kick strikes with. */
export type KickSurface = 'ball' | 'heel' | 'instep' | 'inside' | 'shin'
/** The parts each kick may land with, the one it is thrown for first; the next ones only when that one does not get there. */
export const KICK_SURFACES: Readonly<Record<KickKind, readonly KickSurface[]>> = {
  front: ['ball', 'heel'],
  side: ['heel'],
  round: ['instep', 'shin'],
  sweep: ['inside', 'shin'],
  low: ['instep'],
  stomp: ['heel'],
}

/** A part of the leg as a ball: carried by a joint (reference position of its middle) and how far its skin is from there, metres. */
export type KickBall = ReachPoint & { readonly radius: number }

/** The ball of surface `surface` of the leg of `side`. The foot's from the rings of its sole, the shin's from the shank's sections. */
export const kickBallOf = (skeleton: Skeleton, surface: KickSurface, side: Side): KickBall => {
  const r = skeleton.reference
  const at = (id: string): readonly [number, number, number] => {
    const j = skeleton.index.get(`${id}${side}`)! * 3
    return [r[j]!, r[j + 1]!, r[j + 2]!]
  }
  const ankle = at('ankle')
  const toes = at('toes')
  const sign = side === 'L' ? 1 : -1
  if (surface === 'shin') {
    const knee = at('knee')
    const { mid, distal } = skeleton.measures.sections.shank
    const u = SHIN_AT
    const share = Math.max(0, Math.min(1, (u - mid.at) / (distal.at - mid.at)))
    return { joint: `knee${side}`, at: [knee[0] + (ankle[0] - knee[0]) * u, knee[1] + (ankle[1] - knee[1]) * u, knee[2] + (ankle[2] - knee[2]) * u], radius: (mid.depth + (distal.depth - mid.depth) * share) / 2 }
  }
  if (surface === 'ball') return { joint: `toes${side}`, at: toes, radius: toes[1] }
  const { foot } = skeleton.sole
  const z = (surface === 'heel' ? -0.2 : surface === 'instep' ? 0.55 : 0.15) * (toes[2] - ankle[2])
  const ring = foot.reduce((best, entry) => (Math.abs(entry.z - z) < Math.abs(best.z - z) ? entry : best))
  const radius = (surface === 'inside' ? Math.min(ring.breadth, ring.height) : ring.height) / 2
  const inward = surface === 'inside' ? -(ring.breadth / 2 - radius) : 0
  return { joint: `ankle${side}`, at: [ankle[0] + sign * (ring.cx + inward), ankle[1] + ring.cy, ankle[2] + ring.z], radius }
}
/** The shin strikes at this share of the way from the knee to the ankle. */
const SHIN_AT = 0.72

/** The air a kick needs between the two trunks at its contact, metres: the elbows, the hips turned and the knee on its way; most in the sweep, which bends over its guard. MEASURED on the clips against three bodies standing: with it no part of the trunk or the arms goes in. The side kick's is its leg's: from nearer, the thigh turned out does not bring the heel to the trunk aimed at, only to a leg (MEASURED: 0.85 m from place to place). */
const KICK_AIR: Readonly<Record<KickKind, number>> = { front: 0.2, side: 0.32, round: 0.25, sweep: 0.32, low: 0, stomp: 0 }
const rooms = new WeakMap<Float64Array, number>()
/** How near the skin in front of another body may be to the place of who kicks it with `kind`, metres: at the contact (`contactPose`, the clip's) the kicker's trunk is over its standing foot, ahead of where it stood. */
export const kickRoomOf = (skeleton: Skeleton, kind: KickKind, contactPose: Float64Array): number => {
  let room = rooms.get(contactPose)
  if (room === undefined) {
    const posed = createPosedSkeleton(skeleton)
    poseSkeleton(skeleton, contactPose, posed)
    room = Math.max(0, posed.position[skeleton.index.get('pelvis')! * 3 + 2]!) + skeleton.measures.sections.torso.chest.front + KICK_AIR[kind]
    rooms.set(contactPose, room)
  }
  return room
}

/** How the posture of a contact is solved. All CHOSEN, but the joints' ranges, which are the skeleton's. */
export type PlantedKickConfig = {
  /** The steps of the solve when a kick is planned, and each frame it is followed. */
  readonly planSteps: number
  readonly frameSteps: number
  /** A degree off the clip's posture weighs as this many metres off the point: the trunk and the hips give before the point is missed, and no more than they have to. */
  readonly restPerDegree: number
  /** The share of `restPerDegree` a posture is looked for with when none near the clip's gets there (`PlantedKick.farther`): the hips and the trunk go farther from the clip. */
  readonly fartherRest: number
  /** The weight over the standing foot: how far past the line from its ankle to its ball the centre of mass may be (metres), and what a metre past that weighs against a metre off the point. */
  readonly balance: number
  readonly balanceWeight: number
  /** What a metre of the leg inside the other body weighs, and how near its skin the leg may come (metres, negative: pressed that much). */
  readonly avoidWeight: number
  readonly avoidGap: number
  /** The room more the leg going back leaves a body that falls by it, metres. */
  readonly fallGap: number
  /** What a metre of the standing foot off its place weighs. */
  readonly footWeight: number
  /**
   * On its way the leg is brought out of the other body when it is deeper than `pressed` metres, in `outSteps` steps a frame (`floorSteps` over a body on the floor); a metre of the foot off its way weighs `wayWeight` there (1 at the contact), and a degree
   * of the leg `wayPerDegree` metres. Only the leg that kicks moves for it.
   */
  readonly pressed: number
  readonly outSteps: number
  readonly floorSteps: number
  readonly wayWeight: number
  readonly wayPerDegree: number
}
export const PLANTED_KICK_DEFAULTS: PlantedKickConfig = { planSteps: 40, frameSteps: 3, restPerDegree: 0.0002, fartherRest: 0.5, balance: 0.06, balanceWeight: 0.5, avoidWeight: 2, avoidGap: 0, fallGap: 0.04, footWeight: 6, pressed: 0.004, outSteps: 4, floorSteps: 40, wayWeight: 0.15, wayPerDegree: 0.0005 }

export type KickerFrame = { readonly x: number; readonly y: number; readonly z: number; readonly yaw: number }

export type KickPlan = {
  /** How far the striking skin stays from the point (metres), and which part strikes. */
  shortBy: number
  surface: KickSurface
  /** How deep the leg is in the other body (metres). */
  depth: number
  /** How far past its standing foot the weight is (metres, 0 over it). */
  offBalance: number
  /** How bent the knee of the kicking leg is at the contact (degrees): near a right angle the leg has no room to strike. */
  knee: number
}

export type PlantedKick = {
  readonly side: Side
  readonly kind: KickKind
  /** A kick starts: `contactPose` is its clip's whole pose at the contact (copied). */
  begin(contactPose: Float64Array): void
  /** How many ways there are to try a point: each of the kind's surfaces, in their order, from the clip's own posture and from the leg folded (`attempt`). */
  readonly attempts: number
  /** The ways from `attempts` up to this one are the same again, farther from the clip's posture (`PlantedKickConfig.fartherRest`): for the region that matters most. */
  readonly farther: number
  /**
   * The posture that lands the kick on `point` (its skin, with the unit `normal` out of it; the kicker's own frame as it stands), out of `other` (read by the caller; the kicker stands at `frame`), tried the
   * way `way` (0 to `farther` - 1). Some milliseconds: one a frame. The plan returned is the same object every call; `keep` makes it the kick's.
   */
  attempt(way: number, point: ArrayLike<number>, normal: ArrayLike<number>, other: BodySkin | null, frame: KickerFrame): KickPlan
  /** The posture of the last `attempt` is the one `lay` goes to. */
  keep(): void
  /**
   * Takes the kick of `pose` to the point by `weight` (0 the clip's, 1 on the point), the standing foot where `pose` has it. Answers how far the striking skin is from where it was asked to be (metres).
   * `follow` false (after the contact) goes back from the posture it had: the other body, pushed, is not followed. `lands`: the kicker as it will stand at the contact, its body still turning to it (`point` and `normal` are in
   * that frame): a posture followed through the turn is left in another one than it was planned in. `out`: the striking skin is held this far out along
   * `normal` in this frame, metres: a foot goes in from in front of the skin, not along it. After the contact it is how far the skin has come out over the foot, that goes back with it.
   */
  lay(pose: Float64Array, stand: boolean | 'airborne', point: ArrayLike<number>, normal: ArrayLike<number>, other: BodySkin | null, frame: KickerFrame, weight: number, follow?: boolean, lands?: KickerFrame, out?: number): number
  /** The middle of the striking part of a body posed as `posed` (the kicker's frame) into `out`, and how far its skin is from there (metres). */
  strikingAt(posed: PosedSkeleton, out: Float64Array): void
  /** Takes the trunk of `pose` back out of `other` along (`x`, `z`) (unit, the kicker's frame), the whole body with it: with no room behind, the kick is short. `landed`: the leg going back too, from under a body that falls on it, and past the blow (`over`) the leg stood on too; `aside`: as `over`, but never against (`x`, `z`), or a body between the two legs sends it round in circles. False when it is still in it. `spare`: this much more room between the two, metres. `nearby`: a body that falls is looked for as far as the room each point asks for, so one clear of it is left where it is (`withinOf`). The feet are the caller's (`createStepFeet`). */
  keepTrunkOut(pose: Float64Array, stand: boolean | 'airborne', other: BodySkin, frame: KickerFrame, x: number, z: number, landed?: boolean | 'over' | 'aside', spare?: number, nearby?: boolean): boolean
  /** Brings the leg that kicks out of `other` from where `pose` has it, the standing foot kept: a step laid over the kick may have moved it (`lay` keeps it out of its own). `spare`: with this much more room between the two, metres. */
  stayOut(pose: Float64Array, stand: boolean | 'airborne', other: BodySkin, frame: KickerFrame, spare?: number): void
  /** How deep the leg stood on is in `other` with the kicker posed as `pose` at `frame` (metres), 0 with `spare` metres between the two. */
  stoodIn(pose: Float64Array, other: BodySkin, frame: KickerFrame, spare?: number): number
  readonly radius: number
}

const opposite = (side: Side): Side => (side === 'L' ? 'R' : 'L')

type LimbSections = Skeleton['measures']['sections']['thigh']
/** The radius of a thigh or a shank at the share `u` of its way, metres: half its thinner side there, or half its wider one (`across`: `Math.max`). */
export const limbRadiusAt = (limb: LimbSections, u: number, across: (a: number, b: number) => number = Math.min): number => {
  const stations = [limb.proximal, limb.mid, limb.distal]
  let k = 0
  while (k < 1 && u > stations[k + 1]!.at) k++
  const a = stations[k]!, b = stations[k + 1]!
  const share = Math.max(0, Math.min(1, (u - a.at) / (b.at - a.at)))
  return across(a.breadth + (b.breadth - a.breadth) * share, a.depth + (b.depth - a.depth) * share) / 2
}

/** Solves `a x = b` (n x n, symmetric positive definite) in place, the answer in `b`. */
export const solveInto = (a: Float64Array, b: Float64Array, n: number): void => {
  for (let i = 0; i < n; i++) {
    const pivot = a[i * n + i]!
    for (let r = i + 1; r < n; r++) {
      const f = a[r * n + i]! / pivot
      if (f === 0) continue
      for (let c = i; c < n; c++) a[r * n + c] = a[r * n + c]! - f * a[i * n + c]!
      b[r] = b[r]! - f * b[i]!
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    let sum = b[i]!
    for (let k = i + 1; k < n; k++) sum -= a[i * n + k]! * b[k]!
    b[i] = sum / a[i * n + i]!
  }
}

/** The step of the numeric derivative, degrees. */
const STEP = 0.05
/** The points of the kicking leg kept out of the other body: along the thigh's lower half and the shin (shares). */
const THIGH_AT = [0.6, 0.85] as const
/** The outer edge of the sole from the ankle's line, metres. */
const EDGE_OUT = 0.05
/** The rings of the foot kept out of it, shares of the way from the heel's to the ball's, and the toes whose tips are (0 the big one). */
const FOOT_RINGS = [0.2, 0.7, 0.94] as const
const TOE_TIPS = [0, 2, 4] as const
/** Until the contact the foot may be pressed this much into the skin it lands on, metres: with none the solve holds its edges off and the part that strikes stops short. None on a body on the floor, that the foot is laid on. */
const FOOT_PRESSED: Readonly<Record<KickKind, number>> = { front: 0.006, side: 0.012, round: 0.006, sweep: 0.006, low: 0, stomp: 0 }
/** The points of the foot stood on: shares of the way from its ankle to its ball, and past it to the toes. */
const FOOT_STOOD_AT = [0.5, 1, 1.4] as const
/** The calf goes down to this share of the shank. */
const CALF_TO = 0.5
const SHANK_AT = [0, 0.25, 0.5, 0.75, 1] as const

export const createPlantedKick = (skeleton: Skeleton, side: Side, kind: KickKind, config: PlantedKickConfig = PLANTED_KICK_DEFAULTS): PlantedKick => {
  const support = opposite(side)
  const slotOf = (name: string): number => {
    const [joint, axis] = name.split('.') as [string, string]
    return poseSlot(skeleton, joint, axis)
  }
  const supportSlots = [`hip${support}.flexion`, `hip${support}.abduction`, `hip${support}.internalRotation`, `knee${support}.flexion`, `ankle${support}.dorsiflexion`, `ankle${support}.inversion`].map(slotOf)
  const slots = Int32Array.from([
    ...supportSlots,
    ...['pelvis.flexion', 'pelvis.lateralFlexion', 'pelvis.twist', 'lumbar.flexion', 'lumbar.lateralFlexion', 'thoracic.flexion', 'thoracic.lateralFlexion'].map(slotOf),
    ...[`hip${side}.flexion`, `hip${side}.abduction`, `hip${side}.internalRotation`, `knee${side}.flexion`, `ankle${side}.dorsiflexion`].map(slotOf),
  ])
  const n = slots.length
  const legFrom = supportSlots.length
  /** From here on the slots are the kicking leg's. */
  const KICKING = n - 5
  const joint = (id: string): number => skeleton.index.get(id)!
  const hip = joint(`hip${side}`), knee = joint(`knee${side}`), ankle = joint(`ankle${side}`), toes = joint(`toes${side}`)
  const sAnkle = joint(`ankle${support}`), sToes = joint(`toes${support}`)
  // the fingers move nothing the solve reads: left where the pose had them
  const moved = Int32Array.from(skeleton.defs.flatMap((def, i) => (/^(index|middle|ring|little|thumb)/.test(def.id) ? [] : [i])))
  const { thigh, shank } = skeleton.measures.sections
  const radiusAt = (u: number, limb: LimbSections, across?: (a: number, b: number) => number): number => limbRadiusAt(limb, u, across)
  const edge: ReachPoint = { joint: `ankle${support}`, at: [skeleton.reference[sAnkle * 3]! + (support === 'L' ? EDGE_OUT : -EDGE_OUT), 0, skeleton.reference[sToes * 3 + 2]!] }
  const guarded: (readonly [number, number, number, number])[] = [
    ...THIGH_AT.map((u) => [hip, knee, u, radiusAt(u, thigh)] as const),
    // the knee and the calf as thick as they are the widest way: bent, the knee's cap is ahead of the shin, and the calf behind it
    ...SHANK_AT.map((u) => [knee, ankle, u, radiusAt(u, shank, u <= CALF_TO ? Math.max : Math.min)] as const),
  ]
  /** A kick at a body on the floor swings over the rest of it: more steps to come out of it on the way. */
  const onFloor = kind === 'low' || kind === 'stomp'
  const { foot: rings, toes: toeRings } = skeleton.sole
  const outward = side === 'L' ? 1 : -1
  const at = (j: number, x: number, y: number, z: number): KickBall['at'] => [skeleton.reference[j * 3]! + outward * x, skeleton.reference[j * 3 + 1]! + y, skeleton.reference[j * 3 + 2]! + z]
  /** The foot as it is drawn: both edges of its rings at the heel, the instep and the ball, and the tips of the toes. */
  const footBalls: readonly KickBall[] = [
    ...FOOT_RINGS.flatMap((u) => {
      const ring = rings[Math.round(u * (rings.length - 1))]!
      const radius = Math.min(ring.breadth, ring.height) / 2
      return [-1, 1].map((edgeOf) => ({ joint: `ankle${side}`, at: at(ankle, ring.cx + edgeOf * (ring.breadth / 2 - radius), ring.cy, ring.z), radius }))
    }),
    // the sole of a side kick is laid on the skin, as far as its ball: its toes stand beside it
    ...(kind === 'side' ? [{ joint: `toes${side}`, at: at(toes, 0, 0, 0), radius: skeleton.reference[toes * 3 + 1]! }] : []),
    ...(kind === 'side' ? [] : TOE_TIPS).flatMap((k) =>
      // over a body on the floor the whole toe: an arm fits between the ball of the foot and the tips
      toeRings[k]!.slice(onFloor ? 0 : -1).map((ring) => ({ joint: `toes${side}`, at: at(toes, ring.cx, ring.cy, ring.z), radius: ring.height / 2 })),
    ),
  ]
  /** The points kept out are the leg's, then the foot's, then the trunk's. */
  const footFrom = guarded.length
  const trunkFrom = footFrom + footBalls.length
  const { torso } = skeleton.measures.sections
  guarded.push([joint('pelvis'), joint('pelvis'), 0, torso.hips.front], ...(['hipL', 'hipR'] as const).map((id) => [joint(id), joint(id), 0, radiusAt(0, thigh, Math.max)] as const), [joint('lumbar'), joint('lumbar'), 0, torso.waist.front], [joint('thoracic'), joint('thoracic'), 0, torso.chest.front])
  // the point (3), the standing ankle (3) and the edge of its sole (1), the weight (1), the leg out of the other body, the angles
  const POINT = 0, FOOT = 3, WEIGHT = 7, AVOID = 8
  const points = guarded.length + footBalls.length
  // the leg stood on, past them: the solve plants it where it is, and who falls by the kick comes down on it too
  const [hipStood, kneeStood] = [joint(`hip${support}`), joint(`knee${support}`)]
  guarded.push(
    ...THIGH_AT.map((u) => [hipStood, kneeStood, u, radiusAt(u, thigh)] as const),
    ...SHANK_AT.map((u) => [kneeStood, sAnkle, u, radiusAt(u, shank, u <= CALF_TO ? Math.max : Math.min)] as const),
    ...FOOT_STOOD_AT.map((u) => [sAnkle, sToes, u, toeRings[2]![0]!.height / 2] as const),
  )
  const pointsOver = guarded.length + footBalls.length
  // and the elbows of the guard, that a body falling by the player comes down on
  const { forearm } = skeleton.measures.sections
  guarded.push(...(['elbowL', 'elbowR'] as const).map((id) => [joint(id), joint(id), 0, radiusAt(0, forearm, Math.max)] as const))
  const pointsArms = guarded.length + footBalls.length
  const REST = AVOID + points
  const rowCount = REST + n
  const posed: PosedSkeleton = createPosedSkeleton(skeleton)
  const clip = createPose(skeleton)
  const goalPose = createPose(skeleton)
  const spare = createPose(skeleton)
  const work = createPose(skeleton)
  /** The pose before its leg was brought out of the other body, and what that turned each joint of it by in the last frame. */
  const unmoved = createPose(skeleton)
  const wayOut = new Float64Array(n)
  const residual = new Float64Array(rowCount)
  const trial = new Float64Array(rowCount)
  const jacobian = new Float64Array(rowCount * n)
  const hessian = new Float64Array(n * n)
  const normalMatrix = new Float64Array(n * n)
  const gradient = new Float64Array(n)
  const step = new Float64Array(n)
  const saved = new Float64Array(n)
  const com = new Float64Array(3)
  const goal = new Float64Array(3)
  const place = new Float64Array(3)
  /** The standing foot the posture is solved on: its ankle and its ball. */
  const stood = new Float64Array(6)
  const clipStood = new Float64Array(6)
  const balls = KICK_SURFACES[kind].map((surface) => ({ surface, ball: kickBallOf(skeleton, surface, side) }))
  /** Where each part that strikes is at the clip's contact, from the standing ball; and what the clip's foot has yet to go to it in this frame. */
  const struckAt = new Float64Array(balls.length * 3)
  const ahead = new Float64Array(3)
  let striking = balls[0]!
  /** The surface of the posture kept, and of the one tried last. */
  let kept = striking
  let tried = striking
  let volume: BodySkin | null = null
  let kicker: KickerFrame = { x: 0, y: 0, z: 0, yaw: 0 }
  /** How far the clip's own contact has the weight past the foot: it is not asked for better than that. */
  let slack = config.balance
  /** What the angles are kept near to, and how much the point and the weight count: the clip's contact and all of it to find the kick's posture, the frame's own pose and little to bring the leg out of the body. */
  let near = clip
  let pointCounts = 1
  let weighs = true
  let rest = config.restPerDegree
  /** What a degree off the clip weighs in the posture kept, and in the one tried last. */
  let keptRest = rest
  let triedRest = rest
  let gap = config.avoidGap
  let pressed = FOOT_PRESSED[kind]
  const plan: KickPlan = { shortBy: 0, surface: striking.surface, depth: 0, offBalance: 0, knee: 0 }

  const poseStood = (pose: Float64Array, whole = false): void => {
    if (whole) poseSkeleton(skeleton, pose, posed)
    else {
      for (let k = 0; k < 3; k++) posed.angles[k] = pose[k]!
      poseJoints(skeleton, pose, posed, moved, 0, moved.length)
    }
  }
  /** What the body of the last pose is shifted by to have its standing ball where `stood` has it. */
  const shift = new Float64Array(3)
  const readShift = (): void => {
    for (let c = 0; c < 3; c++) shift[c] = stood[3 + c]! - posed.position[sToes * 3 + c]!
  }
  const distanceTo = (x: number, y: number, z: number, within = AVOID_WITHIN): number => {
    const c = Math.cos(kicker.yaw), s = Math.sin(kicker.yaw)
    return volume!.distance(kicker.x + x * c + z * s, kicker.y + y, kicker.z - x * s + z * c, within)
  }
  const ballAt = new Float64Array(3)
  /** The middle of guarded point `k` into `ballAt`; its radius. */
  const readBall = (k: number): number => {
    if (k >= footFrom && k < trunkFrom) {
      const ball = footBalls[k - footFrom]!
      carriedPointOf(skeleton, posed, ball, ballAt)
      for (let c = 0; c < 3; c++) ballAt[c] = ballAt[c]! + shift[c]!
      return ball.radius - pressed
    }
    const [a, b, u, radius] = guarded[k < footFrom ? k : k - footBalls.length]!
    const p = posed.position
    for (let c = 0; c < 3; c++) ballAt[c] = p[a * 3 + c]! + (p[b * 3 + c]! - p[a * 3 + c]!) * u + shift[c]!
    return radius
  }
  let nearbyOnly = false
  /**
   * How far to look round a point that asks for `room` metres: a woman's hips with room to spare ask for more than `AVOID_WITHIN`, and looked for only that far they were in a body metres away, sent 8.5 m over the floor.
   * Asked for by the fall of the kick to the groin alone: the other falls count on that push to be off the legs of who felled them (without it a body swept lay 4.6 cm in a knee).
   */
  const withinOf = (room: number): number => (nearbyOnly ? Math.max(AVOID_WITHIN, room) : AVOID_WITHIN)
  const depthOf = (k: number): number => {
    const radius = readBall(k)
    return Math.max(0, radius + gap - distanceTo(ballAt[0]!, ballAt[1]!, ballAt[2]!, withinOf(radius + gap)))
  }
  const outAt = new Float64Array(pointsArms * 4)
  const seenNow = new Float64Array(4 + pointsArms * 5)
  /** The last ways out looked for, null with none: still good while neither of the two moved. */
  const lookedOut: { readonly seen: Float64Array; readonly way: readonly [number, number] | null }[] = []
  /**
   * Takes the whole of `pose` out of the other body by the shortest way over the floor, looked for on every side: from a body between the two legs the way out of one of them leads into the other. Answers whether
   * there is one within `OUT_MOST`; `reads` says which points count.
   */
  const shortestOut = (pose: Float64Array, stand: boolean | 'airborne', reads: (k: number) => boolean): boolean => {
    poseSkeleton(skeleton, pose, posed, stand)
    let count = 0
    for (let k = 0; k < pointsArms; k++) {
      if (!reads(k)) continue
      outAt[count * 4 + 3] = readBall(k) + gap
      outAt.set(ballAt, count * 4)
      count++
    }
    const depthFrom = (x: number, z: number): number => {
      let deep = 0
      for (let k = 0; k < count; k++) deep = Math.max(deep, outAt[k * 4 + 3]! - distanceTo(outAt[k * 4]! + x, outAt[k * 4 + 1]!, outAt[k * 4 + 2]! + z, withinOf(outAt[k * 4 + 3]!)))
      return deep
    }
    // what it was looked for with: where the kicker and its points are, and how far the other body is from each
    const { x: kx, y: ky, z: kz, yaw } = kicker
    seenNow.fill(0)
    seenNow.set([kx, ky, kz, yaw])
    for (let k = 0; k < count; k++) {
      for (let c = 0; c < 4; c++) seenNow[4 + k * 5 + c] = outAt[k * 4 + c]!
      seenNow[8 + k * 5] = distanceTo(outAt[k * 4]!, outAt[k * 4 + 1]!, outAt[k * 4 + 2]!)
    }
    const known = lookedOut.find(({ seen, way }) => seen.every((was, k) => Math.abs(was - seenNow[k]!) < OUT_STILL) && (!way || depthFrom(way[0], way[1]) <= config.pressed))
    if (known) {
      if (!known.way) return false
      pose[0] = pose[0]! + known.way[0]
      pose[2] = pose[2]! + known.way[1]
      return true
    }
    let best = OUT_MOST
    let bestX = 0, bestZ = 0
    for (let way = 0; way < OUT_WAYS; way++) {
      const x = Math.cos((way * 2 * Math.PI) / OUT_WAYS), z = Math.sin((way * 2 * Math.PI) / OUT_WAYS)
      for (let far = 0; far < best; ) {
        const deep = depthFrom(x * far, z * far)
        if (deep <= config.pressed) {
          best = far
          bestX = x
          bestZ = z
          break
        }
        far += deep
      }
    }
    if (lookedOut.length === OUT_KEPT) lookedOut.shift()
    lookedOut.push({ seen: Float64Array.from(seenNow), way: best === OUT_MOST ? null : [bestX * best, bestZ * best] })
    if (best === OUT_MOST) return false
    pose[0] = pose[0]! + bestX * best
    pose[2] = pose[2]! + bestZ * best
    return true
  }
  const deepestOf = (from: number, to: number): number => {
    let deepest = 0
    for (let k = from; k < to; k++) deepest = Math.max(deepest, depthOf(k))
    return deepest
  }
  /** How deep the front of the foot that kicks is in the other body, its place as `posed` has it. */
  const toesDepth = (): number => {
    const p = posed.position
    let deepest = 0
    for (const u of TOES_AT) {
      const [x, y, z] = [0, 1, 2].map((c) => p[ankle * 3 + c]! + (p[toes * 3 + c]! - p[ankle * 3 + c]!) * u) as [number, number, number]
      deepest = Math.max(deepest, skeleton.reference[toes * 3 + 1]! - distanceTo(x, y, z))
    }
    return deepest
  }
  /** How far past the standing foot (the line from its ankle to its ball) the weight is, along the floor. */
  const readBalance = (): number => {
    centreOfMass(skeleton, posed, com)
    const ax = stood[0]!, az = stood[2]!, dx = stood[3]! - ax, dz = stood[5]! - az
    const x = com[0]! + shift[0]! - ax, z = com[2]! + shift[2]! - az
    const u = Math.max(0, Math.min(1, (x * dx + z * dz) / (dx * dx + dz * dz || 1)))
    return Math.sqrt((x - u * dx) ** 2 + (z - u * dz) ** 2)
  }
  /** The height of the outer edge of the standing foot's sole: with its ankle and its ball it says how the foot lies on the floor. */
  const edgeAt = new Float64Array(3)
  const edgeHeight = (): number => {
    carriedPointOf(skeleton, posed, edge, edgeAt)
    return edgeAt[1]!
  }
  let stoodEdge = 0
  const evaluate = (pose: Float64Array, out: Float64Array): number => {
    poseStood(pose)
    readShift()
    carriedPointOf(skeleton, posed, striking.ball, place)
    for (let c = 0; c < 3; c++) {
      out[POINT + c] = pointCounts * (place[c]! + shift[c]! - goal[c]!)
      out[FOOT + c] = config.footWeight * (posed.position[sAnkle * 3 + c]! + shift[c]! - stood[c]!)
    }
    out[FOOT + 3] = config.footWeight * (edgeHeight() + shift[1]! - stoodEdge)
    out[WEIGHT] = weighs ? config.balanceWeight * Math.max(0, readBalance() - slack) : 0
    for (let k = 0; k < points; k++) out[AVOID + k] = volume ? config.avoidWeight * depthOf(k) : 0
    let sum = 0
    for (let k = 0; k < n; k++) out[REST + k] = rest * (posed.angles[slots[k]!]! - near[slots[k]!]!)
    for (let r = 0; r < rowCount; r++) sum += out[r]! * out[r]!
    return sum
  }
  /** Moves the angles of `slots` from the `first` one on to what costs the least. */
  const solve = (pose: Float64Array, steps: number, first = 0): void => {
    let cost = evaluate(pose, residual)
    for (let k = 0; k < n; k++) pose[slots[k]!] = posed.angles[slots[k]!]!
    let damping = 1e-9
    jacobian.fill(0)
    for (let turn = 0; turn < steps; turn++) {
      for (let k = first; k < n; k++) {
        const slot = slots[k]!
        const kept = pose[slot]!
        let by = STEP
        pose[slot] = kept + by
        evaluate(pose, trial)
        if (Math.abs(posed.angles[slot]! - kept) < STEP / 2) {
          by = -STEP
          pose[slot] = kept + by
          evaluate(pose, trial)
        }
        pose[slot] = kept
        for (let r = 0; r < rowCount; r++) jacobian[r * n + k] = (trial[r]! - residual[r]!) / by
      }
      hessian.fill(0)
      gradient.fill(0)
      for (let r = 0; r < rowCount; r++) {
        for (let a = 0; a < n; a++) {
          const ja = jacobian[r * n + a]!
          if (ja === 0) continue
          gradient[a] = gradient[a]! - ja * residual[r]!
          for (let b = 0; b < n; b++) hessian[a * n + b] = hessian[a * n + b]! + ja * jacobian[r * n + b]!
        }
      }
      let gained = false
      for (let k = 0; k < n; k++) saved[k] = pose[slots[k]!]!
      for (let tries = 0; tries < 6; tries++) {
        normalMatrix.set(hessian)
        for (let k = 0; k < n; k++) normalMatrix[k * n + k] = normalMatrix[k * n + k]! * (1 + 1e-3) + damping
        step.set(gradient)
        solveInto(normalMatrix, step, n)
        for (let k = 0; k < n; k++) pose[slots[k]!] = saved[k]! + Math.max(-MOST_TURN, Math.min(MOST_TURN, step[k]!))
        const next = evaluate(pose, trial)
        if (next < cost) {
          const gain = cost - next
          for (let k = 0; k < n; k++) pose[slots[k]!] = posed.angles[slots[k]!]!
          cost = evaluate(pose, residual)
          damping = Math.max(1e-10, damping / 5)
          gained = gain > 1e-10
          break
        }
        damping *= 10
        for (let k = 0; k < n; k++) pose[slots[k]!] = saved[k]!
      }
      if (!gained) break
    }
    evaluate(pose, residual)
  }
  const goalFor = (point: ArrayLike<number>, normal: ArrayLike<number>, radius: number): void => {
    for (let c = 0; c < 3; c++) goal[c] = point[c]! + normal[c]! * radius
  }
  const missed = (): number => Math.sqrt(residual[0]! ** 2 + residual[1]! ** 2 + residual[2]! ** 2)

  // the frame's own leg: the standing foot held where the pose has it, then the kicking one to what is left
  const foot = new Float64Array(6)
  /** The millimetres the posture found leaves the ankle off its place: left there, bringing them back would tilt the whole body. */
  const astray = new Float64Array(3)
  const rootShift = (pose: Float64Array, stand: boolean | 'airborne', x: number, z: number): void => {
    poseSkeleton(skeleton, pose, posed, stand)
    pose[0] = pose[0]! + x - posed.position[sToes * 3]!
    pose[2] = pose[2]! + z - posed.position[sToes * 3 + 2]!
    poseSkeleton(skeleton, pose, posed, stand)
  }
  const J = new Float64Array(9 * 9)
  const G = new Float64Array(9)
  const H = new Float64Array(9 * 9)
  const E = new Float64Array(3)
  /** Moves the slots `from..to` of `slots` (the kicking leg's without its ankle, which turned the toes into the body for a few millimetres) so that the point `read` writes into `place` goes to (`x`, `y`, `z`). */
  const bring = (pose: Float64Array, stand: boolean | 'airborne', from: number, to: number, read: () => void, x: number, y: number, z: number, passes: number, plant: boolean): void => {
    const m = to - from
    /** Poses the body and leaves in `E` what the point has yet to go; how far that is, squared. */
    const pass = (): number => {
      if (plant) rootShift(pose, stand, foot[3]!, foot[5]!)
      else poseSkeleton(skeleton, pose, posed, stand)
      read()
      E[0] = x - place[0]!
      E[1] = y - place[1]!
      E[2] = z - place[2]!
      return E[0]! ** 2 + E[1]! ** 2 + E[2]! ** 2
    }
    let off = pass()
    for (let turn = 0; turn < passes; turn++) {
      if (off < (plant ? STANDS : 1e-4) ** 2) return
      const px = place[0]!, py = place[1]!, pz = place[2]!
      const ex = E[0]!, ey = E[1]!, ez = E[2]!
      for (let k = 0; k < m; k++) {
        const slot = slots[from + k]!
        const kept = pose[slot]!
        const by = posed.angles[slot]! < kept - 1e-9 ? -STEP * 4 : STEP * 4
        pose[slot] = kept + by
        pass()
        pose[slot] = kept
        J[k] = (place[0]! - px) / by
        J[9 + k] = (place[1]! - py) / by
        J[18 + k] = (place[2]! - pz) / by
      }
      for (let k = 0; k < m; k++) saved[k] = pose[slots[from + k]!]!
      const before = off
      let damping = 1e-7
      for (let tries = 0; tries < BRING_TRIES; tries++) {
        for (let a = 0; a < m; a++) {
          G[a] = J[a]! * ex + J[9 + a]! * ey + J[18 + a]! * ez
          for (let b = 0; b < m; b++) H[a * m + b] = J[a]! * J[b]! + J[9 + a]! * J[9 + b]! + J[18 + a]! * J[18 + b]! + (a === b ? damping : 0)
        }
        solveInto(H, G, m)
        for (let k = 0; k < m; k++) pose[slots[from + k]!] = saved[k]! + Math.max(-MOST_TURN, Math.min(MOST_TURN, G[k]!))
        off = pass()
        if (off < before) break
        // a joint at the end of its range takes less of the step than it was given, and the others go past the point (27 cm, for 10 asked): the step is found again without it, or a shorter one
        let ended = false
        for (let k = 0; k < m; k++) {
          if (J[k] === 0 && J[9 + k] === 0 && J[18 + k] === 0) continue
          if (Math.abs(posed.angles[slots[from + k]!]! - pose[slots[from + k]!]!) < 1e-9) continue
          J[k] = J[9 + k] = J[18 + k] = 0
          ended = true
        }
        if (!ended) damping *= 10
      }
      if (off >= before) {
        for (let k = 0; k < m; k++) pose[slots[from + k]!] = saved[k]!
        pass()
        break
      }
    }
    for (let k = from; k < to; k++) pose[slots[k]!] = posed.angles[slots[k]!]!
  }
  /** Brings the leg of `pose` out of the other body on its way there and back: the knee goes by it, the foot stays about where it was, the more the nearer it is to land (`landing`, 0 to 1). */
  const stayOut = (pose: Float64Array, stand: boolean | 'airborne', landing: number): void => {
    poseSkeleton(skeleton, pose, posed, stand)
    shift.fill(0)
    const deepest = deepestOf(0, trunkFrom)
    if (deepest <= config.pressed) return
    readStriking()
    goal.set(place)
    for (let c = 0; c < 3; c++) {
      kickStood[c] = stood[c]!
      kickStood[3 + c] = stood[3 + c]!
      stood[c] = posed.position[sAnkle * 3 + c]!
      stood[3 + c] = posed.position[sToes * 3 + c]!
    }
    spare.set(pose)
    near = spare
    pointCounts = config.wayWeight + (1 - config.wayWeight) * landing
    weighs = false
    rest = config.wayPerDegree
    solve(pose, onFloor ? config.floorSteps : config.outSteps, KICKING)
    if (onFloor && deepestOf(0, trunkFrom) > config.pressed) {
      // caught in a part of the body lying between the two: over it, the knee brought up
      lifted.set(spare)
      lifted[slots[KICKING]!] = lifted[slots[KICKING]!]! + LIFTED_HIP
      lifted[slots[n - 2]!] = lifted[slots[n - 2]!]! + LIFTED_KNEE
      const under = deepestOf(0, trunkFrom)
      solve(lifted, config.floorSteps, KICKING)
      if (deepestOf(0, trunkFrom) < under) pose.set(lifted)
    }
    near = clip
    pointCounts = 1
    weighs = true
    rest = keptRest
    rootShift(pose, stand, stood[3]!, stood[5]!)
    stood.set(kickStood)
  }
  const kickStood = new Float64Array(6)
  const lifted = createPose(skeleton)
  const readStriking = (): void => carriedPointOf(skeleton, posed, striking.ball, place)
  const contactAt = (c: number): number => struckAt[balls.indexOf(striking) * 3 + c]!
  /** How much higher than its place the body stands on its standing foot: the foot that kicks is the lower of the two, under the floor. */
  const raised = (): number => posed.position[sToes * 3 + 1]! - foot[4]!
  // over its own ball: a body raised by its other foot does not bend the standing leg back to the height it had
  const readStandingAnkle = (): void => {
    for (let c = 0; c < 3; c++) place[c] = posed.position[sAnkle * 3 + c]!
    place[1] = place[1]! - raised()
  }
  const readStrikingRaised = (): void => {
    readStriking()
    place[1] = place[1]! - raised()
  }
  /** The most a joint of the leg that kicks turns from the way out of the other body it had the frame before to the one `pose` has, degrees; 0 where it needs none. */
  const wayJump = (pose: Float64Array): number => {
    let most = 0
    let moved = false
    for (let k = KICKING; k < n; k++) {
      const way = pose[slots[k]!]! - unmoved[slots[k]!]!
      if (Math.abs(way) > 1e-6) moved = true
      most = Math.max(most, Math.abs(way - wayOut[k]!))
    }
    return moved ? most : 0
  }
  /** Brings the foot that kicks back over the floor. */
  const offFloor = (pose: Float64Array, stand: boolean | 'airborne'): void => {
    poseSkeleton(skeleton, pose, posed, stand)
    const under = raised()
    if (under <= STANDS) return
    readStrikingRaised()
    bring(pose, stand, KICKING, n - 1, readStrikingRaised, place[0]!, place[1]! + under, place[2]!, CLOSE_PASSES, false)
  }

  const trunkOut = (pose: Float64Array, stand: boolean | 'airborne', other: BodySkin, frame: KickerFrame, x: number, z: number, landed: boolean | 'over' | 'aside'): boolean => {
    volume = other
    kicker = frame
    shift.fill(0)
    const [wasX, wasZ] = [pose[0]!, pose[2]!]
    const last = typeof landed === 'string' ? pointsOver : points
    const reads = (k: number): boolean => (k >= (landed ? 0 : trunkFrom) && k < last) || (landed !== false && k >= pointsOver)
    let deep = 0
    let at = -1
    const readDeepest = (): void => {
      poseSkeleton(skeleton, pose, posed, stand)
      deep = 0
      for (let k = 0; k < pointsArms; k++) {
        if (!reads(k)) continue
        const depth = depthOf(k)
        if (depth <= deep) continue
        deep = depth
        at = k
      }
    }
    let least = Infinity, leastX = wasX, leastZ = wasZ
    const keepLeast = (): void => {
      if (deep >= least) return
      least = deep
      leastX = pose[0]!
      leastZ = pose[2]!
    }
    for (let pass = 0; pass < TRUNK_PASSES; pass++) {
      readDeepest()
      if (deep <= config.pressed) return true
      keepLeast()
      let wayX = x, wayZ = z
      if (landed) {
        // a body that falls may come from any side: out of it by the shortest way over the floor
        readBall(at)
        const [px, py, pz] = [ballAt[0]!, ballAt[1]!, ballAt[2]!]
        const gx = distanceTo(px + PROBE, py, pz) - distanceTo(px - PROBE, py, pz), gz = distanceTo(px, py, pz + PROBE) - distanceTo(px, py, pz - PROBE)
        const flat = Math.hypot(gx, gz)
        if (flat > PROBE / 2) {
          wayX = gx / flat
          wayZ = gz / flat
          const back = landed === 'aside' ? Math.min(0, wayX * x + wayZ * z) : 0
          if (back < 0) {
            wayX += (ASIDE - back) * x
            wayZ += (ASIDE - back) * z
            const long = Math.hypot(wayX, wayZ)
            wayX /= long
            wayZ /= long
          }
        }
      }
      pose[0] = pose[0]! + wayX * deep
      pose[2] = pose[2]! + wayZ * deep
    }
    if (landed === true) {
      // the leg on its way back between two limbs of a body lying: out of one it went into the other, 3.4 cm for one it was 1.3 in
      readDeepest()
      keepLeast()
      pose[0] = leastX
      pose[2] = leastZ
    }
    if (landed !== 'over') return false
    const [greedyX, greedyZ] = [pose[0]!, pose[2]!]
    pose[0] = wasX
    pose[2] = wasZ
    if (shortestOut(pose, stand, reads)) return true
    pose[0] = greedyX
    pose[2] = greedyZ
    return false
  }

  return {
    side,
    kind,
    get radius() {
      return striking.ball.radius
    },
    strikingAt: (body, out) => carriedPointOf(skeleton, body, striking.ball, out),
    stayOut(pose, stand, other, frame, spare = 0) {
      volume = other
      kicker = frame
      const kept = gap
      gap += spare
      stayOut(pose, stand, 0)
      // with the standing foot stepping too the body comes down as the leg that kicks is brought up, and the leg with it: from there again
      if (spare > 0) for (let again = 0; again < STEP_AGAIN; again++) stayOut(pose, stand, 0)
      gap = kept
    },
    stoodIn(pose, other, frame, spare = 0) {
      volume = other
      kicker = frame
      shift.fill(0)
      poseSkeleton(skeleton, pose, posed)
      gap = spare
      const deepest = deepestOf(points, pointsOver)
      gap = config.avoidGap
      return deepest
    },
    keepTrunkOut(pose, stand, other, frame, x, z, landed = false, spare = 0, nearby = false) {
      const kept = gap
      gap += spare
      nearbyOnly = nearby && landed !== false
      const out = trunkOut(pose, stand, other, frame, x, z, landed)
      nearbyOnly = false
      gap = kept
      return out
    },
    begin(contactPose) {
      clip.set(contactPose)
      goalPose.set(contactPose)
      wayOut.fill(0)
      poseStood(clip, true)
      for (let c = 0; c < 3; c++) {
        stood[c] = posed.position[sAnkle * 3 + c]!
        stood[3 + c] = posed.position[sToes * 3 + c]!
      }
      clipStood.set(stood)
      readShift()
      stoodEdge = edgeHeight()
      slack = Math.max(config.balance, readBalance())
      striking = kept = tried = balls[0]!
      rest = keptRest = triedRest = config.restPerDegree
      balls.forEach(({ ball }, k) => {
        carriedPointOf(skeleton, posed, ball, place)
        for (let c = 0; c < 3; c++) struckAt[k * 3 + c] = place[c]! - stood[3 + c]!
      })
    },
    attempts: balls.length * 2,
    farther: balls.length * 4,
    attempt(way, point, normal, other, frame) {
      volume = other
      kicker = frame
      gap = config.avoidGap
      pressed = FOOT_PRESSED[kind]
      tried = balls[Math.floor(way / 2) % balls.length]!
      striking = tried
      rest = triedRest = config.restPerDegree * (way < balls.length * 2 ? 1 : config.fartherRest)
      // the foot is on its way there in the first frames (`lay` stands on it): the posture is the contact's
      stood.set(clipStood)
      spare.set(clip)
      if (way % 2 === 1) {
        spare[slots[KICKING]!] = FOLDED_HIP
        spare[slots[n - 2]!] = FOLDED_KNEE
      }
      poseStood(spare, true)
      goalFor(point, normal, striking.ball.radius)
      solve(spare, config.planSteps)
      plan.shortBy = missed()
      plan.depth = volume ? deepestOf(0, points) : 0
      plan.surface = striking.surface
      plan.offBalance = Math.max(0, readBalance() - config.balance)
      plan.knee = spare[slots[n - 2]!]!
      striking = kept
      rest = keptRest
      return plan
    },
    keep() {
      striking = kept = tried
      rest = keptRest = triedRest
      goalPose.set(spare)
    },
    lay(pose, stand, point, normal, other, frame, weight, follow = true, lands = frame, out = 0) {
      volume = other
      kicker = lands
      // a body that falls is a frame ahead of the leg that keeps out of it: the leg leaves it room as it goes back
      const back = follow ? 0 : smooth(Math.min(1, (1 - weight) * FALL_ROOM_BY[kind === 'sweep' ? 'sweep' : 'other']))
      gap = config.avoidGap + config.fallGap * back
      pressed = FOOT_PRESSED[kind] * (follow ? 1 : Math.max(0, 1 - (1 - weight) * FOOT_OFF_BY))
      // where the pose has the standing foot: the posture of the contact is found standing there, the foot turned as the clip has it then
      poseSkeleton(skeleton, pose, posed, stand)
      // the clip's own foot low over the floor by the contact may be what the body is stood on: the standing one goes down to where it is at the contact, by the weight
      const over = stand === true ? weight * Math.max(0, posed.position[sToes * 3 + 1]! - clipStood[4]!) : 0
      for (let c = 0; c < 3; c++) {
        foot[c] = posed.position[sAnkle * 3 + c]! - (c === 1 ? over : 0)
        foot[3 + c] = posed.position[sToes * 3 + c]! - (c === 1 ? over : 0)
        stood[c] = clipStood[c]! + foot[3 + c]! - clipStood[3 + c]!
        stood[3 + c] = foot[3 + c]!
      }
      let off = 0
      astray.fill(0)
      if (weight > 0) {
        goalFor(point, normal, striking.ball.radius)
        poseStood(goalPose, true)
        if (follow) solve(goalPose, config.frameSteps)
        else evaluate(goalPose, residual)
        off = missed()
        // where that posture has the foot, out of the other body: what the frame's leg closes on
        for (let c = 0; c < 3; c++) {
          goal[c] = goal[c]! + residual[POINT + c]!
          astray[c] = (weight * residual[FOOT + c]!) / config.footWeight
        }
      }
      kicker = frame
      poseSkeleton(skeleton, pose, posed, stand)
      // the way the clip's own foot has yet to go to its contact (or has come back from it)
      readStriking()
      for (let c = 0; c < 3; c++) ahead[c] = contactAt(c) - (place[c]! - foot[3 + c]!)
      work.set(pose)
      for (let k = 0; k < n; k++) work[slots[k]!] = pose[slots[k]!]! + goalPose[slots[k]!]! - clip[slots[k]!]!
      for (let k = 0; k < n; k++) pose[slots[k]!] = pose[slots[k]!]! + weight * (goalPose[slots[k]!]! - clip[slots[k]!]!)
      bring(pose, stand, 0, legFrom, readStandingAnkle, foot[0]! + astray[0]!, foot[1]! + astray[1]!, foot[2]! + astray[2]!, STAND_PASSES, true)
      const left = 1 - Math.sqrt(ahead[0]! ** 2 + ahead[1]! ** 2 + ahead[2]! ** 2) / CLOSE_WITHIN
      if (weight > 0 && (left > 0 || out > 0)) {
        // what the whole difference leaves of the point (the pose is not quite the clip's contact), by the weight
        bring(work, stand, 0, legFrom, readStandingAnkle, foot[0]! + astray[0]!, foot[1]! + astray[1]!, foot[2]! + astray[2]!, STAND_PASSES, true)
        readStriking()
        const ex = goal[0]! - ahead[0]! - place[0]!, ey = goal[1]! - ahead[1]! - place[1]!, ez = goal[2]! - ahead[2]! - place[2]!
        const by = weight * smooth(Math.max(0, left))
        poseSkeleton(skeleton, pose, posed, stand)
        readStriking()
        // past the contact it is the skin that has come that far: the foot goes back by what its own way back lacks of it
        const wentBack = follow ? 0 : normal[0]! * (place[0]! + ex * by - goal[0]!) + normal[1]! * (place[1]! + ey * by - goal[1]!) + normal[2]! * (place[2]! + ez * by - goal[2]!)
        const clear = follow ? weight * out : Math.max(0, out - wentBack)
        bring(pose, stand, KICKING, n - 1, readStriking, place[0]! + ex * by + normal[0]! * clear, place[1]! + ey * by + normal[1]! * clear, place[2]! + ez * by + normal[2]! * clear, CLOSE_PASSES, false)
      }
      if (follow && out > 0 && other && weight > 0) {
        // the heel is out still and the toes, ahead of it, are in: the whole foot goes back by as much
        poseSkeleton(skeleton, pose, posed, stand)
        const toesIn = toesDepth()
        if (toesIn > 0) {
          readStriking()
          bring(pose, stand, KICKING, n - 1, readStriking, place[0]! + normal[0]! * toesIn, place[1]! + normal[1]! * toesIn, place[2]! + normal[2]! * toesIn, CLOSE_PASSES, false)
        }
      }
      if (weight > 0) offFloor(pose, stand)
      // the blow landed, the foot is held by nothing: the leg goes round a body that falls over it
      if (other) {
        unmoved.set(pose)
        stayOut(pose, stand, follow ? weight * smooth(Math.max(0, left)) : 0)
        poseSkeleton(skeleton, pose, posed, stand)
        const jumps = wayJump(pose)
        if (!follow && (raised() > STANDS || jumps > WAY_JUMPS)) {
          // out of it by going under the floor (the body stood on that foot for a frame), or by another way than the frame before (the knee went there and back): on from the way out it had, where that
          // is no deeper in it
          const depth = Math.max(config.pressed, deepestOf(0, pointsOver))
          work.set(pose)
          for (let k = KICKING; k < n; k++) pose[slots[k]!] = unmoved[slots[k]!]! + wayOut[k]!
          stayOut(pose, stand, 0)
          offFloor(pose, stand)
          poseSkeleton(skeleton, pose, posed, stand)
          if (deepestOf(0, pointsOver) > depth || (jumps > WAY_JUMPS && wayJump(pose) > jumps)) pose.set(work)
        }
        for (let k = KICKING; k < n; k++) wayOut[k] = pose[slots[k]!]! - unmoved[slots[k]!]!
      }
      return off
    },
  }
}
const smooth = (x: number): number => x * x * (3 - 2 * x)
/** The way out of the other body turning a joint more than this in a frame is another way, degrees: 14 at the most in the near kicks that go well, 28 in the one whose knee jumped. CHOSEN. */
const WAY_JUMPS = 20
/** The most a joint turns in a step of a solve, degrees. */
const MOST_TURN = 25
/** Farther than this from the other body a point of the leg is out of it, metres. */
const AVOID_WITHIN = 0.2
/** The passes that put the standing ankle back, and the ones that close what is left of the point. */
const STAND_PASSES = 4
/** The times more the leg stepping in is brought out of a body lying, from where the body is drawn with it there. */
const STEP_AGAIN = 2
/** The times the trunk is taken back by what is left of it in the other body. */
const TRUNK_PASSES = 6
/** A way out that would go back against the one given goes this much along it for one across it. */
const ASIDE = 0.5
/** The sides a way out is looked for on, and how far it goes at the most, metres. */
const OUT_WAYS = 16
const OUT_MOST = 0.4
/** A way out found, or none, is the one still while nothing moved more than this (metres, radians); so many are kept: the pose drawn asks for one, and the body that falls for another. */
const OUT_STILL = 0.001
const OUT_KEPT = 2
/** How far to each side of a point the way out of the other body is read, metres. */
const PROBE = 0.01
/**
 * The room for a body that falls is all there once the leg has come back by one over this of its way. A sweep's in three frames, the time the leg it swept takes to come over the foot (at one over 5 the toes went 3.7 cm
 * into it); any other kick's as its leg goes: in three frames the knee jumped and the standing foot slid 4 cm, with nobody falling.
 */
const FALL_ROOM_BY = { sweep: 25, other: 5 } as const
/** And the foot is no longer pressed in once it has come back by one over this. */
const FOOT_OFF_BY = 20
/** The standing ankle this near its place is left there (metres): a millimetre of it brought back leans the whole body. */
const STANDS = 0.003
const CLOSE_PASSES = 4
/** The times a step of `bring` that ends farther off is found again. */
const BRING_TRIES = 8
/** The front of the foot that kicks: shares of the way from its ankle to its ball. */
const TOES_AT = [0.5, 0.75, 1] as const
/** The point is closed on only with the clip's own foot this near its contact (metres): farther, what is left is the clip's way, not an error. */
const CLOSE_WITHIN = 0.12
/** The leg folded, to look for a posture from: the thigh up, the knee bent (degrees). */
const FOLDED_HIP = 95
const FOLDED_KNEE = 100
/** How much more the leg folds to go over what it is caught in (degrees). */
const LIFTED_HIP = 20
const LIFTED_KNEE = 35
