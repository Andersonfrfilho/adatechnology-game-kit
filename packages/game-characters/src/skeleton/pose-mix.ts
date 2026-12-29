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
const PELVIS = MOTION_GROUPS.indexOf('pelvis')

/** Turns a posed body as a whole about its root (the pelvis) by the unit quaternion `q` and puts the root at `(rootX, rootY, rootZ)`. */
export const turnBody = (posed: Pick<PosedSkeleton, 'position' | 'orientation'>, count: number, qx: number, qy: number, qz: number, qw: number, rootX: number, rootY: number, rootZ: number): void => {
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
  UNIFORM.fill(w)
  UNIFORM[ARMS] = armsWeight
  mixBy(skeleton, a, b, w, UNIFORM, rootWeight, out)
}
const UNIFORM = new Float64Array(MOTION_GROUPS.length)
/** `mixPoses` with a share of the way for each part of the body (`MOTION_GROUPS`); the pelvis' is the body's place and turn too. */
export const mixPosesByGroup = (skeleton: Skeleton, a: MixablePose, b: MixablePose, weights: ArrayLike<number>, out: MixablePose): void => mixBy(skeleton, a, b, weights[PELVIS]!, weights, weights[PELVIS]!, out)
const mixBy = (skeleton: Skeleton, a: MixablePose, b: MixablePose, w: number, weights: ArrayLike<number>, rootWeight: number, out: MixablePose): void => {
  const { pose, posed, groups } = scratchOf(skeleton)
  for (let k = 0; k < pose.length; k++) pose[k] = a.angles[k]! + (b.angles[k]! - a.angles[k]!) * weights[groups[k]!]!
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

const LIMITS = new WeakMap<Skeleton, { readonly min: Float64Array; readonly max: Float64Array }>()
/** The range of each pose slot. */
export const limitsOf = (skeleton: Skeleton): { readonly min: Float64Array; readonly max: Float64Array } => {
  let limits = LIMITS.get(skeleton)
  if (limits) return limits
  limits = { min: new Float64Array(skeleton.poseSize).fill(-Infinity), max: new Float64Array(skeleton.poseSize).fill(Infinity) }
  for (let i = 1; i < skeleton.count; i++) {
    for (let k = 0; k < skeleton.slotCount[i]!; k++) {
      limits.min[skeleton.slot[i]! + k] = skeleton.min[i * 3 + k]!
      limits.max[skeleton.slot[i]! + k] = skeleton.max[i * 3 + k]!
    }
  }
  LIMITS.set(skeleton, limits)
  return limits
}
/**
 * `out` the body of `from` with `delta` degrees more at each joint (inside its range), leaning as a whole over its feet by `front` (forward) and `side` (to its left) radians; its feet stay on the
 * floor it stood on. No allocation after a skeleton's first call; `out` is not `from`.
 */
export const bendPose = (skeleton: Skeleton, from: MixablePose, delta: ArrayLike<number>, front: number, side: number, out: MixablePose): void => {
  const { pose, posed } = scratchOf(skeleton)
  const { min, max } = limitsOf(skeleton)
  for (let k = 0; k < pose.length; k++) pose[k] = delta[k] === 0 ? from.angles[k]! : Math.min(Math.max(max[k]!, from.angles[k]!), Math.max(Math.min(min[k]!, from.angles[k]!), from.angles[k]! + delta[k]!))
  for (let k = 0; k < 3; k++) pose[k] = 0
  for (let k = 0; k < skeleton.slotCount[0]!; k++) pose[skeleton.slot[0]! + k] = 0
  poseSkeleton(skeleton, pose, posed, false)
  const q = from.orientation
  const [ax, az, aw] = [Math.sin(front / 2), -Math.sin(side / 2), Math.cos(front / 2) * Math.cos(side / 2)]
  const length = 1 / Math.hypot(ax, az, aw)
  const [x, z, w] = [ax * length, az * length, aw * length]
  const high = from.position[1]!
  turnBody(
    posed, skeleton.count,
    w * q[0]! + x * q[3]! - z * q[1]!, w * q[1]! + z * q[0]! - x * q[2]!, w * q[2]! + x * q[1]! + z * q[3]!, w * q[3]! - x * q[0]! - z * q[2]!,
    from.position[0]! + high * Math.sin(side), high, from.position[2]! + high * Math.sin(front),
  )
  // the foot that carried it still does: read at the ankles and the toes, the body's own lowest point is not looked for again
  let [was, is] = [Infinity, Infinity]
  for (const name of FEET) {
    const at = skeleton.index.get(name)! * 3 + 1
    was = Math.min(was, from.position[at]!)
    is = Math.min(is, posed.position[at]!)
  }
  for (let k = 0; k < posed.position.length; k += 3) posed.position[k + 1] = posed.position[k + 1]! + was - is
  out.position.set(posed.position)
  out.orientation.set(posed.orientation)
  out.angles.set(posed.angles)
  for (let k = 0; k < skeleton.slotCount[0]!; k++) out.angles[skeleton.slot[0]! + k] = from.angles[skeleton.slot[0]! + k]!
  out.low = from.low
}
const FEET = ['toesL', 'toesR'] as const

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

/** One swing of a limp joint in the air: its slot, how far it goes to either side of `rest` (degrees), and its turns a second. */
type LimpSwing = { readonly slot: number; readonly rest: number; readonly far: number; readonly rate: number; readonly phase: number }
/** Design values, no source: how far the joints of a body with no tone swing as it tumbles. The small ones trail the big ones (`rate`, `phase`); a hinge only folds. */
const LIMP_SWINGS: readonly (readonly [joint: string, axis: string, rest: number, far: number, rate: number])[] = [
  ['lumbar', 'flexion', 4, 20, 1.3], ['lumbar', 'lateralFlexion', 0, 12, 1.1], ['thoracic', 'flexion', 3, 12, 1.5], ['thoracic', 'twist', 0, 16, 1.2],
  ['neck', 'flexion', 0, 22, 2], ['neck', 'lateralFlexion', 0, 16, 1.7], ['head', 'flexion', 0, 9, 2.3],
  ['shoulder', 'flexion', 50, 62, 1.5], ['shoulder', 'abduction', 48, 34, 1.2], ['elbow', 'flexion', 44, 40, 2.1], ['wrist', 'flexion', 0, 38, 2.7],
  ['hip', 'flexion', 24, 34, 1.2], ['hip', 'abduction', 12, 12, 1], ['knee', 'flexion', 46, 42, 1.7], ['ankle', 'flexion', -12, 12, 2.2],
]
const LIMP_CACHE = new WeakMap<Skeleton, readonly LimpSwing[]>()
const limpSwingsOf = (skeleton: Skeleton): readonly LimpSwing[] => {
  let swings = LIMP_CACHE.get(skeleton)
  if (!swings) {
    const made: LimpSwing[] = []
    for (const [joint, axis, rest, far, rate] of LIMP_SWINGS)
      for (const id of skeleton.index.has(joint) ? [joint] : [`${joint}L`, `${joint}R`]) {
        const j = skeleton.index.get(id)
        const k = j === undefined ? -1 : skeleton.defs[j]!.axes.findIndex((entry) => entry.name === axis)
        if (j !== undefined && k >= 0) made.push({ slot: skeleton.slot[j]! + k, rest, far, rate: id.endsWith('R') ? rate * 1.17 : rate, phase: made.length * 2.4 })
      }
    LIMP_CACHE.set(skeleton, (swings = made))
  }
  return swings
}

/**
 * `out` the body of `from` with no tone, `seconds` into being thrown: every joint swings on its own clock about a loose, half folded rest, each within its range, no two bodies alike (`seed`, 0 to
 * 1). `share` (0 to 1) is how much of it shows: a body is let go as it leaves the ground and lies as its fall says when it lands. The pelvis stays as `from` has it. No allocation after a
 * skeleton's first call; `out` is not `from`.
 */
export const limpPose = (skeleton: Skeleton, from: MixablePose, seconds: number, seed: number, share: number, out: MixablePose): void => {
  const { pose, posed } = scratchOf(skeleton)
  pose.set(from.angles)
  for (const { slot, rest, far, rate, phase } of limpSwingsOf(skeleton)) {
    const own = 0.75 + 0.5 * ((seed * 97 + phase) % 1)
    const swung = rest + far * Math.sin((seconds * rate * own + seed * 5) * 2 * Math.PI + phase)
    pose[slot] = pose[slot]! + (swung - pose[slot]!) * share
  }
  for (let k = 0; k < 3; k++) pose[k] = 0
  for (let k = 0; k < skeleton.slotCount[0]!; k++) pose[skeleton.slot[0]! + k] = 0
  poseSkeleton(skeleton, pose, posed)
  const q = from.orientation
  turnBody(posed, skeleton.count, q[0]!, q[1]!, q[2]!, q[3]!, from.position[0]!, from.position[1]!, from.position[2]!)
  out.position.set(posed.position)
  out.orientation.set(posed.orientation)
  out.angles.set(posed.angles)
  for (let k = 0; k < skeleton.slotCount[0]!; k++) out.angles[skeleton.slot[0]! + k] = from.angles[skeleton.slot[0]! + k]!
  out.low = lowestOf(groundOf(skeleton).volume, posed)
}
