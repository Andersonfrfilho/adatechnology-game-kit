import { clamp } from './math'
import type { Placement } from './types'

/** Kept between a fitted crown and the edge of its box (m): more than the gap that parts overlapping faces moves a vertex by. */
const FIT_MARGIN = 0.01

/**
 * A placement with its crown inside its `within` box: scaled down when the crown is wider than the box, then moved in until no part of it crosses an edge.
 * `radius` is the crown radius of the plant built without the placement's scale (`plantBounds`, or the built mesh's). Without a box it is returned as it is.
 */
export function fitPlacement(placement: Placement, radius: number): Placement {
  const box = placement.within
  if (!box || radius <= 0) return placement
  const scale = Math.min(placement.scale, Math.max(0, Math.min(box.w, box.d) / 2 - FIT_MARGIN) / radius)
  const reach = radius * scale + FIT_MARGIN
  const c = Math.cos(box.ry)
  const s = Math.sin(box.ry)
  const dx = placement.x - box.x
  const dz = placement.z - box.z
  const halfW = Math.max(0, box.w / 2 - reach)
  const halfD = Math.max(0, box.d / 2 - reach)
  const u = clamp(dx * c - dz * s, -halfW, halfW)
  const v = clamp(dx * s + dz * c, -halfD, halfD)
  return { ...placement, x: box.x + u * c + v * s, z: box.z - u * s + v * c, scale }
}
