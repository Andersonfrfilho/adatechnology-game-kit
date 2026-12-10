import * as THREE from 'three'
import { ConvexHull } from 'three/examples/jsm/math/ConvexHull.js'

/** A round collider: a cylinder along `axis` of its box, its radius at a point of that axis (`radiusAt`, from the centre). */
export type Round = { readonly axis: number; readonly radiusAt: (along: number) => number }
export type Solid = { readonly center: readonly number[]; readonly half: readonly number[]; readonly rotation: readonly number[]; readonly mesh?: unknown; readonly round?: true | Round; readonly hull?: readonly number[] }

/** How far (m) into a box of the engine a ray may go before it meets what is drawn: the fit of a box to its part is 1 cm, a sunk detail 2 mm. */
const AIR = 0.05
/** How many rays must find air in a box for it to hold air: one or two go by a slit between two boards (the gap between the doors of a cabinet). */
const OPEN_RAYS = 3
/** The share of each face (from its middle) the rays go in by: a round leg or a trunk held as the box around it leaves its corners empty, and that is the fit, not air held. */
const MIDDLE = 0.6
/** A ray through the very middle of a face runs along an edge of the triangles of a drawn cylinder's cap (from its centre to its first vertex) and three's raycast misses it: the grid is set off by a share of a cell no drawing lines up with. */
const SKEW = 0.0731
/** Rays across each face of a box, each way along each of its axes. */
const GRID = 5
/** A box thinner than this any way holds less air than `AIR`: a sheet is not looked into (its edges are often not drawn). */
const THIN = AIR + 0.01

/** The cylinder of a round collider: a part box's own (along its y, the mean of its x and z halves), or the piece's (`round`, its profile when it tapers). */
const roundOf = (solid: Solid): Round | null => {
  if (!solid.round) return null
  if (solid.round !== true) return solid.round
  const radius = (solid.half[0]! + solid.half[2]!) / 2
  return { axis: 1, radiusAt: () => radius }
}

/**
 * How far along the ray (from its origin, `local` in the collider's frame, going `way` along `axis`) it enters the collider: the box face, or the cylinder's side or end.
 * Null when the ray never enters it (it passes beside a cylinder, in the corner of its box).
 */
const entryOf = (solid: Solid, local: readonly number[], axis: number, way: number): number | null => {
  const along = solid.half[axis]!
  if (solid.hull) {
    // a hull (half a log, a cone): where the ray first meets it, in the box's frame
    const points: THREE.Vector3[] = []
    for (let i = 0; i < solid.hull.length; i += 3) points.push(new THREE.Vector3(solid.hull[i], solid.hull[i + 1], solid.hull[i + 2]))
    const ray = new THREE.Ray(new THREE.Vector3(local[0], local[1], local[2]), new THREE.Vector3(axis === 0 ? way : 0, axis === 1 ? way : 0, axis === 2 ? way : 0))
    const hit = new ConvexHull().setFromPoints(points).intersectRay(ray, new THREE.Vector3())
    return hit ? hit.distanceTo(ray.origin) : null
  }
  const round = roundOf(solid)
  if (!round) return 0.01
  const c = round.axis
  if (axis === c) {
    // along the cylinder: in by the end it comes from, if it is inside that end's circle
    const [i, j] = [0, 1, 2].filter((k) => k !== c) as [number, number]
    return Math.hypot(local[i]!, local[j]!) <= round.radiusAt(-way * along) ? 0.01 : null
  }
  // across it: the other axis across the cylinder is how far from its axis the ray passes
  const other = [0, 1, 2].find((k) => k !== c && k !== axis)!
  const radius = round.radiusAt(local[c]!)
  const off = Math.abs(local[other]!)
  if (off >= radius) return null
  return along + 0.01 - Math.sqrt(radius * radius - off * off)
}

/** Three directions near the axes but not on them: a ray along an axis through the middle of a drawn lathe runs along the edges of its triangles. */
const ENCLOSING_DIRECTIONS = [new THREE.Vector3(1, 0.0731, 0.0517), new THREE.Vector3(0.0613, 1, 0.0897), new THREE.Vector3(0.0419, 0.0773, 1)].map((v) => v.normalize())

/** The triangles of each mesh in the world, nine numbers each (read once per mesh). */
const worldTriangles = new WeakMap<THREE.Mesh, Float64Array>()

const trianglesOf = (mesh: THREE.Mesh): Float64Array => {
  const known = worldTriangles.get(mesh)
  if (known) return known
  const position = mesh.geometry.getAttribute('position')
  const index = mesh.geometry.getIndex()
  const count = index ? index.count : position.count
  const out = new Float64Array(count * 3)
  const v = new THREE.Vector3()
  for (let i = 0; i < count; i++) {
    v.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld)
    out[3 * i] = v.x
    out[3 * i + 1] = v.y
    out[3 * i + 2] = v.z
  }
  worldTriangles.set(mesh, out)
  return out
}

/**
 * How many times one drawn mesh winds round a point: the solid angle its triangles, as drawn, span seen from the point, over a whole sphere's (the generalized winding number,
 * Jacobson et al. 2013). Outside every shell it is 0; inside one closed shell 1 (-1 drawn inside out); inside two closed shells of the mesh that overlap (a branch drawn into its
 * trunk) 2, where the parity of the crossings read even and took the wood for air; in a closed cavity (a shell inside out within a shell) 0. A leaf of one face inside a shell of
 * leaves moves it by the little sky the leaf covers, not by a whole crossing.
 */
const windingOf = (mesh: THREE.Mesh, point: THREE.Vector3): number => {
  const t = trianglesOf(mesh)
  let sum = 0
  for (let i = 0; i < t.length; i += 9) {
    const ax = t[i]! - point.x, ay = t[i + 1]! - point.y, az = t[i + 2]! - point.z
    const bx = t[i + 3]! - point.x, by = t[i + 4]! - point.y, bz = t[i + 5]! - point.z
    const cx = t[i + 6]! - point.x, cy = t[i + 7]! - point.y, cz = t[i + 8]! - point.z
    const la = Math.hypot(ax, ay, az), lb = Math.hypot(bx, by, bz), lc = Math.hypot(cx, cy, cz)
    const det = ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)
    const div = la * lb * lc + (ax * bx + ay * by + az * bz) * lc + (bx * cx + by * cy + bz * cz) * la + (cx * ax + cy * ay + cz * az) * lb
    sum += 2 * Math.atan2(det, div)
  }
  return sum / (4 * Math.PI)
}

/**
 * Whether a point lies inside a closed drawn mesh: the mesh winds round it at least half a turn (`windingOf`), and a ray from it along each of three directions meets the
 * mesh. A board of one face never winds half a turn round anything, and two boards with the sides open (a point between them) let a ray out by a side, so neither is taken
 * for inside; a point in a real cavity (the hollow of a dish, a shell inside out within a shell) is wound 0 times.
 */
const isInsideDrawn = (meshes: readonly THREE.Mesh[], point: THREE.Vector3): boolean => {
  const caster = new THREE.Raycaster()
  const enclosed = (mesh: THREE.Mesh): boolean => ENCLOSING_DIRECTIONS.every((direction) => {
    caster.set(point, direction)
    return caster.intersectObject(mesh, false).length > 0
  })
  return meshes.some((mesh) => Math.abs(windingOf(mesh, point)) >= 0.5 && enclosed(mesh))
}

/** Every box the engine holds of the thing whose inside is not drawn: a ray goes in by one of its faces and meets nothing of the thing for more than `AIR`. */
export const boxesHoldingAir = (root: THREE.Object3D, solids: ReadonlyMap<string, { solid: Solid }>): string[] => {
  const meshes: THREE.Mesh[] = []
  root.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh) return
    // both sides: a ray from inside a board meets its far face
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) material.side = THREE.DoubleSide
    meshes.push(mesh)
  })
  const caster = new THREE.Raycaster()
  const out: string[] = []
  const origin = new THREE.Vector3()
  const direction = new THREE.Vector3()
  for (const [key, { solid }] of solids) {
    if (solid.mesh) continue
    const turn = new THREE.Quaternion(solid.rotation[0], solid.rotation[1], solid.rotation[2], solid.rotation[3])
    const centre = new THREE.Vector3(solid.center[0], solid.center[1], solid.center[2])
    if (2 * Math.min(solid.half[0]!, solid.half[1]!, solid.half[2]!) < THIN) continue
    let worst = 0
    let open = 0
    for (let axis = 0; axis < 3; axis++) {
      const along = solid.half[axis]!
      const u = (axis + 1) % 3
      const v = (axis + 2) % 3
      for (const way of [-1, 1]) for (let i = 0; i < GRID; i++) for (let j = 0; j < GRID; j++) {
        const local = [0, 0, 0]
        local[axis] = -way * (along + 0.01)
        local[u] = solid.half[u]! * (((i + 0.5 + SKEW) / GRID) * 2 - 1) * MIDDLE
        local[v] = solid.half[v]! * (((j + 0.5 + SKEW) / GRID) * 2 - 1) * MIDDLE
        origin.set(local[0]!, local[1]!, local[2]!).applyQuaternion(turn).add(centre)
        direction.set(axis === 0 ? way : 0, axis === 1 ? way : 0, axis === 2 ? way : 0).applyQuaternion(turn)
        const entry = entryOf(solid, local, axis, way)
        if (entry === null) continue
        caster.set(origin, direction)
        caster.far = 2 * along + 0.02
        const hit = caster.intersectObjects(meshes, false)[0]
        const air = (hit ? hit.distance : caster.far) - entry
        if (air <= AIR) continue
        // a ray that runs inside a closed drawn solid from an undrawn cut end (a ring of boxes round a hollow lathe's wall) meets no surface, but it is in material, not in air
        if (isInsideDrawn(meshes, origin.clone().addScaledVector(direction, entry + air / 2))) continue
        open++
        worst = Math.max(worst, air)
      }
    }
    if (open >= OPEN_RAYS) out.push(`${key}: ${open} rays go up to ${worst.toFixed(2)} m into a box of ${solid.half.map((h) => (2 * h).toFixed(2)).join(' x ')} m`)
  }
  return out
}
