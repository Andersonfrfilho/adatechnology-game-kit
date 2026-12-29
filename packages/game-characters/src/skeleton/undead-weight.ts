import { groundOf } from './ground/clips'
import { lowestOfParts } from './ground/solve'
import { lowestOf, partIndex } from './ground/volume'
import type { GroundPart } from './ground/volume'
import { limitsOf, turnBody } from './pose-mix'
import type { MixablePose } from './pose-mix'
import { createPose, createPosedSkeleton, poseSkeleton, poseSlot } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * What a body on the floor weighs on: its hips and its chest carry it and its head and its limbs come down to the floor by their own joints. A body put down by its two ends alone (its elbows and
 * its toes) is a plank, its hips in the air, which takes the strength the dead do not have.
 */

const parts = (...names: readonly GroundPart[]): readonly number[] => names.map(partIndex)
const HIPS = parts('pelvis', 'buttockL', 'buttockR')
const CHEST = parts('trunk')
const LEGS = parts('thighL', 'thighR', 'kneeL', 'kneeR')

/** A part that hangs from the body: what of it meets the floor and the joints that take it there, each with how readily it gives. Those nearer the trunk come first. */
type Hanging = { readonly parts: readonly number[]; readonly joints: readonly (readonly [joint: string, axis: string, gives: number])[]; readonly isLeg: boolean; readonly isShin?: boolean }
const HANGING: readonly Hanging[] = [
  ...(['L', 'R'] as const).flatMap((side): readonly Hanging[] => [
    { isLeg: true, parts: parts(`thigh${side}`, `knee${side}`), joints: [[`hip${side}`, 'flexion', 1], [`hip${side}`, 'abduction', 0.7]] },
    { isLeg: true, isShin: true, parts: parts(`shank${side}`, `heel${side}`, `arch${side}`, `ball${side}`, `toes${side}`), joints: [[`knee${side}`, 'flexion', 1], [`hip${side}`, 'internalRotation', 0.7], [`ankle${side}`, 'dorsiflexion', 0.8], [`hip${side}`, 'flexion', 0.5], [`hip${side}`, 'abduction', 0.5]] },
    { isLeg: false, parts: parts(`upperArm${side}`, `elbow${side}`), joints: [[`shoulder${side}`, 'flexion', 1], [`shoulder${side}`, 'abduction', 1]] },
    { isLeg: false, parts: parts(`forearm${side}`, `hand${side}`, `fingers${side}`), joints: [[`elbow${side}`, 'flexion', 1], [`shoulder${side}`, 'internalRotation', 0.8], [`wrist${side}`, 'flexion', 0.5], [`shoulder${side}`, 'flexion', 0.6], [`shoulder${side}`, 'abduction', 0.6]] },
  ]),
  { isLeg: false, parts: parts('head'), joints: [['neck', 'flexion', 1], ['neck', 'lateralFlexion', 1], ['head', 'flexion', 0.4]] },
]
/** Looks at the floor a frame: each goes on from what was done to the one before it. */
const ROUNDS = 4
/** Share of its height a part in the air comes down in a look: one under the floor leaves it at once, so no part pushes another into it. */
const SINKS = 0.35
/** How much of what was done to a frame is left in the next before it looks. */
const KEEPS = 0.88
/** Degrees a joint goes at most between two of them beyond what the movement asks of it. */
const HASTE = 16
/** One frame in so many is looked at; those between are what their neighbours are (`EVEN`). */
const EVERY = 2
/** Degrees a part turns at most in a round, and metres a degree under which a joint takes nothing nearer the floor. */
const [STRIDE, BLUNT] = [14, 0.002]

/** How the floor carries a body: all shares from 0 to 1. */
export type Carried = {
  /** How much of it lies on its hips. */
  readonly lies: number
  /** Whether its chest is down with them (0), or its thighs are and the chest may be up on its arms (1). */
  readonly pushes: number
  /** How much its legs, and its arms and its head, come down to the floor. */
  readonly legs: number
  readonly arms: number
  /** The shins' and the feet's own share (default `legs`): shins up against a wall do not come down. */
  readonly shins?: number
}
export type WeightSettler = (pose: MixablePose, carried: Carried) => void
/** Puts the posed bodies of one movement, one after another, on the floor by their weight, in place. */
export const createWeightSettler = (skeleton: Skeleton): WeightSettler => {
  const { volume } = groundOf(skeleton)
  const { min, max } = limitsOf(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const angles = createPose(skeleton)
  const root = new Float64Array(4)
  const place = new Float64Array(3)
  const [p, q] = [new Float64Array(3), new Float64Array(3)]
  const rootSlots = [0, 1, 2, ...Array.from({ length: skeleton.slotCount[0]! }, (_, k) => skeleton.slot[0]! + k)]
  const hanging = HANGING.map(({ joints, ...rest }) => ({ ...rest, slots: joints.map(([joint, axis]) => poseSlot(skeleton, joint, axis)), gives: joints.map(([, , gives]) => gives), slope: new Float64Array(joints.length) }))
  const build = (): PosedSkeleton => {
    poseSkeleton(skeleton, angles, posed, false)
    turnBody(posed, skeleton.count, root[0]!, root[1]!, root[2]!, root[3]!, place[0]!, place[1]!, place[2]!)
    return posed
  }
  /** Radians the body tips to bring `a` and `b` level, about the level line across the way between them (into `AXIS`). */
  const axis = new Float64Array(2)
  const tipOf = (a: readonly number[], b: readonly number[], out: Float64Array, share: number): void => {
    const gap = lowestOfParts(volume, posed, a, p) - lowestOfParts(volume, posed, b, q)
    const [dx, dz] = [p[0]! - q[0]!, p[2]! - q[2]!]
    const apart = Math.hypot(dx, dz)
    // one over the other: no tip levels them
    if (apart < 0.12) return
    const angle = Math.atan2(gap, apart) * share
    out[0] = out[0]! + (dz / apart) * angle
    out[1] = out[1]! - (dx / apart) * angle
  }
  const lay = (carried: Carried): void => {
    axis.fill(0)
    if (carried.pushes < 1) tipOf(CHEST, HIPS, axis, carried.lies * (1 - carried.pushes))
    if (carried.pushes > 0) tipOf(LEGS, HIPS, axis, carried.lies * carried.pushes)
    const angle = Math.hypot(axis[0]!, axis[1]!)
    if (angle > 1e-6) {
      const sin = Math.sin(angle / 2) / angle
      const [x, z, w] = [axis[0]! * sin, axis[1]! * sin, Math.cos(angle / 2)]
      const [a, b, c, d] = [root[0]!, root[1]!, root[2]!, root[3]!]
      root[0] = w * a + x * d - z * b
      root[1] = w * b + z * a - x * c
      root[2] = w * c + x * b + z * d
      root[3] = w * d - x * a - z * c
      build()
    }
    const carries = Math.min(lowestOfParts(volume, posed, HIPS, p), carried.pushes < 0.5 ? lowestOfParts(volume, posed, CHEST, q) : Infinity)
    place[1] = place[1]! - carries * carried.lies
    build()
  }
  const given = createPose(skeleton)
  let held = 0
  return (pose, carried) => {
    // let go by the floor, a part goes back to what the movement asks
    const share = Math.max(carried.legs, carried.arms)
    const keeps = KEEPS * (held > share ? share / held : 1)
    held = share
    for (let k = 0; k < angles.length; k++) angles[k] = pose.angles[k]! + given[k]! * keeps
    for (const slot of rootSlots) angles[slot] = 0
    root.set(pose.orientation.subarray(0, 4))
    place.set(pose.position.subarray(0, 3))
    build()
    for (let round = 0; round < ROUNDS; round++) {
      if (carried.lies > 0) lay(carried)
      for (const { parts: own, slots, gives, slope, isLeg, isShin } of hanging) {
        const share = isShin ? (carried.shins ?? carried.legs) : isLeg ? carried.legs : carried.arms
        if (share <= 0) continue
        const height = lowestOfParts(volume, posed, own, p)
        let steep = BLUNT * BLUNT
        for (let n = 0; n < slots.length; n++) {
          const slot = slots[n]!
          const was = angles[slot]!
          // felt on the side it can still go
          const way = was + 1 > max[slot]! ? -1 : 1
          angles[slot] = was + way
          build()
          slope[n] = ((lowestOfParts(volume, posed, own, p) - height) / way) * gives[n]!
          angles[slot] = was
          steep += slope[n]! ** 2
        }
        for (let n = 0; n < slots.length; n++) {
          const slot = slots[n]!
          const turn = (-height * (height > 0 ? SINKS : 1) * slope[n]! * gives[n]! * share) / steep
          angles[slot] = Math.min(Math.max(max[slot]!, angles[slot]!), Math.max(Math.min(min[slot]!, angles[slot]!), Math.min(pose.angles[slot]! + given[slot]! * keeps + HASTE, Math.max(pose.angles[slot]! + given[slot]! * keeps - HASTE, angles[slot]! + Math.min(STRIDE, Math.max(-STRIDE, turn))))))
        }
        build()
      }
    }
    for (let k = 0; k < angles.length; k++) given[k] = rootSlots.includes(k) ? 0 : angles[k]! - pose.angles[k]!
    const low = lowestOf(volume, posed)
    pose.position.set(posed.position)
    pose.orientation.set(posed.orientation)
    for (let k = 0; k < angles.length; k++) if (!rootSlots.includes(k)) pose.angles[k] = angles[k]!
    for (let k = 1; k < pose.position.length; k += 3) pose.position[k] = pose.position[k]! - low
    pose.low = 0
  }
}

/** Frames to either side a frame's own settling is evened with: what it rests on changes from one to the next. */
const EVEN = 4
/** Puts each of `frames` on the floor by its weight (`carriedAt`: how at that frame, null: left alone), what is done to one running into the next. The frames change in place. */
export const settleByWeight = (skeleton: Skeleton, frames: readonly MixablePose[], carriedAt: (k: number) => Carried | null): void => {
  const settle = createWeightSettler(skeleton)
  const carries = frames.map((_, k) => carriedAt(k))
  const moved = frames.map((frame, k): MixablePose | null => {
    const carried = carries[k]
    if (!carried || (k % EVERY > 0 && k < frames.length - 1)) return null
    const out = { position: Float64Array.from(frame.position), orientation: Float64Array.from(frame.orientation), angles: Float64Array.from(frame.angles), low: frame.low }
    settle(out, carried)
    return out
  })
  evenFrames(skeleton, frames, EVEN, (k) => (carries[k] ? moved[k] ?? null : frames[k]!), (k) => carries[k] !== null, true)
}

/**
 * Evens a movement: each of `frames` for which `isEvened` holds becomes the mean of those up to `width` to either side of it as `readAt` gives them (null: left out), so it goes through its poses
 * and does not stop at each. `onFloor`: put back on the floor; else as high as they are, on the mean. In place.
 */
export const evenFrames = (skeleton: Skeleton, frames: readonly MixablePose[], width: number, readAt: (k: number) => MixablePose | null = (k) => frames[k]!, isEvened: (k: number) => boolean = () => true, onFloor = false): void => {
  const posed = createPosedSkeleton(skeleton)
  const angles = createPose(skeleton)
  const { volume } = groundOf(skeleton)
  const root = new Float64Array(4)
  const written = frames.map((frame, k): (() => void) | null => {
    if (!isEvened(k)) return null
    angles.fill(0)
    root.fill(0)
    let [sum, x, y, z] = [0, 0, 0, 0]
    // as many to either side: the ends stay where they are
    const wide = Math.min(width, k, frames.length - 1 - k)
    const own = frame.orientation
    for (let n = Math.max(0, k - wide); n <= Math.min(frames.length - 1, k + wide); n++) {
      const from = readAt(n)
      if (!from) continue
      const weight = 1 + Math.cos((Math.PI * (n - k)) / (wide + 1))
      const o = from.orientation
      const sign = o[0]! * own[0]! + o[1]! * own[1]! + o[2]! * own[2]! + o[3]! * own[3]! < 0 ? -weight : weight
      for (let s = 0; s < angles.length; s++) angles[s] = angles[s]! + from.angles[s]! * weight
      for (let s = 0; s < 4; s++) root[s] = root[s]! + o[s]! * sign
      x += from.position[0]! * weight
      y += from.position[1]! * weight
      z += from.position[2]! * weight
      sum += weight
    }
    for (let s = 0; s < angles.length; s++) angles[s] = angles[s]! / sum
    for (let s = 0; s < 3; s++) angles[s] = 0
    for (let s = 0; s < skeleton.slotCount[0]!; s++) angles[skeleton.slot[0]! + s] = 0
    const length = Math.hypot(root[0]!, root[1]!, root[2]!, root[3]!)
    poseSkeleton(skeleton, angles, posed, false)
    turnBody(posed, skeleton.count, root[0]! / length, root[1]! / length, root[2]! / length, root[3]! / length, x / sum, onFloor ? 0 : y / sum, z / sum)
    const low = lowestOf(volume, posed)
    const down = onFloor ? low : Math.min(0, low)
    const made = { position: Float64Array.from(posed.position), orientation: Float64Array.from(posed.orientation), angles: Float64Array.from(angles) }
    return () => {
      frame.position.set(made.position)
      for (let n = 1; n < frame.position.length; n += 3) frame.position[n] = frame.position[n]! - down
      frame.orientation.set(made.orientation)
      const rootFrom = skeleton.slot[0]!
      for (let s = 3; s < made.angles.length; s++) if (s < rootFrom || s >= rootFrom + skeleton.slotCount[0]!) frame.angles[s] = made.angles[s]!
      frame.low = low - down
    }
  })
  for (const write of written) write?.()
}
