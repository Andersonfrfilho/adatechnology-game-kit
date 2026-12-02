/**
 * The geometry a loose box on the floor moves by, for the light physics of the fragments (`FragmentSystem`): its eight corners, the ones it rests on, and its inertia.
 * Everything is per unit of mass and in metres, so what is built on it (the turn gravity gives a piece over its foot, the spin a hit on a corner gives it) depends on g and
 * on the size alone: a board ten times as long tips over in √10 times the time, as a real one does. Pure: the caller hands the rotation and keeps the result.
 */

/** Corners of a box within this share of its longest half of the lowest one rest on the floor with it: the face, edge or corner it stands on (a hair of its size, never seen). */
export const SUPPORT_SHARE = 1e-4

/** Half extents of a box (m), along its own axes. */
export type BoxHalves = { readonly x: number; readonly y: number; readonly z: number }

/**
 * What a box rests on, as offsets (m, world axes) from its centre: how many of its corners are at its bottom (1 a corner, 2 an edge, 4 a face), their middle, and the way
 * along that edge on the floor (unit, x and z) when there are two. Filled in place by `findSupport`.
 */
export type Support = { count: number; x: number; y: number; z: number; edgeX: number; edgeZ: number }

export const createSupport = (): Support => ({ count: 0, x: 0, y: 0, z: 0, edgeX: 0, edgeZ: 0 })

/** The eight corners of a box turned by the column-major rotation `e` (`Matrix4.elements`), as offsets from its centre written into `corners` (x, y, z each, 24 numbers). */
export function writeCorners(params: { readonly e: ArrayLike<number>; readonly half: BoxHalves; readonly corners: Float64Array }): void {
  const { e, half, corners } = params
  for (let i = 0; i < 8; i++) {
    const sx = i & 1 ? half.x : -half.x
    const sy = i & 2 ? half.y : -half.y
    const sz = i & 4 ? half.z : -half.z
    corners[3 * i] = e[0]! * sx + e[4]! * sy + e[8]! * sz
    corners[3 * i + 1] = e[1]! * sx + e[5]! * sy + e[9]! * sz
    corners[3 * i + 2] = e[2]! * sx + e[6]! * sy + e[10]! * sz
  }
}

/** The corners of `corners` it rests on (`SUPPORT_SHARE` of `reach` from the lowest), into `support`. */
export function findSupport(params: { readonly corners: Float64Array; readonly reach: number; readonly support: Support }): void {
  const { corners, support } = params
  let low = Infinity
  for (let i = 0; i < 8; i++) low = Math.min(low, corners[3 * i + 1]!)
  const level = low + SUPPORT_SHARE * params.reach
  let count = 0, x = 0, y = 0, z = 0, first = -1, edgeX = 0, edgeZ = 0
  for (let i = 0; i < 8; i++) {
    if (corners[3 * i + 1]! > level) continue
    count++
    x += corners[3 * i]!
    y += corners[3 * i + 1]!
    z += corners[3 * i + 2]!
    if (first < 0) first = i
    else if (count === 2) {
      edgeX = corners[3 * i]! - corners[3 * first]!
      edgeZ = corners[3 * i + 2]! - corners[3 * first + 2]!
    }
  }
  const along = Math.hypot(edgeX, edgeZ)
  support.count = count
  support.x = x / count
  support.y = y / count
  support.z = z / count
  support.edgeX = along > 0 ? edgeX / along : 0
  support.edgeZ = along > 0 ? edgeZ / along : 0
}

/** The box's moment of inertia per unit of mass (m²) about the world axis (`x`, `y`, `z`, unit) through its centre: (b² + c²) / 3 about each of its own axes, for halves a, b, c. */
export function inertiaAbout(params: { readonly e: ArrayLike<number>; readonly half: BoxHalves; readonly x: number; readonly y: number; readonly z: number }): number {
  const { e, half, x, y, z } = params
  const ax = x * e[0]! + y * e[1]! + z * e[2]!
  const ay = x * e[4]! + y * e[5]! + z * e[6]!
  const az = x * e[8]! + y * e[9]! + z * e[10]!
  const xx = half.x * half.x, yy = half.y * half.y, zz = half.z * half.z
  return (ax * ax * (yy + zz) + ay * ay * (xx + zz) + az * az * (xx + yy)) / 3
}

/** The inverse of the box's inertia per unit of mass applied to the world vector `v` (written back into it): the spin (rad/s) an impulse's moment per unit of mass gives. */
export function applyInverseInertia(params: { readonly e: ArrayLike<number>; readonly half: BoxHalves; readonly v: { x: number; y: number; z: number } }): void {
  const { e, half, v } = params
  const xx = half.x * half.x, yy = half.y * half.y, zz = half.z * half.z
  // into the box's axes, divided by its inertia about each, and back
  const ax = (3 * (v.x * e[0]! + v.y * e[1]! + v.z * e[2]!)) / (yy + zz)
  const ay = (3 * (v.x * e[4]! + v.y * e[5]! + v.z * e[6]!)) / (xx + zz)
  const az = (3 * (v.x * e[8]! + v.y * e[9]! + v.z * e[10]!)) / (xx + yy)
  v.x = ax * e[0]! + ay * e[4]! + az * e[8]!
  v.y = ax * e[1]! + ay * e[5]! + az * e[9]!
  v.z = ax * e[2]! + ay * e[6]! + az * e[10]!
}

/**
 * The turn (rad) about the horizontal axis (`axisX`, `axisZ`, unit) through the support (`pivot`, an offset from the centre) after which another corner of `corners` comes
 * down to the floor: the face or edge it falls onto lands there. Infinity when none does. A corner p from the pivot is at height p_y cos φ + (n × p)_y sin φ after a turn φ.
 */
export function turnToLanding(params: { readonly corners: Float64Array; readonly pivot: { readonly x: number; readonly y: number; readonly z: number }; readonly axisX: number; readonly axisZ: number; readonly reach: number }): number {
  const { corners, pivot, axisX, axisZ } = params
  let first = Infinity
  for (let i = 0; i < 8; i++) {
    const px = corners[3 * i]! - pivot.x
    const py = corners[3 * i + 1]! - pivot.y
    const pz = corners[3 * i + 2]! - pivot.z
    if (py <= SUPPORT_SHARE * params.reach) continue
    const qy = axisZ * px - axisX * pz
    first = Math.min(first, Math.atan2(qy, py) + Math.PI / 2)
  }
  return first
}
