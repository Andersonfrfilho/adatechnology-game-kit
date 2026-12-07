import type * as THREE_NS from 'three'

/** How far (as a share of the mesh's size) a vertex may lie off the plane of the others and the mesh still has no thickness: the float noise of a plane. */
const FLAT_TOLERANCE = 1e-6

const flatness = new WeakMap<THREE_NS.BufferGeometry, boolean>()

/**
 * Whether a geometry has no thickness: every vertex in one plane (a pane drawn as a plane, a screen, a label, a dial). Such a mesh is a layer laid on a body, never a
 * body of its own: under a dent it follows the surface it is laid on (`userData.destructionSkin`), or its own few vertices take the dent at their corners and it sinks
 * through what it is laid on. Computed once per geometry.
 */
export function isFlatLayer(geometry: THREE_NS.BufferGeometry): boolean {
  const known = flatness.get(geometry)
  if (known !== undefined) return known
  const flat = computeFlat(geometry.getAttribute('position') as THREE_NS.BufferAttribute | undefined)
  flatness.set(geometry, flat)
  return flat
}

function computeFlat(position: THREE_NS.BufferAttribute | undefined): boolean {
  if (!position || position.count < 3) return false
  const at = (i: number): [number, number, number] => [position.getX(i), position.getY(i), position.getZ(i)]
  const origin = at(0)
  const sub = (v: readonly number[]): [number, number, number] => [v[0]! - origin[0], v[1]! - origin[1], v[2]! - origin[2]]
  // the farthest vertex from the first, then the one farthest off the line through both: the plane of the widest triangle
  let far = 0
  let farD = 0
  for (let i = 1; i < position.count; i++) {
    const d = sub(at(i))
    const d2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2]
    if (d2 > farD) [far, farD] = [i, d2]
  }
  if (farD === 0) return false
  const u = sub(at(far))
  let normal: [number, number, number] = [0, 0, 0]
  let area = 0
  for (let i = 1; i < position.count; i++) {
    const v = sub(at(i))
    const n: [number, number, number] = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    const a = n[0] * n[0] + n[1] * n[1] + n[2] * n[2]
    if (a > area) [normal, area] = [n, a]
  }
  if (area === 0) return false
  const length = Math.sqrt(area)
  const size = Math.sqrt(farD)
  for (let i = 1; i < position.count; i++) {
    const v = sub(at(i))
    if (Math.abs(v[0] * normal[0] + v[1] * normal[1] + v[2] * normal[2]) / length > FLAT_TOLERANCE * size) return false
  }
  return true
}
