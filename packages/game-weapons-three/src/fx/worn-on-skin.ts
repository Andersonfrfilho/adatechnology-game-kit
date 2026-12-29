import type * as THREE_NS from 'three'

type Three = typeof THREE_NS

/** A rigid limb, or the trunk, as what is worn goes over it: how far from its own line its skin is, by height and bearing. */
export interface LimbField {
  readonly mesh: THREE_NS.Mesh
  /** How far `point` (the mesh's frame), inside the limb or `margin` near it, has to go along `way` (a unit of that frame) to be out, metres; 0 if it already is. */
  clear(point: THREE_NS.Vector3, way: THREE_NS.Vector3, margin: number): number
  /** The line of the limb (`x`, `z`) and how far from it its skin is, at the height and on the side of `point` (the mesh's frame). */
  skinAt(point: THREE_NS.Vector3, into: SkinAt): SkinAt
}

export interface SkinAt { x: number; z: number; radius: number }

const RISE = 24
const ROUND = 32
/** The way out of a limb is looked for this far, this finely, metres. */
const REACH = 0.12
const STRIDE = 0.004

export const limbField = (THREE: Three, mesh: THREE_NS.Mesh): LimbField => {
  const position = mesh.geometry.getAttribute('position'), index = mesh.geometry.index
  const points: THREE_NS.Vector3[] = []
  const count = index ? index.count : position.count
  for (let i = 0; i < count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(position, index ? index.getX(i + k) : i + k)) as [THREE_NS.Vector3, THREE_NS.Vector3, THREE_NS.Vector3]
    for (let u = 0; u <= 3; u++) for (let v = 0; u + v <= 3; v++) points.push(new THREE.Vector3().addScaledVector(a, u / 3).addScaledVector(b, v / 3).addScaledVector(c, 1 - (u + v) / 3))
  }
  const low = Math.min(...points.map((p) => p.y)), high = Math.max(...points.map((p) => p.y))
  const tall = (high - low) / RISE
  const rowOf = (y: number): number => Math.min(RISE - 1, Math.max(0, Math.floor((y - low) / tall)))
  const centers = new Float32Array(RISE * 2), radii = new Float32Array(RISE * ROUND)
  for (let row = 0; row < RISE; row++) {
    const ring = points.filter((p) => rowOf(p.y) === row)
    if (!ring.length) continue
    const xs = ring.map((p) => p.x), zs = ring.map((p) => p.z)
    centers[row * 2] = (Math.min(...xs) + Math.max(...xs)) / 2
    centers[row * 2 + 1] = (Math.min(...zs) + Math.max(...zs)) / 2
  }
  const bearingOf = (x: number, z: number): number => Math.floor(((Math.atan2(x, z) + Math.PI) / (Math.PI * 2)) * ROUND) % ROUND
  for (const p of points) {
    const row = rowOf(p.y), x = p.x - centers[row * 2]!, z = p.z - centers[row * 2 + 1]!
    const cell = row * ROUND + bearingOf(x, z)
    radii[cell] = Math.max(radii[cell]!, Math.hypot(x, z))
  }
  // a cell no point fell in takes the nearest one about its ring, then about its rows
  for (let pass = 0; pass < ROUND; pass++) for (let cell = 0; cell < radii.length; cell++) {
    if (radii[cell]) continue
    const row = Math.floor(cell / ROUND), at = cell % ROUND
    radii[cell] = Math.max(radii[row * ROUND + ((at + 1) % ROUND)]!, radii[row * ROUND + ((at + ROUND - 1) % ROUND)]!, radii[cell - ROUND] ?? 0, radii[cell + ROUND] ?? 0)
  }
  const inside = (x: number, y: number, z: number, margin: number): boolean => {
    if (y < low - margin || y > high + margin) return false
    const row = rowOf(y), dx = x - centers[row * 2]!, dz = z - centers[row * 2 + 1]!
    const radius = radii[row * ROUND + bearingOf(dx, dz)]!
    return radius > 0 && dx * dx + dz * dz < (radius + margin) * (radius + margin)
  }
  return {
    mesh,
    skinAt(point, into) {
      const row = rowOf(point.y)
      into.x = centers[row * 2]!
      into.z = centers[row * 2 + 1]!
      into.radius = radii[row * ROUND + bearingOf(point.x - into.x, point.z - into.z)]!
      return into
    },
    clear(point, way, margin) {
      let far = 0
      while (far < REACH && inside(point.x + way.x * far, point.y + way.y * far, point.z + way.z * far, margin)) far += STRIDE
      return far
    },
  }
}
