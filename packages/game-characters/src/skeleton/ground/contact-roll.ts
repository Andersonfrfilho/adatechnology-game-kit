import type { PosedSkeleton } from '../skeleton'
import { ELEMENT_STRIDE, lowestOf, lowestPointOf, partIndex } from './volume'
import type { GroundPart, GroundVolume } from './volume'

/**
 * A body turning over on the floor rolls over what it rests on, as a log does (owner, 2026-12-22: "a forma que ele gira no chão, deslizando"): from one pose of the turn to the next the points
 * of the body that touched the floor stay where they were, and the points that touch now were where they are a pose before (the weight goes from one part onto the next without either sliding).
 * The sideways rolls (`rollKeys`) and the turns over from the back or the side onto the belly of a rise (`groundKeysOf`) place their keys over the floor with it.
 */

const P = new Float64Array(3)

/** Rotates `v` by the unit quaternion at `q[o..o+3]` (x, y, z, w), or by its inverse, into `out`. */
export const rotateBy = (q: Float64Array, o: number, v: readonly number[], inverse: boolean, out: number[]): void => {
  const s = inverse ? -1 : 1
  const qx = s * q[o]!, qy = s * q[o + 1]!, qz = s * q[o + 2]!, qw = q[o + 3]!
  const [x, y, z] = v as [number, number, number]
  const tx = 2 * (qy * z - qz * y)
  const ty = 2 * (qz * x - qx * z)
  const tz = 2 * (qx * y - qy * x)
  out[0] = x + qw * tx + qy * tz - qz * ty
  out[1] = y + qw * ty + qz * tx - qx * tz
  out[2] = z + qw * tz + qx * ty - qy * tx
}

/** A point of the body: the joint that carries it and where it is in that joint's frame. */
export type BodyPoint = { readonly joint: number; readonly local: readonly number[] }

/** The point of a posed body on the floor (the lowest point of its lowest element) as a point of the body (`BodyPoint`). */
export const contactOf = (volume: GroundVolume, posed: PosedSkeleton): BodyPoint => {
  let lowest = Infinity
  let element = 0
  for (let e = 0; e < volume.count; e++) {
    const y = lowestPointOf(volume, posed, e, P, 0)
    if (y < lowest) {
      lowest = y
      element = e
    }
  }
  lowestPointOf(volume, posed, element, P, 0)
  const joint = volume.elements[element * ELEMENT_STRIDE]!
  const local = [0, 0, 0]
  rotateBy(posed.orientation, joint * 4, [P[0]! - posed.position[joint * 3]!, P[1]! - posed.position[joint * 3 + 1]!, P[2]! - posed.position[joint * 3 + 2]!], true, local)
  return { joint, local }
}

/** Where a point of the body (`contactOf`) is in a posed body, x and z. */
export const pointOf = (posed: PosedSkeleton, point: BodyPoint): [number, number] => {
  const out = [0, 0, 0]
  rotateBy(posed.orientation, point.joint * 4, point.local, false, out)
  return [posed.position[point.joint * 3]! + out[0]!, posed.position[point.joint * 3 + 2]! + out[2]!]
}

/** How far over the lowest point of the body a part may rest and still be on the floor (metres; `contactsOf`). */
export const CONTACT_BAND = 0.02
/** The parts of the trunk a body lying rolls on (the trunk, the hips, the shoulders, as a log rolls on its length): each counts `ROLL_CORE_WEIGHT` times a point of a limb (a foot has four). */
export const ROLL_CORE: readonly GroundPart[] = ['pelvis', 'trunk', 'buttockL', 'buttockR', 'thighL', 'thighR', 'upperArmL', 'upperArmR']
export const ROLL_CORE_WEIGHT = 3
/** How many times the trunk's own roll the root may go in a step of a turn (`rollShift`). */
export const ROLL_SLACK = 2
const CORE = new Set(ROLL_CORE.map(partIndex))

/** A point of the body on the floor and how much it counts (`ROLL_CORE_WEIGHT`). */
export type FloorPoint = BodyPoint & { readonly weight: number }

/** The points of a posed body on the floor: the lowest point of every element within `CONTACT_BAND` of the lowest of all, as points of the body. */
export const contactsOf = (volume: GroundVolume, posed: PosedSkeleton): FloorPoint[] => {
  let floor = Infinity
  for (let e = 0; e < volume.count; e++) floor = Math.min(floor, lowestPointOf(volume, posed, e, P, 0))
  const out: FloorPoint[] = []
  for (let e = 0; e < volume.count; e++) {
    if (lowestPointOf(volume, posed, e, P, 0) > floor + CONTACT_BAND) continue
    const joint = volume.elements[e * ELEMENT_STRIDE]!
    const local = [0, 0, 0]
    rotateBy(posed.orientation, joint * 4, [P[0]! - posed.position[joint * 3]!, P[1]! - posed.position[joint * 3 + 1]!, P[2]! - posed.position[joint * 3 + 2]!], true, local)
    out.push({ joint, local, weight: CORE.has(volume.elements[e * ELEMENT_STRIDE + 13]!) ? ROLL_CORE_WEIGHT : 1 })
  }
  return out
}

/**
 * How far (x, z) the root of `after` goes over the floor from the root of `before`, the pose of the turn before it, when the body rolls from one to the other without slipping. A body lying rests
 * on several parts at once (the back and the heels, the shoulder and the hip; `contactsOf`): the points on the floor in `before` stay put and the points on the floor in `after` were there a pose
 * before, as near as one move of the whole body can keep them all (the mean of what each asks, the trunk's more: `ROLL_CORE_WEIGHT`; over the lowest point alone, a heel, the body swung about it
 * and went 60 cm in a quarter turn). Both posed anywhere: each point is read from its own body's root (`posed.angles`).
 */
export const rollShift = (volume: GroundVolume, before: PosedSkeleton, after: PosedSkeleton): [number, number] => {
  let x = 0
  let z = 0
  let total = 0
  for (const point of [...contactsOf(volume, before), ...contactsOf(volume, after)]) {
    const [bx, bz] = pointOf(before, point)
    const [ax, az] = pointOf(after, point)
    x += point.weight * (bx - before.angles[0]! - (ax - after.angles[0]!))
    z += point.weight * (bz - before.angles[2]! - (az - after.angles[2]!))
    total += point.weight
  }
  x /= total
  z /= total
  // no farther than the trunk rolls: its root round the floor at its own height over it (a wheel's centre) times the turn of the pelvis between the two poses, `ROLL_SLACK` times over (the
  // limbs reach out as it turns). A blend of two lying postures can prop the body on its toes, and rolled over those alone the pelvis went 55 cm in 0.13 s
  const height = Math.max(before.position[1]! - lowestOf(volume, before), after.position[1]! - lowestOf(volume, after))
  const dot = Math.abs(before.orientation[0]! * after.orientation[0]! + before.orientation[1]! * after.orientation[1]! + before.orientation[2]! * after.orientation[2]! + before.orientation[3]! * after.orientation[3]!)
  const most = ROLL_SLACK * height * 2 * Math.acos(Math.min(1, dot))
  const far = Math.hypot(x, z)
  return far > most ? [(x * most) / far, (z * most) / far] : [x, z]
}
