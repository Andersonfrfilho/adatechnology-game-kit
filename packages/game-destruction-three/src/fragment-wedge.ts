import type * as THREE_NS from 'three'

import type { BoxHalves } from './fragment-support'

/** Margin (m) left between a fragment turned to fit a gap and each of its sides: a corner is never put into a face. */
export const WEDGE_MARGIN = 0.0002
const TURN_STEPS = 32

/** How far (m) a box of half extents `half` turned by the column-major `e` reaches from its centre along the unit `normal`. */
export function extentAlong(e: ArrayLike<number>, half: BoxHalves, normal: readonly [number, number, number]): number {
  const [x, y, z] = normal
  return Math.abs(e[0]! * x + e[1]! * y + e[2]! * z) * half.x + Math.abs(e[4]! * x + e[5]! * y + e[6]! * z) * half.y + Math.abs(e[8]! * x + e[9]! * y + e[10]! * z) * half.z
}

/**
 * Turns `quaternion` the least way (towards the thinnest side lying across `normal`, as a board is laid on a face) that makes the box reach no more than `room` along `normal`,
 * so that it fits between two faces `2 * room` apart without entering either. True when it fits, the turn done; false when even lying across the gap it is thicker than it, and
 * `quaternion` is left as it was.
 */
export function turnToFit(params: {
  readonly THREE: typeof THREE_NS
  readonly quaternion: THREE_NS.Quaternion
  readonly half: BoxHalves
  readonly normal: readonly [number, number, number]
  readonly room: number
}): boolean {
  const { THREE, quaternion, half, normal, room } = params
  // no turn reaches less than the thinnest side: nothing to try (and nothing allocated) for a shard thicker than the gap
  if (Math.min(half.x, half.y, half.z) > room) return false
  const reach = (q: THREE_NS.Quaternion): number => extentAlong(new THREE.Matrix4().makeRotationFromQuaternion(q).elements, half, normal)
  if (reach(quaternion) <= room) return true
  const e = new THREE.Matrix4().makeRotationFromQuaternion(quaternion).elements
  const sides = [half.x, half.y, half.z]
  let thin = 0
  for (let i = 1; i < 3; i++) if (sides[i]! < sides[thin]!) thin = i
  const [nx, ny, nz] = normal
  const sign = e[thin * 4]! * nx + e[thin * 4 + 1]! * ny + e[thin * 4 + 2]! * nz >= 0 ? 1 : -1
  const axis = new THREE.Vector3(e[thin * 4]! * sign, e[thin * 4 + 1]! * sign, e[thin * 4 + 2]! * sign)
  const target = new THREE.Vector3(nx, ny, nz)
  const swing = new THREE.Vector3().crossVectors(axis, target)
  if (swing.lengthSq() < 1e-12) return false
  swing.normalize()
  const angle = axis.angleTo(target)
  for (let step = 1; step <= TURN_STEPS; step++) {
    const turned = quaternion.clone().premultiply(new THREE.Quaternion().setFromAxisAngle(swing, (angle * step) / TURN_STEPS)).normalize()
    if (reach(turned) > room) continue
    quaternion.copy(turned)
    return true
  }
  return false
}
