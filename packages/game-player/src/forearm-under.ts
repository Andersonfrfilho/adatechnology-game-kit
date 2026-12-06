/**
 * The other forearm of a use worked against the body (game-items `HandUseDef.between: 'body'`: soap over the forearm): held out across the front, its axis along the
 * stroke the thing makes over it and under it by the palm's side, so the soap rubs the forearm instead of the air, and the forearm stays still while the soap goes along it.
 */
import { quaternionOfBasis } from './hand-math'
import type { Pose, Vec3Tuple } from './hand-math'

/** Half the depth of an adult's forearm with a sleeve, metres: from its axis to the skin the soap rubs. */
export const FOREARM_HALF_DEPTH = 0.05
/** From the middle of the forearm (where the soap goes, and its foam) to the middle of the palm, metres. */
export const FOREARM_MIDDLE_TO_PALM = 0.12

export type ForearmUnderParams = {
  /** The places the thing goes over the forearm (game-items `handUseStrokeOf`), at least two; any frame, the same as the other vectors. */
  readonly stroke: readonly Vec3Tuple[]
  /** The way the palm that holds the thing faces (a unit vector): from the thing toward the forearm. */
  readonly palm: Vec3Tuple
  /** From the thing's middle to its face on the forearm's side, metres (as far as the palm is on the other side). */
  readonly gap: number
  /** The way the other hand's fingers point across the front (toward the side of the hand that holds the thing); the stroke's direction is turned to it. */
  readonly across: Vec3Tuple
}

const dot = (a: Vec3Tuple, b: Vec3Tuple): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const normalized = (v: Vec3Tuple): Vec3Tuple => {
  const length = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / length, v[1] / length, v[2] / length]
}

/** The other hand's pose (its palm and turn, `HandPose` frame: x to the knuckles, y the back) with its forearm under the stroke, the back of the hand toward the thing. */
export function forearmUnder({ stroke, palm, gap, across }: ForearmUnderParams): Pose {
  const first = stroke[0] ?? [0, 0, 0]
  const last = stroke[stroke.length - 1] ?? first
  let along: Vec3Tuple = [last[0] - first[0], last[1] - first[1], last[2] - first[2]]
  if (Math.hypot(...along) < 1e-6) along = across
  // the forearm lies square to the palm: the part of the stroke along the palm's way is the hand pressing in, not the forearm's direction
  const inPlane = dot(along, palm)
  along = normalized([along[0] - palm[0] * inPlane, along[1] - palm[1] * inPlane, along[2] - palm[2] * inPlane])
  if (dot(along, across) < 0) along = [-along[0], -along[1], -along[2]]
  const back: Vec3Tuple = [-palm[0], -palm[1], -palm[2]]
  const side: Vec3Tuple = [along[1] * back[2] - along[2] * back[1], along[2] * back[0] - along[0] * back[2], along[0] * back[1] - along[1] * back[0]]
  const middle = stroke.reduce<[number, number, number]>((sum, at) => [sum[0] + at[0] / stroke.length, sum[1] + at[1] / stroke.length, sum[2] + at[2] / stroke.length], [0, 0, 0])
  const depth = gap + FOREARM_HALF_DEPTH
  return {
    position: [
      middle[0] + palm[0] * depth + along[0] * FOREARM_MIDDLE_TO_PALM,
      middle[1] + palm[1] * depth + along[1] * FOREARM_MIDDLE_TO_PALM,
      middle[2] + palm[2] * depth + along[2] * FOREARM_MIDDLE_TO_PALM,
    ],
    quaternion: quaternionOfBasis(along, back, side),
  }
}
