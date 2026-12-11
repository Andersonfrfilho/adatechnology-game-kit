/**
 * Rays that all start at one point (the middle of the head) against many triangles: the triangles are filed by the part of the sky they cover, on the six faces of a cube round
 * that point, so a ray only meets the few that are in its direction. The answers are those of `crossings` (the same three rays voting), found without trying every triangle.
 */
import type * as THREE_NS from 'three'

import { hitsAmong, votedCrossings } from './outfit-surface'

type Three = typeof THREE_NS
type Vector = THREE_NS.Vector3

/** Cells along each side of a cube face. */
const CELLS = 24
/** How far in front of the point a triangle's corner may be and still count as seen on a face (relative to its distance along the face's axis). */
const NEAR = 1e-6
/** A ray a hair off a cell's edge is filed in the next cell too (face coordinates). */
const EDGE_PAD = 1e-4

const AXES = [[1, 2], [0, 2], [0, 1]] as const

/** The face (axis and side) a direction looks at, and where on it (-1..1 each way). */
const faceOf = (direction: Vector): { readonly face: number; readonly u: number; readonly v: number } => {
  const abs = [Math.abs(direction.x), Math.abs(direction.y), Math.abs(direction.z)]
  const axis = abs[0]! >= abs[1]! && abs[0]! >= abs[2]! ? 0 : abs[1]! >= abs[2]! ? 1 : 2
  const along = [direction.x, direction.y, direction.z][axis]!
  const [first, second] = AXES[axis]!
  const parts = [direction.x, direction.y, direction.z]
  return { face: axis * 2 + (along < 0 ? 1 : 0), u: parts[first]! / Math.abs(along), v: parts[second]! / Math.abs(along) }
}

const cellOf = (coordinate: number): number => Math.min(CELLS - 1, Math.max(0, Math.floor(((coordinate + 1) / 2) * CELLS)))

/** The corners of the triangle (relative to the point) that lie in front of a face, cut at the face's near plane: what a face sees of it. */
const seenOnFace = (corners: readonly Vector[], face: number): { u: number; v: number }[] => {
  const axis = Math.floor(face / 2)
  const sign = face % 2 === 0 ? 1 : -1
  const [first, second] = AXES[axis]!
  const at = (point: Vector, index: number): number => [point.x, point.y, point.z][index]!
  const depth = (point: Vector): number => sign * at(point, axis)
  const seen: { u: number; v: number }[] = []
  const project = (point: Vector): void => void seen.push({ u: at(point, first) / depth(point), v: at(point, second) / depth(point) })
  corners.forEach((corner, index) => {
    const next = corners[(index + 1) % corners.length]!
    const here = depth(corner)
    const there = depth(next)
    if (here > NEAR) project(corner)
    if ((here > NEAR) !== (there > NEAR)) project(corner.clone().lerp(next, (NEAR - here) / (there - here)))
  })
  return seen
}

type Radial = (direction: Vector) => number[]
/** The filing of a list of triangles already made from a point (a head's skin is filed once for every part of a hat fitted over it), by the list and the point. */
const filed = new WeakMap<readonly THREE_NS.Triangle[], { readonly x: number; readonly y: number; readonly z: number; readonly radial: Radial }>()

/**
 * Files the triangles by the cube faces and cells they cover as seen from `centre`; answers the crossings of a ray from `centre`. The same list from the same point is filed once
 * and a direction asked again is answered from what was found (the triangles must not move in between: a list is a snapshot, as `trianglesIn` makes it).
 */
export const radialCrossings = (THREE: Three, centre: Vector, triangles: readonly THREE_NS.Triangle[]): Radial => {
  const known = filed.get(triangles)
  if (known && known.x === centre.x && known.y === centre.y && known.z === centre.z) return known.radial
  const radial = fileRadial(THREE, centre, triangles)
  filed.set(triangles, { x: centre.x, y: centre.y, z: centre.z, radial })
  return radial
}

const fileRadial = (THREE: Three, centre: Vector, triangles: readonly THREE_NS.Triangle[]): Radial => {
  const cells: THREE_NS.Triangle[][] = Array.from({ length: 6 * CELLS * CELLS }, () => [])
  for (const triangle of triangles) {
    const corners = [triangle.a, triangle.b, triangle.c].map((point) => point.clone().sub(centre))
    for (let face = 0; face < 6; face++) {
      const seen = seenOnFace(corners, face)
      if (seen.length === 0) continue
      const us = seen.map((point) => point.u)
      const vs = seen.map((point) => point.v)
      const [uFrom, uTo] = [cellOf(Math.min(...us) - EDGE_PAD), cellOf(Math.max(...us) + EDGE_PAD)]
      const [vFrom, vTo] = [cellOf(Math.min(...vs) - EDGE_PAD), cellOf(Math.max(...vs) + EDGE_PAD)]
      for (let u = uFrom; u <= uTo; u++) for (let v = vFrom; v <= vTo; v++) cells[(face * CELLS + u) * CELLS + v]!.push(triangle)
    }
  }
  const answered = new Map<string, number[]>()
  return (direction) => {
    const key = `${direction.x},${direction.y},${direction.z}`
    const known = answered.get(key)
    if (known) return known
    const found = votedCrossings(THREE, centre, direction, (ray) => {
      const { face, u, v } = faceOf(ray.direction)
      return hitsAmong(THREE, ray, cells[(face * CELLS + cellOf(u)) * CELLS + cellOf(v)]!)
    })
    answered.set(key, found)
    return found
  }
}
