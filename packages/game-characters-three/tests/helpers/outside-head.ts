import type * as THREE from 'three'

import { ringPoint } from '../../src/mannequin/loft'
import type { Ring } from '../../src/mannequin/loft'

/** How far a point is outside the head surface at its height: above 1 outside, below 1 inside (the ring's superellipse, interpolated like the loft). */
export const outsideHead = (rings: readonly Ring[], p: THREE.Vector3): number => {
  if (p.y > rings[0]!.y || p.y < rings[rings.length - 1]!.y) return Infinity
  let i = 0
  while (rings[i + 1]!.y > p.y) i++
  const [a, b] = [rings[i]!, rings[i + 1]!]
  const u = (a.y - p.y) / (a.y - b.y)
  // the surface point along the same horizontal direction, found on the two rings around it by the angle that points there
  const reach = (ring: Ring): number => {
    const cz = ring.cz ?? 0
    const want = Math.atan2(p.x, p.z - cz)
    let best = 0
    let bestGap = Infinity
    for (let k = 0; k < 720; k++) {
      const [x, z] = ringPoint(ring, (k / 720) * Math.PI * 2)
      const gap = Math.abs(Math.atan2(Math.sin(Math.atan2(x, z - cz) - want), Math.cos(Math.atan2(x, z - cz) - want)))
      if (gap < bestGap) [bestGap, best] = [gap, Math.hypot(x, z - cz)]
    }
    return best
  }
  const cz = (a.cz ?? 0) + ((b.cz ?? 0) - (a.cz ?? 0)) * u
  return Math.hypot(p.x, p.z - cz) / (reach(a) + (reach(b) - reach(a)) * u)
}
