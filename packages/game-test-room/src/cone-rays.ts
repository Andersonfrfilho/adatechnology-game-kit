import type * as THREE_NS from 'three'

import type { Vec3 } from './types'

/** The rays of a flame or a heat source: its aim, and for a cone four more round it at the angle its radius makes at its range (at most 0.2 rad). */
export const coneRays = (THREE: typeof THREE_NS, use: { origin: Vec3; direction: Vec3; range: number; cone: boolean; radius: number }): Vec3[] => {
  const aim = new THREE.Vector3(use.direction[0], use.direction[1], use.direction[2]).normalize()
  const out: Vec3[] = [[aim.x, aim.y, aim.z]]
  if (!use.cone) return out
  const angle = Math.min(0.2, Math.atan2(use.radius, Math.max(0.1, use.range)))
  const right = new THREE.Vector3().crossVectors(aim, new THREE.Vector3(0, 1, 0))
  if (right.lengthSq() < 1e-6) right.set(1, 0, 0)
  right.normalize()
  const up = new THREE.Vector3().crossVectors(right, aim).normalize()
  for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const ray = aim.clone().addScaledVector(right, x * angle).addScaledVector(up, y * angle).normalize()
    out.push([ray.x, ray.y, ray.z])
  }
  return out
}
