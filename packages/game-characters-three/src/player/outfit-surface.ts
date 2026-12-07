/**
 * The surfaces a worn garment is fitted against, as triangles in one space (the bone the garment and the body part both ride), and where a ray meets them: a hat's shell
 * over the hair, the head under the arms of glasses, a shoe inside a trouser hem.
 */
import type * as THREE_NS from 'three'

type Three = typeof THREE_NS

/** The triangles of every mesh under `root` that `isUsed` accepts, carried into the space of `space` (both with their world matrices up to date). */
export const trianglesIn = (THREE: Three, root: THREE_NS.Object3D, space: THREE_NS.Object3D, isUsed: (mesh: THREE_NS.Mesh) => boolean = () => true): THREE_NS.Triangle[] => {
  const toSpace = space.matrixWorld.clone().invert()
  const triangles: THREE_NS.Triangle[] = []
  root.traverse((object) => {
    const mesh = object as THREE_NS.Mesh
    if (!mesh.isMesh || !isUsed(mesh)) return
    const matrix = toSpace.clone().multiply(mesh.matrixWorld)
    const positions = mesh.geometry.getAttribute('position')
    const index = mesh.geometry.index
    const count = index ? index.count : positions.count
    const at = (corner: number): THREE_NS.Vector3 => new THREE.Vector3().fromBufferAttribute(positions, index ? index.getX(corner) : corner).applyMatrix4(matrix)
    for (let corner = 0; corner + 2 < count; corner += 3) triangles.push(new THREE.Triangle(at(corner), at(corner + 1), at(corner + 2)))
  })
  return triangles
}

/** How far a ray that grazes a seam between two triangles is nudged to land on one of them (m, at one metre). */
const SEAM_OFFSET = 1e-4

/** The box round each list of triangles, so a ray that misses it skips them all. */
const boxes = new WeakMap<readonly THREE_NS.Triangle[], THREE_NS.Box3>()
const boxOf = (THREE: Three, triangles: readonly THREE_NS.Triangle[]): THREE_NS.Box3 => {
  const known = boxes.get(triangles)
  if (known) return known
  const box = new THREE.Box3()
  for (const triangle of triangles) box.expandByPoint(triangle.a).expandByPoint(triangle.b).expandByPoint(triangle.c)
  boxes.set(triangles, box.expandByScalar(SEAM_OFFSET))
  return box
}

const hitsOf = (THREE: Three, ray: THREE_NS.Ray, triangles: readonly THREE_NS.Triangle[]): number[] => {
  if (!ray.intersectsBox(boxOf(THREE, triangles))) return []
  const hits: number[] = []
  const point = new THREE.Vector3()
  for (const triangle of triangles) if (ray.intersectTriangle(triangle.a, triangle.b, triangle.c, false, point)) hits.push(point.distanceTo(ray.origin))
  return hits.sort((a, b) => a - b)
}

/**
 * The distances at which a ray from `origin` along `direction` crosses what `hitsOf` finds, nearest first. A ray along a seam between two triangles (the pole of a turned crown,
 * the rim of a sphere) can slip between them: three rays a hair apart are cast and the count most of them agree on wins; of those, the middle one when all three reach, else the farthest reaching.
 */
export const votedCrossings = (THREE: Three, origin: THREE_NS.Vector3, direction: THREE_NS.Vector3, hitsFor: (ray: THREE_NS.Ray) => number[]): number[] => {
  const along = direction.clone().normalize()
  const side = Math.abs(along.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)
  const first = side.clone().cross(along).normalize().multiplyScalar(SEAM_OFFSET)
  const second = first.clone().cross(along).normalize().multiplyScalar(SEAM_OFFSET)
  // the two others lean both ways at once: a ray along an upright or a level seam (a lathe's own seam lies in an upright plane) is moved off it by both
  const casts = [along, along.clone().add(first).add(second).normalize(), along.clone().add(first).sub(second).normalize()].map((way) => hitsFor(new THREE.Ray(origin, way)))
  const odd = casts.filter((hits) => hits.length % 2 === 1)
  const agreed = odd.length >= 2 ? odd : casts.filter((hits) => hits.length % 2 === 0)
  const reaching = agreed.filter((hits) => hits.length > 0).sort((a, b) => (a.at(-1) as number) - (b.at(-1) as number))
  // a ray that only grazes a far part (the edge of a ridge) reaches farther than the other two: the one in the middle is the surface they all meet
  if (reaching.length === 3) return reaching[1] as number[]
  return agreed.reduce((best, hits) => ((hits.at(-1) ?? -Infinity) > (best.at(-1) ?? -Infinity) ? hits : best))
}

export const crossings = (THREE: Three, origin: THREE_NS.Vector3, direction: THREE_NS.Vector3, triangles: readonly THREE_NS.Triangle[]): number[] =>
  votedCrossings(THREE, origin, direction, (ray) => hitsOf(THREE, ray, triangles))

/** The distance of each triangle the ray crosses, nearest first (the candidates are the only ones tried). */
export const hitsAmong = (THREE: Three, ray: THREE_NS.Ray, candidates: readonly THREE_NS.Triangle[]): number[] => {
  const hits: number[] = []
  const point = new THREE.Vector3()
  for (const triangle of candidates) if (ray.intersectTriangle(triangle.a, triangle.b, triangle.c, false, point)) hits.push(point.distanceTo(ray.origin))
  return hits.sort((a, b) => a - b)
}

/**
 * The geometry without an index, every triangle split along its longest edge until none is longer than `step` (in the geometry's own space), the length of an edge
 * taken by `length` (a piece stretched along one way when it is fitted counts that way longer).
 */
export const subdivided = (
  THREE: Three,
  source: THREE_NS.BufferGeometry,
  step: number,
  length: (a: THREE_NS.Vector3, b: THREE_NS.Vector3) => number = (a, b) => a.distanceTo(b),
): THREE_NS.BufferGeometry => {
  const flat = source.index ? source.toNonIndexed() : source.clone()
  const positions = flat.getAttribute('position')
  const pending: THREE_NS.Vector3[][] = []
  for (let index = 0; index + 2 < positions.count; index += 3) pending.push([0, 1, 2].map((corner) => new THREE.Vector3().fromBufferAttribute(positions, index + corner)))
  flat.dispose()
  const done: number[] = []
  while (pending.length > 0) {
    const [a, b, c] = pending.pop() as [THREE_NS.Vector3, THREE_NS.Vector3, THREE_NS.Vector3]
    const edges = [length(a, b), length(b, c), length(c, a)]
    const longest = edges.indexOf(Math.max(...edges))
    if (edges[longest]! <= step) {
      done.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
      continue
    }
    const [p, q, r] = longest === 0 ? [a, b, c] : longest === 1 ? [b, c, a] : [c, a, b]
    const middle = p.clone().lerp(q, 0.5)
    pending.push([p, middle, r], [middle, q, r])
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(done, 3))
  return geometry
}

/** Normals of a geometry without an index, smooth across its triangles: every corner at one point takes the mean of the faces that meet there. */
export const smoothNormals = (THREE: Three, geometry: THREE_NS.BufferGeometry): void => {
  geometry.computeVertexNormals()
  const positions = geometry.getAttribute('position')
  const normals = geometry.getAttribute('normal')
  const key = (index: number): string => `${positions.getX(index).toFixed(5)},${positions.getY(index).toFixed(5)},${positions.getZ(index).toFixed(5)}`
  const sums = new Map<string, THREE_NS.Vector3>()
  for (let index = 0; index < positions.count; index++) sums.set(key(index), (sums.get(key(index)) ?? new THREE.Vector3()).add(new THREE.Vector3().fromBufferAttribute(normals, index)))
  for (let index = 0; index < positions.count; index++) {
    const normal = sums.get(key(index))!.clone().normalize()
    normals.setXYZ(index, normal.x, normal.y, normal.z)
  }
  normals.needsUpdate = true
}
