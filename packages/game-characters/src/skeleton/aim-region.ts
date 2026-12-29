import type { BodyRegion } from '@adatechnology/game-contracts'

import { SEGMENT_TREE, segmentNode } from '../body/segment-tree'
import type { SegmentId } from '../body/segment-tree'
import type { BodyBlowPlace } from './body-blows'
import { ELEMENT_STRIDE, groundOf, partIndex } from './ground'
import { JOINT_DEFS } from './joints'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * Which body, and which region of it, a line of aim picks (owner, 2026-12-22: the blows go where the aim points, by region of the body, never an exact point; with somebody in reach a blow always
 * lands). Knows no fist, kick or weapon: the caller says where the eye looks, where the blow starts, how far it goes and which regions it takes, and gets the body, the region and the point of
 * contact on its skin. The body is the volume the floor sees (`groundOf`: the rings the mannequin's skin is lofted through), so any posture and size. Rules:
 * - a body is in reach when the contact of any of its regions lies `min` to `max` metres from the blow's origin, within `opening` of its heading;
 * - of the bodies in reach the one the line meets, the nearer first; else the one the line passes nearest to (the angle from the eye), the nearer on a tie;
 * - of its regions, the first the line meets; else the one it passes nearest to. A forearm or a hand held in front of the head or the trunk does not take the aim (a guard is the defence's);
 * - the contact is the middle of the region on the side facing the blow's origin, not the spot under the aim;
 * - the body and the region picked are kept until the line leaves them by a little (`AIM_RULES`), so neither flickers at a border.
 * A pick allocates nothing.
 */

/** The regions of an aim: the segments of the body, the trunk split into the chest and the places of a body blow (`BodyBlowPlace`), the jaw in the head. The stomach is the loin from behind, the chest the upper back. */
export type AimRegion = Exclude<SegmentId, 'torso' | 'jaw'> | 'chest' | BodyBlowPlace

export const AIM_REGIONS: readonly AimRegion[] = [
  'head', 'neck', 'chest', 'ribsL', 'ribsR', 'stomach', 'pelvis',
  'upperArmL', 'upperArmR', 'forearmL', 'forearmR', 'handL', 'handR',
  'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR',
]

const isTrunk = (region: AimRegion): region is 'chest' | BodyBlowPlace => region === 'chest' || region === 'stomach' || region === 'ribsL' || region === 'ribsR'

/** The segment of the damage model each region belongs to. */
export const AIM_REGION_SEGMENT = Object.fromEntries(AIM_REGIONS.map((region) => [region, isTrunk(region) ? 'torso' : region])) as Readonly<Record<AimRegion, SegmentId>>
/** The crowd region (6 of them) each region belongs to. */
export const AIM_REGION_BODY = Object.fromEntries(AIM_REGIONS.map((region) => [region, segmentNode(AIM_REGION_SEGMENT[region]).region])) as Readonly<Record<AimRegion, BodyRegion>>

/**
 * The segment every joint of the skeleton carries (`shoulderR` the upper arm, `elbowR` the forearm, a finger its hand): the segment tree's own joints, and for the others the one above them.
 * The tree names the joints of the older rig, whose spine is one joint: here the lumbar and the thoracic carry the torso and the pelvis itself.
 */
export const SEGMENT_OF_JOINT: Readonly<Record<string, SegmentId>> = (() => {
  const own = new Map<string, SegmentId>([['pelvis', 'pelvis'], ['lumbar', 'torso']])
  for (const node of SEGMENT_TREE) if (node.id !== 'pelvis' && node.id !== 'torso') own.set(node.joint, node.id)
  const out: Record<string, SegmentId> = {}
  // the definitions come parents first
  for (const { id, parent } of JOINT_DEFS) out[id] = own.get(id) ?? out[parent!]!
  return out
})()

/** Chosen: how far past a border the line goes before the region changes (metres at the body) and the body changes (degrees); the angle (degrees) and the distance (metres) that count as a tie of two bodies. */
export const AIM_RULES = { regionHold: 0.025, bodyHold: 2, tieAngle: 1, tieDistance: 0.1 } as const

/** The joints of a body as the aim reads them: a posed skeleton, or the pose a crowd draws a body with. */
export type AimPose = { readonly position: PosedSkeleton['position']; readonly orientation: PosedSkeleton['orientation'] }

/** A body the aim can pick (`AimBody` with whatever its pose has besides the joints left out). */
export type DrawnAimBody = {
  readonly skeleton: Skeleton
  /** The body as it stands or lies, in `frame`. */
  readonly posed: AimPose
  /** What tells the body from the others from one frame to the next: `posed` when left out. Bodies that share a `posed` (a crowd drawn from a few poses) need one each. */
  readonly id?: string | number | object | undefined
  /** Where its own frame is in the world: the feet's place, turned `yaw` radians about +y (its front +z). */
  readonly frame: { readonly x: number; readonly y: number; readonly z: number; readonly yaw: number }
}

export type AimBody = DrawnAimBody & { readonly posed: PosedSkeleton }

export type AimLine = {
  /** Where the aim starts (the eye, or the camera in third person) and where it points (any length), world. */
  readonly eye: ArrayLike<number>
  readonly look: ArrayLike<number>
  /** Where the blow starts (the shoulder, the hip), world: the reach is counted from it. */
  readonly origin: ArrayLike<number>
  /** The heading of who strikes, radians, and how far to each side of it the blow goes, degrees (180: all round). A region under the origin counts at any heading. */
  readonly yaw: number
  readonly opening: number
  /** Metres from the origin to the contact; `min` 0 when left out. `Infinity` is any distance; a NaN reaches nobody. */
  readonly min?: number
  readonly max: number
  /** The regions the blow takes, all when left out; an empty list takes none: nobody is picked. */
  readonly regions?: readonly AimRegion[] | undefined
}

export type AimedRegion<B extends DrawnAimBody = AimBody> = {
  body: B
  region: AimRegion
  segment: SegmentId
  /**
   * Whether the line itself meets the body on any region taken and in reach: on a border the region held may be the one beside. False when the region is only the nearest (the line passes beside
   * the body, or what it meets of it is out of reach or not taken).
   */
  direct: boolean
  /** False only when none of the regions taken is in reach though the body is: the contact is then the one nearest to the reach. */
  inReach: boolean
  /** Metres from the blow's origin to the contact. */
  distance: number
  /** The contact on the skin and the unit normal out of it, world. */
  readonly point: Float64Array
  readonly normal: Float64Array
}

export type RegionAim<B extends DrawnAimBody = AimBody> = {
  /** The region the line picks among `bodies`; null only with nobody in reach. The object returned is the same every call: read it before the next. */
  pick(bodies: readonly B[], line: AimLine): AimedRegion<B> | null
  /** Forgets the body and the region held. */
  reset(): void
  /** How many surfaces the last pick looked at: a body out of reach costs none. */
  readonly looked: number
}

// ---- the surfaces of a body

/** Numbers of a posed ring or ellipsoid: its centre and three half axes (a ring's third is zero). */
export const ROW = 12
export type Piece = {
  readonly region: number
  /** The rows of its two rings; the same row twice for an ellipsoid. */
  readonly from: number
  readonly to: number
  /** The share of the half breadth (+1 the body's left) the region spans: the trunk's front and its sides. */
  readonly low: number
  readonly high: number
  /** Whether the line meets it through its ends too: the foot's heel and toe end. Any other piece ends on the next, and a line inside the body on its way from one to the other has not met its skin. */
  readonly open: boolean
}
/**
 * Where on a region the contact is: the share of the way along `piece`, on the side facing the blow. The trunk's front narrows to its middle at that height, the ribs having the sides: from the
 * side its contact goes round the flank on `flank`, the piece next to it that has the whole breadth (`flankAlong` of the way along), by the ring the two share.
 */
type Middle = { readonly piece: Piece; readonly along: number; readonly flank: Piece | undefined; readonly flankAlong: number }
export type Surfaces = { readonly rows: Float64Array; readonly count: number; readonly pieces: readonly Piece[]; readonly middles: readonly Middle[] }

const REGION_INDEX = new Map(AIM_REGIONS.map((region, i) => [region, i]))
/** The trunk's sides start at this share of its half breadth. */
const SIDE_FROM = 0.6
const SURFACES = new WeakMap<Skeleton, Surfaces>()
let mostRows = 0
let POSED = new Float64Array(0)

const buildSurfaces = (skeleton: Skeleton): Surfaces => {
  const { volume } = groundOf(skeleton)
  const rows: number[] = []
  const pieces: Piece[] = []
  const middles: Middle[] = []
  const element = (e: number): number => {
    rows.push(...volume.elements.subarray(e * ELEMENT_STRIDE, e * ELEMENT_STRIDE + ROW + 1))
    return rows.length / (ROW + 1) - 1
  }
  const isRing = (e: number): boolean => [10, 11, 12].every((c) => volume.elements[e * ELEMENT_STRIDE + c] === 0)
  const elements = Array.from({ length: volume.count }, (_, e) => e)
  const partOf = (e: number): number => volume.elements[e * ELEMENT_STRIDE + 13]!
  const ringsOf = (joint: string): number[] => elements.filter((e) => volume.elements[e * ELEMENT_STRIDE] === skeleton.index.get(joint) && isRing(e)).map(element)
  const add = (region: AimRegion, from: number, to: number, low = -1, high = 1): Piece => {
    const piece = { region: REGION_INDEX.get(region)!, from, to, low, high, open: region.startsWith('foot') }
    pieces.push(piece)
    return piece
  }
  const middle = (region: AimRegion, piece: Piece, along: number, flank?: Piece, flankAlong = 0): void => {
    middles[REGION_INDEX.get(region)!] = { piece, along, flank, flankAlong }
  }
  const spine = [partIndex('pelvis'), partIndex('trunk'), partIndex('neck')]
  // bottom to top: the hips, the iliac crest, the waist, the lower ribs, the chest, the shoulders, the neck's base, the neck's two ends
  const torso = elements.filter((e) => spine.includes(partOf(e)) && isRing(e)).map(element)
  middle('pelvis', add('pelvis', torso[0]!, torso[1]!), 0.4)
  const loin = add('stomach', torso[1]!, torso[2]!)
  middle('stomach', add('stomach', torso[2]!, torso[3]!, -SIDE_FROM, SIDE_FROM), 0.6, loin, 0.85)
  for (const [region, low, high] of [['ribsL', SIDE_FROM, 1], ['ribsR', -1, -SIDE_FROM]] as const) {
    middle(region, add(region, torso[2]!, torso[3]!, low, high), 0.85)
    add(region, torso[3]!, torso[4]!, low, high)
  }
  const breast = add('chest', torso[3]!, torso[4]!, -SIDE_FROM, SIDE_FROM)
  middle('chest', breast, 0.9, add('chest', torso[4]!, torso[5]!), 0.1)
  for (let k = 5; k < torso.length - 2; k++) add('chest', torso[k]!, torso[k + 1]!)
  middle('neck', add('neck', torso[torso.length - 2]!, torso[torso.length - 1]!), 0.5)
  const ellipsoid = (region: AimRegion, part: Parameters<typeof partIndex>[0]): Piece => {
    const row = element(elements.find((e) => partOf(e) === partIndex(part) && !isRing(e))!)
    return add(region, row, row)
  }
  middle('head', ellipsoid('head', 'head'), 0)
  for (const side of ['L', 'R'] as const) {
    // the buttock: the back half of the floor's (as far behind the hip and as far down), so that it does not cover the thigh from in front
    const buttock = ellipsoid('pelvis', `buttock${side}`).from * (ROW + 1)
    const depth = rows[buttock + 12]! / 2
    rows[buttock + 3] = -depth
    rows[buttock + 12] = depth
    middle(`hand${side}`, ellipsoid(`hand${side}`, `hand${side}`), 0)
    const upper = ringsOf(`shoulder${side}`)
    // the shoulder's cap over the upper arm: a ball on the joint, as broad as the arm's top ring
    const extents = skeleton.measures.sections.upperArm.proximal
    const radius = Math.min(extents.breadth, extents.depth) / 2
    rows.push(skeleton.index.get(`shoulder${side}`)!, 0, 0, 0, radius, 0, 0, 0, radius, 0, 0, 0, radius)
    const cap = rows.length / (ROW + 1) - 1
    add(`upperArm${side}`, cap, cap)
    const fore = ringsOf(`forearm${side}`)
    const thigh = ringsOf(`hip${side}`)
    // the thigh goes on up to the hip joint under the lower trunk, as broad as its top ring: no gap in the fold of the hip
    rows.push(...rows.slice(thigh[0]! * (ROW + 1), (thigh[0]! + 1) * (ROW + 1)))
    const groin = rows.length / (ROW + 1) - 1
    rows[groin * (ROW + 1) + 2] = 0
    const shank = ringsOf(`knee${side}`)
    const foot = ringsOf(`ankle${side}`)
    // a joint between two limbs (the elbow, the knee, the hip) goes with the lower one
    const limb = (region: AimRegion, rings: readonly number[], above?: number): void => {
      if (above !== undefined) add(region, above, rings[0]!)
      const made = rings.slice(1).map((ring, k) => add(region, rings[k]!, ring))
      middle(region, made[Math.floor((made.length - 1) / 2)]!, made.length % 2 === 0 ? 1 : 0.5)
    }
    limb(`upperArm${side}`, upper)
    limb(`forearm${side}`, fore, upper[upper.length - 1]!)
    limb(`thigh${side}`, thigh, groin)
    limb(`shin${side}`, shank, thigh[thigh.length - 1]!)
    limb(`foot${side}`, foot)
  }
  const count = rows.length / (ROW + 1)
  if (count > mostRows) {
    mostRows = count
    POSED = new Float64Array(count * ROW)
  }
  const made = { rows: Float64Array.from(rows), count, pieces, middles }
  SURFACES.set(skeleton, made)
  return made
}

/** Apart from the building, whose inner functions make a call allocate even when there is nothing to build. */
export const surfacesOf = (skeleton: Skeleton): Surfaces => SURFACES.get(skeleton) ?? buildSurfaces(skeleton)

/** Every ring and ellipsoid of the body where it is now, its own frame, into `POSED`. */
const poseRows = (surfaces: Surfaces, posed: AimPose): void => {
  const { rows, count } = surfaces
  const { position, orientation: q } = posed
  for (let i = 0; i < count; i++) {
    const r = i * (ROW + 1)
    const j = rows[r]!
    const qx = q[j * 4]!, qy = q[j * 4 + 1]!, qz = q[j * 4 + 2]!, qw = q[j * 4 + 3]!
    for (let k = 0; k < ROW; k += 3) {
      const x = rows[r + 1 + k]!, y = rows[r + 2 + k]!, z = rows[r + 3 + k]!
      const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x)
      const o = i * ROW + k
      POSED[o] = x + qw * tx + qy * tz - qz * ty + (k === 0 ? position[j * 3]! : 0)
      POSED[o + 1] = y + qw * ty + qz * tx - qx * tz + (k === 0 ? position[j * 3 + 1]! : 0)
      POSED[o + 2] = z + qw * tz + qx * ty - qy * tx + (k === 0 ? position[j * 3 + 2]! : 0)
    }
  }
}

// ---- the line against a surface. Numbers go through the arrays below: one returned from a call that is not inlined is boxed

/**
 * The numbers of the `AimLine` of the pick, read once: the least and the most reach, the cosine of the opening, the heading (x, z, world). Read off the object for every region they were boxed
 * each time, once callers hand in lines of several shapes.
 */
const LIMITS = new Float64Array(5)
/** The line (eye, unit direction), the blow's origin and its heading along the floor (x, z), in the body's frame. */
const EYE = new Float64Array(3)
const DIR = new Float64Array(3)
const FROM = new Float64Array(3)
const HEADING = new Float64Array(2)
/** The ring of a piece at a share of the way along it: centre, the two half axes; then the way from its first ring to its second. */
const RING = new Float64Array(12)
/** The share of the way along the piece `ringAt` reads. */
const AT = new Float64Array(1)
/** A vector in the ring's own terms: shares of the two half axes, and of the way along. */
const LOCAL = new Float64Array(3)
/**
 * What the line makes of a piece: the point of its skin (3), whether it meets it, how far along the line, the angle off the line (radians), whether the point is on the far side, whether it goes into the piece
 * through its end (from the piece beside it, or right on the seam of the two, where neither has its skin met) or grazes it and how far along the line that is, and whether the line does come inside it (what
 * `direct` takes a hit for: the search may say met of a line a few millimetres off, which still tells the region).
 */
const MET = new Float64Array(10)
/** The stretch of the line the last turn that crossed a ring found in it: where it goes in and out, and where it is nearest the ring's middle. */
const CHORD = new Float64Array(3)

/** The ring `AT[0]` of the way from ring `from` to ring `to`, into `RING`. */
const ringAt = (from: number, to: number): void => {
  const u = AT[0]!
  const a = from * ROW
  const b = to * ROW
  for (let c = 0; c < 9; c++) RING[c] = POSED[a + c]! + (POSED[b + c]! - POSED[a + c]!) * u
  for (let c = 0; c < 3; c++) RING[9 + c] = POSED[b + c]! - POSED[a + c]!
}

/** The vector `v`, less the centre of row `centre` (none when negative), in the terms of `RING` (its two half axes and the way along, which need not be square to each other). */
const intoRing = (v: Float64Array, centre: number): void => {
  let x = v[0]!, y = v[1]!, z = v[2]!
  if (centre >= 0) {
    x -= POSED[centre * ROW]!
    y -= POSED[centre * ROW + 1]!
    z -= POSED[centre * ROW + 2]!
  }
  const ax = RING[3]!, ay = RING[4]!, az = RING[5]!, bx = RING[6]!, by = RING[7]!, bz = RING[8]!, wx = RING[9]!, wy = RING[10]!, wz = RING[11]!
  const cx = by * wz - bz * wy, cy = bz * wx - bx * wz, cz = bx * wy - by * wx
  const det = ax * cx + ay * cy + az * cz || 1e-12
  LOCAL[0] = (x * cx + y * cy + z * cz) / det
  LOCAL[1] = (x * (wy * az - wz * ay) + y * (wz * ax - wx * az) + z * (wx * ay - wy * ax)) / det
  LOCAL[2] = (x * (ay * bz - az * by) + y * (az * bx - ax * bz) + z * (ax * by - ay * bx)) / det
}

/** The angle of `MET`'s point off the line, and how far along it. */
const measure = (): void => {
  const x = MET[0]! - EYE[0]!, y = MET[1]! - EYE[1]!, z = MET[2]! - EYE[2]!
  const along = x * DIR[0]! + y * DIR[1]! + z * DIR[2]!
  MET[4] = along
  MET[5] = Math.atan2(Math.sqrt(Math.max(0, x * x + y * y + z * z - along * along)), along)
}

const P = new Float64Array(3)
/** The turns the search for the ring the line meets or passes nearest to takes: the rings of a piece differ little, it settles in three. */
const TURNS = 4
/** How far past a ring, in shares of the way between the two, a point of a graze still counts: the seam itself. */
const END_SLACK = 0.02

/** Whether the line is already known to touch the body looked at: no piece after that needs looking at again for it. */
const TOUCHED = new Uint8Array(1)
/** The shares of the stretch looked at after its point nearest the ring's middle, the likeliest first. */
const CHORD_SHARES = [0.5, 0.25, 0.75, 0, 1] as const

/** Whether the line at `CHORD` is inside the piece from ring `from` to ring `to`, each point held to the ring of its own height. */
const chordInside = (from: number, to: number): boolean => {
  const enter = CHORD[0]!, leave = CHORD[1]!
  for (let i = -1; i < CHORD_SHARES.length; i++) {
    const t = i < 0 ? CHORD[2]! : enter + (leave - enter) * CHORD_SHARES[i]!
    for (let c = 0; c < 3; c++) P[c] = EYE[c]! + DIR[c]! * t
    ringAt(from, to)
    intoRing(P, from)
    AT[0] = Math.max(0, Math.min(1, LOCAL[2]!))
    ringAt(from, to)
    intoRing(P, from)
    if (LOCAL[0]! ** 2 + LOCAL[1]! ** 2 <= 1 && LOCAL[2]! >= -END_SLACK && LOCAL[2]! <= 1 + END_SLACK) return true
  }
  return false
}

const meetLoft = (piece: Piece): void => {
  const { from, to, low, high, open } = piece
  let u = 0.5
  let crossed = false
  let inEnd = false
  let entered = 0
  let grazed = false
  let x = 0
  let y = 1
  for (let turn = 0; turn < TURNS; turn++) {
    AT[0] = u
    ringAt(from, to)
    intoRing(EYE, from)
    const ox = LOCAL[0]!, oy = LOCAL[1]!, ow = LOCAL[2]!
    intoRing(DIR, -1)
    const dx = LOCAL[0]!, dy = LOCAL[1]!, dw = LOCAL[2]!
    const a = dx * dx + dy * dy || 1e-12
    const b = ox * dx + oy * dy
    const inside = b * b - a * (ox * ox + oy * oy - 1)
    crossed = false
    if (!(inside > 0)) break
    const root = Math.sqrt(inside)
    let enter = Math.max(0, (-b - root) / a)
    inEnd = false
    let leave = (-b + root) / a
    if (Math.abs(dw) > 1e-9) {
      const s0 = -ow / dw, s1 = (1 - ow) / dw
      inEnd = Math.min(s0, s1) > enter
      if (inEnd) enter = Math.min(s0, s1)
      leave = Math.min(leave, Math.max(s0, s1))
    } else if (ow < 0 || ow > 1) break
    if (enter > leave) break
    crossed = true
    grazed = true
    CHORD[0] = enter
    CHORD[1] = leave
    CHORD[2] = Math.max(enter, Math.min(leave, -b / a))
    entered = enter
    u = Math.max(0, Math.min(1, ow + enter * dw))
    x = ox + enter * dx
    y = oy + enter * dy
  }
  if (!crossed) {
    // the ring the line passes nearest to, seen from the eye: the point of the line as far from the eye as the skin is, and the ring's furthest point toward it
    const mx = (POSED[from * ROW]! + POSED[to * ROW]!) / 2 - EYE[0]!, my = (POSED[from * ROW + 1]! + POSED[to * ROW + 1]!) / 2 - EYE[1]!, mz = (POSED[from * ROW + 2]! + POSED[to * ROW + 2]!) / 2 - EYE[2]!
    let far = Math.sqrt(mx * mx + my * my + mz * mz)
    for (let turn = 0; turn < TURNS; turn++) {
      for (let c = 0; c < 3; c++) P[c] = EYE[c]! + DIR[c]! * far
      AT[0] = u
      ringAt(from, to)
      intoRing(P, from)
      u = Math.max(0, Math.min(1, LOCAL[2]!))
      AT[0] = u
      ringAt(from, to)
      const vx = P[0]! - RING[0]!, vy = P[1]! - RING[1]!, vz = P[2]! - RING[2]!
      const along = vx * DIR[0]! + vy * DIR[1]! + vz * DIR[2]!
      const nx = vx - along * DIR[0]!, ny = vy - along * DIR[1]!, nz = vz - along * DIR[2]!
      x = RING[3]! * nx + RING[4]! * ny + RING[5]! * nz
      y = RING[6]! * nx + RING[7]! * ny + RING[8]! * nz
      const h = Math.sqrt(x * x + y * y) || 1
      const px = RING[0]! + (RING[3]! * x + RING[6]! * y) / h - EYE[0]!, py = RING[1]! + (RING[4]! * x + RING[7]! * y) / h - EYE[1]!, pz = RING[2]! + (RING[5]! * x + RING[8]! * y) / h - EYE[2]!
      far = Math.sqrt(px * px + py * py + pz * pz)
    }
  }
  const h = Math.sqrt(x * x + y * y)
  x = h > 1e-9 ? x / h : 0
  y = h > 1e-9 ? y / h : 1
  // a turn may cross a ring of another height than the line's there: the line is on the piece only inside the ring of its own height
  const within = grazed && TOUCHED[0] === 0 && chordInside(from, to)
  MET[7] = within && !(crossed && (open || !inEnd)) && x >= low && x <= high ? 1 : 0
  MET[9] = within ? 1 : 0
  MET[8] = entered
  if (inEnd && !open) crossed = false
  if (x < low || x > high) {
    // the part of the ring the region has, its end nearest to where the line is
    crossed = false
    x = x < low ? low : high
    y = (y < 0 ? -1 : 1) * Math.sqrt(1 - x * x)
  }
  AT[0] = u
  ringAt(from, to)
  let outward = 0
  for (let c = 0; c < 3; c++) {
    const out = RING[3 + c]! * x + RING[6 + c]! * y
    MET[c] = RING[c]! + out
    outward += out * DIR[c]!
  }
  MET[3] = crossed ? 1 : 0
  measure()
  MET[6] = !crossed && outward > 0.3 * Math.sqrt((RING[3]! ** 2 + RING[4]! ** 2 + RING[5]! ** 2) * x * x + (RING[6]! ** 2 + RING[7]! ** 2 + RING[8]! ** 2) * y * y) ? 1 : 0
  if (crossed) MET[5] = 0
}

const meetEllipsoid = (row: number): void => {
  const o = row * ROW
  let oo = 0, od = 0, dd = 0
  for (let k = 3; k < ROW; k += 3) {
    const size = POSED[o + k]! ** 2 + POSED[o + k + 1]! ** 2 + POSED[o + k + 2]! ** 2
    const e = ((EYE[0]! - POSED[o]!) * POSED[o + k]! + (EYE[1]! - POSED[o + 1]!) * POSED[o + k + 1]! + (EYE[2]! - POSED[o + 2]!) * POSED[o + k + 2]!) / size
    const d = (DIR[0]! * POSED[o + k]! + DIR[1]! * POSED[o + k + 1]! + DIR[2]! * POSED[o + k + 2]!) / size
    oo += e * e
    od += e * d
    dd += d * d
  }
  const inside = od * od - dd * (oo - 1)
  const root = Math.sqrt(Math.max(0, inside))
  MET[6] = 0
  MET[7] = 0
  if (inside > 0 && -od + root > 0) {
    const t = Math.max(0, (-od - root) / dd)
    for (let c = 0; c < 3; c++) MET[c] = EYE[c]! + DIR[c]! * t
    measure()
    MET[3] = 1
    MET[5] = 0
    MET[9] = 1
    return
  }
  MET[3] = 0
  const vx = POSED[o]! - EYE[0]!, vy = POSED[o + 1]! - EYE[1]!, vz = POSED[o + 2]! - EYE[2]!
  const far = Math.sqrt(vx * vx + vy * vy + vz * vz)
  const px = DIR[0]! * far - vx, py = DIR[1]! * far - vy, pz = DIR[2]! * far - vz
  let h = 0
  for (let k = 3; k < ROW; k += 3) h += (px * POSED[o + k]! + py * POSED[o + k + 1]! + pz * POSED[o + k + 2]!) ** 2
  h = Math.sqrt(h) || 1
  for (let c = 0; c < 3; c++) MET[c] = POSED[o + c]!
  for (let k = 3; k < ROW; k += 3) {
    const share = (px * POSED[o + k]! + py * POSED[o + k + 1]! + pz * POSED[o + k + 2]!) / h
    for (let c = 0; c < 3; c++) MET[c] = MET[c]! + POSED[o + k + c]! * share
  }
  measure()
}

// ---- the contact of a region

const REGIONS = AIM_REGIONS.length
/** Per region: the contact and its normal (6, the body's frame) and its distance from the blow's origin. */
const CONTACT = new Float64Array(REGIONS * 6)
const DISTANCE = new Float64Array(REGIONS)

/** The contact on the trunk's front leaves its middle height for the flank from this share of the half breadth, to be on it where the ribs start. */
const FLANK_FROM = 0.4
/** The contact on the ribs stays past this share of the half breadth. */
const RIBS_FROM = 0.75

/** The middle of region `r` on the side facing `FROM`, on its skin, and the normal there, into `CONTACT`. */
const contactOf = (r: number, middle: Middle): void => {
  let { from, to } = middle.piece
  const o = r * 6
  let nx = 0, ny = 0, nz = 0
  if (from === to) {
    const p = from * ROW
    const vx = FROM[0]! - POSED[p]!, vy = FROM[1]! - POSED[p + 1]!, vz = FROM[2]! - POSED[p + 2]!
    let h = 0
    for (let k = 3; k < ROW; k += 3) {
      const size = POSED[p + k]! ** 2 + POSED[p + k + 1]! ** 2 + POSED[p + k + 2]! ** 2
      const share = (vx * POSED[p + k]! + vy * POSED[p + k + 1]! + vz * POSED[p + k + 2]!) / size
      h += share * share
      nx += (share * POSED[p + k]!) / size
      ny += (share * POSED[p + k + 1]!) / size
      nz += (share * POSED[p + k + 2]!) / size
    }
    h = Math.sqrt(h) || 1
    CONTACT[o] = POSED[p]! + vx / h
    CONTACT[o + 1] = POSED[p + 1]! + vy / h
    CONTACT[o + 2] = POSED[p + 2]! + vz / h
  } else {
    let along = middle.along
    AT[0] = along
    ringAt(from, to)
    const vx = FROM[0]! - RING[0]!, vy = FROM[1]! - RING[1]!, vz = FROM[2]! - RING[2]!
    let x = (vx * RING[3]! + vy * RING[4]! + vz * RING[5]!) / (RING[3]! ** 2 + RING[4]! ** 2 + RING[5]! ** 2)
    let y = (vx * RING[6]! + vy * RING[7]! + vz * RING[8]!) / (RING[6]! ** 2 + RING[7]! ** 2 + RING[8]! ** 2)
    const h = Math.sqrt(x * x + y * y)
    x = h > 1e-9 ? x / h : 0
    y = h > 1e-9 ? y / h : 1
    const { flank } = middle
    if (flank !== undefined) {
      const aside = Math.abs(x)
      if (aside > FLANK_FROM) {
        // round to the flank: along the front to the ring shared with the piece beside it, then on that piece; no jump anywhere on the way
        const shared = flank.from === to ? 1 : 0
        if (aside < SIDE_FROM) along += ((shared - along) * (aside - FLANK_FROM)) / (SIDE_FROM - FLANK_FROM)
        else {
          along = 1 - shared + (middle.flankAlong - 1 + shared) * Math.min(1, (aside - SIDE_FROM) / (SIDE_FROM - FLANK_FROM))
          from = flank.from
          to = flank.to
        }
        AT[0] = along
        ringAt(from, to)
      }
    } else if (middle.piece.low > -1 || middle.piece.high < 1) {
      // the ribs, on their own side of the body: from the other side the edge toward the front or the back the blow comes from, by the middle of the side between the two
      const own = middle.piece.low > -1 ? 1 : -1
      if (x * own < RIBS_FROM) {
        const edge = Math.sqrt(1 - RIBS_FROM * RIBS_FROM)
        y = edge * Math.max(-1, Math.min(1, y / edge))
        x = own * Math.sqrt(1 - y * y)
      }
    }
    const a = from * ROW
    const b = to * ROW
    // the way round the ring and the way along the skin: the normal is square to both
    const tx = RING[6]! * x - RING[3]! * y, ty = RING[7]! * x - RING[4]! * y, tz = RING[8]! * x - RING[5]! * y
    const lx = RING[9]! + (POSED[b + 3]! - POSED[a + 3]!) * x + (POSED[b + 6]! - POSED[a + 6]!) * y
    const ly = RING[10]! + (POSED[b + 4]! - POSED[a + 4]!) * x + (POSED[b + 7]! - POSED[a + 7]!) * y
    const lz = RING[11]! + (POSED[b + 5]! - POSED[a + 5]!) * x + (POSED[b + 8]! - POSED[a + 8]!) * y
    nx = ty * lz - tz * ly
    ny = tz * lx - tx * lz
    nz = tx * ly - ty * lx
    const ox = RING[3]! * x + RING[6]! * y, oy = RING[4]! * x + RING[7]! * y, oz = RING[5]! * x + RING[8]! * y
    if (nx * ox + ny * oy + nz * oz < 0) {
      nx = -nx
      ny = -ny
      nz = -nz
    }
    CONTACT[o] = RING[0]! + ox
    CONTACT[o + 1] = RING[1]! + oy
    CONTACT[o + 2] = RING[2]! + oz
  }
  const n = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1
  CONTACT[o + 3] = nx / n
  CONTACT[o + 4] = ny / n
  CONTACT[o + 5] = nz / n
  const dx = CONTACT[o]! - FROM[0]!, dy = CONTACT[o + 1]! - FROM[1]!, dz = CONTACT[o + 2]! - FROM[2]!
  DISTANCE[r] = Math.sqrt(dx * dx + dy * dy + dz * dz)
}

// ---- the choice

const RAD = Math.PI / 180
/** Per region: met by the line, how far along it, how far off it (metres at the body), its angle off it, on the far side. */
const HIT = new Uint8Array(REGIONS)
const DEPTH = new Float64Array(REGIONS)
const OFF = new Float64Array(REGIONS)
const ANGLE = new Float64Array(REGIONS)
/** What the line passing by a region is worth to it, the least the likeliest. */
const COST = new Float64Array(REGIONS)
const USABLE = new Uint8Array(REGIONS)
/** How far along the line it goes into the body by the end of a piece, `Infinity` when it does not. */
const SEAM = new Float64Array(1)
/** A forearm or a hand gives the aim up to what it is held in front of. */
const GIVES_WAY = Uint8Array.from(AIM_REGIONS.map((region) => (region.startsWith('forearm') || region.startsWith('hand') ? 1 : 0)))
/** A body reaches this share of its stature from its pelvis at most (an arm straight up): past the reach and this, no surface of it is looked at. */
const SPAN_OF_STATURE = 0.85
/** Closer than this to the origin along the floor, metres, a region counts at any heading. */
const UNDERFOOT = 0.25
/** Among regions the line only passes by, metres of distance off it that one of depth is worth, and what a point on the far side of the body adds. */
const DEPTH_WEIGHT = 0.1
const FAR_SIDE = 0.2
/** Among surfaces both met, metres one is in front of the other for the nearer to take the aim at once. */
const IN_FRONT = 0.03
const BESIDE_DEPTH = 0.1

/** Per body picked (the best so far, the one held): the contact and its normal, the body's frame (6), its distance, its angle off the line, met by the line. */
type Pick = { body: number; region: number; reached: boolean; readonly at: Float64Array }
const createPick = (): Pick => ({ body: -1, region: -1, reached: false, at: new Float64Array(9) })

/** The region of the body looked at the line picks among the usable ones, `held` the one it picked before (-1: none); -1 when none is usable. */
const chooseRegion = (held: number): number => {
  let met = -1
  let near = -1
  for (let r = 0; r < REGIONS; r++) {
    if (!USABLE[r]) continue
    if (near < 0 || COST[r]! < COST[near]!) near = r
    if (!HIT[r]) continue
    if (met < 0 || GIVES_WAY[r]! < GIVES_WAY[met]! || (GIVES_WAY[r] === GIVES_WAY[met] && DEPTH[r]! < DEPTH[met]!)) met = r
  }
  if (held >= 0 && USABLE[held]) {
    if (met < 0) return near >= 0 && COST[held]! <= COST[near]! + AIM_RULES.regionHold ? held : near
    if (OFF[held]! <= AIM_RULES.regionHold && DEPTH[held]! <= DEPTH[met]! + (HIT[held] ? IN_FRONT : BESIDE_DEPTH) && GIVES_WAY[held]! <= GIVES_WAY[met]!) return held
  }
  return met >= 0 ? met : near
}

export const createRegionAim = <B extends DrawnAimBody = AimBody>(): RegionAim<B> => {
  let heldBody: DrawnAimBody['id'] | null = null
  let heldRegion = -1
  let looked = 0
  let best = createPick()
  let spare = createPick()
  const kept = createPick()
  let out: AimedRegion<B> | null = null

  const idOf = (body: DrawnAimBody): DrawnAimBody['id'] => body.id ?? body.posed

  /** Whether the contact of `r` is where the blow goes: its reach and its opening. */
  const inReach = (r: number): boolean => {
    if (!(DISTANCE[r]! <= LIMITS[1]! && DISTANCE[r]! >= LIMITS[0]!)) return false
    if (LIMITS[2]! <= -1) return true
    const dx = CONTACT[r * 6]! - FROM[0]!, dz = CONTACT[r * 6 + 2]! - FROM[2]!
    const flat = Math.sqrt(dx * dx + dz * dz)
    return flat < UNDERFOOT || dx * HEADING[0]! + dz * HEADING[1]! >= flat * LIMITS[2]!
  }

  /** Looks at body `i` along the line and writes what it picks of it into `pick`; `pick.region` is -1 when the body is out of reach. */
  const look = (body: DrawnAimBody, i: number, line: AimLine, pick: Pick): void => {
    pick.region = -1
    const { skeleton, posed, frame } = body
    const c = Math.cos(frame.yaw), s = Math.sin(frame.yaw)
    const ox = line.origin[0]! - frame.x, oz = line.origin[2]! - frame.z
    FROM[0] = ox * c - oz * s
    FROM[1] = line.origin[1]! - frame.y
    FROM[2] = ox * s + oz * c
    const px = posed.position[0]! - FROM[0]!, py = posed.position[1]! - FROM[1]!, pz = posed.position[2]! - FROM[2]!
    const span = LIMITS[1]! + SPAN_OF_STATURE * skeleton.measures.stature
    if (!(px * px + py * py + pz * pz <= span * span)) return
    const surfaces = surfacesOf(skeleton)
    poseRows(surfaces, posed)
    const wx = LIMITS[3]!, wz = LIMITS[4]!
    HEADING[0] = wx * c - wz * s
    HEADING[1] = wx * s + wz * c
    let anyone = false
    let usable = false
    for (let r = 0; r < REGIONS; r++) {
      contactOf(r, surfaces.middles[r]!)
      const reached = inReach(r)
      const taken = line.regions === undefined || line.regions.includes(AIM_REGIONS[r]!)
      anyone = anyone || reached
      USABLE[r] = reached && taken ? 1 : 0
      usable = usable || (reached && taken)
    }
    if (!anyone) return
    if (!usable) {
      // somebody in reach, but by none of the regions the blow takes: the one the least out of its reach
      let nearest = -1
      let least = Infinity
      for (let r = 0; r < REGIONS; r++) {
        if (line.regions !== undefined && !line.regions.includes(AIM_REGIONS[r]!)) continue
        const over = Math.max(0, DISTANCE[r]! - LIMITS[1]!, LIMITS[0]! - DISTANCE[r]!)
        if (over < least) {
          least = over
          nearest = r
        }
      }
      if (nearest < 0) return
      USABLE[nearest] = 1
    }
    const ex = line.eye[0]! - frame.x, ez = line.eye[2]! - frame.z
    EYE[0] = ex * c - ez * s
    EYE[1] = line.eye[1]! - frame.y
    EYE[2] = ex * s + ez * c
    const l = Math.sqrt(line.look[0]! ** 2 + line.look[1]! ** 2 + line.look[2]! ** 2) || 1
    DIR[0] = (line.look[0]! * c - line.look[2]! * s) / l
    DIR[1] = line.look[1]! / l
    DIR[2] = (line.look[0]! * s + line.look[2]! * c) / l
    // off the line in metres at the body, whichever of its parts it is
    const bx = posed.position[0]! - EYE[0]!, by = posed.position[1]! - EYE[1]!, bz = posed.position[2]! - EYE[2]!
    const range = Math.max(0.3, Math.sqrt(bx * bx + by * by + bz * bz))
    for (let r = 0; r < REGIONS; r++) {
      HIT[r] = 0
      COST[r] = Infinity
      OFF[r] = Infinity
      DEPTH[r] = 0
    }
    let met = false
    TOUCHED[0] = 0
    SEAM[0] = Infinity
    for (let p = 0; p < surfaces.pieces.length; p++) {
      const piece = surfaces.pieces[p]!
      const r = piece.region
      if (!USABLE[r]) continue
      looked++
      if (piece.from === piece.to) meetEllipsoid(piece.from)
      else meetLoft(piece)
      const hit = MET[3]!
      if (hit && MET[9]) {
        met = true
        TOUCHED[0] = 1
      }
      if (MET[7] && MET[8]! < SEAM[0]!) SEAM[0] = MET[8]!
      const off = MET[5]! * range + MET[6]! * FAR_SIDE
      const cost = off + DEPTH_WEIGHT * MET[4]!
      if (hit < HIT[r]! || (hit === HIT[r] && (hit ? MET[4]! >= DEPTH[r]! : cost >= COST[r]!))) continue
      COST[r] = cost
      HIT[r] = hit
      DEPTH[r] = MET[4]!
      OFF[r] = off
      ANGLE[r] = MET[5]!
    }
    // right on a seam: on the body, unless the line got there through a region the blow does not take
    if (!met && SEAM[0]! < Infinity) {
      met = true
      for (let p = 0; p < surfaces.pieces.length; p++) {
        const piece = surfaces.pieces[p]!
        if (USABLE[piece.region]) continue
        looked++
        if (piece.from === piece.to) meetEllipsoid(piece.from)
        else meetLoft(piece)
        if (MET[3] && MET[4]! < SEAM[0]!) met = false
      }
    }
    const region = chooseRegion(idOf(body) === heldBody ? heldRegion : -1)
    pick.body = i
    pick.region = region
    pick.reached = usable
    for (let k = 0; k < 6; k++) pick.at[k] = CONTACT[region * 6 + k]!
    pick.at[6] = DISTANCE[region]!
    pick.at[7] = met ? 0 : ANGLE[region]!
    pick.at[8] = met ? 1 : 0
  }

  /** Whether `a` is picked over `b`: in reach by a region taken, then met by the line, then nearer to it, then nearer to the blow's origin. */
  const beats = (a: Pick, b: Pick): boolean => {
    if (b.region < 0) return true
    if (a.reached !== b.reached) return a.reached
    if (a.at[8] !== b.at[8]) return a.at[8]! > b.at[8]!
    if (Math.abs(a.at[7]! - b.at[7]!) > AIM_RULES.tieAngle * RAD) return a.at[7]! < b.at[7]!
    return a.at[6]! < b.at[6]!
  }

  const copy = (from: Pick, to: Pick): void => {
    to.body = from.body
    to.region = from.region
    to.reached = from.reached
    for (let k = 0; k < to.at.length; k++) to.at[k] = from.at[k]!
  }

  return {
    get looked() {
      return looked
    },
    reset() {
      heldBody = null
      heldRegion = -1
    },
    pick(bodies, line) {
      looked = 0
      LIMITS[0] = line.min ?? 0
      LIMITS[1] = line.max
      LIMITS[2] = line.opening >= 180 ? -1 : Math.cos(line.opening * RAD)
      LIMITS[3] = Math.sin(line.yaw)
      LIMITS[4] = Math.cos(line.yaw)
      best.region = -1
      kept.region = -1
      for (let i = 0; i < bodies.length; i++) {
        look(bodies[i]!, i, line, spare)
        if (spare.region < 0) continue
        if (idOf(bodies[i]!) === heldBody) copy(spare, kept)
        if (!beats(spare, best)) continue
        const old = best
        best = spare
        spare = old
      }
      if (best.region < 0) {
        heldBody = null
        heldRegion = -1
        return null
      }
      if (kept.region >= 0 && kept.body !== best.body && kept.reached === best.reached) {
        // the body held gives way to one the line meets in front of it, else only once the line is off it by the hold
        const covered = kept.at[8] === 1 && best.at[8] === 1 && best.at[6]! < kept.at[6]! - AIM_RULES.tieDistance
        if (!covered && kept.at[7]! <= best.at[7]! + AIM_RULES.bodyHold * RAD) copy(kept, best)
      }
      const body = bodies[best.body]!
      const region = AIM_REGIONS[best.region]!
      heldBody = idOf(body)
      heldRegion = best.region
      out ??= { body, region, segment: AIM_REGION_SEGMENT[region], direct: false, inReach: true, distance: 0.5, point: new Float64Array(3), normal: new Float64Array(3) }
      out.body = body
      out.region = region
      out.segment = AIM_REGION_SEGMENT[region]
      out.direct = best.at[8] === 1
      out.inReach = best.reached
      out.distance = best.at[6]!
      const { frame } = body
      const c = Math.cos(frame.yaw), s = Math.sin(frame.yaw)
      const at = best.at
      out.point[0] = frame.x + at[0]! * c + at[2]! * s
      out.point[1] = frame.y + at[1]!
      out.point[2] = frame.z - at[0]! * s + at[2]! * c
      out.normal[0] = at[3]! * c + at[5]! * s
      out.normal[1] = at[4]!
      out.normal[2] = at[5]! * c - at[3]! * s
      return out
    },
  }
}
