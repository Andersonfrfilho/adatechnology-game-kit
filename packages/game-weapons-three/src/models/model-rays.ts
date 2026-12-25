import type * as THREE_NS from 'three'

export type ModelHit = { readonly point: THREE_NS.Vector3; readonly object: THREE_NS.Object3D }
/** The first surface of the model a ray meets, `from` and `along` (unit) in the frame of its root, or null. */
export type ModelRays = (from: THREE_NS.Vector3, along: THREE_NS.Vector3) => ModelHit | null

/** Corners of a triangle kept as one of them and its two edges. */
const STRIDE = 9

/**
 * Many rays against a model as it stands now: its triangles are brought once to the frame of the root and each ray goes over them all. A raycaster goes through every mesh, its matrix and
 * its corners for each ray, and a gun is measured with some sixty as it is taken in the hand (25 ms, a frame and a half of the game). `isAsked` leaves pieces out.
 */
export const createModelRays = (THREE: typeof THREE_NS, root: THREE_NS.Object3D, isAsked: (object: THREE_NS.Object3D) => boolean = () => true): ModelRays => {
  let model: { readonly all: Float64Array; readonly owners: readonly Owner[] } | null = null
  return (from, along) => {
    // taken at the first ray: most guns are asked nothing by some of those who measure them
    const { all, owners } = (model ??= trianglesOf(THREE, root, isAsked))
    const { x: ox, y: oy, z: oz } = from, { x: dx, y: dy, z: dz } = along
    let nearest = Infinity, met: THREE_NS.Object3D | null = null, start = 0
    for (const { object, end, side, low, high } of owners) {
      const first = start
      start = end
      if (misses(ox, dx, low[0], high[0]) || misses(oy, dy, low[1], high[1]) || misses(oz, dz, low[2], high[2])) continue
      for (let t = first; t < end; t += STRIDE) {
        const e1x = all[t + 3]!, e1y = all[t + 4]!, e1z = all[t + 5]!, e2x = all[t + 6]!, e2y = all[t + 7]!, e2z = all[t + 8]!
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x
        const det = e1x * px + e1y * py + e1z * pz
        // seen from the front, or from behind where the material draws its back
        if (det === 0 || (det > 0 ? side === THREE.BackSide : side === THREE.FrontSide)) continue
        const tx = ox - all[t]!, ty = oy - all[t + 1]!, tz = oz - all[t + 2]!
        const u = (tx * px + ty * py + tz * pz) / det
        if (u < 0 || u > 1) continue
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x
        const v = (dx * qx + dy * qy + dz * qz) / det
        if (v < 0 || u + v > 1) continue
        const distance = (e2x * qx + e2y * qy + e2z * qz) / det
        if (distance < 0 || distance >= nearest) continue
        nearest = distance
        met = object
      }
    }
    return met && { point: from.clone().addScaledVector(along, nearest), object: met }
  }
}

type Owner = { readonly object: THREE_NS.Object3D; /** Where its triangles end; they begin where those of the one before do. */ readonly end: number; readonly side: THREE_NS.Side; readonly low: readonly [number, number, number]; readonly high: readonly [number, number, number] }

/** A ray that runs square to an axis and outside the piece's reach on it: the guns are measured along their own axes. */
const misses = (from: number, along: number, low: number, high: number): boolean => Math.abs(along) < 1e-12 && (from < low || from > high)

const trianglesOf = (THREE: typeof THREE_NS, root: THREE_NS.Object3D, isAsked: (object: THREE_NS.Object3D) => boolean): { all: Float64Array; owners: Owner[] } => {
  root.updateWorldMatrix(true, true)
  const inverse = root.matrixWorld.clone().invert(), toRoot = new THREE.Matrix4()
  const meshes: THREE_NS.Mesh[] = []
  root.traverse((object) => {
    if ((object as THREE_NS.Mesh).isMesh && (object as THREE_NS.Mesh).geometry.attributes.position && isAsked(object)) meshes.push(object as THREE_NS.Mesh)
  })
  const cornersOf = ({ geometry: { index, attributes } }: THREE_NS.Mesh): number => Math.floor((index ?? attributes.position!).count / 3) * 3
  const all = new Float64Array(meshes.reduce((sum, mesh) => sum + cornersOf(mesh) * 3, 0))
  let end = 0
  const owners = meshes.map((mesh): Owner => {
    const { index, attributes } = mesh.geometry, position = attributes.position as THREE_NS.BufferAttribute
    const m = toRoot.multiplyMatrices(inverse, mesh.matrixWorld).elements
    const placed = new Float64Array(position.count * 3)
    const low: [number, number, number] = [Infinity, Infinity, Infinity], high: [number, number, number] = [-Infinity, -Infinity, -Infinity]
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
      for (let axis = 0; axis < 3; axis++) {
        const value = m[axis]! * x + m[axis + 4]! * y + m[axis + 8]! * z + m[axis + 12]!
        placed[i * 3 + axis] = value
        if (value < low[axis]!) low[axis] = value
        if (value > high[axis]!) high[axis] = value
      }
    }
    const isMirrored = toRoot.determinant() < 0
    const at = (k: number): number => (index ? index.getX(k) : k) * 3
    for (let i = 0, count = cornersOf(mesh); i < count; i += 3) {
      const a = at(i), b = at(i + (isMirrored ? 2 : 1)), c = at(i + (isMirrored ? 1 : 2))
      for (let axis = 0; axis < 3; axis++) {
        const from = placed[a + axis]!
        all[end + axis] = from
        all[end + axis + 3] = placed[b + axis]! - from
        all[end + axis + 6] = placed[c + axis]! - from
      }
      end += STRIDE
    }
    const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
    return { object: mesh, end, side: material?.side ?? THREE.FrontSide, low, high }
  })
  return { all, owners }
}
