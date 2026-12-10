/**
 * A garment that covers the trunk, the arms or the legs is a copy of the body's own meshes pushed out along their normals by the same distance everywhere, so it has the
 * exact shape of the part it covers with no step where two parts meet (a shoulder ball over the trunk, the pelvis over the thighs).
 */
import type * as THREE_NS from 'three'

/** How far a worn garment stands off the body part it covers, metres; a layer over another (trousers over a shirt's hem) stands one step more out. */
export const SHELL_OFFSET = 0.014
export const OVER_OFFSET = 0.019

/** How much of the upper arm a short sleeve covers. */
const SHORT_SLEEVE = 0.55

export type ShellOptions = { readonly offset?: number; readonly keep?: number }

const inflated = new WeakMap<THREE_NS.BufferGeometry, Map<string, THREE_NS.BufferGeometry>>()

/** The geometry of `source` with every vertex moved `offset` metres (in the world, the mesh's own scale included) along its normal. */
const inflate = (THREE: typeof THREE_NS, source: THREE_NS.Mesh, offset: number): THREE_NS.BufferGeometry => {
  const key = `${offset}|${source.scale.x.toFixed(4)},${source.scale.y.toFixed(4)},${source.scale.z.toFixed(4)}`
  const cached = inflated.get(source.geometry)?.get(key)
  if (cached) return cached
  const geometry = source.geometry.clone()
  if (!geometry.getAttribute('normal')) geometry.computeVertexNormals()
  const position = geometry.getAttribute('position')
  const normal = geometry.getAttribute('normal')
  const { x: sx, y: sy, z: sz } = source.scale
  // vertices at the same point (the corner of a box, the rim of a cylinder) share one direction, so the edge stays closed instead of tearing open
  const directions = new Map<string, THREE_NS.Vector3>()
  const at = (index: number): string => `${position.getX(index).toFixed(5)},${position.getY(index).toFixed(5)},${position.getZ(index).toFixed(5)}`
  for (let index = 0; index < position.count; index++) {
    const direction = directions.get(at(index)) ?? new THREE.Vector3()
    directions.set(at(index), direction.add(new THREE.Vector3(normal.getX(index) / sx, normal.getY(index) / sy, normal.getZ(index) / sz).normalize()))
  }
  const push = new THREE.Vector3()
  for (let index = 0; index < position.count; index++) {
    push.copy(directions.get(at(index))!).normalize().multiplyScalar(offset)
    position.setXYZ(index, position.getX(index) + push.x / sx, position.getY(index) + push.y / sy, position.getZ(index) + push.z / sz)
  }
  position.needsUpdate = true
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  const byKey = inflated.get(source.geometry) ?? new Map<string, THREE_NS.BufferGeometry>()
  byKey.set(key, geometry)
  inflated.set(source.geometry, byKey)
  return geometry
}

/** The shell of one body mesh: same place and turn, `offset` out from it everywhere; `keep` (0..1) shortens it from its low end, the high end (+y of the mesh, at the shoulder) stays where it is. */
export const shellOf = (THREE: typeof THREE_NS, source: THREE_NS.Mesh, material: THREE_NS.Material, options: ShellOptions = {}): THREE_NS.Mesh | null => {
  if (!source.parent || source.scale.lengthSq() === 0) return null
  const keep = options.keep ?? 1
  const shell = new THREE.Mesh(inflate(THREE, source, options.offset ?? SHELL_OFFSET), material)
  shell.userData.source = source
  shell.position.copy(source.position)
  shell.quaternion.copy(source.quaternion)
  shell.scale.set(source.scale.x, source.scale.y * keep, source.scale.z)
  if (keep < 1) {
    source.geometry.computeBoundingBox()
    const top = (source.geometry.boundingBox?.max.y ?? 0) * source.scale.y
    shell.position.add(new THREE.Vector3(0, top * (1 - keep), 0).applyQuaternion(source.quaternion))
  }
  return shell
}

export const shortSleeveKeep = SHORT_SLEEVE
