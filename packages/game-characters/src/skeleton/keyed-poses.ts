import { MOTION_GROUPS, motionGroupSlotsOf } from './fall-motion'
import { groundOf } from './ground/clips'
import { declaredPose } from './ground/solve'
import { lowestOf } from './ground/volume'
import { createMixablePose, mixablePoseOf, turnBody } from './pose-mix'
import type { MixablePose } from './pose-mix'
import { createPose, createPosedSkeleton, poseSkeleton, poseSlot } from './skeleton'
import type { Skeleton } from './skeleton'

/** Movements written as a few poses in time and read as one curve through all of them: each joint on its own curve, the parts farther from the hips a little later. */

/** The keys may name an axis no body has (`kneeL` alone is its flexion): said once here. */
export const posedOf = (skeleton: Skeleton, angles: Readonly<Record<string, number>>): MixablePose => {
  const known: Record<string, number> = {}
  for (const [name, value] of Object.entries(angles)) {
    const [joint, axis = 'flexion'] = name.split('.') as [string, string?]
    const at = skeleton.index.get(joint) ?? skeleton.index.get(`${joint}L`)
    if (at !== undefined && skeleton.defs[at]!.axes.some((a) => a.name === axis)) known[`${joint}.${axis}`] = value
  }
  const posed = createPosedSkeleton(skeleton)
  poseSkeleton(skeleton, declaredPose(skeleton, known), posed, true)
  return mixablePoseOf(skeleton, posed)
}

/** `pose` with some of its joints otherwise, its pelvis as it was. */
export const withAngles = (skeleton: Skeleton, pose: MixablePose, angles: Readonly<Record<string, number>>): MixablePose => {
  const all = Float64Array.from(pose.angles)
  const root = skeleton.slot[0]!
  for (let slot = 0; slot < root + skeleton.slotCount[0]!; slot++) if (slot < 3 || slot >= root) all[slot] = 0
  for (const [name, value] of Object.entries(angles)) all[poseSlot(skeleton, ...(name.split('.') as [string, string]))] = value
  const posed = createPosedSkeleton(skeleton)
  poseSkeleton(skeleton, all, posed, false)
  turnBody(posed, skeleton.count, pose.orientation[0]!, pose.orientation[1]!, pose.orientation[2]!, pose.orientation[3]!, 0, 0, 0)
  return mixablePoseOf(skeleton, posed)
}

/** The slopes of a curve through `values` at `times` that never overshoots them (Fritsch-Carlson): it keeps its speed through a key on the way and turns round at the farthest ones. */
const slopesOf = (times: readonly number[], values: readonly number[]): readonly number[] => {
  const spans = values.slice(1).map((value, k) => ({ wide: times[k + 1]! - times[k]!, slope: (value - values[k]!) / (times[k + 1]! - times[k]!) }))
  return values.map((_, k) => {
    const [a, b] = [spans[k - 1], spans[k]]
    if (!a || !b || a.slope * b.slope <= 0) return 0
    const [p, q] = [2 * b.wide + a.wide, b.wide + 2 * a.wide]
    return (p + q) / (p / a.slope + q / b.slope)
  })
}
export type Curve = (seconds: number) => number
export const curveThrough = (times: readonly number[], values: readonly number[]): Curve => {
  const slopes = slopesOf(times, values)
  return (seconds) => {
    let k = 0
    while (k < times.length - 2 && seconds >= times[k + 1]!) k++
    const wide = times[k + 1]! - times[k]!
    const t = Math.min(1, Math.max(0, (seconds - times[k]!) / wide))
    const [t2, t3] = [t * t, t * t * t]
    return (2 * t3 - 3 * t2 + 1) * values[k]! + (t3 - 2 * t2 + t) * wide * slopes[k]! + (3 * t2 - 2 * t3) * values[k + 1]! + (t3 - t2) * wide * slopes[k + 1]!
  }
}

/** Seconds each part of the body comes after the hips: the head and the arms are dragged along, the legs last. */
const TRAILS = { trunk: 0.02, head: 0.06, arms: 0.05, hip: 0.04, shin: 0.08 } as const

/**
 * One movement through `keyed`, each pose at its second of `times`: `(seconds, high)` is the body then, its hips over the place and `high` metres up, `low` told. The pelvis turns by its quaternion, each
 * number of it on its own curve; two poses next to each other are less than half a turn apart. It starts and ends with every part where the pose has it.
 */
export const posesThrough = (skeleton: Skeleton, times: readonly number[], keyed: readonly MixablePose[]): ((seconds: number, high: number) => MixablePose) => {
  const curveOf = (values: readonly number[]): Curve => curveThrough(times, values)
  const lasts = times[times.length - 1]!
  const angleCurves = Array.from({ length: skeleton.poseSize }, (_, slot) => curveOf(keyed.map((pose) => pose.angles[slot]!)))
  const late = new Float64Array(skeleton.poseSize)
  const groups = motionGroupSlotsOf(skeleton)
  const [shins, rootSlot] = [skeleton.index.get('kneeL')!, skeleton.slot[0]!]
  for (let i = 0; i < skeleton.count; i++) for (let n = 0; n < skeleton.slotCount[i]!; n++) {
    const slot = skeleton.slot[i]! + n
    const group = MOTION_GROUPS[groups[slot]!]!
    late[slot] = group === 'pelvis' ? 0 : group === 'legs' ? (i >= shins ? TRAILS.shin : TRAILS.hip) : TRAILS[group]
  }
  // all said from the same side
  const turns: Float64Array[] = []
  keyed.forEach(({ orientation }, k) => {
    const was = turns[k - 1]
    const sign = was && was[0]! * orientation[0]! + was[1]! * orientation[1]! + was[2]! * orientation[2]! + was[3]! * orientation[3]! < 0 ? -1 : 1
    turns.push(Float64Array.from(orientation.subarray(0, 4), (value) => value * sign))
  })
  const turnCurves = [0, 1, 2, 3].map((n) => curveOf(turns.map((turn) => turn[n]!)))
  const posed = createPosedSkeleton(skeleton)
  const angles = createPose(skeleton)
  const { volume } = groundOf(skeleton)
  return (seconds, high) => {
    const trails = Math.min(1, seconds / 0.2)
    for (let slot = 0; slot < angles.length; slot++) angles[slot] = slot < 3 || (slot >= rootSlot && slot < rootSlot + skeleton.slotCount[0]!) ? 0 : angleCurves[slot]!(seconds >= lasts ? seconds : seconds - late[slot]! * trails)
    poseSkeleton(skeleton, angles, posed, false)
    const [x, y, z, w] = turnCurves.map((curve) => curve(seconds)) as [number, number, number, number]
    const unit = 1 / Math.hypot(x, y, z, w)
    turnBody(posed, skeleton.count, x * unit, y * unit, z * unit, w * unit, 0, high, 0)
    const out = createMixablePose(skeleton)
    out.position.set(posed.position)
    out.orientation.set(posed.orientation)
    out.angles.set(posed.angles)
    out.low = lowestOf(volume, posed)
    return out
  }
}
