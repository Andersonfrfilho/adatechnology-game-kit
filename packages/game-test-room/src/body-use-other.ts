/**
 * The other hand of a use worked against the body (game-items `HandUseDef.between: 'body'`, soap in the shower): where the surface the palm works is the other hand,
 * that hand is sent there too, in both views. Over the hands it faces the one that holds the soap across it (game-player `facingHand`); over the forearm it holds the
 * forearm out under the stroke (`forearmUnder`); over the chest and the belly it is left to the body's pose. Between two keys of different surfaces it goes from one
 * place to the other as the pose does.
 */
import { handUseSegmentAt, handUseStrokeOf } from '@adatechnology/game-items'
import type { HandUseDef, HandUseSurface } from '@adatechnology/game-items'
import { blendPoses, facingHand, forearmUnder, rotateVector } from '@adatechnology/game-player'
import type { Pose, Vec3Tuple } from '@adatechnology/game-player'

export type BodyUseOtherParams = {
  /** Seconds into the use. */
  readonly time: number
  /** The hand that holds the thing, where the use sends it (world). */
  readonly holding: Pose
  /** The thing's middle (world). */
  readonly middle: Vec3Tuple
  /** The eye the use's keys are measured from (world) and the body's yaw: the eye's frame of the keys. */
  readonly eye: Vec3Tuple
  readonly yaw: number
  readonly hand: 'R' | 'L'
}

/** The other hand's pose for `def` (in the version of the hand that holds the thing), or null where the body's pose keeps it. */
export const createBodyUseOther = (def: Pick<HandUseDef, 'keys'>): ((params: BodyUseOtherParams) => Pose | null) => {
  const stroke = handUseStrokeOf(def, 'arms')
  return ({ time, holding, middle, eye, yaw, hand }) => {
    const cos = Math.cos(yaw)
    const sin = Math.sin(yaw)
    // the eye's frame to the world: x to the right, z back toward the eye, turned by the yaw (the inverse of `inEyeFrame`)
    const toWorld = (at: readonly number[]): Vec3Tuple => [eye[0] + (at[0] ?? 0) * cos + (at[2] ?? 0) * sin, eye[1] + (at[1] ?? 0), eye[2] - (at[0] ?? 0) * sin + (at[2] ?? 0) * cos]
    const palm = rotateVector(holding.quaternion, [0, -1, 0])
    const gap = Math.abs((holding.position[0] - middle[0]) * palm[0] + (holding.position[1] - middle[1]) * palm[1] + (holding.position[2] - middle[2]) * palm[2])
    const side = hand === 'R' ? 1 : -1
    const poseOn = (surface: HandUseSurface | undefined): Pose | null => {
      if (surface === 'hands') return facingHand(holding, middle)
      if (surface === 'arms' && stroke.length >= 2) return forearmUnder({ stroke: stroke.map(toWorld), palm, gap, across: [side * cos, 0, -side * sin] })
      return null
    }
    const segment = handUseSegmentAt(def, time)
    const from = poseOn(segment.from)
    const to = poseOn(segment.to)
    if (from && to) return blendPoses(from, to, segment.share)
    return from ?? to
  }
}
