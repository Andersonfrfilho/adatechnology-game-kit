import * as THREE from 'three'

/**
 * How much of a shell lies along another, too near it for the depth test to tell them apart from far (CLAUDE.md §13). The z-fighting guard only sees faces on one plane; two curved shells
 * cut at different places cross within a millimetre or two without ever sharing one.
 */
export type Face = { readonly triangle: THREE.Triangle; readonly normal: THREE.Vector3 }

const PARALLEL = 0.94
const CELL = 0.02

/** The faces of the meshes, in the world. */
export const facesOf = (meshes: readonly THREE.Object3D[]): Face[] =>
  meshes.flatMap((object) => {
    const mesh = object as THREE.Mesh
    mesh.updateWorldMatrix(true, false)
    const position = mesh.geometry.getAttribute('position')
    const index = mesh.geometry.index
    const at = (k: number): THREE.Vector3 => new THREE.Vector3().fromBufferAttribute(position, index ? index.getX(k) : k).applyMatrix4(mesh.matrixWorld)
    return Array.from({ length: (index ? index.count : position.count) / 3 }, (_, f) => {
      const triangle = new THREE.Triangle(at(f * 3), at(f * 3 + 1), at(f * 3 + 2))
      return { triangle, normal: triangle.getNormal(new THREE.Vector3()) }
    }).filter(({ triangle }) => triangle.getArea() > 1e-10)
  })

/** The faces turned away from the upright line through `x` = `z` = 0: the side of a band that is seen. */
export const outward = (faces: readonly Face[]): Face[] =>
  faces.filter(({ triangle, normal }) => {
    const middle = triangle.getMidpoint(new THREE.Vector3()).setY(0).normalize()
    return normal.dot(middle) > 0.6
  })

/** The area (mm2) of `of` that has a face of `on`, facing its way (either way if `isDoubleSided`), nearer than `gap` metres along its normal. */
export const nearArea = (of: readonly Face[], on: readonly Face[], gap: number, isDoubleSided = false): number => {
  const cells = new Map<string, Face[]>()
  const cellOf = (v: number): number => Math.floor(v / CELL)
  for (const face of on) {
    const box = new THREE.Box3().setFromPoints([face.triangle.a, face.triangle.b, face.triangle.c]).expandByScalar(gap)
    for (let x = cellOf(box.min.x); x <= cellOf(box.max.x); x++) for (let y = cellOf(box.min.y); y <= cellOf(box.max.y); y++) for (let z = cellOf(box.min.z); z <= cellOf(box.max.z); z++) {
      const key = `${x},${y},${z}`
      const list = cells.get(key)
      if (list) list.push(face)
      else cells.set(key, [face])
    }
  }
  const ray = new THREE.Ray()
  const point = new THREE.Vector3()
  const hit = new THREE.Vector3()
  let area = 0
  for (const { triangle: { a, b, c }, normal } of of) {
    const size = new THREE.Triangle(a, b, c).getArea()
    const cuts = Math.min(12, Math.max(1, Math.ceil(Math.sqrt(size / 6e-6))))
    for (let i = 0; i < cuts; i++) for (let j = 0; j < cuts - i; j++) for (const up of [0, 1]) {
      if (up && j >= cuts - i - 1) continue
      const u = (i + (up ? 2 : 1) / 3) / cuts
      const v = (j + (up ? 2 : 1) / 3) / cuts
      point.copy(a).multiplyScalar(1 - u - v).addScaledVector(b, u).addScaledVector(c, v)
      const isNear = (cells.get(`${cellOf(point.x)},${cellOf(point.y)},${cellOf(point.z)}`) ?? []).some((face) => {
        const facing = face.normal.dot(normal)
        if ((isDoubleSided ? Math.abs(facing) : facing) < PARALLEL) return false
        ray.origin.copy(point).addScaledVector(normal, -gap)
        ray.direction.copy(normal)
        return ray.intersectTriangle(face.triangle.a, face.triangle.b, face.triangle.c, false, hit) !== null && hit.distanceTo(point) < gap
      })
      if (isNear) area += (size / (cuts * cuts)) * 1e6
    }
  }
  return area
}
