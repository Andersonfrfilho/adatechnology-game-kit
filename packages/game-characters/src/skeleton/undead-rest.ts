import { MOTION_GROUPS } from './fall-motion'
import { groundOf } from './ground/clips'
import { lowestOfParts } from './ground/solve'
import { partIndex } from './ground/volume'
import type { GroundPart } from './ground/volume'
import { createMixablePose, limitsOf, mixPoses, mixPosesByGroup } from './pose-mix'
import type { MixablePose } from './pose-mix'
import { createPosedSkeleton, poseSlot } from './skeleton'
import type { Skeleton } from './skeleton'
import { layDown } from './undead-floor'

/**
 * How a body with no life in it lies: a knockout's clips end in a living one's pose, its head held off the floor and a leg on top of the other. Here each part comes down as far as its joints and
 * the floor let it.
 */

/** What its weight pulls down, and how much of it. */
const WEIGHTS = {
  trunk: 3, buttockL: 1, buttockR: 1, head: 3, neck: 1, upperArmL: 0.5, upperArmR: 0.5, elbowL: 0.6, elbowR: 0.6, handL: 0.8, handR: 0.8, thighL: 0.6, thighR: 0.6, kneeL: 0.8, kneeR: 0.8, heelL: 1, heelR: 1, toesL: 0.4, toesR: 0.4,
} as const satisfies Partial<Record<GroundPart, number>>
/** The joints that give under it: not the trunk's, which would turn the way it lies. */
const SLACK: readonly (readonly [joint: string, axis: string])[] = [
  ['neck', 'lateralFlexion'], ['neck', 'flexion'], ['neck', 'twist'], ['head', 'lateralFlexion'], ['head', 'flexion'],
  ...(['L', 'R'] as const).flatMap((side) => [[`shoulder${side}`, 'flexion'], [`shoulder${side}`, 'abduction'], [`elbow${side}`, 'flexion'], [`hip${side}`, 'flexion'], [`hip${side}`, 'abduction'], [`knee${side}`, 'flexion']] as const),
]
/** Degrees a joint gives at most from the pose it came down in: further, an arm would go through the trunk. */
const MOST = 38
/** Degrees a slack joint keeps bent at least. */
const LEAST: Readonly<Record<string, number>> = { knee: 16, elbow: 26 }
/** Metres apart, across the hips, its knees and its ankles stay at least (a dead leg does not lie across the other); and what a metre nearer weighs. */
const [APART, CROSSED] = [0.12, 12]
const STEPS = [10, 4, 1.5] as const
/** Metres of height a degree away from that pose is worth: of two ways down, the shorter. */
const STIFF = 0.0004
/** Degrees the whole body rolls at most: nothing balances on its side. */
const ROLLS = 42

const copyOf = (pose: MixablePose): MixablePose => ({ position: Float64Array.from(pose.position), orientation: Float64Array.from(pose.orientation), angles: Float64Array.from(pose.angles), low: 0 })
/** `out` the turn of `pose` rolled `degrees` about its length, from its hips to its neck. */
const rolled = (skeleton: Skeleton, pose: MixablePose, degrees: number, out: Float64Array): void => {
  const neck = skeleton.index.get('neck')! * 3
  const [ax, ay, az] = [0, 1, 2].map((n) => pose.position[neck + n]! - pose.position[n]!) as [number, number, number]
  const half = (degrees * Math.PI) / 360
  const sin = Math.sin(half) / (Math.hypot(ax, ay, az) || 1)
  const [x, y, z, w] = [ax * sin, ay * sin, az * sin, Math.cos(half)]
  const [a, b, c, d] = [0, 1, 2, 3].map((n) => pose.orientation[n]!) as [number, number, number, number]
  out[0] = w * a + x * d + y * c - z * b
  out[1] = w * b - x * c + y * d + z * a
  out[2] = w * c + x * b - y * a + z * d
  out[3] = w * d - x * a - y * b - z * c
}

/** `pose` gone limp where it lies: hips and heading its own, both its ends on the floor. */
export const limpOnFloor = (skeleton: Skeleton, pose: MixablePose): MixablePose => {
  const { volume } = groundOf(skeleton)
  const { min, max } = limitsOf(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const point = new Float64Array(3)
  const parts = Object.entries(WEIGHTS).map(([part, weight]) => [[partIndex(part as GroundPart)], weight] as const)
  const next = copyOf(pose)
  const out = createMixablePose(skeleton)
  const slots = SLACK.map(([joint, axis]) => poseSlot(skeleton, joint, axis))
  const bones = ['hipL', 'hipR', 'kneeL', 'kneeR', 'ankleL', 'ankleR'].map((joint) => skeleton.index.get(joint)! * 3)
  /** How far short of `APART` the legs are, both joints. */
  const crossed = (): number => {
    const at = out.position
    const [l, r] = [bones[0]!, bones[1]!]
    const [x, y, z] = [at[l]! - at[r]!, at[l + 1]! - at[r + 1]!, at[l + 2]! - at[r + 2]!]
    const width = Math.hypot(x, y, z)
    // on its side one leg lies on the other: there they are apart by lying one ahead of the other
    const apart = APART * (1 - Math.abs(y) / width)
    let short = 0
    for (let n = 2; n < bones.length; n += 2) {
      const [a, b] = [bones[n]!, bones[n + 1]!]
      short += Math.max(0, apart - ((at[a]! - at[b]!) * x + (at[a + 1]! - at[b + 1]!) * y + (at[a + 2]! - at[b + 2]!) * z) / width)
    }
    return short
  }
  const least = SLACK.map(([joint, axis]) => (axis === 'flexion' ? (LEAST[joint.slice(0, -1)] ?? -Infinity) : -Infinity))
  slots.forEach((slot, n) => { next.angles[slot] = Math.max(next.angles[slot]!, least[n]!) })
  let roll = 0
  const heightOf = (): number => {
    mixPoses(skeleton, pose, next, 1, out)
    posed.position.set(out.position)
    posed.orientation.set(out.orientation)
    let sum = 0
    for (const [part, weight] of parts) sum += weight * lowestOfParts(volume, posed, part, point)
    for (const slot of slots) sum += STIFF * Math.abs(next.angles[slot]! - pose.angles[slot]!)
    return sum + STIFF * Math.abs(roll) + CROSSED * crossed()
  }
  let best = heightOf()
  for (const step of STEPS) {
    for (let round = 0, isMoving = true; isMoving && round < 5; round++) {
      isMoving = false
      for (const way of [step, -step]) {
        const was = roll
        roll = Math.min(ROLLS, Math.max(-ROLLS, was + way))
        rolled(skeleton, pose, roll, next.orientation)
        const height = heightOf()
        if (height < best - 1e-5) {
          best = height
          isMoving = true
          break
        }
        rolled(skeleton, pose, (roll = was), next.orientation)
      }
      for (let n = 0; n < slots.length; n++) {
        const slot = slots[n]!
        for (const way of [step, -step]) {
          const was = next.angles[slot]!
          const to = Math.min(max[slot]!, Math.max(min[slot]!, least[n]!, Math.min(pose.angles[slot]! + MOST, Math.max(pose.angles[slot]! - MOST, was + way))))
          if (to === was) continue
          next.angles[slot] = to
          const height = heightOf()
          if (height < best - 1e-5) {
            best = height
            isMoving = true
            break
          }
          next.angles[slot] = was
        }
      }
    }
  }
  heightOf()
  layDown(skeleton, out)
  return out
}

/** On its back with no life in it: one arm slack along its side, the other bent where it was thrown, its knees fallen apart. */
const FACE_UP: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  shoulderL: { flexion: -6, abduction: 13, internalRotation: 10 }, elbowL: { flexion: 34 }, shoulderR: { flexion: 4, abduction: 34, internalRotation: -62 }, elbowR: { flexion: 88 },
  hipL: { flexion: 22, abduction: 14 }, kneeL: { flexion: 44 }, hipR: { flexion: 4, abduction: 9 }, kneeR: { flexion: 18 }, neck: { lateralFlexion: 12, twist: 24 },
}
export const limpFaceUp = (skeleton: Skeleton, back: MixablePose): MixablePose => {
  const laid = copyOf(back)
  for (const [joint, axes] of Object.entries(FACE_UP)) for (const [axis, degrees] of Object.entries(axes)) laid.angles[poseSlot(skeleton, joint, axis)] = degrees
  const built = createMixablePose(skeleton)
  mixPoses(skeleton, back, laid, 1, built)
  layDown(skeleton, built)
  return limpOnFloor(skeleton, built)
}

/** Face down with no life in it: flat on its chest, its head turned on a cheek, its hands where they were, by its chest (from there they push it up; arms along its sides would have to sweep under it); hips and heading those of `prone`. */
const FACE_DOWN: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  lumbar: { flexion: 0 }, thoracic: { flexion: 0 }, neck: { flexion: 0, twist: 58 }, head: { flexion: 0 },
  hipL: { flexion: 0, abduction: 14 }, kneeL: { flexion: 8 }, hipR: { flexion: 0, abduction: 7 }, kneeR: { flexion: 4 },
}
export const limpFaceDown = (skeleton: Skeleton, prone: MixablePose): MixablePose => {
  const laid = copyOf(prone)
  for (const [joint, axes] of Object.entries(FACE_DOWN)) for (const [axis, degrees] of Object.entries(axes)) laid.angles[poseSlot(skeleton, joint, axis)] = degrees
  const built = createMixablePose(skeleton)
  mixPoses(skeleton, prone, laid, 1, built)
  layDown(skeleton, built)
  return limpOnFloor(skeleton, built)
}

/** On its side with no life in it: nothing balances there, it is half over onto its chest, the arm it lies on up under its head. */
const HALF_OVER = 34
const ARM_UNDER = { flexion: 112, abduction: -26, elbow: 94 } as const
export const limpOnSide = (skeleton: Skeleton, pose: MixablePose, under: 'L' | 'R'): MixablePose => {
  const laid = copyOf(pose)
  const chest = (degrees: number): number => {
    rolled(skeleton, pose, degrees, laid.orientation)
    const [x, y, z, w] = [0, 1, 2, 3].map((n) => laid.orientation[n]!) as [number, number, number, number]
    return 2 * (y * z - w * x)
  }
  if (chest(HALF_OVER) > chest(-HALF_OVER)) chest(-HALF_OVER)
  else chest(HALF_OVER)
  laid.angles[poseSlot(skeleton, `shoulder${under}`, 'flexion')] = ARM_UNDER.flexion
  laid.angles[poseSlot(skeleton, `shoulder${under}`, 'abduction')] = ARM_UNDER.abduction
  laid.angles[poseSlot(skeleton, `elbow${under}`, 'flexion')] = ARM_UNDER.elbow
  // the arm on top slack before the chest
  const upper = under === 'L' ? 'R' : 'L'
  const bends = { [`shoulder${upper}`]: [38, -8], [`elbow${upper}`]: [62, null] } as const
  for (const [joint, [flexion, abduction]] of Object.entries(bends) as [string, readonly [number, number | null]][]) {
    laid.angles[poseSlot(skeleton, joint, 'flexion')] = flexion
    if (abduction !== null) laid.angles[poseSlot(skeleton, joint, 'abduction')] = abduction
  }
  const built = createMixablePose(skeleton)
  mixPoses(skeleton, pose, laid, 1, built)
  return limpOnFloor(skeleton, built)
}

/** From which share of a fall its parts give, each in its turn: the trunk is down first, the head last. */
const GIVES_FROM = 0.15
const LATE: Readonly<Record<string, number>> = { pelvis: 0, legs: 0.1, trunk: 0.05, arms: 0.2, head: 0.3 }
const smooth = (t: number): number => {
  const u = Math.min(1, Math.max(0, t))
  return u * u * (3 - 2 * u)
}
/** The frames of a fall that end lying at `rest` (`limpOnFloor` of the last of them). */
export const limpFallOf = (skeleton: Skeleton, frames: readonly MixablePose[], rest: MixablePose): readonly MixablePose[] => {
  const weights = new Float64Array(MOTION_GROUPS.length)
  return frames.map((frame, k) => {
    const t = (k / (frames.length - 1) - GIVES_FROM) / (1 - GIVES_FROM)
    if (t <= 0) return frame
    MOTION_GROUPS.forEach((group, n) => { weights[n] = smooth((t - LATE[group]!) / 0.7) })
    const out = createMixablePose(skeleton)
    mixPosesByGroup(skeleton, frame, rest, weights, out)
    return out
  })
}
