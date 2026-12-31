import { groundOf } from './ground/clips'
import { lowestOfParts } from './ground/solve'
import { lowestOf, partIndex } from './ground/volume'
import type { GroundPart } from './ground/volume'
import type { MixablePose } from './pose-mix'
import { createPosedSkeleton, poseSkeleton } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'

/** What a body on the floor rests on at each end of it. */
const FORE = (['trunk', 'neck', 'head', 'upperArmL', 'upperArmR', 'elbowL', 'elbowR', 'forearmL', 'forearmR', 'handL', 'handR', 'fingersL', 'fingersR'] as const satisfies readonly GroundPart[]).map(partIndex)
const HIND = (['heelL', 'heelR', 'archL', 'archR', 'ballL', 'ballR', 'toesL', 'toesR', 'shankL', 'shankR', 'kneeL', 'kneeR', 'thighL', 'thighR'] as const satisfies readonly GroundPart[]).map(partIndex)
/** Metres between the two ends that count as level. */
const LEVEL = 0.002
/** Degrees the hips turn at most to bring them level. */
const FARTHEST = 50

export type FloorSettler = (pose: Float64Array) => number
/**
 * The tilt of the hips (degrees, the slot `pitch` of the pose) at which a body touches the floor with both its ends, the arms or the trunk and the legs: a body put down by its lowest point alone
 * stands on one of them and the other hangs in the air. `bend`: what is done to the posed body before it is looked at. It starts from the tilt of the pose and leaves the pose as it was.
 */
export const createFloorSettler = (skeleton: Skeleton, pitch: number, bend?: (posed: PosedSkeleton) => void): FloorSettler => {
  const posed = createPosedSkeleton(skeleton)
  const point = new Float64Array(3)
  const { volume } = groundOf(skeleton)
  return (pose) => {
    const free = pose[pitch]!
    const gapAt = (angle: number): number => {
      pose[pitch] = angle
      poseSkeleton(skeleton, pose, posed, false)
      bend?.(posed)
      return lowestOfParts(volume, posed, FORE, point) - lowestOfParts(volume, posed, HIND, point)
    }
    let [a, b] = [free, free + 6]
    let [gapA, gapB] = [gapAt(a), gapAt(b)]
    for (let round = 0; round < 8 && Math.abs(gapB) > LEVEL && Math.abs(gapB - gapA) > 1e-6; round++) {
      const next = Math.min(free + FARTHEST, Math.max(free - FARTHEST, b - (gapB * (b - a)) / (gapB - gapA)))
      ;[a, gapA] = [b, gapB]
      b = next
      gapB = gapAt(b)
    }
    pose[pitch] = free
    return b
  }
}

/** Tips a posed body as a whole over the end that carries it until the other is down too, and puts it on the floor: a stiff body that lies on its arms does not keep its legs up. */
export const layDown = (skeleton: Skeleton, pose: MixablePose): void => {
  const { volume } = groundOf(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const [fore, hind] = [new Float64Array(3), new Float64Array(3)]
  for (let round = 0; round < 5; round++) {
    posed.position.set(pose.position)
    posed.orientation.set(pose.orientation)
    const gap = lowestOfParts(volume, posed, FORE, fore) - lowestOfParts(volume, posed, HIND, hind)
    const [dx, dz] = [fore[0]! - hind[0]!, fore[2]! - hind[2]!]
    const apart = Math.hypot(dx, dz)
    if (Math.abs(gap) < LEVEL || apart < 0.2) break
    // about the level line across the way from the one end to the other
    const half = Math.atan2(gap, apart) / 2
    const [x, z, w] = [(dz / apart) * Math.sin(half), (-dx / apart) * Math.sin(half), Math.cos(half)]
    const [rx, ry, rz] = [pose.position[0]!, pose.position[1]!, pose.position[2]!]
    for (let i = 0; i < skeleton.count; i++) {
      const [k, o] = [i * 3, i * 4]
      const [vx, vy, vz] = [pose.position[k]! - rx, pose.position[k + 1]! - ry, pose.position[k + 2]! - rz]
      const [tx, ty, tz] = [-2 * z * vy, 2 * (z * vx - x * vz), 2 * x * vy]
      pose.position[k] = rx + vx + w * tx - z * ty
      pose.position[k + 1] = ry + vy + w * ty + z * tx - x * tz
      pose.position[k + 2] = rz + vz + w * tz + x * ty
      const [a, b, c, d] = [pose.orientation[o]!, pose.orientation[o + 1]!, pose.orientation[o + 2]!, pose.orientation[o + 3]!]
      pose.orientation[o] = w * a + x * d - z * b
      pose.orientation[o + 1] = w * b + z * a - x * c
      pose.orientation[o + 2] = w * c + x * b + z * d
      pose.orientation[o + 3] = w * d - x * a - z * c
    }
  }
  posed.position.set(pose.position)
  posed.orientation.set(pose.orientation)
  const low = lowestOf(volume, posed)
  for (let k = 1; k < pose.position.length; k += 3) pose.position[k] = pose.position[k]! - low
  pose.low = 0
}
