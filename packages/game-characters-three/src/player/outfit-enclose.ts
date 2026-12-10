/**
 * A head covering that holds the head: a covering fitted to the width and height of the head's box is a dome with its own curve, and the skull, the brow or the ears can come out
 * through it where the two curves differ. Holds for any covering against any head, both measured as drawn: along each direction from the middle of the head the covering's outer
 * face is at least `ENCLOSE_CLEARANCE` past the skin, so every point of the covering is carried out along its own direction by what the skin needs there.
 */
import type * as THREE_NS from 'three'

import { recordDrawnGeometry } from './outfit-arms'
import { radialCrossings } from './outfit-radial'
import { trianglesIn } from './outfit-surface'

type Three = typeof THREE_NS
type Vector = THREE_NS.Vector3

/** How far outside the skin the covering's outer face stays (m): more than the sag of the skull's own facets between the points the skin is judged at. */
export const ENCLOSE_CLEARANCE = 0.004
/** The most a point of the covering is carried out in one pass (m): past it the ray does not meet the covering's outer face but a part inside it. */
const MOST_PUSH = 0.12
/** How little a covering may still need to be carried out (m) for it to count as holding the head. */
const HOLDS = 0.0002
/** The passes made: a triangle is judged at a handful of points, and carrying its corners out shows what the points between them still need. */
const MOST_PASSES = 6

export type EncloseTarget = {
  /** The closed meshes of the head's skin (skull, jaw, ears, nose), as triangles in the head bone's space. */
  readonly skin: readonly (readonly THREE_NS.Triangle[])[]
  /** The bone the head is drawn in, whose space the covering's triangles and the middle of the head are in. */
  readonly space: THREE_NS.Object3D
  readonly centre: Vector
}

/** The longest part of an edge that goes unjudged (m): a triangle is judged at the points of a grid with parts no longer than this, up to `MOST_PARTS` to an edge. */
const SAMPLE_STEP = 0.02
const MOST_PARTS = 6

/** The points of a triangle on a grid fine enough that a long thin triangle (a brim) is judged along the head's curve between its corners, not only at them. */
type Sample = { readonly point: Vector; readonly weights: readonly [number, number, number] }
const samplesOf = ([a, b, c]: readonly [Vector, Vector, Vector]): Sample[] => {
  const parts = Math.min(MOST_PARTS, Math.max(2, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / SAMPLE_STEP)))
  const samples: Sample[] = []
  for (let i = 0; i <= parts; i++) {
    for (let j = 0; i + j <= parts; j++) {
      const weights: [number, number, number] = [i / parts, j / parts, (parts - i - j) / parts]
      samples.push({ point: a.clone().multiplyScalar(weights[0]).addScaledVector(b, weights[1]).addScaledVector(c, weights[2]), weights })
    }
  }
  return samples
}

type Rays = (direction: Vector) => number[]
const LEANS = [[0, 0, 0], [1e-3, 1e-3, 1e-3], [-1e-3, 1e-3, -1e-3]] as const

/** How far out each direction from the middle of the head asks the covering to be carried (0 when the covering already holds the skin there); a brim goes out by what the crown beside it needs, not by its own length. */
const pushFinder = (target: EncloseTarget, reachOf: (direction: Vector) => number, shell: Rays): ((offset: Vector) => number) => {
  const known = new Map<string, { readonly push: number } | undefined>()
  return (offset) => {
    if (offset.lengthSq() < 1e-8) return 0
    const along = offset.clone().normalize()
    const key = `${along.x.toFixed(4)},${along.y.toFixed(4)},${along.z.toFixed(4)}`
    if (!known.has(key)) {
      // a ray along a seam of the covering (the middle line of a turned crown) can slip between its triangles: the farthest of three leaning rays is the face
      const outer = Math.max(...LEANS.map(([x, y, z]) => shell(along.clone().set(along.x + x, along.y + y, along.z + z).normalize()).at(-1) ?? -Infinity))
      known.set(key, outer === -Infinity ? undefined : { push: Math.min(MOST_PUSH, Math.max(0, reachOf(along) + ENCLOSE_CLEARANCE - outer)) })
    }
    const found = known.get(key)
    return found?.push ?? 0
  }
}

/** One pass over a mesh: a vertex is carried out by the most any triangle it belongs to needs. The geometry `grown` is edited in place; the answer is the most any triangle needed. */
const growMesh = (THREE: Three, mesh: THREE_NS.Mesh, grown: THREE_NS.BufferGeometry, pushOf: (direction: Vector) => number, target: EncloseTarget): number => {
  const inSpace = target.space.matrixWorld.clone().invert().multiply(mesh.matrixWorld)
  const positions = grown.getAttribute('position')
  const index = grown.index
  const at = (vertex: number): Vector => new THREE.Vector3().fromBufferAttribute(positions, vertex).applyMatrix4(inSpace)
  const keyOf = (point: Vector): string => `${point.x.toFixed(5)},${point.y.toFixed(5)},${point.z.toFixed(5)}`
  const needs = new Map<string, number>()
  let most = 0
  for (let corner = 0; corner + 2 < (index ? index.count : positions.count); corner += 3) {
    const vertices = [0, 1, 2].map((offset) => at(index ? index.getX(corner + offset) : corner + offset)) as [Vector, Vector, Vector]
    for (const { point, weights } of samplesOf(vertices)) {
      const push = pushOf(point.sub(target.centre))
      if (push <= 0) continue
      most = Math.max(most, push)
      // the smallest carrying of the corners that carries this point out by `push`: a far end of a long piece (a visor tip) is not moved by what its root needs
      const norm = weights.reduce((sum, weight) => sum + weight * weight, 0)
      vertices.forEach((corner, at) => needs.set(keyOf(corner), Math.max(needs.get(keyOf(corner)) ?? 0, (push * weights[at]!) / norm)))
    }
  }
  if (most <= HOLDS) return most
  const fromSpace = inSpace.clone().invert()
  for (let vertex = 0; vertex < positions.count; vertex++) {
    const point = at(vertex)
    const push = needs.get(keyOf(point)) ?? 0
    if (push <= 0) continue
    const moved = point.clone().addScaledVector(point.clone().sub(target.centre).normalize(), push).applyMatrix4(fromSpace)
    positions.setXYZ(vertex, moved.x, moved.y, moved.z)
  }
  positions.needsUpdate = true
  grown.computeBoundingBox()
  grown.computeBoundingSphere()
  return most
}

/**
 * Carries the points of the fitted covering (parented on the head bone) out along their direction from the middle of the head, by what the skin needs there. The covering's meshes
 * get geometry of their own (the item's drawing is shared); the answer puts it all back when the covering comes off.
 */
export const encloseHead = (THREE: Three, covering: THREE_NS.Object3D, target: EncloseTarget): (() => void) => {
  const meshes: THREE_NS.Mesh[] = []
  covering.traverse((object) => (object as THREE_NS.Mesh).isMesh && meshes.push(object as THREE_NS.Mesh))
  const drawn = new Map(meshes.map((mesh) => [mesh, mesh.geometry] as const))
  const grown = new Map<THREE_NS.Mesh, THREE_NS.BufferGeometry>()
  const skin = target.skin.map((mesh) => radialCrossings(THREE, target.centre, mesh))
  const reaches = new Map<string, number>()
  // the skin does not change between passes: the reach along a direction is found once
  const reachOf = (direction: Vector): number => {
    const key = `${direction.x.toFixed(4)},${direction.y.toFixed(4)},${direction.z.toFixed(4)}`
    const known = reaches.get(key)
    if (known !== undefined) return known
    const reach = Math.max(0, ...skin.map((mesh) => mesh(direction).at(-1) ?? 0))
    reaches.set(key, reach)
    return reach
  }
  for (let pass = 0; pass < MOST_PASSES; pass++) {
    covering.updateWorldMatrix(true, true)
    const pushOf = pushFinder(target, reachOf, radialCrossings(THREE, target.centre, trianglesIn(THREE, covering, target.space)))
    let most = 0
    for (const mesh of meshes) {
      const own = grown.get(mesh)
      const geometry = own ?? mesh.geometry.clone()
      if (!own) recordDrawnGeometry(geometry, mesh.geometry)
      const needed = growMesh(THREE, mesh, geometry, pushOf, target)
      if (needed > HOLDS) {
        grown.set(mesh, geometry)
        mesh.geometry = geometry
      } else if (!own) geometry.dispose()
      most = Math.max(most, needed)
    }
    if (most <= HOLDS) break
  }
  covering.updateMatrixWorld(true)
  return () => {
    for (const [mesh, geometry] of grown) {
      mesh.geometry = drawn.get(mesh) as THREE_NS.BufferGeometry
      geometry.dispose()
    }
  }
}
