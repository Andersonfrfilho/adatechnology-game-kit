/**
 * The probe a door's edge runs along the skin (`doorEdges`): a few dozen parallel rays fired into the side of the car from a plane beside it,
 * answered hit for hit as `raycastIndexed(THREE, ray, targets).find((h) => !!h.face)` answers them, without walking the car per ray.
 *
 * Every ray of the edge starts on one rectangle of the vehicle's frame and runs the same way the same reach, so before the first ray each mesh
 * works out once what `raycastIndexed` works out per ray (its world sphere and inverse) and keeps, in typed arrays, only the triangles a ray
 * from the rectangle can reach: those inside the box the rays sweep whose box seen down the rays overlaps the rectangle seen the same way,
 * filed in a grid of that rectangle. A ray then tests only the triangles of its cell whose box holds its foot, with the triangle test, the
 * order and the reach of three.js; a triangle left out can hold no hit in reach, so the hit is the same in every number.
 */
import type { BufferAttribute, Intersection, Material, Matrix4, Mesh, Object3D, Sphere, Vector3 } from '../three-types'
import type { Three } from '../types'
import { builtRayIndex, indexable, raycastIndexed, TRI_BLOCK } from '../tri-index'

/** Slack on the boxes the triangles are kept and picked by (relative to the size of the numbers, and metres): no hit is lost to rounding. */
const PROBE_SLACK = 1e-5
/** Cells of the grid a mesh files its triangles in, per side at most, and triangles per cell aimed at. */
const GRID_MAX = 64
const GRID_FILL = 4

/** The first hit of a probe that has a face: the object and the point, in world space. */
export type EdgeHit = { object: Object3D; point: Vector3 }

/** The rectangle of the vehicle's frame the rays start on, at depth `start`, each running `far` along `down` (a world direction). */
export type EdgeProbeRect = { x0: number; x1: number; y0: number; y1: number; start: number; far: number }

/** Two ways across the rays in mesh space: a foot is a point seen down the rays. */
type Across = { ux: number; uy: number; uz: number; vx: number; vy: number; vz: number }

/** The triangles kept per cell of a grid over the feet of the rays: `items[start[c]..start[c + 1]]`, in index order. */
type Grid = { u0: number; v0: number; du: number; dv: number; nu: number; nv: number; start: Uint32Array; items: Uint32Array }

type MeshEntry = {
  mesh: Mesh
  sphere: Sphere
  inverse: Matrix4
  back: boolean
  cull: boolean
  /** the triangles kept, in index order */
  tris: Uint32Array
  /** per kept triangle: its box seen down the rays (min u, min v, max u, max v), grown by the slack; empty when the rays are not seen down */
  feet: Float64Array
  across: Across | null
  /** the feet of the rays seen across them (min u, min v, max u, max v): what the grid is laid over */
  foot: readonly number[] | null
  grid: Grid | null
}
type Entry = { mesh: MeshEntry } | { other: Object3D }

/** The box of the vertices of a position attribute, kept per attribute while its version stands: the meshes the rays miss whole are skipped by it. */
const bounds = new WeakMap<object, { version: number; box: Float64Array }>()
/** The numbers of a position attribute as `getComponent` reads them: its own array, or the values read one by one when it is normalized. */
function valuesOf(P: BufferAttribute): ArrayLike<number> {
  if (!P.normalized) return P.array
  const values = new Float64Array(P.count * 3)
  for (let i = 0; i < P.count; i++) for (let k = 0; k < 3; k++) values[i * 3 + k] = P.getComponent(i, k)
  return values
}
function boundsOf(P: BufferAttribute): Float64Array {
  const kept = bounds.get(P)
  if (kept && kept.version === P.version) return kept.box
  const box = new Float64Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity])
  const A = valuesOf(P)
  for (let i = 0; i < P.count * 3; i += 3)
    for (let k = 0; k < 3; k++) {
      const value = A[i + k]!
      if (value < box[k]!) box[k] = value
      if (value > box[3 + k]!) box[3 + k] = value
    }
  bounds.set(P, { version: P.version, box })
  return box
}

/**
 * The probe of `targets` along `down` from the rectangle `rect` of the frame `toWorld`: `(x, y)` answers the ray from `(x, y, rect.start)`.
 * The meshes must stand still between the probe's making and its last ray (the scene is read once); a point off the rectangle asks
 * `raycastIndexed` itself.
 */
export function edgeProbe(THREE: Three, targets: readonly Object3D[], toWorld: Matrix4, down: Vector3, rect: EdgeProbeRect): (x: number, y: number) => EdgeHit | undefined {
  const built = buildEdgeProbe(THREE, toWorld, down, rect)
  for (const object of targets) built.add(object)
  return built.probe(targets, toWorld, down)
}

function joined<T extends Uint32Array | Float64Array>(into: T, a: T, b: T): T {
  into.set(a)
  into.set(b, a.length)
  return into
}

/** The triangles a mesh holds, as the probe's scan of it walks them: what a piece of the scan costs. */
export function trianglesOf(object: Object3D): number {
  const geo = (object as Mesh).geometry
  if (!(object as Mesh).isMesh || !geo?.attributes?.position) return 0
  return Math.floor((geo.index ? geo.index.count : geo.attributes.position.count) / 3)
}

/**
 * `edgeProbe` made a piece at a time: `add` scans one target, or the triangles `from`..`to` of it (the costly part, `trianglesOf` it; the pieces of
 * a mesh added in order keep what one scan of it keeps), `probe` answers the rays. What a scan keeps is in
 * the mesh's own frame and the rectangle is the vehicle's, so a car that moves rigidly between the scans and the rays (pushed by the blast) gets the
 * same triangles; `probe` takes the frame and the way down as they are then. The meshes must keep their shape from the first `add` to the last ray.
 */
export function buildEdgeProbe(THREE: Three, toWorld: Matrix4, down: Vector3, rect: EdgeProbeRect): { add(object: Object3D, from?: number, to?: number): void; probe(targets: readonly Object3D[], toWorld: Matrix4, down: Vector3): (x: number, y: number) => EdgeHit | undefined } {
  const layers = new THREE.Raycaster().layers
  layers.enableAll()
  const xs = [Math.min(rect.x0, rect.x1), Math.max(rect.x0, rect.x1)]
  const ys = [Math.min(rect.y0, rect.y1), Math.max(rect.y0, rect.y1)]
  // the rays' starts at the rectangle's corners, each followed by where that ray's reach ends
  const corners: Vector3[] = []
  for (const x of xs)
    for (const y of ys) {
      const o = new THREE.Vector3(x, y, rect.start).applyMatrix4(toWorld)
      corners.push(o, o.clone().addScaledVector(down, rect.far))
    }
  const entries: Entry[] = []
  return {
    add(object, from = 0, to = Infinity) {
      if (!object.layers.test(layers)) return
      if (!indexable(THREE, object)) {
        if (from === 0) entries.push({ other: object })
        return
      }
      const piece = meshEntry(THREE, object as Mesh, corners, down, from, to)
      const last = entries[entries.length - 1]
      // the next piece of the mesh scanned last: its triangles follow the ones kept, in index order
      if (from > 0 && last && 'mesh' in last && last.mesh.mesh === object) {
        const kept = last.mesh
        kept.tris = joined(new Uint32Array(kept.tris.length + piece.tris.length), kept.tris, piece.tris)
        kept.feet = joined(new Float64Array(kept.feet.length + piece.feet.length), kept.feet, piece.feet)
        kept.grid = null
      } else entries.push({ mesh: piece })
      // the mesh's last piece lays its grid: the rays find it ready
      const entry = (entries[entries.length - 1] as { mesh: MeshEntry }).mesh
      if (to >= trianglesOf(object) && entry.foot) entry.grid = gridOf(entry.feet, ...(entry.foot as [number, number, number, number]))
    },
    probe: (targets, toWorldNow, downNow) => {
      for (const e of entries) if ('mesh' in e && e.mesh.grid === null && e.mesh.foot) e.mesh.grid = gridOf(e.mesh.feet, ...(e.mesh.foot as [number, number, number, number]))
      return probeOf(THREE, entries, targets, toWorldNow, downNow, rect, xs, ys)
    },
  }
}

function probeOf(THREE: Three, scanned: readonly Entry[], targets: readonly Object3D[], toWorld: Matrix4, down: Vector3, rect: EdgeProbeRect, xs: number[], ys: number[]): (x: number, y: number) => EdgeHit | undefined {
  const ray = new THREE.Raycaster()
  ray.layers.enableAll()
  ray.far = rect.far
  // only what is still among the targets (a piece thrown off since its scan is not), where each mesh stands now: as at its scan unless the car moved
  const live = new Set(targets)
  const entries = scanned.filter((entry) => live.has('mesh' in entry ? entry.mesh.mesh : entry.other))
  for (const entry of entries) {
    if (!('mesh' in entry)) continue
    const e = entry.mesh
    const geo = e.mesh.geometry
    if (geo.boundingSphere === null) geo.computeBoundingSphere()
    e.sphere.copy(geo.boundingSphere!).applyMatrix4(e.mesh.matrixWorld)
    e.inverse.copy(e.mesh.matrixWorld).invert()
  }
  const local = new THREE.Ray()
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  const point = new THREE.Vector3()
  const world = new THREE.Vector3()
  const others: Intersection[] = []
  return (x, y) => {
    const origin = new THREE.Vector3(x, y, rect.start).applyMatrix4(toWorld)
    ray.set(origin, down)
    if (!(x >= xs[0]! && x <= xs[1]! && y >= ys[0]! && y <= ys[1]!)) {
      const hit = raycastIndexed(THREE, ray, targets).find((h) => !!h.face)
      return hit ? { object: hit.object, point: hit.point } : undefined
    }
    let best: EdgeHit | undefined
    let bestDistance = Infinity
    for (const entry of entries) {
      if ('other' in entry) {
        // three.js answers for itself; a hit with no face is never the one taken
        others.length = 0
        entry.other.raycast(ray, others)
        for (const h of others)
          if (h.face && h.distance < bestDistance) {
            bestDistance = h.distance
            best = { object: h.object, point: h.point }
          }
        continue
      }
      const e = entry.mesh
      if (!e.tris.length || !ray.ray.intersectsSphere(e.sphere)) continue
      local.copy(ray.ray).applyMatrix4(e.inverse)
      const geo = e.mesh.geometry
      const P = geo.attributes.position as BufferAttribute
      const ix = geo.index
      const test = (k: number): void => {
        const t = e.tris[k]!
        a.fromBufferAttribute(P, ix ? ix.getX(t * 3) : t * 3)
        b.fromBufferAttribute(P, ix ? ix.getX(t * 3 + 1) : t * 3 + 1)
        c.fromBufferAttribute(P, ix ? ix.getX(t * 3 + 2) : t * 3 + 2)
        // the triangle test of Mesh.raycast of three.js, then its world point and distance (`raycastIndexed` reads the same)
        const hit = e.back ? local.intersectTriangle(c, b, a, true, point) : local.intersectTriangle(a, b, c, e.cull, point)
        if (hit === null) return
        world.copy(point).applyMatrix4(e.mesh.matrixWorld)
        const distance = ray.ray.origin.distanceTo(world)
        if (distance < ray.near || distance > ray.far) return
        // the hits sorted by distance, the first pushed first among equals: the nearest, the earliest at a tie
        if (distance < bestDistance) {
          bestDistance = distance
          best = { object: e.mesh, point: world.clone() }
        }
      }
      const s = e.across
      if (!s) {
        for (let k = 0; k < e.tris.length; k++) test(k)
        continue
      }
      const o = local.origin
      const fu = o.x * s.ux + o.y * s.uy + o.z * s.uz
      const fv = o.x * s.vx + o.y * s.vy + o.z * s.vz
      const feet = e.feet
      const g = e.grid!
      const i = Math.floor((fu - g.u0) / g.du)
      const j = Math.floor((fv - g.v0) / g.dv)
      // a foot off the grid (rounding at its rim) reads every triangle kept
      const inGrid = i >= 0 && i < g.nu && j >= 0 && j < g.nv
      const from = inGrid ? g.start[j * g.nu + i]! : 0
      const to = inGrid ? g.start[j * g.nu + i + 1]! : e.tris.length
      for (let n = from; n < to; n++) {
        const k = inGrid ? g.items[n]! : n
        if (fu < feet[k * 4]! || fv < feet[k * 4 + 1]! || fu > feet[k * 4 + 2]! || fv > feet[k * 4 + 3]!) continue
        test(k)
      }
    }
    return best
  }
}

const slackOf = (...values: number[]): number => PROBE_SLACK * (1 + Math.max(...values.map(Math.abs)))

/** What `raycastIndexed` works out for `mesh` per ray, worked out once, and the triangles a ray from the rectangle (`corners`) can reach. */
/** The entry of the triangles `from`..`to` of a mesh, its grid left to lay once every piece of it is in. */
function meshEntry(THREE: Three, mesh: Mesh, corners: readonly Vector3[], down: Vector3, from: number, to: number): MeshEntry {
  const geo = mesh.geometry
  if (geo.boundingSphere === null) geo.computeBoundingSphere()
  const sphere = geo.boundingSphere!.clone().applyMatrix4(mesh.matrixWorld)
  const inverse = mesh.matrixWorld.clone().invert()
  const material = mesh.material as Material
  const entry: MeshEntry = {
    mesh,
    sphere,
    inverse,
    back: material.side === THREE.BackSide,
    cull: material.side === THREE.FrontSide,
    tris: new Uint32Array(0),
    feet: new Float64Array(0),
    across: null,
    foot: null,
    grid: null,
  }
  const swept = corners.map((p) => p.clone().applyMatrix4(inverse))
  const lo = [Infinity, Infinity, Infinity]
  const hi = [-Infinity, -Infinity, -Infinity]
  for (const p of swept)
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k]!, p.getComponent(k))
      hi[k] = Math.max(hi[k]!, p.getComponent(k))
    }
  for (let k = 0; k < 3; k++) {
    const slack = slackOf(lo[k]!, hi[k]!)
    lo[k] = lo[k]! - slack
    hi[k] = hi[k]! + slack
  }
  // the rays' way in mesh space, and two ways across it: a ray reaches a triangle only where its foot lies in the triangle's box seen this way
  const d = corners[0]!.clone().add(down).applyMatrix4(inverse).sub(swept[0]!).normalize()
  const ax = Math.abs(d.x) <= Math.abs(d.y) && Math.abs(d.x) <= Math.abs(d.z) ? 0 : Math.abs(d.y) <= Math.abs(d.z) ? 1 : 2
  const u = new THREE.Vector3().setComponent(ax, 1).cross(d).normalize()
  const v = new THREE.Vector3().crossVectors(d, u)
  const sweptOk = lo.every(Number.isFinite) && hi.every(Number.isFinite)
  const seen = sweptOk && [d.x, d.y, d.z, u.x, u.y, u.z, v.x, v.y, v.z].every(Number.isFinite) && u.lengthSq() > 0.5
  const P = geo.attributes.position as BufferAttribute
  const box = sweptOk ? boundsOf(P) : null
  // a mesh wholly outside the box the rays sweep holds no hit in reach
  if (box && (box[0]! > hi[0]! || box[3]! < lo[0]! || box[1]! > hi[1]! || box[4]! < lo[1]! || box[2]! > hi[2]! || box[5]! < lo[2]!)) return entry
  // the feet of the rays: the rectangle's corners seen down the rays
  let fu0 = Infinity
  let fv0 = Infinity
  let fu1 = -Infinity
  let fv1 = -Infinity
  for (let n = 0; n < swept.length; n += 2) {
    const p = swept[n]!
    fu0 = Math.min(fu0, p.dot(u))
    fu1 = Math.max(fu1, p.dot(u))
    fv0 = Math.min(fv0, p.dot(v))
    fv1 = Math.max(fv1, p.dot(v))
  }
  const footSlack = slackOf(fu0, fu1, fv0, fv1)
  fu0 -= footSlack
  fv0 -= footSlack
  fu1 += footSlack
  fv1 += footSlack
  const ix = geo.index
  const count = ix ? ix.count : P.count
  const first = Math.max(0, geo.drawRange.start)
  const last = Math.min(count, geo.drawRange.start + geo.drawRange.count)
  const t0 = Math.max(Math.ceil(first / 3), from)
  const t1 = Math.min(Math.floor(last / 3), to)
  const ti = builtRayIndex(geo)
  const tris: number[] = []
  const feet: number[] = []
  const reaches = (B: ArrayLike<number>, o: number): boolean =>
    B[o]! <= hi[0]! && B[o + 3]! >= lo[0]! && B[o + 1]! <= hi[1]! && B[o + 4]! >= lo[1]! && B[o + 2]! <= hi[2]! && B[o + 5]! >= lo[2]!
  const A = valuesOf(P)
  const I = ix ? ix.array : null
  const [lx, ly, lz, hx, hy, hz] = [lo[0]!, lo[1]!, lo[2]!, hi[0]!, hi[1]!, hi[2]!]
  const [ux, uy, uz, vx, vy, vz] = [u.x, u.y, u.z, v.x, v.y, v.z]
  for (let t = t0; t < t1; t++) {
    // a mesh the rays have indexed already skips the blocks that miss the swept box whole
    if (ti && sweptOk && t % TRI_BLOCK === 0 && !reaches(ti.blocks, (t / TRI_BLOCK) * 6)) {
      t += TRI_BLOCK - 1
      continue
    }
    const a = (I ? I[t * 3]! : t * 3) * 3
    const b = (I ? I[t * 3 + 1]! : t * 3 + 1) * 3
    const c = (I ? I[t * 3 + 2]! : t * 3 + 2) * 3
    const ax = A[a]!
    const ay = A[a + 1]!
    const az = A[a + 2]!
    const bx = A[b]!
    const by = A[b + 1]!
    const bz = A[b + 2]!
    const cx = A[c]!
    const cy = A[c + 1]!
    const cz = A[c + 2]!
    if (sweptOk && (Math.min(ax, bx, cx) > hx || Math.max(ax, bx, cx) < lx || Math.min(ay, by, cy) > hy || Math.max(ay, by, cy) < ly || Math.min(az, bz, cz) > hz || Math.max(az, bz, cz) < lz)) continue
    if (!seen) {
      tris.push(t)
      continue
    }
    const au = ax * ux + ay * uy + az * uz
    const bu = bx * ux + by * uy + bz * uz
    const cu = cx * ux + cy * uy + cz * uz
    const av = ax * vx + ay * vy + az * vz
    const bv = bx * vx + by * vy + bz * vz
    const cv = cx * vx + cy * vy + cz * vz
    let u0 = Math.min(au, bu, cu)
    let v0 = Math.min(av, bv, cv)
    let u1 = Math.max(au, bu, cu)
    let v1 = Math.max(av, bv, cv)
    const slack = PROBE_SLACK * (1 + Math.max(-u0, -v0, u1, v1, u0, v0, -u1, -v1))
    u0 -= slack
    v0 -= slack
    u1 += slack
    v1 += slack
    // no foot of a ray lies under it: no ray from the rectangle reaches it
    if (u0 > fu1 || u1 < fu0 || v0 > fv1 || v1 < fv0) continue
    tris.push(t)
    feet.push(u0, v0, u1, v1)
  }
  entry.tris = Uint32Array.from(tris)
  if (!seen) return entry
  entry.feet = Float64Array.from(feet)
  entry.across = { ux: u.x, uy: u.y, uz: u.z, vx: v.x, vy: v.y, vz: v.z }
  entry.foot = [fu0, fv0, fu1, fv1]
  return entry
}

/** Files each kept triangle (`feet`, four numbers each) in the cells of the feet's rectangle its box overlaps, in index order. */
function gridOf(feet: Float64Array, fu0: number, fv0: number, fu1: number, fv1: number): Grid {
  const kept = feet.length / 4
  const side = Math.max(1, Math.min(GRID_MAX, Math.ceil(Math.sqrt(kept / GRID_FILL))))
  const nu = side
  const nv = side
  const du = (fu1 - fu0) / nu || 1
  const dv = (fv1 - fv0) / nv || 1
  const cell = (value: number, from: number, size: number, n: number): number => Math.max(0, Math.min(n - 1, Math.floor((value - from) / size)))
  const start = new Uint32Array(nu * nv + 1)
  const fill = (k: number, add: (c: number) => void): void => {
    const i0 = cell(feet[k * 4]!, fu0, du, nu)
    const j0 = cell(feet[k * 4 + 1]!, fv0, dv, nv)
    const i1 = cell(feet[k * 4 + 2]!, fu0, du, nu)
    const j1 = cell(feet[k * 4 + 3]!, fv0, dv, nv)
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) add(j * nu + i)
  }
  for (let k = 0; k < kept; k++) fill(k, (c) => (start[c + 1] = start[c + 1]! + 1))
  for (let c = 0; c < nu * nv; c++) start[c + 1] = start[c + 1]! + start[c]!
  const next = start.slice(0, nu * nv)
  const items = new Uint32Array(start[nu * nv]!)
  for (let k = 0; k < kept; k++)
    fill(k, (c) => {
      items[next[c]!] = k
      next[c] = next[c]! + 1
    })
  return { u0: fu0, v0: fv0, du, dv, nu, nv, start, items }
}
