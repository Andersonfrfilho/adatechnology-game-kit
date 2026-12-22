import type { BodyAnimation } from '../animation-catalogue'
import { compileSequence, samplePose } from '../demo-sequences'
import type { CompiledSequence, SequenceKey } from '../demo-sequences'
import { createPose, createPosedSkeleton, poseSkeleton } from '../skeleton'
import type { PosedSkeleton, Skeleton } from '../skeleton'
import type { BodyInteraction, HandSide, InteractionContact, MeetContact, PhaseWindow, PlaceContact, AimContact, StrikeContact } from './contract'
import { createReachSolver } from './reach'
import type { ReachPoint, ReachSolver } from './reach'
import { PROFILE_BIN, PROFILE_BINS, armTrunkDepths, armTrunkSamples, backPoint, bodyShellOf, depthIn, frontPoint, frontProfile, headPoint, touchingDistance } from './shell'
import type { BodyShell, ShellParts } from './shell'

/** Where a participant stands: its own axis at (x, z) on the floor, turned `yaw` radians about the vertical (three.js `rotation.y`: yaw 0 looks to +z). */
export type Placement = { readonly x: number; readonly z: number; readonly yaw: number }

/**
 * `count` bodies on a ring, each facing its centre, the facing ones `distance` apart (Kendon's F-formation: the bodies around a shared space). Two bodies stand on the z axis,
 * the first at -distance/2 looking to +z, the second at +distance/2 looking back.
 */
export function ringPlacements(count: number, distance: number): Placement[] {
  // the radius that puts two bodies across the ring `distance` apart; for more, neighbours on the ring are the ones `distance` apart
  const radius = count <= 2 ? distance / 2 : distance / (2 * Math.sin(Math.PI / count))
  return Array.from({ length: count }, (_, i) => {
    const phi = Math.PI + (2 * Math.PI * i) / count
    return { x: radius * Math.sin(phi) + 0, z: radius * Math.cos(phi), yaw: phi + Math.PI }
  })
}

/** A point in the world from the body's own frame (in place, `out[o..o+2]`). */
export const placeToWorld = (p: Placement, x: number, y: number, z: number, out: Float64Array, o = 0): void => {
  const c = Math.cos(p.yaw)
  const s = Math.sin(p.yaw)
  out[o] = p.x + x * c + z * s
  out[o + 1] = y
  out[o + 2] = p.z - x * s + z * c
}
/** A point of the world in the body's own frame. */
export const worldToPlace = (p: Placement, x: number, y: number, z: number, out: Float64Array, o = 0): void => {
  const c = Math.cos(p.yaw)
  const s = Math.sin(p.yaw)
  const dx = x - p.x
  const dz = z - p.z
  out[o] = dx * c - dz * s
  out[o + 1] = y
  out[o + 2] = dx * s + dz * c
}
/** A direction of the world in the body's own frame. */
const directionToPlace = (p: Placement, x: number, y: number, z: number, out: Float64Array, o = 0): void => {
  const c = Math.cos(p.yaw)
  const s = Math.sin(p.yaw)
  out[o] = x * c - z * s
  out[o + 1] = y
  out[o + 2] = x * s + z * c
}
const directionToWorld = (p: Placement, x: number, y: number, z: number, out: Float64Array, o = 0): void => {
  const c = Math.cos(p.yaw)
  const s = Math.sin(p.yaw)
  out[o] = x * c + z * s
  out[o + 1] = y
  out[o + 2] = -x * s + z * c
}

// ---- the hand: three points that fix where it is and how it is turned --------------------------------------------------------------------------------------------------

/** The points of one hand, carried by the wrist: the palm centre, the knuckle of the middle finger and a point 5 cm out of the palm along its normal. */
export const HAND_POINTS = 3
const NORMAL_OUT = 0.05
export type HandGeometry = {
  /** Reference positions of the palm centre, the knuckle and the normal point. */
  readonly palm: readonly [number, number, number]
  readonly knuckle: readonly [number, number, number]
  readonly normal: readonly [number, number, number]
  readonly thickness: number
}
const sideLetter = (side: HandSide): 'L' | 'R' => (side === 'left' ? 'L' : 'R')
/** The palm faces the thigh in the reference pose: toward +x for the right hand (the body's left), -x for the left. */
const palmFacing = (side: HandSide): number => (side === 'right' ? 1 : -1)

export const handGeometryOf = (skeleton: Skeleton, side: HandSide): HandGeometry => {
  const s = sideLetter(side)
  const ref = (id: string): [number, number, number] => {
    const i = skeleton.index.get(id)!
    return [skeleton.reference[i * 3]!, skeleton.reference[i * 3 + 1]!, skeleton.reference[i * 3 + 2]!]
  }
  const wrist = ref(`wrist${s}`)
  const knuckle = ref(`middleMCP${s}`)
  const palm: [number, number, number] = [(wrist[0] + knuckle[0]) / 2, (wrist[1] + knuckle[1]) / 2, (wrist[2] + knuckle[2]) / 2]
  return { palm, knuckle, normal: [palm[0] + palmFacing(side) * NORMAL_OUT, palm[1], palm[2]], thickness: skeleton.measures.sections.hand.thickness }
}

const V = new Float64Array(9)
/**
 * The three target points (into `out` from `o`) of a hand whose palm centre is at `palm`, whose fingers point along `fingers` and whose palm faces along `facing` (both in
 * the body's frame, not necessarily unit): the reference hand turned by the rotation that takes its own fingers and palm normal there.
 */
export function handTargets(hand: HandGeometry, side: HandSide, palm: ArrayLike<number>, fingers: ArrayLike<number>, facing: ArrayLike<number>, out: Float64Array, o: number): void {
  // reference frame: fingers (palm to knuckle), normal, and their cross
  let fx = hand.knuckle[0] - hand.palm[0], fy = hand.knuckle[1] - hand.palm[1], fz = hand.knuckle[2] - hand.palm[2]
  let l = Math.hypot(fx, fy, fz)
  fx /= l; fy /= l; fz /= l
  let nx = palmFacing(side), ny = 0, nz = 0
  let d = nx * fx + ny * fy + nz * fz
  nx -= d * fx; ny -= d * fy; nz -= d * fz
  l = Math.hypot(nx, ny, nz)
  nx /= l; ny /= l; nz /= l
  const tx = fy * nz - fz * ny, ty = fz * nx - fx * nz, tz = fx * ny - fy * nx
  // target frame
  let gx = fingers[0]!, gy = fingers[1]!, gz = fingers[2]!
  l = Math.hypot(gx, gy, gz)
  gx /= l; gy /= l; gz /= l
  let mx = facing[0]!, my = facing[1]!, mz = facing[2]!
  d = mx * gx + my * gy + mz * gz
  mx -= d * gx; my -= d * gy; mz -= d * gz
  l = Math.hypot(mx, my, mz)
  mx /= l; my /= l; mz /= l
  const ux = gy * mz - gz * my, uy = gz * mx - gx * mz, uz = gx * my - gy * mx
  V[0] = palm[0]!; V[1] = palm[1]!; V[2] = palm[2]!
  const turn = (vx: number, vy: number, vz: number, k: number): void => {
    const a = vx * fx + vy * fy + vz * fz
    const b = vx * nx + vy * ny + vz * nz
    const c = vx * tx + vy * ty + vz * tz
    out[o + k * 3] = palm[0]! + a * gx + b * mx + c * ux
    out[o + k * 3 + 1] = palm[1]! + a * gy + b * my + c * uy
    out[o + k * 3 + 2] = palm[2]! + a * gz + b * mz + c * uz
  }
  turn(0, 0, 0, 0)
  turn(hand.knuckle[0] - hand.palm[0], hand.knuckle[1] - hand.palm[1], hand.knuckle[2] - hand.palm[2], 1)
  turn(hand.normal[0] - hand.palm[0], hand.normal[1] - hand.palm[1], hand.normal[2] - hand.palm[2], 2)
}

// ---- the participants ---------------------------------------------------------------------------------------------------------------------------------------------------

/** One body of a staged interaction and what the staging and the check read from it. */
export type Participant = {
  readonly skeleton: Skeleton
  readonly shell: BodyShell
  readonly placement: Placement
  readonly hands: Readonly<Record<HandSide, HandGeometry>>
  /** The reach points of the solver: the three points of the right hand, of the left hand, then the elbow, the forearm's middle and the middle fingertip of each side, then the thumbs' bases and knuckles. */
  readonly points: readonly ReachPoint[]
  /** The skin's radius around each reach point (half the palm's thickness, the forearm's, a finger's), metres: what keeps out of a partner is the skin, not the centre line. */
  readonly radii: Float64Array
  /** The body as it stands at the start of the interaction (its gesture at 0 s): the line a strike is thrown along (`StrikeContact` `miss`). */
  readonly opening: PosedSkeleton
  /** How deep each point of the arms' skin lies in the body's own trunk in the reference pose (`armTrunkDepths`), metres: the soft tissue the resting arm presses into, what the same point of a posed arm may press. */
  readonly restTrunk: Float64Array
  /** The skin radius of each reach point that has a place on the shell's arm capsules (the ones the self check reads), 0 for the others (fingers, thumbs): what keeps the point out of the body's own trunk. */
  readonly selfRadii: Float64Array
  /** How deep each reach point's skin (`selfRadii`) lies in the body's own trunk in the reference pose, metres. */
  readonly restPoints: Float64Array
}
const TRUNK_ONLY = { torso: true } as const
const TORSO_AND_HEAD = { torso: true, head: true } as const
const ALL_PARTS = { torso: true, head: true, arms: true } as const
/** Iterations of a contact solve at one sample (warm started from the sample before). */
const SOLVE_ITERATIONS = 30
/** The skin of a reaching arm keeps this far off a partner it goes around, metres (declared: a sleeve's breadth, so a drawn arm never grazes into the drawn back). */
const AVOID_MARGIN = 0.005
/**
 * How many times more an arm's skin in its OWN trunk weighs in the solve than in a partner (which has the solver's own weight): a hand may stop a few centimetres off its target
 * (the contact tolerance is 2 cm) where the soft tissue of a wide body gives, but the arm never goes through its trunk. A solver weight, not derived from the geometry: the solve is
 * not convex (a penalty, not a constraint, and the arm's elbow swivels freely), so the weight is read from the grid's counts. At 1 the arm still ends 1 cm too deep at the release
 * of an embrace with a wide body; from 3 to 5 the counts of the grid are the same (handshake 2, no `self` row), and 4 is the middle of that plateau.
 */
const SELF_AVOID_WEIGHT = 4

/** The joints of a fist past the reach points the hand already has (the middle finger's tip and the thumb's base and knuckle): the fingers' three joints and the thumb's last. */
const FIST_JOINTS: readonly string[] = [...['index', 'middle', 'ring', 'little'].flatMap((f) => [`${f}MCP`, `${f}PIP`, `${f}DIP`]), 'thumbIP']
const radiiOf = (skeleton: Skeleton): Float64Array => {
  const s = skeleton.measures.sections
  const hand = s.hand.thickness / 2
  const half = (c: { readonly breadth: number; readonly depth: number }): number => Math.max(c.breadth, c.depth) / 2
  // the points' order of `pointsOf`: palm, knuckle, normal point (right, then left), then elbow, forearm middle, fingertip (right, then left), then the thumbs' bases, then their knuckles, then the wrist and the index and little knuckles (right, then left), then the middle of the upper arms (right, then left), then the fist's joints (right, then left)
  const fist = FIST_JOINTS.map((id) => (id.startsWith('thumb') ? s.hand.thumbBreadth / 2 : s.hand.fingerBreadth / 2))
  return Float64Array.from([hand, hand, 0, hand, hand, 0, half(s.upperArm.distal), half(s.forearm.mid), s.hand.fingerBreadth / 2, half(s.upperArm.distal), half(s.forearm.mid), s.hand.fingerBreadth / 2, s.hand.thumbBreadth / 2, s.hand.thumbBreadth / 2, s.hand.thumbBreadth / 2, s.hand.thumbBreadth / 2, hand, s.hand.fingerBreadth / 2, s.hand.fingerBreadth / 2, hand, s.hand.fingerBreadth / 2, s.hand.fingerBreadth / 2, ...Array<number>(2 * UPPER_ARM_POINTS).fill(Math.min(s.upperArm.mid.breadth, s.upperArm.mid.depth) / 2), ...fist, ...fist])
}

const smooth = (u: number): number => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u))
/** How much a contact's target holds at `t`: 0 before `reach` and after `end`, 1 from `hold` to `release`, eased between. */
export const weightOf = (w: PhaseWindow, t: number): number => (t <= w.reach || t >= w.end ? 0 : t < w.hold ? smooth((t - w.reach) / (w.hold - w.reach)) : t <= w.release ? 1 : 1 - smooth((t - w.release) / (w.end - w.release)))

/** Points along each upper arm that keep it out of its own trunk (`pointsOf`). */
const UPPER_ARM_POINTS = 5

const pointsOf = (skeleton: Skeleton): ReachPoint[] => {
  const ref = (id: string): [number, number, number] => {
    const i = skeleton.index.get(id)!
    return [skeleton.reference[i * 3]!, skeleton.reference[i * 3 + 1]!, skeleton.reference[i * 3 + 2]!]
  }
  const points: ReachPoint[] = []
  for (const side of ['right', 'left'] as const) {
    const hand = handGeometryOf(skeleton, side)
    const s = sideLetter(side)
    points.push({ joint: `wrist${s}`, at: hand.palm }, { joint: `wrist${s}`, at: hand.knuckle }, { joint: `wrist${s}`, at: hand.normal })
  }
  for (const s of ['R', 'L'] as const) {
    const elbow = ref(`elbow${s}`)
    const wrist = ref(`wrist${s}`)
    const tip = skeleton.index.get(`middleDIP${s}`)!
    points.push(
      { joint: `elbow${s}`, at: elbow },
      { joint: `forearm${s}`, at: [(elbow[0] + wrist[0]) / 2, (elbow[1] + wrist[1]) / 2, (elbow[2] + wrist[2]) / 2] },
      { joint: `middleDIP${s}`, at: [skeleton.reference[tip * 3]! + skeleton.endOffset[tip * 3]!, skeleton.reference[tip * 3 + 1]! + skeleton.endOffset[tip * 3 + 1]!, skeleton.reference[tip * 3 + 2]! + skeleton.endOffset[tip * 3 + 2]!] },
    )
  }
  // the base of each thumb (right, then left): the hand's widest point off the palm's line
  for (const s of ['R', 'L'] as const) points.push({ joint: `thumbCMC${s}`, at: ref(`thumbCMC${s}`) })
  // and the knuckle of each thumb: in a grip it lies across the partner's hand, and the fingers' fit cannot lift it off when its base is in
  for (const s of ['R', 'L'] as const) points.push({ joint: `thumbMCP${s}`, at: ref(`thumbMCP${s}`) })
  // and the hand's breadth: the wrist and the knuckles of the index and the little finger (a hand is a plate, not the line through its middle: its edges sweep round a partner too)
  for (const s of ['R', 'L'] as const) points.push({ joint: `wrist${s}`, at: ref(`wrist${s}`) }, { joint: `indexMCP${s}`, at: ref(`indexMCP${s}`) }, { joint: `littleMCP${s}`, at: ref(`littleMCP${s}`) })
  // and the upper arm along its length (right, then left; the sixths the check reads, but the two ends): its skin, wide with the build, keeps out of the body's own trunk as the forearm and the hand do
  for (const s of ['R', 'L'] as const) {
    const shoulder = ref(`shoulder${s}`)
    const elbow = ref(`elbow${s}`)
    for (let k = 1; k < UPPER_ARM_POINTS + 1; k++) {
      const u = k / (UPPER_ARM_POINTS + 1)
      points.push({ joint: `shoulder${s}`, at: [shoulder[0] + (elbow[0] - shoulder[0]) * u, shoulder[1] + (elbow[1] - shoulder[1]) * u, shoulder[2] + (elbow[2] - shoulder[2]) * u] })
    }
  }
  // and every other joint of the fingers and the thumb's last (right, then left): the whole fist, which a strike keeps out of what it lands on
  for (const s of ['R', 'L'] as const) for (const id of FIST_JOINTS) points.push({ joint: `${id}${s}`, at: ref(`${id}${s}`) })
  return points
}
/** Index of the first point of a hand in `Participant.points`. */
export const handPoint = (side: HandSide): number => (side === 'right' ? 0 : HAND_POINTS)
/** Index of each upper arm point of a side in `Participant.points`: after the 22 of the hands and the forearms, right then left. */
const upperArmPoints = (side: HandSide): number[] => Array.from({ length: UPPER_ARM_POINTS }, (_, k) => 22 + (side === 'right' ? 0 : UPPER_ARM_POINTS) + k)
const ARM_POINTS: Readonly<Record<HandSide, readonly number[]>> = { right: [0, 1, 6, 7, 8, 12, 14, 16, 17, 18, ...upperArmPoints('right')], left: [3, 4, 9, 10, 11, 13, 15, 19, 20, 21, ...upperArmPoints('left')] }
/** The first fist point (`FIST_JOINTS`, right then left) in `Participant.points`: after the upper arms'. */
const FIST_FIRST = 22 + 2 * UPPER_ARM_POINTS
/** A striking arm keeps its whole fist out too. */
const STRIKE_POINTS: Readonly<Record<HandSide, readonly number[]>> = {
  right: [...ARM_POINTS.right, ...FIST_JOINTS.map((_, k) => FIST_FIRST + k)],
  left: [...ARM_POINTS.left, ...FIST_JOINTS.map((_, k) => FIST_FIRST + FIST_JOINTS.length + k)],
}
const ARM_SLOTS = (s: 'L' | 'R'): string[] => [`clavicle${s}.elevation`, `clavicle${s}.protraction`, `shoulder${s}.flexion`, `shoulder${s}.abduction`, `shoulder${s}.internalRotation`, `elbow${s}.flexion`, `forearm${s}.pronation`, `wrist${s}.flexion`, `wrist${s}.radialDeviation`]
/** The trunk's posture is the gesture's (a body bends to a child in its own keys): the arms alone reach, so a solve never leans a trunk into the partner. */
const TRUNK_SLOTS: readonly string[] = []
// a strike keeps the gesture's wrist (the metacarpals in line with the forearm, the knuckles first): the shoulder, the elbow, the forearm's turn and the trunk aim the fist
/** A strike aims with the trunk too: the spine turns and tips the few degrees that put the fist on the line (the arm alone, its swing in its cone, cannot cross the body's middle). */
const STRIKE_TRUNK_SLOTS: readonly string[] = ['lumbar.twist', 'thoracic.twist']

// ---- the targets: where each contact puts a hand, read from the partner's posed body --------------------------------------------------------------------------------------

const W = new Float64Array(6)
const T = new Float64Array(9)

/** The target points of the hand of `contact` held by participant `who` at `t`, in that participant's frame, from the posed bodies of all; false when the contact has no hand of `who`. */
export function contactTargets(contact: InteractionContact, who: number, t: number, all: readonly Participant[], posed: readonly PosedSkeleton[], out: Float64Array, o: number): HandSide | null {
  if (contact.kind === 'meet') return meetTargets(contact, who, t, all, out, o)
  if (contact.kind === 'place') return contact.who === who ? placeTargets(contact, t, all, posed, out, o) : null
  if (contact.kind === 'strike') return contact.who === who ? strikeTarget(contact, all, posed, out, o) : null
  return contact.who === who ? aimTargets(contact, t, all, out, o) : null
}

// ---- strikes: where the knuckles of a fist go ---------------------------------------------------------------------------------------------------------------------------

/** The reach point of a hand's knuckle (the fist's front), after its palm point. */
export const KNUCKLE = 1
/** The reach point a strike lands with: the knuckles, or the palm's centre for a strike with the palm. */
export const strikeLeadOf = (contact: StrikeContact): number => (contact.with === 'palm' ? 0 : KNUCKLE)
/** The reach point of a hand's palm normal (the palm's centre moved out along the way the palm faces), after its knuckle. */
const PALM_NORMAL = 2
/** The knuckles' skin keeps this far off what they land on, past the margin an arm keeps off a partner, metres (declared: as a palm on a back, `placeTargets`). */
const STRIKE_SKIN = AVOID_MARGIN + 0.001
/**
 * How high above its shoulder a fist is thrown at most, as a share of the arm (shoulder to fingertip; declared: half an arm, the fist about 30 degrees above the shoulder):
 * a partner whose face is higher than that is struck on the trunk, at that height (a child punches an adult in the body).
 */
export const STRIKE_REACH_UP = 0.5
/** Where on the head each target is (`headPoint`: share of the half height, share of the half breadth on the fist's side), declared from the face's landmarks: the mouth, the jaw's angle, the chin from below. */
export const STRIKE_HEAD_TARGETS: Readonly<Record<StrikeContact['target'], readonly [number, number]>> = { face: [-0.3, 0], jaw: [-0.45, 0.7], chin: [-0.7, 0], chest: [-0.3, 0] }
/** A target on the trunk sits on its front, the hook's on the fist's side (declared: the ribs under the arm). */
export const TRUNK_ACROSS: Readonly<Record<StrikeContact['target'], number>> = { face: 0, jaw: 0.75, chin: 0, chest: 0.5 }

/**
 * The height a strike of `self` on `on` lands at on the trunk, reference metres, or null when it lands on the head: the face (the mouth's height on the head's ellipsoid) within
 * the fist's reach above the shoulder.
 */
export const strikeTrunkHeightOf = (self: Skeleton, on: BodyShell, target: StrikeContact['target'] = 'face'): number | null => {
  const m = self.measures
  const top = m.shoulderHeight + STRIKE_REACH_UP * (m.upperArm + m.forearm + m.handLength)
  if (target !== 'chest' && on.head[2]! + on.head[5]! * STRIKE_HEAD_TARGETS.face[0] <= top) return null
  const torso = on.skeleton.measures.sections.torso
  return Math.max(torso.iliacCrest.height, Math.min(torso.chest.height, top))
}

/** Whether a point of body `i`'s arm on `side` and its whole hand (`STRIKE_POINTS`, at `points`: in its own frame) is inside another body as it stands (`posed`) */
const armInOthers = (i: number, side: HandSide, all: readonly Participant[], posed: readonly PosedSkeleton[], points: Float64Array): boolean => {
  const self = all[i]!
  for (let j = 0; j < all.length; j++) {
    if (j === i) continue
    for (const k of STRIKE_POINTS[side]) {
      placeToWorld(self.placement, points[k * 3]!, points[k * 3 + 1]!, points[k * 3 + 2]!, W, 0)
      worldToPlace(all[j]!.placement, W[0]!, W[1]!, W[2]!, W, 3)
      if (depthIn(all[j]!.shell, posed[j]!, W[3]!, W[4]!, W[5]!, undefined, self.radii[k]! + AVOID_MARGIN) > 0) return true
    }
  }
  return false
}

/** The shares of the turn onto the surface a strike's fist stands off for (`standOff`): from none (the gesture's) to all of it. */
const STAND_OFF_TURNS = [0, 0.5, 1] as const
/** Whether a point of body `p`'s arm on `side` (at `points`, in its own frame) lies deeper in its own trunk (`posed`) than it does at rest, past the solver's margin. */
const armInOwnTrunk = (p: Participant, side: HandSide, posed: PosedSkeleton, points: Float64Array): boolean => {
  for (const k of STRIKE_POINTS[side]) {
    const r = p.selfRadii[k]!
    if (r > 0 && depthIn(p.shell, posed, points[k * 3]!, points[k * 3 + 1]!, points[k * 3 + 2]!, TRUNK_ONLY, r) - p.restPoints[k]! > AVOID_MARGIN) return true
  }
  return false
}

const S = new Float64Array(6)
const V3 = new Float64Array(3)
/**
 * How far out along the normal `S[3..5]` the knuckles at `S[0..2]` (both in the partner's frame) must stand so that no joint of the whole fist, with its skin and the margin an
 * arm keeps off a partner, is inside the partner as it stands (`onPosed`): the fist laid as it lands (its front, wrist to the middle knuckle, against the surface), its
 * fingers bent as they are in `selfPosed` (the gesture's, the same in the staging and the check). Moves `S[0..2]` out by it.
 */
const standOff = (self: Participant, hand: HandSide, selfPosed: PosedSkeleton, on: Participant, onPosed: PosedSkeleton, palm = false, parts?: ShellParts): void => {
  const s = sideLetter(hand)
  const { index, reference } = self.skeleton
  const p = selfPosed.position
  const wrist = index.get(`wrist${s}`)!
  const knuckle = index.get(`middleMCP${s}`)!
  // where the offsets are read from: the knuckle, or the palm's middle (halfway from the wrist to the middle knuckle)
  const share = palm ? 0.5 : 1
  const ox = p[wrist * 3]! + share * (p[knuckle * 3]! - p[wrist * 3]!)
  const oy = p[wrist * 3 + 1]! + share * (p[knuckle * 3 + 1]! - p[wrist * 3 + 1]!)
  const oz = p[wrist * 3 + 2]! + share * (p[knuckle * 3 + 2]! - p[wrist * 3 + 2]!)
  // the front and each joint's offset from its origin, into the partner's frame
  const toPartner = (x: number, y: number, z: number): void => {
    directionToWorld(self.placement, x, y, z, V3, 0)
    directionToPlace(on.placement, V3[0]!, V3[1]!, V3[2]!, V3, 0)
  }
  if (palm) {
    // the way the palm faces: across the knuckles' row and the hand's length, signed as the palm faces in the reference pose (`palmFacing`)
    const index1 = index.get(`indexMCP${s}`)!
    const little = index.get(`littleMCP${s}`)!
    const across = (q: ArrayLike<number>, out: Float64Array): void => {
      const ax = q[index1 * 3]! - q[wrist * 3]!, ay = q[index1 * 3 + 1]! - q[wrist * 3 + 1]!, az = q[index1 * 3 + 2]! - q[wrist * 3 + 2]!
      const bx = q[little * 3]! - q[wrist * 3]!, by = q[little * 3 + 1]! - q[wrist * 3 + 1]!, bz = q[little * 3 + 2]! - q[wrist * 3 + 2]!
      out[0] = ay * bz - az * by
      out[1] = az * bx - ax * bz
      out[2] = ax * by - ay * bx
    }
    across(reference, V3)
    const sign = Math.sign(V3[0]! * palmFacing(hand)) || 1
    across(p, V3)
    toPartner(sign * V3[0]!, sign * V3[1]!, sign * V3[2]!)
  } else toPartner(p[knuckle * 3]! - p[wrist * 3]!, p[knuckle * 3 + 1]! - p[wrist * 3 + 1]!, p[knuckle * 3 + 2]! - p[wrist * 3 + 2]!)
  let fx = V3[0]!, fy = V3[1]!, fz = V3[2]!
  const l = Math.hypot(fx, fy, fz)
  fx /= l; fy /= l; fz /= l
  const gx = -S[3]!, gy = -S[4]!, gz = -S[5]!
  let ax = fy * gz - fz * gy, ay = fz * gx - fx * gz, az = fx * gy - fy * gx
  const sine = Math.hypot(ax, ay, az)
  const turn = Math.atan2(sine, fx * gx + fy * gy + fz * gz)
  if (sine > 1e-9) {
    ax /= sine; ay /= sine; az /= sine
  }
  const first = handPoint(hand) === 0 ? FIST_FIRST : FIST_FIRST + FIST_JOINTS.length
  for (let pass = 0; pass < 3; pass++) {
    let deepest = 0
    // the solve holds the knuckles on their point first and turns the fist only as far as the arm can (the wrist stays the gesture's, `STRIKE_TURN_WEIGHT`): the fist lands
    // anywhere from the gesture's turn to the whole turn, so it stands off for each of them (with the whole turn alone, the fingers of a fist that turned less went 2 to 3 cm into
    // the chin under an uppercut and into the guarding forearm)
    for (const share of STAND_OFF_TURNS) {
      const sin = Math.sin(turn * share)
      const cos = Math.cos(turn * share)
      for (let k = 0; k < FIST_JOINTS.length; k++) {
        const j = index.get(`${FIST_JOINTS[k]}${s}`)!
        toPartner(p[j * 3]! - ox, p[j * 3 + 1]! - oy, p[j * 3 + 2]! - oz)
        let vx = V3[0]!, vy = V3[1]!, vz = V3[2]!
        if (sine > 1e-9) {
          const dot = ax * vx + ay * vy + az * vz
          const cx = ay * vz - az * vy, cy = az * vx - ax * vz, cz = ax * vy - ay * vx
          vx = vx * cos + cx * sin + ax * dot * (1 - cos)
          vy = vy * cos + cy * sin + ay * dot * (1 - cos)
          vz = vz * cos + cz * sin + az * dot * (1 - cos)
        }
        deepest = Math.max(deepest, depthIn(on.shell, onPosed, S[0]! + vx, S[1]! + vy, S[2]! + vz, parts, self.radii[first + k]! + AVOID_MARGIN + 0.001))
      }
    }
    if (deepest <= 0) return
    S[0] = S[0]! + S[3]! * deepest
    S[1] = S[1]! + S[4]! * deepest
    S[2] = S[2]! + S[5]! * deepest
  }
}

/** The knuckles' skin of a strike thrown by `self`: the radius its knuckle point keeps out of a partner with (`radiiOf`: half the hand's thickness), and the margin. */
export const strikeSkinOf = (self: Skeleton): number => self.measures.sections.hand.thickness / 2 + STRIKE_SKIN

/**
 * Where the knuckles of a strike of `self` at `target` land on a partner (`on`, as it stands: `onPosed`), in the partner's frame: the head's point of the target (`STRIKE_HEAD_TARGETS`), or the
 * trunk's front at the fist's height when the face is out of its reach (`strikeTrunkHeightOf`), `side` (+1 or -1) the side of the partner that faces the fist (a hook's jaw), moved out along the
 * surface's normal by `skin`. `out[0..2]` the point, `out[3..5]` the outward normal.
 */
export function strikeLandingOf(self: Skeleton, on: BodyShell, onPosed: PosedSkeleton, target: StrikeContact['target'], side: number, skin: number, out: Float64Array): void {
  const trunk = strikeTrunkHeightOf(self, on, target)
  if (trunk === null) {
    const [up, across] = STRIKE_HEAD_TARGETS[target]
    headPoint(on, onPosed, up, side * across, out)
  } else frontPoint(on, onPosed, trunk, side * TRUNK_ACROSS[target], out)
  for (let c = 0; c < 3; c++) out[c] = out[c]! + out[3 + c]! * skin
}

/**
 * Where the knuckles of a blocked strike stop on the partner's guard (`on`, as it stands: `onPosed`), in the partner's frame: the glove's middle, or the forearm's third nearest the wrist, of
 * `guard.hand`, then out of it toward the fist's shoulder (`fromX`, `fromY`, `fromZ`, in the partner's frame) by the part's radius and `skin`. `out[0..2]` the point, `out[3..5]` the way out.
 */
export function strikeGuardPointOf(on: Skeleton, onPosed: PosedSkeleton, guard: { readonly hand: HandSide; readonly part: 'glove' | 'forearm' }, fromX: number, fromY: number, fromZ: number, skin: number, out: Float64Array): void {
  const g = sideLetter(guard.hand)
  const index = on.index
  const [from, to] = guard.part === 'glove' ? [index.get(`wrist${g}`)!, index.get(`middleMCP${g}`)!] : [index.get(`elbow${g}`)!, index.get(`wrist${g}`)!]
  // the glove's middle, or the forearm's third nearest the wrist, then out of it toward the fist's shoulder by the part's radius and the knuckles' skin
  const share = guard.part === 'glove' ? 0.5 : 0.7
  const p = onPosed.position
  for (let c = 0; c < 3; c++) out[c] = p[from * 3 + c]! + share * (p[to * 3 + c]! - p[from * 3 + c]!)
  let dx = fromX - out[0]!, dy = fromY - out[1]!, dz = fromZ - out[2]!
  const l = Math.hypot(dx, dy, dz)
  dx /= l; dy /= l; dz /= l
  const s = on.measures.sections
  const radius = guard.part === 'glove' ? s.hand.thickness / 2 : Math.min(s.forearm.mid.breadth, s.forearm.mid.depth) / 2
  out[0] = out[0]! + dx * (radius + skin)
  out[1] = out[1]! + dy * (radius + skin)
  out[2] = out[2]! + dz * (radius + skin)
  out[3] = dx
  out[4] = dy
  out[5] = dz
}

/**
 * The point (`out[o..o+2]`, in `self`'s frame) the knuckles of a strike go to, and the outward normal of what they land on (`out[o+3..o+5]`), read from `posed` (the partner
 * as it stands now) or, for a miss, from the partner's opening pose. The side of a hook's jaw (or ribs) is the side of the partner that faces the fist.
 */
const strikeTarget = (contact: StrikeContact, all: readonly Participant[], posed: readonly PosedSkeleton[], out: Float64Array, o: number): HandSide => {
  const self = all[contact.who]!
  const on = all[contact.on]!
  // the knuckles' skin: the radius the knuckle point keeps out of a partner with (`radiiOf`), and the margin
  const skin = self.radii[handPoint(contact.hand) + strikeLeadOf(contact)]! + STRIKE_SKIN
  if (contact.outcome === 'block') {
    const guard = contact.guard ?? { hand: contact.hand === 'right' ? 'left' : 'right', part: 'glove' as const }
    const shoulder = self.skeleton.index.get(`shoulder${sideLetter(contact.hand)}`)!
    placeToWorld(self.placement, self.skeleton.reference[shoulder * 3]!, self.skeleton.reference[shoulder * 3 + 1]!, self.skeleton.reference[shoulder * 3 + 2]!, W, 0)
    worldToPlace(on.placement, W[0]!, W[1]!, W[2]!, W, 3)
    strikeGuardPointOf(on.skeleton, posed[contact.on]!, guard, W[3]!, W[4]!, W[5]!, skin, S)
  } else {
    // which side of the partner faces the fist: the hand's own side (its body's x, outward) seen from the partner
    directionToWorld(self.placement, -palmFacing(contact.hand), 0, 0, W, 0)
    directionToPlace(on.placement, W[0]!, 0, W[2]!, W, 3)
    const side = Math.sign(W[3]!) || 1
    strikeLandingOf(self.skeleton, on.shell, contact.outcome === 'miss' ? on.opening : posed[contact.on]!, contact.target, side, skin, S)
  }
  // the whole fist out of what it lands on (a dodged strike goes to the line, whatever stands there now)
  if (contact.outcome !== 'miss' && posed[contact.who] && posed[contact.on]) standOff(self, contact.hand, posed[contact.who]!, on, posed[contact.on]!, contact.with === 'palm', contact.outcome === 'block' ? undefined : TORSO_AND_HEAD)
  placeToWorld(on.placement, S[0]!, S[1]!, S[2]!, W, 0)
  worldToPlace(self.placement, W[0]!, W[1]!, W[2]!, out, o)
  directionToWorld(on.placement, S[3]!, S[4]!, S[5]!, W, 0)
  directionToPlace(self.placement, W[0]!, W[1]!, W[2]!, out, o + 3)
  return contact.hand
}

/** The height a meet contact's hands meet at: between the two bodies' elbow joints at rest (read on the skeleton, not from the measures), plus the contact's lift. */
/** Shoulder to fingertip, metres. */
const armOf = (p: Participant): number => p.skeleton.measures.upperArm + p.skeleton.measures.forearm + p.skeleton.measures.handLength

export const meetHeightOf = (contact: MeetContact, all: readonly Participant[]): number => {
  const elbow = (p: Participant): number => p.skeleton.reference[p.skeleton.index.get('elbowR')! * 3 + 1]!
  // between the two elbows, each body's share of the way in proportion to its arm, as along the floor (`meetTargets`): the shorter arm reaches less of the height too
  const a = all[contact.who[0]]!
  const b = all[contact.who[1]]!
  const share = armOf(a) / (armOf(a) + armOf(b))
  return elbow(a) + share * (elbow(b) - elbow(a)) + contact.lift
}

const meetTargets = (contact: MeetContact, who: number, t: number, all: readonly Participant[], out: Float64Array, o: number): HandSide | null => {
  const k = contact.who.indexOf(who)
  if (k < 0) return null
  const self = all[who]!
  const other = all[contact.who[1 - k]!]!
  const side = contact.hands[k]!
  const hand = self.hands[side]
  let y = meetHeightOf(contact, all)
  if (contact.pump && t > contact.window.hold && t < contact.window.release) y += contact.pump.amplitude * Math.sin((2 * Math.PI * (t - contact.window.hold)) / contact.pump.period)
  // the meeting point between the two axes, each body's share of the way in proportion to its arm (a child's short arm reaches less of it than an adult's), in this body's
  // frame; the fingers point at the partner, the palm faces the other palm
  const share = armOf(self) / (armOf(self) + armOf(other))
  worldToPlace(self.placement, self.placement.x + share * (other.placement.x - self.placement.x), y, self.placement.z + share * (other.placement.z - self.placement.z), W, 0)
  worldToPlace(self.placement, other.placement.x, 0, other.placement.z, W, 3)
  const l = Math.hypot(W[3]!, W[5]!)
  const hx = W[3]! / l, hz = W[5]! / l
  // up x fingers is the body's left of the fingers: the right palm faces it, the left palm the other way
  const nx = palmFacing(side) * hz, nz = -palmFacing(side) * hx
  // the fingers toward the partner, tilted down; the webs meet at the meeting point, so the palm centre is behind it along the hand by most of the palm's half length
  const tilt = (contact.tilt * Math.PI) / 180
  const fx = hx * Math.cos(tilt), fy = -Math.sin(tilt), fz = hz * Math.cos(tilt)
  const back = 0.75 * Math.hypot(hand.knuckle[0] - hand.palm[0], hand.knuckle[1] - hand.palm[1], hand.knuckle[2] - hand.palm[2])
  const half = hand.thickness / 2
  T[0] = W[0]! - nx * half - fx * back
  T[1] = y - fy * back
  T[2] = W[2]! - nz * half - fz * back
  T[3] = fx
  T[4] = fy
  T[5] = fz
  T[6] = nx
  T[7] = 0
  T[8] = nz
  handTargets(hand, side, T.subarray(0, 3), T.subarray(3, 6), T.subarray(6, 9), out, o)
  return side
}

/** Where on the partner's back a place contact's hand rests (S11 for `overUnder`, see `PlaceContact`). */
export const levelOf = (contact: PlaceContact, all: readonly { readonly skeleton: Skeleton }[]): 'upper' | 'middle' | 'shoulders' | 'waist' => {
  if (contact.level !== 'overUnder') return contact.level
  const self = all[contact.who]!.skeleton.measures.shoulderHeight
  const on = all[contact.on]!.skeleton.measures.shoulderHeight
  // far apart in height the embrace is neck-waist (S11): the taller's arms over the shorter's shoulders, the shorter's around the taller's waist; near in height it is
  // criss-cross (S11): each body's right arm over the partner's left shoulder onto the upper back, its left arm under the partner's right arm onto the lower ribs, so the
  // arm that goes over always meets one that goes under
  if (Math.abs(self - on) >= NECK_WAIST_FROM) return self > on ? 'shoulders' : 'waist'
  return contact.hand === 'right' ? 'upper' : 'middle'
}
/** The back height of a place contact on body `on`, the reference height of a level of its torso (`backPoint` poses it with the spine that carries it). */
export const placeHeightOf = (contact: PlaceContact, all: readonly Participant[]): number => {
  const torso = all[contact.on]!.skeleton.measures.sections.torso
  const level = levelOf(contact, all)
  return level === 'upper' ? torso.chest.height + 0.5 * (torso.shoulders.height - torso.chest.height)
    : level === 'shoulders' ? torso.chest.height + NECK_WAIST_HIGH * (torso.shoulders.height - torso.chest.height)
    : level === 'waist' ? torso.waist.height
    : torso.underbust.height
}
/**
 * The difference of shoulder heights from which an embrace is neck-waist rather than the arms at near heights, metres (declared estimate: S11 describes the two styles, not the
 * height at which people pick one), and how high between the chest and the shoulders the taller one's hands rest in it (declared: the top of the shoulder blades).
 */
const NECK_WAIST_FROM = 0.15
const NECK_WAIST_HIGH = 0.85

/** A hand on a back goes around the partner no farther than this share of the arm's length, along the partner's side (declared: the arm bent around it, never straight). */
const AROUND_REACH = 0.85
const A = new Float64Array(6)
/**
 * How far from the spine (a share of the back's half breadth) a hand of a place contact rests: the declared `across`, or nearer the partner's side when the arm is too short to
 * reach so far around (a broad partner, a short arm). Read on the two bodies standing at rest at their places, so the staging and the check agree on it.
 */
export const acrossOf = (contact: PlaceContact, all: readonly Participant[], posed?: readonly PosedSkeleton[]): number => {
  const self = all[contact.who]!
  const on = all[contact.on]!
  const m = self.skeleton.measures
  const reach = AROUND_REACH * (m.upperArm + m.forearm + m.handLength / 2)
  if (posed) return acrossPosed(contact, all, posed, reach)
  const shoulder = self.skeleton.index.get(`shoulder${sideLetter(contact.hand)}`)!
  const ref = self.skeleton.reference
  placeToWorld(self.placement, ref[shoulder * 3]!, ref[shoulder * 3 + 1]!, ref[shoulder * 3 + 2]!, A, 0)
  worldToPlace(on.placement, A[0]!, A[1]!, A[2]!, A, 3)
  const height = placeHeightOf(contact, all)
  const level = on.skeleton.measures.sections.torso
  // the partner's back at that height, at rest: the torso level nearest it
  let nearest = level.chest
  for (const id of ['shoulders', 'chest', 'underbust', 'waist', 'iliacCrest'] as const) if (Math.abs(level[id].height - height) < Math.abs(nearest.height - height)) nearest = level[id]
  const a = nearest.breadth / 2
  const b = nearest.depth / 2
  const cz = (nearest.front - nearest.back) / 2
  // the arm goes to the partner's side (across 1, the ellipse's widest point) and around the back along it: the path is the straight line to the side plus the arc from there
  const sideX = Math.sign(A[3]!) * a
  const toSide = Math.hypot(A[3]! - sideX, A[4]! - height, A[5]! - cz)
  const pointAt = (across: number): [number, number] => [Math.sign(A[3]!) * across * a, cz - b * Math.sqrt(Math.max(0, 1 - across * across))]
  for (let across = contact.across; across < 1; across += 0.05) {
    let arc = 0
    let [px, pz] = pointAt(across)
    for (let k = across + 0.01; k <= 1.0001; k += 0.01) {
      const [qx, qz] = pointAt(Math.min(1, k))
      arc += Math.hypot(qx - px, qz - pz)
      px = qx
      pz = qz
    }
    if (toSide + arc <= reach) return across
  }
  return 1
}

const ACROSS_W = new Float64Array(12)
/**
 * `acrossOf` on the two bodies as posed (the partner bent to the other, the shoulder where the gesture put it): the path of the hand is the straight line from the shoulder to
 * the partner's side at the contact's height and the arc of the posed back from there, in steps of a twentieth of the half breadth.
 */
const acrossPosed = (contact: PlaceContact, all: readonly Participant[], posed: readonly PosedSkeleton[], reach: number): number => {
  const self = all[contact.who]!
  const on = all[contact.on]!
  const shoulder = self.skeleton.index.get(`shoulder${sideLetter(contact.hand)}`)!
  const p = posed[contact.who]!.position
  placeToWorld(self.placement, p[shoulder * 3]!, p[shoulder * 3 + 1]!, p[shoulder * 3 + 2]!, ACROSS_W, 0)
  worldToPlace(on.placement, ACROSS_W[0]!, ACROSS_W[1]!, ACROSS_W[2]!, ACROSS_W, 0)
  const sign = Math.sign(ACROSS_W[0]!) || 1
  const height = placeHeightOf(contact, all)
  backPoint(on.shell, posed[contact.on]!, height, sign, ACROSS_W.subarray(3, 9))
  let path = Math.hypot(ACROSS_W[0]! - ACROSS_W[3]!, ACROSS_W[1]! - ACROSS_W[4]!, ACROSS_W[2]! - ACROSS_W[5]!)
  let px = ACROSS_W[3]!, py = ACROSS_W[4]!, pz = ACROSS_W[5]!
  let best = 1
  for (let k = 19; k >= 0; k--) {
    const across = Math.max(contact.across, k / 20)
    backPoint(on.shell, posed[contact.on]!, height, sign * across, ACROSS_W.subarray(6, 12))
    path += Math.hypot(ACROSS_W[6]! - px, ACROSS_W[7]! - py, ACROSS_W[8]! - pz)
    px = ACROSS_W[6]!
    py = ACROSS_W[7]!
    pz = ACROSS_W[8]!
    if (path > reach) break
    best = across
    if (across <= contact.across) break
  }
  return best
}

const VIA = new Float64Array(6)
const VIA_FRAME = new Float64Array(6)
const VIA_POINTS = new Float64Array(9)
/** Whether the waypoint is over the partner's shoulder (`[0]` 1): there the palm faces down and the fingers point out along the shoulder; beside the partner they point on. */
const VIA_OVER = new Uint8Array(1)
/** How far outside the partner's side the hand passes on its way around, metres (declared: a forearm's breadth and a margin). */
const AROUND_CLEAR = 0.08
/** How far off the back a hand of a place contact comes before it lands flat on it and after it lifts off, metres (declared: the fingers clear the back's curve). */
const PLACE_LIFT = 0.05
/** Where across the shoulders' level an arm that goes over the partner's shoulder passes, a share of the half breadth (declared: over the shoulder blade, inside the deltoid). */
const OVER_ACROSS = 0.7
/**
 * Where the palm of a place contact's hand passes on its way to the back: beside the partner's side at the contact's height, `AROUND_CLEAR` out, in the hand's body frame (`out[0..2]`).
 * True for a place contact (always).
 */
const aroundOf = (contact: PlaceContact, all: readonly Participant[], posed: readonly PosedSkeleton[], out: Float64Array): boolean => {
  const self = all[contact.who]!
  const on = all[contact.on]!
  directionToWorld(self.placement, -palmFacing(contact.hand), 0, 0, W, 0)
  directionToPlace(on.placement, W[0]!, 0, W[2]!, W, 3)
  const level = levelOf(contact, all)
  VIA_OVER[0] = 0
  if (level === 'upper' || level === 'shoulders') {
    // an arm that goes over the partner's shoulder comes and goes over it, above the shoulder on that side (never through the partner's arm under it at the side)
    // and behind its top: the back at the shoulders' level toward that side, out of it and up by the upper arm's half breadth and the clearance
    const torso = on.skeleton.measures.sections.torso
    const above = on.skeleton.measures.sections.upperArm.proximal.breadth / 2 + AROUND_CLEAR
    backPoint(on.shell, posed[contact.on]!, torso.shoulders.height, Math.sign(W[3]!) * OVER_ACROSS, out)
    out[0] = out[0]! + out[3]! * AROUND_CLEAR
    out[1] = out[1]! + above
    out[2] = out[2]! + out[5]! * AROUND_CLEAR
    out[3] = Math.sign(W[3]!)
    out[4] = 0
    out[5] = 0
    VIA_OVER[0] = 1
    placeToWorld(on.placement, out[0]!, out[1]!, out[2]!, W, 0)
  } else {
    backPoint(on.shell, posed[contact.on]!, placeHeightOf(contact, all), Math.sign(W[3]!), out)
    placeToWorld(on.placement, out[0]! + out[3]! * AROUND_CLEAR, out[1]! + out[4]! * AROUND_CLEAR, out[2]! + out[5]! * AROUND_CLEAR, W, 0)
  }
  // the side's outward normal, into this body's frame (`out[3..5]`)
  directionToWorld(on.placement, out[3]!, out[4]!, out[5]!, W, 3)
  worldToPlace(self.placement, W[0]!, W[1]!, W[2]!, out, 0)
  directionToPlace(self.placement, W[3]!, W[4]!, W[5]!, out, 3)
  return true
}

const placeTargets = (contact: PlaceContact, _t: number, all: readonly Participant[], posed: readonly PosedSkeleton[], out: Float64Array, o: number): HandSide => {
  const self = all[contact.who]!
  const on = all[contact.on]!
  const side = contact.hand
  const hand = self.hands[side]
  // which side of the partner's back this hand lands on: the hand's own side (its body's x, outward) seen from the partner
  directionToWorld(self.placement, -palmFacing(side), 0, 0, W, 0)
  directionToPlace(on.placement, W[0]!, 0, W[2]!, W, 3)
  const across = Math.sign(W[3]!) * acrossOf(contact, all, posed)
  backPoint(on.shell, posed[contact.on]!, placeHeightOf(contact, all), across, W)
  // into the world, then into this body's frame: the palm a half thickness out of the back, facing into it
  const P = new Float64Array(3)
  placeToWorld(on.placement, W[0]!, W[1]!, W[2]!, P, 0)
  worldToPlace(self.placement, P[0]!, P[1]!, P[2]!, P, 0)
  directionToWorld(on.placement, W[3]!, W[4]!, W[5]!, T, 6)
  directionToPlace(self.placement, T[6]!, T[7]!, T[8]!, T, 6)
  // the palm's skin just past the margin the arm keeps off the partner
  const half = hand.thickness / 2 + AVOID_MARGIN + 0.001
  T[0] = P[0]! + T[6]! * half
  T[1] = P[1]! + T[7]! * half
  T[2] = P[2]! + T[8]! * half
  // the fingers toward the spine, along the back: the partner's axis at that height, less its part along the normal
  placeToWorld(on.placement, 0, T[1]!, 0, W, 0)
  worldToPlace(self.placement, W[0]!, W[1]!, W[2]!, W, 0)
  let gx = W[0]! - T[0]!, gy = 0.15 * Math.hypot(W[0]! - T[0]!, W[2]! - T[2]!), gz = W[2]! - T[2]!
  const d = gx * T[6]! + gy * T[7]! + gz * T[8]!
  gx -= d * T[6]!
  gy -= d * T[7]!
  gz -= d * T[8]!
  T[3] = gx
  T[4] = gy
  T[5] = gz
  // the palm faces into the back
  T[6] = -T[6]!
  T[7] = -T[7]!
  T[8] = -T[8]!
  handTargets(hand, side, T.subarray(0, 3), T.subarray(3, 6), T.subarray(6, 9), out, o)
  return side
}

const aimTargets = (contact: AimContact, t: number, all: readonly Participant[], out: Float64Array, o: number): HandSide => {
  const self = all[contact.who]!
  const side = contact.hand
  const hand = self.hands[side]
  const m = self.skeleton.measures
  const shoulder = self.skeleton.index.get(`shoulder${sideLetter(side)}`)!
  const outward = -palmFacing(side)
  // the offsets are fractions of this body's own arm (shoulder to wrist), so a short arm is never asked for a spot beyond its reach
  const arm = m.upperArm + m.forearm
  let sway = 0
  let roll = 0
  if (contact.sway && t > contact.window.hold && t < contact.window.release) {
    const phase = Math.sin((2 * Math.PI * (t - contact.window.hold)) / contact.sway.period)
    sway = contact.sway.amplitude * arm * phase
    roll = ((contact.sway.roll * Math.PI) / 180) * phase
  }
  // the partner's direction, horizontal, in this body's frame
  const toward = all[contact.toward]!
  worldToPlace(self.placement, toward.placement.x, 0, toward.placement.z, W, 0)
  const l = Math.hypot(W[0]!, W[2]!)
  const px = W[0]! / l, pz = W[2]! / l
  T[0] = self.skeleton.reference[shoulder * 3]! + outward * (contact.side * arm + sway) * pz + contact.forward * arm * px
  // above the shoulder joint as the skeleton has it (the glenohumeral centre, below the acromion's height of the measures), as its x and z
  T[1] = self.skeleton.reference[shoulder * 3 + 1]! + contact.up * arm
  T[2] = self.skeleton.reference[shoulder * 3 + 2]! - outward * (contact.side * arm + sway) * px + contact.forward * arm * pz
  // fingers up, rolled about the partner direction; the palm to the partner
  T[3] = Math.sin(roll) * outward * pz
  T[4] = Math.cos(roll)
  T[5] = -Math.sin(roll) * outward * px
  T[6] = px
  T[7] = 0
  T[8] = pz
  handTargets(hand, side, T.subarray(0, 3), T.subarray(3, 6), T.subarray(6, 9), out, o)
  return side
}

// ---- staging ------------------------------------------------------------------------------------------------------------------------------------------------------------

export type StagedInteraction = {
  readonly interaction: BodyInteraction
  readonly participants: readonly Participant[]
  /** Between the facing axes, metres. */
  readonly distance: number
  /** One animation per participant, in the participants' order: the role's gesture with the contacts solved and the gaze turned, sampled into keys. */
  readonly animations: readonly BodyAnimation[]
  readonly compiled: readonly CompiledSequence[]
  /** Each role's gesture keys, before the contacts were solved (what the bodies are placed by): `stagedKeysOf` carries them so `stagedInteractionOf` need not make them again. */
  readonly gestures: readonly (readonly SequenceKey[])[]
}

/** A hand meeting another half way stays this share of its length off each body's front (declared: the hand and the partner's crossing it). */
const HAND_CLEAR = 0.6

/** Samples a second the staging solves the contacts and the gaze at (between them the keys interpolate). */
export const STAGE_RATE = 15
/** How much the turn of a striking fist (its palm and palm-normal points) weighs against its knuckles' place (declared). */
const STRIKE_TURN_WEIGHT = 0.3
/** Samples a second the staging solves a strike at, from its throw to its way back (a fist moves 5 to 10 m/s, a hit head snaps back within a tenth of a second). */
const STRIKE_RATE = 60
const NAME_OF_SLOT = new WeakMap<Skeleton, string[]>()
/** The `joint.axis` name of every pose slot of a skeleton (cached). */
export const slotNamesOf = (skeleton: Skeleton): string[] => {
  let names = NAME_OF_SLOT.get(skeleton)
  if (!names) {
    names = new Array<string>(skeleton.poseSize).fill('')
    skeleton.defs.forEach((def, i) => def.axes.forEach((axis, k) => (names![skeleton.slot[i]! + k] = `${def.id}.${axis.name}`)))
    NAME_OF_SLOT.set(skeleton, names)
  }
  return names
}

/** How deep each point of the arms' skin lies in the trunk in the reference pose (`armTrunkDepths`), what a posed arm's same point may press. */
const restTrunkOf = (skeleton: Skeleton, shell: BodyShell): Float64Array => {
  const rest = createPosedSkeleton(skeleton)
  poseSkeleton(skeleton, createPose(skeleton), rest)
  const out = new Float64Array(armTrunkSamples(shell))
  armTrunkDepths(shell, rest, out)
  return out
}

/**
 * The skin radius of the reach points that lie on a capsule of the shell's arm (upper arm along its length, elbow, forearm middle, wrist, palm), read from the capsule at that point so
 * the solver keeps out of the trunk exactly the skin the check reads; 0 for the points the shell has no capsule for (fingers, thumbs, the hand's edges).
 */
const selfRadiiOf = (shell: BodyShell, count: number): Float64Array => {
  const out = new Float64Array(count)
  const { capsules } = shell
  // capsules: upper arm L, R, forearm L, R, hand L, R (`ARM_SEGMENTS`)
  const radiusAt = (capsule: number, u: number): number => capsules[capsule * 4 + 2]! + (capsules[capsule * 4 + 3]! - capsules[capsule * 4 + 2]!) * u
  for (const side of ['right', 'left'] as const) {
    const o = side === 'right' ? 1 : 0
    const hand = handPoint(side)
    out[hand] = radiusAt(4 + o, 0)
    out[hand + 1] = radiusAt(4 + o, 1)
    const arm = side === 'right' ? 6 : 9
    out[arm] = radiusAt(o, 1)
    out[arm + 1] = radiusAt(2 + o, 0.5)
    out[side === 'right' ? 16 : 19] = radiusAt(2 + o, 1)
    for (const [k, point] of upperArmPoints(side).entries()) out[point] = radiusAt(o, (k + 1) / (UPPER_ARM_POINTS + 1))
  }
  return out
}

/** How deep each reach point's skin lies in the trunk in the reference pose, metres. */
const restPointsOf = (skeleton: Skeleton, shell: BodyShell, points: readonly ReachPoint[], radii: Float64Array): Float64Array => {
  const solver = createReachSolver(skeleton, [], points)
  const at = new Float64Array(points.length * 3)
  solver.pointsOf(createPose(skeleton), at)
  return Float64Array.from(points, (_, k) => radii[k]! > 0 ? depthIn(shell, solver.posed, at[k * 3]!, at[k * 3 + 1]!, at[k * 3 + 2]!, TRUNK_ONLY, radii[k]!) : 0)
}

const participantOf = (skeleton: Skeleton, placement: Placement, opening: PosedSkeleton): Participant => {
  const shell = bodyShellOf(skeleton)
  const points = pointsOf(skeleton)
  const radii = radiiOf(skeleton)
  const selfRadii = selfRadiiOf(shell, points.length)
  return {
    skeleton,
    shell,
    placement,
    hands: { right: handGeometryOf(skeleton, 'right'), left: handGeometryOf(skeleton, 'left') },
    points,
    radii,
    restTrunk: restTrunkOf(skeleton, shell),
    selfRadii,
    restPoints: restPointsOf(skeleton, shell, points, selfRadii),
    opening,
  }
}
/** The body at the start of its gesture. */
const openingOf = (skeleton: Skeleton, gesture: CompiledSequence): PosedSkeleton => {
  const pose = createPose(skeleton)
  const posed = createPosedSkeleton(skeleton)
  samplePose(gesture, 0, pose)
  poseSkeleton(skeleton, pose, posed)
  return posed
}

/**
 * How far a strike's arm stays short of its reach in the gesture at the contact (declared: a punch lands with the elbow still bent and drives through the target, the arm
 * reaching on as the struck head or trunk gives way): the bodies stand where the fist's reach at its contact in the gesture, times this share, meets the target.
 */
const REACH_SHARE = 0.85
/** The distance at which the first strike contact's fist, at its hold in the attacker's gesture, reaches its target on the partner standing in its opening pose. */
const strikeDistanceOf = (strike: StrikeContact, skeletons: readonly Skeleton[], gesture: readonly CompiledSequence[], openings?: readonly PosedSkeleton[]): number => {
  const placements = ringPlacements(2, 1)
  const all = skeletons.map((skeleton, i) => participantOf(skeleton, placements[i]!, openings?.[i] ?? openingOf(skeleton, gesture[i]!)))
  const self = all[strike.who]!
  const pose = createPose(self.skeleton)
  samplePose(gesture[strike.who]!, strike.window.hold, pose)
  const points = new Float64Array(self.points.length * 3)
  createReachSolver(self.skeleton, [], self.points).pointsOf(pose, points)
  const posed = createPosedSkeleton(self.skeleton)
  poseSkeleton(self.skeleton, pose, posed)
  const shoulder = self.skeleton.index.get(`shoulder${sideLetter(strike.hand)}`)!
  const k = (handPoint(strike.hand) + strikeLeadOf(strike)) * 3
  const sx = posed.position[shoulder * 3]!, sy = posed.position[shoulder * 3 + 1]!, sz = posed.position[shoulder * 3 + 2]!
  const reach = REACH_SHARE * Math.hypot(points[k]! - sx, points[k + 1]! - sy, points[k + 2]! - sz)
  // the target in the partner's frame (any placement facing it gives the same: the ring's two places face each other on z)
  const miss: StrikeContact = { ...strike, outcome: 'miss' }
  const target = new Float64Array(3)
  strikeTarget(miss, all, [], target, 0)
  worldToPlace(all[strike.on]!.placement, ...placeToWorldOf(self.placement, target), W, 0)
  // in the attacker's frame at distance D the target is at (-x, y, D - z): the D where it is `reach` from the shoulder, the far root
  const lateral = (-W[0]! - sx) ** 2 + (W[1]! - sy) ** 2
  return W[2]! + sz + Math.sqrt(Math.max(0, reach * reach - lateral))
}
const placeToWorldOf = (p: Placement, at: Float64Array): [number, number, number] => {
  placeToWorld(p, at[0]!, at[1]!, at[2]!, W, 3)
  return [W[3]!, W[4]!, W[5]!]
}

/** The distance the interaction declares for these bodies, read from their gesture poses (`gesture[i]` compiled for body `i`; a strike reads the opening poses when given). */
const distanceOf = (interaction: BodyInteraction, skeletons: readonly Skeleton[], gesture: readonly CompiledSequence[], openings?: readonly PosedSkeleton[]): number => {
  // the profiles of the two first bodies at every key time: the closest they may stand
  const shells = skeletons.map(bodyShellOf)
  const posed = skeletons.map(createPosedSkeleton)
  const pose = skeletons.map(createPose)
  const profiles = skeletons.map(() => new Float64Array(PROFILE_BINS))
  const times = new Set<number>()
  for (const g of gesture) for (const t of g.times) times.add(t)
  // and between the keys, where a bend and its root interpolate
  for (let t = 0; t <= interaction.duration; t += 0.1) times.add(t)
  let touching = 0
  // two bodies that face each other in a guard (a duel) start with their guards' arms out of each other too (the strike's own arm reaches in later, as declared)
  const arms = interaction.distance.kind === 'strike'
  for (const t of times) {
    for (let i = 0; i < 2; i++) {
      samplePose(gesture[i]!, t, pose[i]!)
      poseSkeleton(skeletons[i]!, pose[i]!, posed[i]!)
      frontProfile(shells[i]!, posed[i]!, profiles[i]!, arms && t === 0)
    }
    touching = Math.max(touching, touchingDistance(profiles[0]!, profiles[1]!, 0))
  }
  const d = interaction.distance
  if (d.kind === 'touching') return touching + d.gap
  if (d.kind === 'strike') {
    const strike = interaction.contacts.find((c): c is StrikeContact => c.kind === 'strike')
    if (!strike) return touching + d.gap
    const reach = strikeDistanceOf(strike, skeletons, gesture, openings)
    // a blow of the two hands lands its palms where the arms reach: the gap past the touching distance is what the reach leaves over, at most `d.gap`, whatever the pair (a child's arms)
    if (d.fitGap) return Math.max(reach, touching + Math.min(d.gap, Math.max(0, reach - touching)))
    return Math.max(reach, touching + d.gap)
  }
  if (d.kind === 'proxemic') return Math.max(d.metres, touching + 0.1)
  // reach: how far in front of its axis each body's meeting palm is at the hold of the first meet contact, in its gesture pose
  const meet = interaction.contacts.find((c): c is MeetContact => c.kind === 'meet')
  if (!meet) return touching + 0.1
  let reach = 0
  // and never so close that a hand, half way, comes nearer than most of its length to either body's front at the meeting height (two full bellies keep the hands off them)
  const height = (meetHeightOf(meet, skeletons.map((skeleton) => ({ skeleton }) as Participant)) / PROFILE_BIN) | 0
  let front = 0
  for (let k = 0; k < 2; k++) {
    const i = meet.who[k]!
    samplePose(gesture[i]!, meet.window.hold, pose[i]!)
    poseSkeleton(skeletons[i]!, pose[i]!, posed[i]!)
    frontProfile(shells[i]!, posed[i]!, profiles[i]!)
    let here = -Infinity
    for (let bin = Math.max(0, height - 2); bin <= height + 2; bin++) here = Math.max(here, profiles[i]![bin]!)
    front = Math.max(front, here + HAND_CLEAR * skeletons[i]!.measures.handLength)
  }
  for (let k = 0; k < 2; k++) {
    const i = meet.who[k]!
    const skeleton = skeletons[i]!
    samplePose(gesture[i]!, meet.window.hold, pose[i]!)
    const points = pointsOf(skeleton)
    const solver = createReachSolver(skeleton, [], points)
    const out = new Float64Array(points.length * 3)
    solver.pointsOf(pose[i]!, out)
    reach += out[handPoint(meet.hands[k]!) * 3 + 2]!
  }
  return Math.max(reach, 2 * front, touching + 0.1)
}

/** Each role's keys and its gesture (the role's own animation, before any contact is solved), in role order. */
/** Each role's gesture keys for these bodies (`role.keys`: the heavy part, a planted strike solves its legs) and compiled; `known` takes keys made before for bodies of the same measures. */
const gesturesOf = (interaction: BodyInteraction, skeletons: readonly Skeleton[], known?: readonly (readonly SequenceKey[])[]): { roleKeys: (readonly SequenceKey[])[]; gesture: CompiledSequence[] } => {
  if (skeletons.length !== interaction.roles.length) throw new Error(`interaction ${interaction.id}: ${interaction.roles.length} roles, ${skeletons.length} bodies`)
  const count = skeletons.length
  const roleKeys = interaction.roles.map((role, i) => known?.[i] ?? role.keys(skeletons[i]!, skeletons[(i + 1) % count]!))
  const gesture = roleKeys.map((keys, i) => compileSequence(skeletons[i]!, { id: `${interaction.id}.${interaction.roles[i]!.id}`, name: interaction.name, duration: interaction.duration, keys }))
  return { roleKeys, gesture }
}

/** The distance between the axes these bodies stand at for this interaction (what `stageInteraction` places them at), without solving any contact. */
export function interactionDistance(interaction: BodyInteraction, skeletons: readonly Skeleton[]): number {
  return distanceOf(interaction, skeletons, gesturesOf(interaction, skeletons).gesture)
}

/**
 * Stages an interaction for these bodies (one per role, in role order): places them, plays each role's gesture, solves every contact against the partner's posed body at
 * `STAGE_RATE` samples a second (and at every key), turns the heads to the partners' eyes, and returns one ordinary animation per body. Done once when the bodies are
 * chosen; playing it is `samplePose` and `poseSkeleton`, as any animation of the catalogue (nothing allocated per frame).
 */
export function stageInteraction(interaction: BodyInteraction, skeletons: readonly Skeleton[], distanceOverride?: number): StagedInteraction {
  const count = skeletons.length
  const { roleKeys, gesture } = gesturesOf(interaction, skeletons)
  const place = (distance: number): Participant[] => placeParticipants(interaction, skeletons, gesture, distance)
  // `distanceOverride`: the bodies stand where the caller keeps them (a panel of actions played on the same two bodies, none walking in or away), the contacts solved from there
  let distance = distanceOverride ?? distanceOf(interaction, skeletons, gesture)
  let all = place(distance)
  // a strike's reach is read again from the openings as they look at each other
  if (distanceOverride === undefined && interaction.distance.kind === 'strike') {
    distance = distanceOf(interaction, skeletons, gesture, all.map((p) => p.opening))
    all = place(distance)
  }
  // a body with no hand in any contact plays its gesture as it is: its arms are where they will be, and a reaching hand keeps out of them too
  const final = skeletons.map((_, i) => !interaction.contacts.some((c) => (c.kind === 'meet' ? c.who.includes(i) : c.who === i)))
  // a fight: every arm keeps out of the other body outside its contacts too (see the solve)
  const strikes = interaction.contacts.some((c) => c.kind === 'strike')

  // the sample times: every key of every role, and STAGE_RATE a second over the whole duration (the gaze and the contacts move between keys)
  const times = new Set<number>()
  for (const keys of roleKeys) for (const k of keys) times.add(k.t)
  const samples = Math.ceil(interaction.duration * STAGE_RATE)
  for (let k = 0; k <= samples; k++) times.add(Math.round(((k / samples) * interaction.duration) * 1e6) / 1e6)
  // the hands sweep around a partner while a contact comes and goes: twice the rate there
  for (const contact of interaction.contacts) {
    for (const [from, to] of [
      [contact.window.reach, contact.window.hold],
      [contact.window.release, contact.window.end],
    ] as const) {
      const n = Math.ceil((to - from) * STAGE_RATE * 2)
      for (let k = 0; k <= n; k++) times.add(Math.round((from + ((to - from) * k) / n) * 1e6) / 1e6)
    }
  }
  // a strike lands on a body that moves under it (a head snaps back): its whole window is solved `STRIKE_RATE` a second
  for (const contact of interaction.contacts) {
    if (contact.kind !== 'strike') continue
    const { reach, end } = contact.window
    const n = Math.ceil((end - reach) * STRIKE_RATE)
    for (let k = 0; k <= n; k++) times.add(Math.round((reach + ((end - reach) * k) / n) * 1e6) / 1e6)
  }
  // a contact that moves on its own (a wave's sway, a handshake's pumps) is solved a twelfth of its period apart while it holds
  for (const contact of interaction.contacts) {
    const period = contact.kind === 'meet' ? contact.pump?.period : contact.kind === 'aim' ? contact.sway?.period : undefined
    if (!period) continue
    const { reach, end } = contact.window
    const n = Math.ceil(((end - reach) * 12) / period)
    for (let k = 0; k <= n; k++) times.add(Math.round((reach + ((end - reach) * k) / n) * 1e6) / 1e6)
  }
  const sorted = [...times].filter((t) => t >= 0 && t <= interaction.duration).sort((a, b) => a - b)

  const gesturePose = skeletons.map(createPose)
  const gesturePosed = skeletons.map(createPosedSkeleton)
  const solvedPosed = skeletons.map(createPosedSkeleton)
  const solvedNow = new Uint8Array(count)
  const current: PosedSkeleton[] = [...gesturePosed]
  const solved = skeletons.map(createPose)
  const previousDelta = skeletons.map(createPose)
  // the share of its flexion each finger chain closed to at the sample before (`fitFingers`)
  const fingerShares = new Map<string, number>()
  const lids = new Float64Array(count)
  const solvers = all.map((p) => {
    const make = (sides: readonly HandSide[], trunk: readonly string[] = TRUNK_SLOTS, avoid = ARM_POINTS, wrist = true): ReachSolver => {
      const slots = [...sides.flatMap((side) => ARM_SLOTS(sideLetter(side)).filter((slot) => wrist || !slot.startsWith('wrist'))), ...trunk]
      return createReachSolver(p.skeleton, slots, p.points, sides.flatMap((side) => avoid[side]))
    }
    return { right: make(['right']), left: make(['left']), both: make(['right', 'left']), strikeRight: make(['right'], STRIKE_TRUNK_SLOTS, STRIKE_POINTS, false), strikeLeft: make(['left'], STRIKE_TRUNK_SLOTS, STRIKE_POINTS, false),
      // a two-handed strike (the shove's palms) keeps both whole hands out of the partner too, fingers included (with the arms' points alone they went 2 to 4 cm into the struck
      // chest and the guarding arms); its wrists stay free, the palms turning flat onto the chest
      strikeBoth: make(['right', 'left'], TRUNK_SLOTS, STRIKE_POINTS),
      // an arm kept out of the other body in a fight, outside any contact: the arm alone moves (the trunk, the wrist and the fingers stay the gesture's)
      keepRight: make(['right'], TRUNK_SLOTS, STRIKE_POINTS, false),
      keepLeft: make(['left'], TRUNK_SLOTS, STRIKE_POINTS, false),
      keepBoth: make(['right', 'left'], TRUNK_SLOTS, STRIKE_POINTS, false) }
  })
  const targets = new Float64Array(all[0]!.points.length * 3 * 4)
  const weights = new Float64Array(64)
  const keysOut: SequenceKey[][] = skeletons.map(() => [])
  const labelAt = (keys: readonly SequenceKey[], t: number): string | undefined => keys.find((k) => Math.abs(k.t - t) < 1e-9 && k.label !== undefined)?.label
  const scratch = new Float64Array(all[0]!.points.length * 3 * 4)
  // each strike's fist in its gesture at the contact: the path the staging moves onto the target
  const strikeHolds = new Map<InteractionContact, Float64Array>()
  for (const contact of interaction.contacts) {
    if (contact.kind !== 'strike') continue
    const pose = createPose(skeletons[contact.who]!)
    samplePose(gesture[contact.who]!, contact.window.hold, pose)
    const at = new Float64Array(all[contact.who]!.points.length * 3)
    solvers[contact.who]!.both.pointsOf(pose, at)
    strikeHolds.set(contact, at)
  }

  for (const t of sorted) {
    for (let i = 0; i < count; i++) {
      lids[i] = samplePose(gesture[i]!, t, gesturePose[i]!)
      poseSkeleton(skeletons[i]!, gesturePose[i]!, gesturePosed[i]!)
    }
    // a body with no hand in a contact turns its gaze before the others reach for it: a strike's target on its face is where its head will be seen
    for (const gaze of interaction.gaze) {
      if (!final[gaze.who]) continue
      const w = gazeWeight(gaze.spans, gaze.ease, t)
      if (w <= 0) continue
      turnGaze(all, gesturePose, gesturePosed, gaze.who, gaze.at, w)
      poseSkeleton(skeletons[gaze.who]!, gesturePose[gaze.who]!, gesturePosed[gaze.who]!)
    }
    // Gauss-Seidel over the bodies: each solves against the others as they stand now (a body already solved this sample with its arms, the others with their torso and head
    // only), twice, so the first body sees the second's arms too: two embracing bodies' arms keep out of each other
    for (let i = 0; i < count; i++) {
      solved[i]!.set(gesturePose[i]!)
      solvedNow[i] = 0
    }
    for (let pass = 0; pass < 2; pass++) {
      let any = false
      for (let i = 0; i < count; i++) {
        const self = all[i]!
        const pose = solved[i]!
        // the partners as they stand now: solved this sample, or still in their gesture
        for (let j = 0; j < count; j++) current[j] = solvedNow[j] ? solvedPosed[j]! : gesturePosed[j]!
        weights.fill(0)
        const active = { right: false, left: false }
        let striking = false
        // where the gesture alone puts every point: the targets blend from there
        solvers[i]!.both.pointsOf(gesturePose[i]!, targets)
        for (const contact of interaction.contacts) {
          const w = weightOf(contact.window, t)
          if (w <= 0) continue
          // the target of this body's hand, blended from where the gesture puts it
          const side = contactTargets(contact, i, t, all, current, scratch, 0)
          if (!side) continue
          const first = handPoint(side)
          // a strike lands knuckles first: the gesture's fist, turned the least that puts its front (wrist to knuckles) against the surface, its knuckles on their point
          // (through the contact the fist stays on its point: the gesture's hand at the contact, not its drift)
          if (contact.kind === 'strike') {
            const hold = strikeHolds.get(contact)!
            fistOnto(t >= contact.window.hold && t <= contact.window.release ? hold : targets, hold, first, strikeLeadOf(contact), scratch)
          }
          // a hand that goes around a partner passes by the partner's side first: the first half of the way to the side, the second half from there onto the back
          const around = contact.kind === 'place' && aroundOf(contact, all, current, VIA)
          // and it lands on the back and leaves it square to it: off the back by `PLACE_LIFT` first, then flat onto it (a hand slid along a curved back drives its
          // fingers into it); the facing is the palm's (the third hand point less the first)
          let lx = 0, ly = 0, lz = 0
          if (around) {
            // beside the partner the palm faces the partner's side and the fingers point on toward where the palm lands, never at the spine through the side
            if (VIA_OVER[0]) {
              VIA_FRAME[0] = VIA[3]!
              VIA_FRAME[1] = VIA[4]!
              VIA_FRAME[2] = VIA[5]!
              VIA_FRAME[3] = 0
              VIA_FRAME[4] = -1
              VIA_FRAME[5] = 0
            } else {
              VIA_FRAME[0] = scratch[0]! - VIA[0]!
              VIA_FRAME[1] = scratch[1]! - VIA[1]!
              VIA_FRAME[2] = scratch[2]! - VIA[2]!
              VIA_FRAME[3] = -VIA[3]!
              VIA_FRAME[4] = -VIA[4]!
              VIA_FRAME[5] = -VIA[5]!
            }
            handTargets(self.hands[side], side, VIA, VIA_FRAME.subarray(0, 3), VIA_FRAME.subarray(3, 6), VIA_POINTS, 0)
            lx = scratch[6]! - scratch[0]!
            ly = scratch[7]! - scratch[1]!
            lz = scratch[8]! - scratch[2]!
            const l = Math.hypot(lx, ly, lz) || 1
            lx = (-lx / l) * PLACE_LIFT
            ly = (-ly / l) * PLACE_LIFT
            lz = (-lz / l) * PLACE_LIFT
          }
          for (let k = 0; k < HAND_POINTS; k++) {
            const p = (first + k) * 3
            for (let c = 0; c < 3; c++) {
              const from = targets[p + c]!
              const to = scratch[k * 3 + c]!
              if (!around) targets[p + c] = from + (to - from) * w
              else {
                const via = VIA_POINTS[k * 3 + c]!
                const lifted = to + (c === 0 ? lx : c === 1 ? ly : lz)
                targets[p + c] = w < 0.5 ? from + (via - from) * (w / 0.5) : w < 0.75 ? via + (lifted - via) * ((w - 0.5) / 0.25) : lifted + (to - lifted) * ((w - 0.75) / 0.25)
              }
            }
            // a strike holds its knuckles on their point first and the fist's turn after (the wrist and the forearm cannot always turn it all the way)
            weights[first + k] = contact.kind === 'strike' && k !== strikeLeadOf(contact) ? STRIKE_TURN_WEIGHT : 1
          }
          active[side] = true
          if (contact.kind === 'strike') striking = true
        }
        // in a fight every arm is the gesture's outside its contacts, but keeps out of the other body and its own trunk still: the wind-up and the swing of a strike pass by the
        // partner's guard, the guarding hands by the striking arm, the guard's tucked elbows by the ribs; where the gesture would put a hand or its arm into the other body or
        // deeper into its own trunk than it rests, that arm is solved toward the gesture with the whole hand kept out (the solve runs only then)
        // the arms of a body with no contact this sample only: a contact's solve keeps its own arm out already, and its trunk is the gesture's
        let keeping = false
        if (strikes && !(active.right || active.left)) {
          for (const side of ['right', 'left'] as const) {
            if (!armInOthers(i, side, all, current, targets) && !armInOwnTrunk(all[i]!, side, gesturePosed[i]!, targets)) continue
            const first = handPoint(side)
            for (let k = 0; k < HAND_POINTS; k++) weights[first + k] = 1
            active[side] = true
            keeping = true
          }
        }
        if (!(active.right || active.left)) {
          previousDelta[i]!.fill(0)
          continue
        }
        any = true
        // warm start: the previous sample's correction on top of this sample's gesture (the second pass starts from the first)
        if (pass === 0) for (let s = 0; s < pose.length; s++) pose[s] = pose[s]! + previousDelta[i]![s]!
        const solver =
          keeping ? (active.right && active.left ? solvers[i]!.keepBoth : active.right ? solvers[i]!.keepRight : solvers[i]!.keepLeft)
          : active.right && active.left ? (striking ? solvers[i]!.strikeBoth : solvers[i]!.both)
          : striking ? (active.right ? solvers[i]!.strikeRight : solvers[i]!.strikeLeft)
          : active.right ? solvers[i]!.right
          : solvers[i]!.left
        const depthOf = (x: number, y: number, z: number, point: number): number => {
          let deepest = 0
          for (let j = 0; j < count; j++) {
            if (j === i) {
              // the arm's own trunk, the one the gesture carries (the solve moves the arms alone): the skin may press into it as the resting arm does, no deeper
              if (self.selfRadii[point]! > 0) deepest = Math.max(deepest, SELF_AVOID_WEIGHT * (depthIn(self.shell, gesturePosed[i]!, x, y, z, TRUNK_ONLY, self.selfRadii[point]!) - self.restPoints[point]!))
              continue
            }
            placeToWorld(self.placement, x, y, z, W, 0)
            worldToPlace(all[j]!.placement, W[0]!, W[1]!, W[2]!, W, 3)
            const other = solvedNow[j] ? solvedPosed[j]! : gesturePosed[j]!
            deepest = Math.max(deepest, depthIn(all[j]!.shell, other, W[3]!, W[4]!, W[5]!, solvedNow[j] || final[j] ? ALL_PARTS : TORSO_AND_HEAD, self.radii[point]! + AVOID_MARGIN))
          }
          return deepest
        }
        // only the points of the active hands are weighted; the gesture's own positions stand for the others
        solver.solve(pose, targets, weights, gesturePose[i]!, depthOf, SOLVE_ITERATIONS)
        poseSkeleton(skeletons[i]!, pose, solvedPosed[i]!)
        solvedNow[i] = 1
        for (let s = 0; s < pose.length; s++) previousDelta[i]![s] = pose[s]! - gesturePose[i]![s]!
      }
      if (!any) break
    }
    // the fingers of a hand on a partner close only until they touch it (a grip wraps the partner's hand; a hand on a back lies on it)
    const touching = interaction.contacts.filter((c) => (c.kind === 'meet' || c.kind === 'place') && weightOf(c.window, t) > 0)
    if (touching.length > 0) {
      for (let i = 0; i < count; i++) poseSkeleton(skeletons[i]!, solved[i]!, solvedPosed[i]!)
      for (const contact of touching) {
        for (let i = 0; i < count; i++) {
          const side = contact.kind === 'meet' ? (contact.who.indexOf(i) >= 0 ? contact.hands[contact.who.indexOf(i)]! : null) : contact.who === i ? contact.hand : null
          if (!side) continue
          const partner = contact.kind === 'meet' ? contact.who[1 - contact.who.indexOf(i)]! : contact.kind === 'place' ? contact.on : -1
          if (partner < 0) continue
          fitFingers(all, i, partner, side, solved[i]!, solvedPosed[partner]!, fingerShares)
        }
      }
    }
    // the gaze, on top of the solved pose
    for (const gaze of interaction.gaze) {
      if (final[gaze.who]) continue
      const w = gazeWeight(gaze.spans, gaze.ease, t)
      if (w <= 0) continue
      turnGaze(all, solved, gesturePosed, gaze.who, gaze.at, w)
    }
    for (let i = 0; i < count; i++) {
      const names = slotNamesOf(skeletons[i]!)
      const pose = solved[i]!
      const angles: Record<string, number> = {}
      for (let s = 3; s < pose.length; s++) if (Math.abs(pose[s]!) > 1e-6) angles[names[s]!] = Math.round(pose[s]! * 1e4) / 1e4
      const label = labelAt(roleKeys[i]!, t)
      keysOut[i]!.push({ t, angles, root: [pose[0]!, pose[1]!, pose[2]!], lids: lids[i]!, ...(label !== undefined ? { label } : {}) })
    }
  }
  return stagedOf(interaction, skeletons, all, distance, keysOut, roleKeys)
}

/** The bodies placed `distance` apart, each one's opening pose with its gaze at 0 s turned (the head a strike is thrown at looks at the attacker). */
const placeParticipants = (interaction: BodyInteraction, skeletons: readonly Skeleton[], gesture: readonly CompiledSequence[], distance: number): Participant[] => {
  const placements = ringPlacements(skeletons.length, distance)
  const placed = skeletons.map((skeleton, i) => participantOf(skeleton, placements[i]!, openingOf(skeleton, gesture[i]!)))
  if (interaction.distance.kind === 'strike') turnOpenings(interaction, placed, gesture)
  return placed
}

/** The staged interaction made of each role's solved keys: one ordinary animation per body, compiled for it. */
const stagedOf = (interaction: BodyInteraction, skeletons: readonly Skeleton[], participants: readonly Participant[], distance: number, keys: readonly (readonly SequenceKey[])[], gestures: readonly (readonly SequenceKey[])[]): StagedInteraction => {
  const animations: BodyAnimation[] = interaction.roles.map((role, i) => ({
    id: `${interaction.id}.${role.id}`,
    name: { en: `${interaction.name.en}: ${role.name.en}`, 'pt-BR': `${interaction.name['pt-BR']}: ${role.name['pt-BR']}` },
    duration: interaction.duration,
    keys: keys[i]!,
    category: 'interactions',
    loop: true,
    captions: interaction.captions,
    events: [],
    source: interaction.sources.join(' | '),
  }))
  return { interaction, participants, distance, animations, compiled: animations.map((animation, i) => compileSequence(skeletons[i]!, animation)), gestures }
}

/**
 * What the staging of an interaction solved, as plain data (a worker's answer, `characters.stage-interaction`): the distance the bodies stand at, each role's keys and each role's
 * gesture keys (the placing's; without them `stagedInteractionOf` makes them again, which is most of its time).
 */
export type StagedKeys = { readonly distance: number; readonly keys: readonly (readonly SequenceKey[])[]; readonly gestures?: readonly (readonly SequenceKey[])[] }

/** The plain data of a staged interaction (`StagedKeys`). */
export const stagedKeysOf = (staged: StagedInteraction): StagedKeys => ({ distance: staged.distance, keys: staged.animations.map((animation) => animation.keys), gestures: staged.gestures })

/**
 * The staged interaction of these bodies from keys solved elsewhere (`stageInteraction` in a worker, for skeletons of the same measures): the bodies placed at the solved distance
 * as `stageInteraction` places them, each role's keys compiled. The same staging `stageInteraction` gives, without solving a contact.
 */
export function stagedInteractionOf(interaction: BodyInteraction, skeletons: readonly Skeleton[], solved: StagedKeys): StagedInteraction {
  if (solved.keys.length !== interaction.roles.length) throw new Error(`interaction ${interaction.id}: ${interaction.roles.length} roles, ${solved.keys.length} solved`)
  const { roleKeys, gesture } = gesturesOf(interaction, skeletons, solved.gestures)
  return stagedOf(interaction, skeletons, placeParticipants(interaction, skeletons, gesture, solved.distance), solved.distance, solved.keys, roleKeys)
}

const FIST = new Float64Array(9)
/**
 * The three target points of a striking hand into `out[0..8]`: the strike's own path moved onto its target. `hold` is the gesture's hand at the contact (points `first` to
 * `first + 2`), `from` the gesture's hand now: the hand now is turned about the contact's knuckles by the least rotation that takes the contact's front (palm centre to
 * knuckles) to the inward normal `out[3..5]` of what the fist lands on, and moved so the contact's knuckles stand on `out[0..2]`. At the contact the fist lands knuckles
 * first on its point; before and after it the fist keeps its own arc (a hook stays a hook) beside the target.
 */
const fistOnto = (from: Float64Array, hold: Float64Array, first: number, lead: number, out: Float64Array): void => {
  const k = (first + lead) * 3
  const p = first * 3
  // the front at the contact, unit (the fist's, palm centre to knuckles; a palm's, the way it faces), and the way into the surface
  const f = lead === KNUCKLE ? k : (first + PALM_NORMAL) * 3
  let fx = hold[f]! - hold[p]!, fy = hold[f + 1]! - hold[p + 1]!, fz = hold[f + 2]! - hold[p + 2]!
  let l = Math.hypot(fx, fy, fz)
  fx /= l; fy /= l; fz /= l
  let gx = -out[3]!, gy = -out[4]!, gz = -out[5]!
  l = Math.hypot(gx, gy, gz)
  gx /= l; gy /= l; gz /= l
  // Rodrigues: axis f x g, cosine f . g
  let ax = fy * gz - fz * gy, ay = fz * gx - fx * gz, az = fx * gy - fy * gx
  const sin = Math.hypot(ax, ay, az)
  const cos = fx * gx + fy * gy + fz * gz
  if (sin > 1e-9) {
    ax /= sin; ay /= sin; az /= sin
  }
  const tx = out[0]!, ty = out[1]!, tz = out[2]!
  for (let n = 0; n < HAND_POINTS; n++) {
    const q = (first + n) * 3
    const vx = from[q]! - hold[k]!, vy = from[q + 1]! - hold[k + 1]!, vz = from[q + 2]! - hold[k + 2]!
    let rx = vx, ry = vy, rz = vz
    if (sin > 1e-9) {
      const dot = ax * vx + ay * vy + az * vz
      const cx = ay * vz - az * vy, cy = az * vx - ax * vz, cz = ax * vy - ay * vx
      rx = vx * cos + cx * sin + ax * dot * (1 - cos)
      ry = vy * cos + cy * sin + ay * dot * (1 - cos)
      rz = vz * cos + cz * sin + az * dot * (1 - cos)
    }
    FIST[n * 3] = tx + rx
    FIST[n * 3 + 1] = ty + ry
    FIST[n * 3 + 2] = tz + rz
  }
  out.set(FIST, 0)
}

/** Turns each participant's opening pose by the gaze that holds at 0 s, as the staging turns its first sample. */
const turnOpenings = (interaction: BodyInteraction, all: readonly Participant[], gesture: readonly CompiledSequence[]): void => {
  const poses = all.map((p, i) => {
    const pose = createPose(p.skeleton)
    samplePose(gesture[i]!, 0, pose)
    return pose
  })
  for (const gaze of interaction.gaze) {
    const w = gazeWeight(gaze.spans, gaze.ease, 0)
    if (w > 0) turnGaze(all, poses, all.map((p) => p.opening), gaze.who, gaze.at, w)
  }
  all.forEach((p, i) => poseSkeleton(p.skeleton, poses[i]!, p.opening))
}

/** How much the gaze holds at `t`: 1 inside a span, eased over `ease` seconds at both ends. */
export const gazeWeight = (spans: readonly (readonly [number, number])[], ease: number, t: number): number => {
  let w = 0
  for (const [from, to] of spans) w = Math.max(w, weightOf({ reach: from - ease, hold: from, release: to, end: to + ease }, t))
  return w
}

const EYES = new Float64Array(6)
/** Turns the neck (60 %) and the head (40 %) of `who` toward the eyes of `at` by `w`: only what the pose's own trunk, neck and head leave to turn, added to the angles it already has. */
const turnGaze = (all: readonly Participant[], poses: readonly Float64Array[], posedOf: readonly PosedSkeleton[], who: number, at: number, w: number): void => {
  const self = all[who]!
  const skeleton = self.skeleton
  const posed = createPosedSkeleton(skeleton)
  poseSkeleton(skeleton, poses[who]!, posed)
  const eyesOf = (p: PosedSkeleton, s: Skeleton, out: Float64Array, o: number): void => {
    const l = s.index.get('eyeL')!
    const r = s.index.get('eyeR')!
    for (let c = 0; c < 3; c++) out[o + c] = (p.position[l * 3 + c]! + p.position[r * 3 + c]!) / 2
  }
  eyesOf(posed, skeleton, EYES, 0)
  const other = all[at]!
  eyesOf(posedOf[at]!, other.skeleton, EYES, 3)
  placeToWorld(other.placement, EYES[3]!, EYES[4]!, EYES[5]!, W, 0)
  worldToPlace(self.placement, W[0]!, W[1]!, W[2]!, W, 3)
  // the direction in the head's own frame: what is left to turn after the pose's own trunk, neck and head (a guard that already looks at the partner asks for nothing more)
  const th = skeleton.index.get('head')!
  const q = posed.orientation
  const qx = -q[th * 4]!, qy = -q[th * 4 + 1]!, qz = -q[th * 4 + 2]!, qw = q[th * 4 + 3]!
  const vx = W[3]! - EYES[0]!, vy = W[4]! - EYES[1]!, vz = W[5]! - EYES[2]!
  const tx = 2 * (qy * vz - qz * vy), ty = 2 * (qz * vx - qx * vz), tz = 2 * (qx * vy - qy * vx)
  const dx = vx + qw * tx + qy * tz - qz * ty
  const dy = vy + qw * ty + qz * tx - qx * tz
  const dz = vz + qw * tz + qx * ty - qy * tx
  const yaw = (Math.atan2(dx, dz) * 180) / Math.PI
  const pitch = (Math.atan2(-dy, Math.hypot(dx, dz)) * 180) / Math.PI
  const pose = poses[who]!
  /** Adds `want` degrees to a slot inside its range; returns what did not fit. */
  const give = (name: string, want: number): number => {
    const [joint, axis] = name.split('.') as [string, string]
    const i = skeleton.index.get(joint)!
    const k = skeleton.defs[i]!.axes.findIndex((a) => a.name === axis)
    const slot = skeleton.slot[i]! + k
    const was = pose[slot]!
    const next = Math.max(skeleton.min[i * 3 + k]!, Math.min(skeleton.max[i * 3 + k]!, was + want))
    pose[slot] = next
    return want - (next - was)
  }
  // the neck takes 60 %, the head the rest and what the neck could not, the eyes what is left (a child looks up at an adult with its eyes too)
  const yawLeft = give('head.twist', 0.4 * w * yaw + give('neck.twist', 0.6 * w * yaw))
  const pitchLeft = give('head.flexion', 0.4 * w * pitch + give('neck.flexion', 0.6 * w * pitch))
  // eyes: elevation is up (a look down is negative); adduction turns each eye toward the nose, so a look to the left (+x) abducts the left eye and adducts the right
  give('eyeL.elevation', -pitchLeft)
  give('eyeR.elevation', -pitchLeft)
  give('eyeL.adduction', -yawLeft)
  give('eyeR.adduction', yawLeft)
  // the neck, the head and the eyes swing in elliptic cones: what the scalar ranges let through, the cone may not; keep what the joints take
  poseSkeleton(skeleton, pose, posed)
  for (const id of ['neck', 'head', 'eyeL', 'eyeR']) {
    const i = skeleton.index.get(id)!
    for (let k = 0; k < skeleton.slotCount[i]!; k++) pose[skeleton.slot[i]! + k] = posed.angles[skeleton.slot[i]! + k]!
  }
}

const FINGER_CHAINS = [
  ['indexMCP', 'indexPIP', 'indexDIP'],
  ['middleMCP', 'middlePIP', 'middleDIP'],
  ['ringMCP', 'ringPIP', 'ringDIP'],
  ['littleMCP', 'littlePIP', 'littleDIP'],
  ['thumbCMC', 'thumbMCP', 'thumbIP'],
] as const
/** How far a finger's skin keeps off the partner it closes on at the staged samples, metres (declared: 4 mm, what the hands move between two samples of a pump). */
const FINGER_MARGIN = 0.004
const FINGER_W = new Float64Array(6)

/**
 * Closes each finger of `side` of body `who` (in `pose`, in place) only as far as keeps its joints and its tip, with the finger's skin radius, out of the partner's posed body:
 * the share of the finger's flexion is the largest of 0 to 1 that touches without entering. A grip then wraps the partner's hand as far as it goes, whatever the two
 * hands' sizes; a hand flat on a back keeps its fingers on it.
 */
const fitFingers = (all: readonly Participant[], who: number, partner: number, side: HandSide, pose: Float64Array, partnerPosed: PosedSkeleton, previous: Map<string, number>): void => {
  const self = all[who]!
  const skeleton = self.skeleton
  const other = all[partner]!
  const s = sideLetter(side)
  const radius = skeleton.measures.sections.hand.fingerBreadth / 2 + FINGER_MARGIN
  const posed = createPosedSkeleton(skeleton)
  for (const chain of FINGER_CHAINS) {
    const id = `${who}.${partner}.${side}.${chain[0]}`
    const joints = chain.map((id) => skeleton.index.get(`${id}${s}`)!)
    const slots: number[] = []
    const low: number[] = []
    const high: number[] = []
    // only the bend of the chain: the thumb keeps its abduction (it opposes across the partner's hand and lifts off by extending, never by closing on the index)
    for (const j of joints)
      for (let k = 0; k < skeleton.slotCount[j]!; k++) {
        if (skeleton.defs[j]!.axes[k]!.name !== 'flexion') continue
        slots.push(skeleton.slot[j]! + k)
        low.push(skeleton.min[j * 3 + k]!)
        high.push(skeleton.max[j * 3 + k]!)
      }
    const full = slots.map((slot) => pose[slot]!)
    // each angle at the share of its flexion, kept in its range (a joint that cannot extend stays straight)
    const at = (share: number, k: number): number => Math.max(low[k]!, Math.min(high[k]!, full[k]! * share))
    const depthAt = (share: number): number => {
      slots.forEach((slot, k) => (pose[slot] = at(share, k)))
      poseSkeleton(skeleton, pose, posed)
      let deepest = 0
      const read = (x: number, y: number, z: number): void => {
        placeToWorld(self.placement, x, y, z, FINGER_W, 0)
        worldToPlace(other.placement, FINGER_W[0]!, FINGER_W[1]!, FINGER_W[2]!, FINGER_W, 3)
        deepest = Math.max(deepest, depthIn(other.shell, partnerPosed, FINGER_W[3]!, FINGER_W[4]!, FINGER_W[5]!, undefined, radius))
      }
      for (const j of joints) read(posed.position[j * 3]!, posed.position[j * 3 + 1]!, posed.position[j * 3 + 2]!)
      const tip = joints[joints.length - 1]!
      read(posed.end[tip * 3]!, posed.end[tip * 3 + 1]!, posed.end[tip * 3 + 2]!)
      return deepest
    }
    // the share of the sample before carries on: a finger that fitted closed at one sample and open at the next would sweep through the partner's hand between them. It keeps
    // that share and closes from it as far as it keeps out; where that share enters now, it takes the nearest share on a grid of tenths that keeps out (down to half the
    // flexion turned the other way: a finger lifts off by extending, within its range), and where none does, the share that goes least deep
    const before = previous.get(id)
    let share = before ?? 1
    if (depthAt(share) <= 0) {
      let above = share
      while (above < 1 && depthAt(Math.min(1, above + 0.1)) <= 0) above = Math.min(1, above + 0.1)
      share = above
      if (share < 1) {
        let over = Math.min(1, share + 0.1)
        for (let k = 0; k < 6; k++) {
          const mid = (share + over) / 2
          if (depthAt(mid) > 0) over = mid
          else share = mid
        }
      }
    } else {
      let found = -Infinity
      let least = share
      let leastDepth = Infinity
      const grid: number[] = []
      for (let k = 10; k >= -5; k--) grid.push(k / 10)
      grid.sort((a, b) => Math.abs(a - share) - Math.abs(b - share) || b - a)
      for (const g of grid) {
        const depth = depthAt(g)
        if (depth <= 0) {
          found = g
          break
        }
        if (depth < leastDepth) {
          leastDepth = depth
          least = g
        }
      }
      // where none keeps out the base of the finger is in the partner, not its bend: the share stays unless another goes a finger's margin less deep
      if (found === -Infinity) {
        if (depthAt(share) > leastDepth + FINGER_MARGIN) share = least
      }
      else {
        // refined toward the share it came from
        let toward = share
        share = found
        for (let k = 0; k < 6; k++) {
          const mid = (share + toward) / 2
          if (depthAt(mid) > 0) toward = mid
          else share = mid
        }
      }
    }
    previous.set(id, share)
    slots.forEach((slot, k) => (pose[slot] = at(share, k)))
    // the chain's joints as the skeleton keeps them: a joint that swings on two axes is clamped to its cone, not to each range apart (the thumb's base, bent back while
    // abducted, can leave the cone with both angles in range)
    poseSkeleton(skeleton, pose, posed)
    for (const j of joints) for (let k = 0; k < skeleton.slotCount[j]!; k++) pose[skeleton.slot[j]! + k] = posed.angles[skeleton.slot[j]! + k]!
  }
}
