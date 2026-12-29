import { declaredPose } from './ground/solve'
import { groundOf } from './ground/clips'
import { lowestOf } from './ground/volume'
import { MOTION_GROUPS, motionGroupSlotsOf } from './fall-motion'
import { mixablePoseOf, movePose } from './pose-mix'
import type { MixablePose } from './pose-mix'
import type { RiseExit } from './rise-exit'
import { slackElbows, slackHands } from './slack-arms'
import { createPose, createPosedSkeleton, poseSkeleton } from './skeleton'
import type { Skeleton } from './skeleton'
import { createFloorSettler } from './undead-floor'

/**
 * The way up of a dead body folded backwards: from its back it plants its feet and heaves the hips up, the hands behind its head; the hips go over the feet with the trunk still hanging upside down
 * behind them; then the spine comes back over the hips a piece at a time, from the loins to the neck. No living back folds like that (the joints of the skeleton stop at some 30 degrees): the
 * spine is broken in three places, and what it bends past its joints is declared apart (`folds`, `foldSpine`), an injury and not a range nobody has. Every number is a design value, no source.
 */

type Angles = Readonly<Record<string, number>>
type Folds = readonly [loins: number, chest: number, neck: number]
type BackKey = { readonly at: number; readonly angles: Angles | 'lying' | 'stand'; readonly folds: Folds; readonly isSnap?: boolean; /** Both ends of the body are on the floor. */ readonly isDown?: boolean }

const KEYS: readonly BackKey[] = [
  { at: 0, isDown: true, angles: 'lying', folds: [0, 0, 0] },
  { at: 0.15, isDown: true, folds: [0, 0, 0], angles: { 'pelvis.flexion': -88, 'lumbar.flexion': -4, 'neck.flexion': -12, 'neck.lateralFlexion': 10, 'jaw.opening': 14, 'shoulderL.flexion': 150, 'shoulderR.flexion': 132, 'shoulderL.abduction': 26, 'shoulderR.abduction': 34, 'elbowL.flexion': 84, 'elbowR.flexion': 96, 'wristL.flexion': -40, 'wristR.flexion': -34, 'hipL.flexion': 44, 'hipR.flexion': 34, 'kneeL.flexion': 118, 'kneeR.flexion': 104, 'hipL.abduction': 10, 'hipR.abduction': 14, 'ankleL.dorsiflexion': -14, 'ankleR.dorsiflexion': -18 } },
  { at: 0.34, isDown: true, folds: [16, 12, 18], angles: { 'pelvis.flexion': -104, 'lumbar.flexion': -16, 'thoracic.flexion': -11, 'thoracic.twist': 6, 'neck.flexion': -28, 'head.flexion': -12, 'jaw.opening': 22, 'shoulderL.flexion': 172, 'shoulderR.flexion': 160, 'shoulderL.abduction': 14, 'shoulderR.abduction': 22, 'elbowL.flexion': 40, 'elbowR.flexion': 58, 'wristL.flexion': -62, 'wristR.flexion': -54, 'hipL.flexion': -16, 'hipR.flexion': -10, 'kneeL.flexion': 94, 'kneeR.flexion': 98, 'hipL.abduction': 8, 'hipR.abduction': 12, 'ankleL.dorsiflexion': 6, 'ankleR.dorsiflexion': 4 } },
  { at: 0.5, isDown: true, folds: [46, 36, 26], angles: { 'pelvis.flexion': -66, 'lumbar.flexion': -17, 'thoracic.flexion': -11, 'thoracic.twist': -5, 'neck.flexion': -24, 'neck.lateralFlexion': 8, 'head.flexion': -12, 'jaw.opening': 26, 'shoulderL.flexion': 164, 'shoulderR.flexion': 148, 'shoulderL.abduction': 24, 'shoulderR.abduction': 30, 'elbowL.flexion': 30, 'elbowR.flexion': 46, 'wristL.flexion': 14, 'wristR.flexion': 26, 'hipL.flexion': -19, 'hipR.flexion': -12, 'kneeL.flexion': 62, 'kneeR.flexion': 70, 'hipL.abduction': 7, 'hipR.abduction': 10, 'hipL.internalRotation': 14, 'hipR.internalRotation': 18, 'ankleL.dorsiflexion': 15, 'ankleR.dorsiflexion': 16 } },
  { at: 0.64, folds: [50, 40, 30], angles: { 'pelvis.flexion': -32, 'lumbar.flexion': -17, 'thoracic.flexion': -11, 'thoracic.twist': 7, 'neck.flexion': -24, 'neck.lateralFlexion': -10, 'head.flexion': -12, 'jaw.opening': 18, 'shoulderL.flexion': 134, 'shoulderR.flexion': 112, 'shoulderL.abduction': 48, 'shoulderR.abduction': 56, 'elbowL.flexion': 28, 'elbowR.flexion': 40, 'wristL.flexion': 30, 'wristR.flexion': 38, 'hipL.flexion': -17, 'hipR.flexion': -10, 'kneeL.flexion': 34, 'kneeR.flexion': 42, 'hipL.abduction': 6, 'hipR.abduction': 9, 'hipL.internalRotation': 18, 'hipR.internalRotation': 24, 'ankleL.dorsiflexion': 18, 'ankleR.dorsiflexion': 18 } },
  { at: 0.72, isSnap: true, folds: [8, 40, 30], angles: { 'pelvis.flexion': -14, 'pelvis.lateralFlexion': 5, 'lumbar.flexion': -12, 'lumbar.lateralFlexion': -8, 'thoracic.flexion': -11, 'neck.flexion': -24, 'neck.lateralFlexion': -6, 'head.flexion': -12, 'jaw.opening': 24, 'shoulderL.flexion': 34, 'shoulderR.flexion': 22, 'shoulderL.abduction': 92, 'shoulderR.abduction': 78, 'elbowL.flexion': 28, 'elbowR.flexion': 40, 'wristL.flexion': 34, 'wristR.flexion': 40, 'hipL.flexion': 0, 'hipR.flexion': 6, 'kneeL.flexion': 30, 'kneeR.flexion': 36, 'hipL.abduction': 6, 'hipR.abduction': 8, 'hipL.internalRotation': 20, 'hipR.internalRotation': 24, 'ankleL.dorsiflexion': 16, 'ankleR.dorsiflexion': 16 } },
  { at: 0.83, isSnap: true, folds: [0, 5, 30], angles: { 'pelvis.flexion': 0, 'pelvis.lateralFlexion': -4, 'lumbar.flexion': 0, 'lumbar.lateralFlexion': 6, 'thoracic.flexion': -6, 'thoracic.lateralFlexion': 7, 'neck.flexion': -20, 'neck.lateralFlexion': 8, 'head.flexion': -10, 'jaw.opening': 28, 'shoulderL.flexion': 10, 'shoulderR.flexion': 4, 'shoulderL.abduction': 40, 'shoulderR.abduction': 30, 'elbowL.flexion': 30, 'elbowR.flexion': 44, 'wristL.flexion': 34, 'wristR.flexion': 42, 'hipL.flexion': 14, 'hipR.flexion': 18, 'kneeL.flexion': 28, 'kneeR.flexion': 34, 'hipL.abduction': 6, 'hipR.abduction': 8, 'hipL.internalRotation': 16, 'hipR.internalRotation': 20, 'ankleL.dorsiflexion': 14, 'ankleR.dorsiflexion': 16 } },
  { at: 1, angles: 'stand', isSnap: true, folds: [0, 0, 0] },
]
/** Where it leaves the hips of the body, from where they stood before the fall, and that it faces as it did. */
export const UNDEAD_BACK_EXIT: RiseExit = { x: 0, z: 0, turn: 0 }
/** Where the feet lie planted from. */
const PLANTED = 0.15
/** How late the arms and the head are in a move, share of it. */
const LATE: Readonly<Record<string, number>> = { pelvis: 0, legs: 0, trunk: 0.06, head: 0.12, arms: 0.16 }

const smooth = (t: number): number => t * t * (3 - 2 * t)
const clamp01 = (t: number): number => Math.min(1, Math.max(0, t))
/** A piece of the spine that goes back into its place: nothing, then most of the way at once, then the rest. */
const snap = (t: number): number => 0.82 * smooth(clamp01((t - 0.12) / 0.45)) + 0.18 * smooth(t)
const segmentAt = (share: number): number => {
  let n = 0
  while (n < KEYS.length - 2 && share >= KEYS[n + 1]!.at) n++
  return n
}

/** Shares of the way up at which a joint cracks, and how hard (0 to 1). */
export const UNDEAD_BACK_CRACKS: readonly (readonly [at: number, force: number])[] = [[0.17, 0.35], [0.25, 0.5], [0.3, 0.45], [0.4, 0.7], [0.45, 0.6], [0.55, 0.4], [0.665, 1], [0.69, 0.7], [0.755, 1], [0.78, 0.75], [0.87, 0.9], [0.9, 0.6]]

/** Degrees the loins, the chest and the neck are folded back past their joints at `share` of the way up, into `out`. */
export const spineFoldsAt = (share: number, out: Float64Array): void => {
  const n = segmentAt(share)
  const [a, b] = [KEYS[n]!, KEYS[n + 1]!]
  const t = clamp01((share - a.at) / (b.at - a.at))
  const w = b.isSnap ? snap(t) : smooth(t)
  for (let k = 0; k < 3; k++) out[k] = a.folds[k]! + (b.folds[k]! - a.folds[k]!) * w
}

const SPINE = ['lumbar', 'thoracic', 'neck'] as const
const ABOVE = new WeakMap<Skeleton, readonly (readonly number[])[]>()
/** The joints each piece of the spine carries, itself first. */
const aboveOf = (skeleton: Skeleton): readonly (readonly number[])[] => {
  let above = ABOVE.get(skeleton)
  if (!above) {
    above = SPINE.map((name) => {
      const root = skeleton.index.get(name)!
      const carried = new Set([root])
      for (let i = root + 1; i < skeleton.count; i++) if (carried.has(skeleton.parent[i]!)) carried.add(i)
      return [...carried]
    })
    ABOVE.set(skeleton, above)
  }
  return above
}
/** Folds the spine of a posed body back past its joints by `folds` degrees at the loins, the chest and the neck: the last thing done to a body before it is drawn, its angles do not hold it. */
export const foldSpine = (skeleton: Skeleton, pose: Pick<MixablePose, 'position' | 'orientation'>, folds: ArrayLike<number>): void => {
  const { position: p, orientation: q } = pose
  // the pelvis' own left, which every piece folds about
  const [x, y, z, w] = [q[0]!, q[1]!, q[2]!, q[3]!]
  const [lx, ly, lz] = [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)]
  aboveOf(skeleton).forEach((joints, n) => {
    if (!folds[n]) return
    const half = (-folds[n]! * Math.PI) / 360
    const [a, b, c, d] = [lx * Math.sin(half), ly * Math.sin(half), lz * Math.sin(half), Math.cos(half)]
    const root = joints[0]! * 3
    const [px, py, pz] = [p[root]!, p[root + 1]!, p[root + 2]!]
    for (const joint of joints) {
      const [i, o] = [joint * 3, joint * 4]
      const [vx, vy, vz] = [p[i]! - px, p[i + 1]! - py, p[i + 2]! - pz]
      const [tx, ty, tz] = [2 * (b * vz - c * vy), 2 * (c * vx - a * vz), 2 * (a * vy - b * vx)]
      p[i] = px + vx + d * tx + b * tz - c * ty
      p[i + 1] = py + vy + d * ty + c * tx - a * tz
      p[i + 2] = pz + vz + d * tz + a * ty - b * tx
      const [e, f, g, h] = [q[o]!, q[o + 1]!, q[o + 2]!, q[o + 3]!]
      q[o] = d * e + a * h + b * g - c * f
      q[o + 1] = d * f - a * g + b * h + c * e
      q[o + 2] = d * g + a * f - b * e + c * h
      q[o + 3] = d * h - a * e - b * f - c * g
    }
  })
}

/** The body, once drawn folded (`foldSpine`), has its lowest point on the floor. */
const onFloor = (skeleton: Skeleton, frame: MixablePose, folds: Float64Array): void => {
  const posed = createPosedSkeleton(skeleton)
  posed.position.set(frame.position)
  posed.orientation.set(frame.orientation)
  foldSpine(skeleton, posed, folds)
  movePose(skeleton, frame, 0, -lowestOf(groundOf(skeleton).volume, posed), 0, 0)
}

/** The frames of the way up from `lying` (the last of the fall on its back, in the fall's own frame) to `standing`, facing the way it faced: each still to be folded by `spineFoldsAt` of its share. */
export const undeadBackRiseOf = (skeleton: Skeleton, lying: MixablePose, standing: MixablePose, count: number): readonly MixablePose[] => {
  const groups = motionGroupSlotsOf(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const pose = createPose(skeleton)
  const folds = new Float64Array(3)
  const pitch = declaredPose(skeleton, { 'pelvis.flexion': 1 }).findIndex((value) => value !== 0)
  const angles = KEYS.map((key) => {
    if (key.angles === 'stand') return Float64Array.from(standing.angles)
    const declared = key.angles === 'lying' ? Float64Array.from(lying.angles) : declaredPose(skeleton, key.angles)
    if (key.angles === 'lying') {
      declared.fill(0, 0, 3)
      declared.fill(0, skeleton.slot[0]!, skeleton.slot[0]! + skeleton.slotCount[0]!)
      declared[pitch] = -90
    } else {
      slackElbows(skeleton, declared)
      slackHands(skeleton, declared, 1.2, 1.5)
    }
    return declared
  })
  const settledPitch = createFloorSettler(skeleton, pitch, (posed) => foldSpine(skeleton, posed, folds))
  const ankles = ['ankleL', 'ankleR'].map((name) => declaredPose(skeleton, { [`${name}.dorsiflexion`]: 1 }).findIndex((value) => value !== 0))
  const feetOf = (frame: MixablePose): readonly [number, number] => {
    const [left, right] = [skeleton.index.get('ankleL')! * 3, skeleton.index.get('ankleR')! * 3]
    return [(frame.position[left]! + frame.position[right]!) / 2, (frame.position[left + 2]! + frame.position[right + 2]!) / 2]
  }
  let planted: readonly [number, number] | null = null
  const frames = Array.from({ length: count }, (_, k) => {
    const share = k / (count - 1)
    const n = segmentAt(share)
    const [a, b] = [KEYS[n]!, KEYS[n + 1]!]
    const t = clamp01((share - a.at) / (b.at - a.at))
    const weights = MOTION_GROUPS.map((group) => smooth(clamp01((t - LATE[group]!) / (1 - LATE[group]!))))
    for (let slot = 0; slot < pose.length; slot++) pose[slot] = angles[n]![slot]! + (angles[n + 1]![slot]! - angles[n]![slot]!) * weights[groups[slot]!]!
    spineFoldsAt(share, folds)
    const down = (a.isDown ? 1 - smooth(t) : 0) + (b.isDown ? smooth(t) : 0)
    if (down > 0) {
      const tilt = (settledPitch(pose) - pose[pitch]!) * down
      pose[pitch] = pose[pitch]! + tilt
      // the planted feet stay flat under the shins that lean with it
      const flat = smooth(clamp01(share / PLANTED))
      for (const slot of ankles) pose[slot] = pose[slot]! + tilt * flat
    }
    poseSkeleton(skeleton, pose, posed, false)
    const frame = mixablePoseOf(skeleton, posed)
    // the seat stays where it lies until the feet are planted, then the feet do
    if (share <= PLANTED) movePose(skeleton, frame, lying.position[0]! - frame.position[0]!, 0, lying.position[2]! - frame.position[2]!, 0)
    const feet = feetOf(frame)
    if (share > PLANTED) {
      planted ??= [feet[0] - frame.position[0]! + lying.position[0]!, feet[1] - frame.position[2]! + lying.position[2]!]
      movePose(skeleton, frame, planted[0] - feet[0], 0, planted[1] - feet[1], 0)
    }
    onFloor(skeleton, frame, folds)
    return frame
  })
  // bodies differ by some centimetres: each ends where the crowd stands it
  const last = frames[count - 1]!
  const [dx, dz] = [UNDEAD_BACK_EXIT.x - last.position[0]!, UNDEAD_BACK_EXIT.z - last.position[2]!]
  frames.forEach((frame, k) => movePose(skeleton, frame, dx * Math.min(1, k / (count * PLANTED)), 0, dz * Math.min(1, k / (count * PLANTED)), 0))
  return frames
}
