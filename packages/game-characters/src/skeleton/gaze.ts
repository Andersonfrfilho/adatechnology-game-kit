import { createPosedSkeleton, poseSkeleton } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * Where a body can look: the head, the neck, the trunk and the eyes turned toward a direction, inside the ranges of `joints.json` (nothing invented here). A look to the left is a
 * positive yaw (the skeleton's left is +x), a look down a positive pitch, both in degrees from the body's front, as `turnGaze` of the interactions.
 */
export type GazeRange = {
  /** What the neck and the head turn to either side (degrees): the twist ranges of both joints. */
  readonly yaw: { readonly left: number; readonly right: number }
  /** What the trunk (the thoracic and the lumbar joint) turns to either side. */
  readonly trunk: { readonly left: number; readonly right: number }
  /** What the neck and the head tip: down (flexion) and up (extension). */
  readonly pitch: { readonly down: number; readonly up: number }
}

const rangeOf = (skeleton: Skeleton, joint: string, axis: string): { readonly lo: number; readonly hi: number } => {
  const i = skeleton.index.get(joint)!
  const k = skeleton.defs[i]!.axes.findIndex((a) => a.name === axis)
  return { lo: skeleton.min[i * 3 + k]!, hi: skeleton.max[i * 3 + k]! }
}

/** The ranges of the body's look, read from its joints. */
export const gazeRangeOf = (skeleton: Skeleton): GazeRange => {
  const [neckT, headT, thoracicT, lumbarT, neckF, headF] = [rangeOf(skeleton, 'neck', 'twist'), rangeOf(skeleton, 'head', 'twist'), rangeOf(skeleton, 'thoracic', 'twist'), rangeOf(skeleton, 'lumbar', 'twist'), rangeOf(skeleton, 'neck', 'flexion'), rangeOf(skeleton, 'head', 'flexion')]
  return {
    yaw: { left: neckT.hi + headT.hi, right: -(neckT.lo + headT.lo) },
    trunk: { left: thoracicT.hi + lumbarT.hi, right: -(thoracicT.lo + lumbarT.lo) },
    pitch: { down: neckF.hi + headF.hi, up: -(neckF.lo + headF.lo) },
  }
}

/** The posed skeleton each body reads its cone angles back through (made once). */
const SCRATCH = new WeakMap<Skeleton, PosedSkeleton>()

/** The neck's share of a look: it turns first and furthest, the head follows (the share `turnGaze` of the interactions gives them). */
const NECK_SHARE = 0.6

/**
 * Adds a look to `pose` (in place): `trunk` degrees of yaw from the trunk (the thoracic joint and the lumbar one by their ranges), the rest of `yaw` and `pitch` from the neck (60 %)
 * and the head (40 %, and what the neck could not turn), and what is still left from the eyes. The neck, the head and the eyes swing in elliptic cones, so the angles the joints
 * take are read back from the posed skeleton. Answers the yaw and the pitch the head ended at from the body's front (the trunk's turn and the neck's and head's), degrees.
 */
export const applyGaze = (skeleton: Skeleton, pose: Float64Array, look: { readonly yaw: number; readonly pitch: number; readonly trunk?: number }): { readonly yaw: number; readonly pitch: number } => {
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
  const trunk = look.trunk ?? 0
  if (trunk !== 0) {
    const t = rangeOf(skeleton, 'thoracic', 'twist')
    const l = rangeOf(skeleton, 'lumbar', 'twist')
    const upper = trunk > 0 ? t.hi / (t.hi + l.hi) : t.lo / (t.lo + l.lo)
    give('thoracic.twist', trunk * upper)
    give('lumbar.twist', trunk * (1 - upper))
  }
  const yaw = look.yaw - trunk
  const yawLeft = give('head.twist', (1 - NECK_SHARE) * yaw + give('neck.twist', NECK_SHARE * yaw))
  const pitchLeft = give('head.flexion', (1 - NECK_SHARE) * look.pitch + give('neck.flexion', NECK_SHARE * look.pitch))
  // eyes: elevation is up (a look down is negative); adduction turns each eye toward the nose, so a look to the left (+x) abducts the left eye and adducts the right
  give('eyeL.elevation', -pitchLeft)
  give('eyeR.elevation', -pitchLeft)
  give('eyeL.adduction', -yawLeft)
  give('eyeR.adduction', yawLeft)
  let posed = SCRATCH.get(skeleton)
  if (!posed) SCRATCH.set(skeleton, (posed = createPosedSkeleton(skeleton)))
  poseSkeleton(skeleton, pose, posed)
  for (const id of ['neck', 'head', 'eyeL', 'eyeR']) {
    const i = skeleton.index.get(id)!
    for (let k = 0; k < skeleton.slotCount[i]!; k++) pose[skeleton.slot[i]! + k] = posed.angles[skeleton.slot[i]! + k]!
  }
  const at = (name: string): number => {
    const [joint, axis] = name.split('.') as [string, string]
    const i = skeleton.index.get(joint)!
    return pose[skeleton.slot[i]! + skeleton.defs[i]!.axes.findIndex((a) => a.name === axis)]!
  }
  return { yaw: at('thoracic.twist') + at('lumbar.twist') + at('neck.twist') + at('head.twist'), pitch: at('neck.flexion') + at('head.flexion') }
}

/** The posed skeleton the head's direction is read through (made once per skeleton), and the head's world turn at the rest pose. */
const DIRECTION = new WeakMap<Skeleton, { readonly posed: PosedSkeleton; readonly rest: readonly [number, number, number, number] }>()

/**
 * Where the head of `pose` points, from the body's front: yaw to the left and pitch down, degrees. Read off the posed skeleton (the head's turn against its turn at rest, applied to the
 * front, +z), so it counts everything that turned it: the trunk, the hips, the neck and the head of a clip, a guard or a staged track.
 */
export const headDirectionOf = (skeleton: Skeleton, pose: Float64Array): { readonly yaw: number; readonly pitch: number } => {
  let entry = DIRECTION.get(skeleton)
  const head = skeleton.index.get('head')!
  if (!entry) {
    const posed = createPosedSkeleton(skeleton)
    poseSkeleton(skeleton, new Float64Array(pose.length), posed)
    const o = posed.orientation
    entry = { posed, rest: [o[head * 4]!, o[head * 4 + 1]!, o[head * 4 + 2]!, o[head * 4 + 3]!] }
    DIRECTION.set(skeleton, entry)
  }
  poseSkeleton(skeleton, pose, entry.posed)
  const o = entry.posed.orientation
  // q = now * inverse(rest): the head's turn away from where it points at rest
  const [ax, ay, az, aw] = [o[head * 4]!, o[head * 4 + 1]!, o[head * 4 + 2]!, o[head * 4 + 3]!]
  const [bx, by, bz, bw] = [-entry.rest[0], -entry.rest[1], -entry.rest[2], entry.rest[3]]
  const qx = aw * bx + ax * bw + ay * bz - az * by
  const qy = aw * by - ax * bz + ay * bw + az * bx
  const qz = aw * bz + ax * by - ay * bx + az * bw
  const qw = aw * bw - ax * bx - ay * by - az * bz
  // the front (+z) turned by q
  const fx = 2 * (qx * qz + qw * qy)
  const fy = 2 * (qy * qz - qw * qx)
  const fz = 1 - 2 * (qx * qx + qy * qy)
  return { yaw: (Math.atan2(fx, fz) * 180) / Math.PI, pitch: (Math.atan2(-fy, Math.hypot(fx, fz)) * 180) / Math.PI }
}

/**
 * A look at a direction from the body's front, whatever the pose already turned the head to (a guard turns the trunk to the side, a staged track turns the head to where its partner
 * stood): the neck, the head and the eyes take what is left between where the head points and `look`. Answers where the head points after, from the body's front, degrees.
 */
export const applyGazeToward = (skeleton: Skeleton, pose: Float64Array, look: { readonly yaw: number; readonly pitch: number; readonly trunk?: number }): { readonly yaw: number; readonly pitch: number } => {
  const now = headDirectionOf(skeleton, pose)
  applyGaze(skeleton, pose, { yaw: look.yaw - now.yaw, pitch: look.pitch - now.pitch, ...(look.trunk === undefined ? {} : { trunk: look.trunk }) })
  return headDirectionOf(skeleton, pose)
}
