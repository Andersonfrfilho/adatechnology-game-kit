import { MOTION_GROUPS, motionGroupSlotsOf } from './fall-motion'
import { groundOf } from './ground/clips'
import { lowestOf } from './ground/volume'
import { createPose, createPosedSkeleton, poseSkeleton } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * A posed body kept so it can be mixed with another (a change of clip): the world bones a drawing reads, the joint angles that gave them and how high its lowest point is over the floor.
 */
export type MixablePose = {
  /** World position (3 per joint) and orientation (a unit quaternion, 4 per joint). */
  readonly position: Float64Array
  readonly orientation: Float64Array
  /** The angles of `PosedSkeleton.angles` (the pose layout). */
  readonly angles: Float64Array
  /** Metres of the body's lowest point over the floor (`lowestOf`): 0 standing on it, more in a flight. */
  low: number
}

export const createMixablePose = (skeleton: Skeleton): MixablePose => ({ position: new Float64Array(skeleton.count * 3), orientation: new Float64Array(skeleton.count * 4), angles: new Float64Array(skeleton.poseSize), low: 0 })

/** `posed` as a pose to keep (copies; made once per sample, not per frame). */
export const mixablePoseOf = (skeleton: Skeleton, posed: PosedSkeleton): MixablePose => ({
  position: Float64Array.from(posed.position),
  orientation: Float64Array.from(posed.orientation),
  angles: Float64Array.from(posed.angles),
  low: lowestOf(groundOf(skeleton).volume, posed),
})

type Scratch = { readonly pose: Float64Array; readonly posed: PosedSkeleton; readonly groups: ArrayLike<number> }
const SCRATCH = new WeakMap<Skeleton, Scratch>()
const scratchOf = (skeleton: Skeleton): Scratch => {
  let scratch = SCRATCH.get(skeleton)
  if (!scratch) SCRATCH.set(skeleton, (scratch = { pose: createPose(skeleton), posed: createPosedSkeleton(skeleton), groups: motionGroupSlotsOf(skeleton) }))
  return scratch
}
const ARMS = MOTION_GROUPS.indexOf('arms')

/** Turns a posed body as a whole about its root (the pelvis) by the unit quaternion `q` and puts the root at `(rootX, rootY, rootZ)`. */
const turnBody = (posed: Pick<PosedSkeleton, 'position' | 'orientation'>, count: number, qx: number, qy: number, qz: number, qw: number, rootX: number, rootY: number, rootZ: number): void => {
  const { position, orientation } = posed
  const pivotX = position[0]!
  const pivotY = position[1]!
  const pivotZ = position[2]!
  for (let i = 0; i < count; i++) {
    const x = position[i * 3]! - pivotX
    const y = position[i * 3 + 1]! - pivotY
    const z = position[i * 3 + 2]! - pivotZ
    const tx = 2 * (qy * z - qz * y)
    const ty = 2 * (qz * x - qx * z)
    const tz = 2 * (qx * y - qy * x)
    position[i * 3] = rootX + x + qw * tx + qy * tz - qz * ty
    position[i * 3 + 1] = rootY + y + qw * ty + qz * tx - qx * tz
    position[i * 3 + 2] = rootZ + z + qw * tz + qx * ty - qy * tx
    const ox = orientation[i * 4]!
    const oy = orientation[i * 4 + 1]!
    const oz = orientation[i * 4 + 2]!
    const ow = orientation[i * 4 + 3]!
    orientation[i * 4] = qw * ox + qx * ow + qy * oz - qz * oy
    orientation[i * 4 + 1] = qw * oy - qx * oz + qy * ow + qz * ox
    orientation[i * 4 + 2] = qw * oz + qx * oy - qy * ox + qz * ow
    orientation[i * 4 + 3] = qw * ow - qx * ox - qy * oy - qz * oz
  }
}

/**
 * `out` the pose `w` of the way from `a` to `b` (0: a, 1: b), for one skeleton. The mix is made where a body moves, at its joints: each angle goes from the one to the other (inside its
 * range, as both ends are), the pelvis turns along the shorter arc, and the body is built again down the chain, so no bone changes length (mixing the bones' world positions in a straight
 * line pulled a forearm to a quarter of its length). It then rests as high over the floor as the two do, mixed: on it between two poses on it, never under it. `armsWeight` is the arms' own
 * share of the way (default `w`): limp arms fall on their own clock (`LIMP_ARMS_DROP`). `rootWeight` is the pelvis's (its place and its turn; default `w`): a limp body rolls over before its
 * limbs unfold, and unfolding them under it first would push it up. No allocation after a skeleton's first call; `out` is neither `a` nor `b`.
 */
export const mixPoses = (skeleton: Skeleton, a: MixablePose, b: MixablePose, w: number, out: MixablePose, armsWeight: number = w, rootWeight: number = w): void => {
  const { pose, posed, groups } = scratchOf(skeleton)
  for (let k = 0; k < pose.length; k++) pose[k] = a.angles[k]! + (b.angles[k]! - a.angles[k]!) * (groups[k] === ARMS ? armsWeight : w)
  // the root (pelvis) turns and goes as a whole: built unturned here, then turned by the quaternion between the two (its angles have more than one way of saying a turn)
  for (let k = 0; k < 3; k++) pose[k] = 0
  for (let k = 0; k < skeleton.slotCount[0]!; k++) pose[skeleton.slot[0]! + k] = 0
  poseSkeleton(skeleton, pose, posed, false)

  const aq = a.orientation
  const bq = b.orientation
  const sign = aq[0]! * bq[0]! + aq[1]! * bq[1]! + aq[2]! * bq[2]! + aq[3]! * bq[3]! < 0 ? -1 : 1
  let qx = aq[0]! + (sign * bq[0]! - aq[0]!) * rootWeight
  let qy = aq[1]! + (sign * bq[1]! - aq[1]!) * rootWeight
  let qz = aq[2]! + (sign * bq[2]! - aq[2]!) * rootWeight
  let qw = aq[3]! + (sign * bq[3]! - aq[3]!) * rootWeight
  const unit = 1 / Math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw)
  qx *= unit
  qy *= unit
  qz *= unit
  qw *= unit
  const rootX = a.position[0]! + (b.position[0]! - a.position[0]!) * rootWeight
  const rootY = a.position[1]! + (b.position[1]! - a.position[1]!) * rootWeight
  const rootZ = a.position[2]! + (b.position[2]! - a.position[2]!) * rootWeight

  turnBody(posed, skeleton.count, qx, qy, qz, qw, rootX, rootY, rootZ)
  const { position, orientation } = posed
  const low = a.low + (b.low - a.low) * w
  const lift = low - lowestOf(groundOf(skeleton).volume, posed)
  for (let k = 0; k < position.length; k += 3) position[k + 1] = position[k + 1]! + lift
  out.position.set(position)
  out.orientation.set(orientation)
  out.angles.set(posed.angles)
  // the root's turn is its quaternion: its angles stay the nearer end's (they are not read back: the mix builds the root unturned)
  for (let k = 0; k < skeleton.slotCount[0]!; k++) out.angles[skeleton.slot[0]! + k] = (w < 0.5 ? a : b).angles[skeleton.slot[0]! + k]!
  out.low = low
}

/** Raises or lowers a posed body as a whole until its pelvis is `height` metres over the floor, or as low as its lowest point on the floor lets it. */
export const liftPose = (pose: MixablePose, height: number): void => {
  const { position } = pose
  const lift = Math.max(height - position[1]!, -pose.low)
  for (let k = 0; k < position.length; k += 3) position[k + 1] = position[k + 1]! + lift
  pose.low += lift
}

/** Turns a posed body as a whole by `turn` radians about the vertical of its place's origin (as a yaw) and then moves it by `(x, y, z)` metres: the same body, seen from another place. */
export const movePose = (skeleton: Skeleton, pose: MixablePose, x: number, y: number, z: number, turn: number): void => {
  const { position } = pose
  const c = Math.cos(turn)
  const s = Math.sin(turn)
  turnBody(pose, skeleton.count, 0, Math.sin(turn / 2), 0, Math.cos(turn / 2), x + c * position[0]! + s * position[2]!, y + position[1]!, z - s * position[0]! + c * position[2]!)
  pose.low += y
}

/** The cosine and sine parts of half the turn about the vertical that brings `b`'s pelvis nearest to `a`'s, into `HEADING`; their length is the cosine of half the tilt left. */
const HEADING = new Float64Array(2)
const headingBetween = (a: MixablePose, b: MixablePose): void => {
  const p = a.orientation
  const q = b.orientation
  HEADING[0] = p[0]! * q[0]! + p[1]! * q[1]! + p[2]! * q[2]! + p[3]! * q[3]!
  // `p` against (0, 1, 0, 0) times `q`
  HEADING[1] = p[0]! * q[2]! + p[1]! * q[3]! - p[2]! * q[0]! - p[3]! * q[1]!
}

/** Radians the pelvis of `a` has to tip over to be as `b`'s is, whatever way either faces: a turn about the vertical is not a fall. */
export const tiltBetween = (a: MixablePose, b: MixablePose): number => {
  headingBetween(a, b)
  return 2 * Math.acos(Math.min(1, Math.hypot(HEADING[0]!, HEADING[1]!)))
}

/** `out` the pose `from` turned about the vertical to the heading nearest to `to`'s, its pelvis over the same point of the floor as `to`'s: what is left between the two is a tilt. `out` is not `from`. */
export const facePose = (skeleton: Skeleton, from: MixablePose, to: MixablePose, out: MixablePose): void => {
  const { posed } = scratchOf(skeleton)
  posed.position.set(from.position)
  posed.orientation.set(from.orientation)
  headingBetween(to, from)
  const length = Math.hypot(HEADING[0]!, HEADING[1]!)
  // upside down to each other no heading is nearer: it keeps its own
  const cos = length > 1e-9 ? HEADING[0]! / length : 1
  const sin = length > 1e-9 ? HEADING[1]! / length : 0
  turnBody(posed, skeleton.count, 0, sin, 0, cos, to.position[0]!, from.position[1]!, to.position[2]!)
  out.position.set(posed.position)
  out.orientation.set(posed.orientation)
  out.angles.set(from.angles)
  out.low = from.low
}

/**
 * `out` the body of `from` in the air: turned as a whole about its pelvis by `pitch` (about its own left-right axis) and then `roll` (about its front-back axis), radians, with the pelvis
 * `height` metres over the floor, or as high as keeps its lowest point on it. No allocation after a skeleton's first call; `out` is not `from`.
 */
export const tumblePose = (skeleton: Skeleton, from: MixablePose, pitch: number, roll: number, height: number, out: MixablePose): void => {
  const { posed } = scratchOf(skeleton)
  posed.position.set(from.position)
  posed.orientation.set(from.orientation)
  const cp = Math.cos(pitch / 2)
  const sp = Math.sin(pitch / 2)
  const cr = Math.cos(roll / 2)
  const sr = Math.sin(roll / 2)
  turnBody(posed, skeleton.count, cr * sp, sr * sp, sr * cp, cr * cp, from.position[0]!, height, from.position[2]!)
  out.position.set(posed.position)
  out.orientation.set(posed.orientation)
  out.angles.set(from.angles)
  out.low = lowestOf(groundOf(skeleton).volume, posed)
  liftPose(out, height)
}
