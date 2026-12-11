/**
 * The strips along the side a door takes with it (`cutStripOverDoor`: the chrome of the belt, a livery stripe, a trim panel longer than the door), cut
 * ahead of time in the job of the doors' skins (`door-skin-kind.ts`, CLAUDE.md §14): plain numbers in and out, the same arithmetic as the cut done in
 * the frame (`cutMesh` with planes across the car, `crease` at 180°, the join of what lies before and after the door without its slivers), so a strip
 * the car takes from the cache is the strip it would have cut then, as long as its mesh and its frame are the ones the job read.
 */
import { applyTo, clip, creaseNormals, degenerate, fan, fillTris, readTri } from './door-skin-kind'
import type { CutTri, DoorSkinDoorResult, DoorSkinJob } from './door-skin-kind'

/** A strip keeps its smooth shading where it is cut (`door-open.ts`'s `STRIP_SMOOTH_DEG`). */
const STRIP_SMOOTH_DEG = 180
/** A triangle of less area than this, square metres, is a sliver of the cut (`door-open.ts`'s `SLIVER_AREA`). */
const SLIVER_AREA = 1e-10

/** A strip the job reads: the attributes the cut keeps (position, then color and uv when it has them), its index and its frame to the vehicle's. */
export type DoorStripMesh = {
  readonly names: readonly string[]
  readonly sizes: readonly number[]
  readonly arrays: readonly Float32Array[]
  readonly index: Uint32Array | null
  /** From the strip's coordinates to the vehicle's (`inverse(vehicle.matrixWorld) × mesh.matrixWorld`, as `Matrix4.elements`). */
  readonly rel: Float64Array
}

export type DoorStripJob = {
  readonly meshes: readonly DoorStripMesh[]
  /**
   * Each strip with its door (an index into the job's doors) and the door's two edges along the vehicle (`x0`, `x1` of `cutStripOverDoor`). A strip the
   * door's skin cuts too (`skin`) is a mesh of the skin's job, cut as the skin's cut leaves it on the body; any other is one of `meshes`.
   */
  readonly cuts: readonly { readonly mesh: number; readonly skin: boolean; readonly door: number; readonly x0: number; readonly x1: number }[]
}

/** One strip cut at one door's edges: the part over the door and what stays on the body, each per attribute then `normal`; `rest` null when nothing stays. */
export type DoorStripCut = {
  /** Whether the strip was cut as the door's skin leaves it on the body (the skin's cut reached it), not as the job read it. */
  readonly skinned: boolean
  readonly over: readonly Float32Array[]
  readonly rest: readonly Float32Array[] | null
}

/** `cutGeometry` with one test and no bounds: the triangles where `sdf` is not negative, a triangle across it clipped, one with no normal kept as it is. */
function keep(tris: readonly CutTri[], sdf: (x: number, y: number, z: number) => number): CutTri[] {
  const next: CutTri[] = []
  for (const t of tris) {
    if (degenerate(t)) {
      next.push(t)
      continue
    }
    const d = [sdf(t[0]![0]!, t[0]![1]!, t[0]![2]!), sdf(t[1]![0]!, t[1]![1]!, t[1]![2]!), sdf(t[2]![0]!, t[2]![1]!, t[2]![2]!)]
    const ins = (d[0]! < 0 ? 1 : 0) + (d[1]! < 0 ? 1 : 0) + (d[2]! < 0 ? 1 : 0)
    if (ins === 0) next.push(t)
    else if (ins < 3) fan(clip(t, d, 1), next)
  }
  return next
}

/** What `cutMesh` leaves of the strip: the triangles in one array per attribute, then the normals of `crease`. */
function filled(tris: readonly CutTri[], sizes: readonly number[]): Float32Array[] {
  const out = fillTris(tris, sizes)
  out.push(creaseNormals(out[0]!, STRIP_SMOOTH_DEG))
  return out
}

/** Whether each triangle has an area (`solidTriangles`: `Triangle.getArea` of the stored corners). */
function solid(P: Float32Array, flags: boolean[]): void {
  for (let t = 0; t * 9 + 8 < P.length; t++) {
    const o = t * 9
    const ux = P[o + 6]! - P[o + 3]!
    const uy = P[o + 7]! - P[o + 4]!
    const uz = P[o + 8]! - P[o + 5]!
    const vx = P[o]! - P[o + 3]!
    const vy = P[o + 1]! - P[o + 4]!
    const vz = P[o + 2]! - P[o + 5]!
    const x = uy * vz - uz * vy
    const y = uz * vx - ux * vz
    const z = ux * vy - uy * vx
    flags.push(Math.sqrt(x * x + y * y + z * z) * 0.5 > SLIVER_AREA)
  }
}

/** `joinTriangles`: the solid triangles of the part before the door, then of the part after it, or null when none is. */
function joined(first: readonly Float32Array[], second: readonly Float32Array[], sizes: readonly number[]): Float32Array[] | null {
  const flags: boolean[] = []
  solid(first[0]!, flags)
  solid(second[0]!, flags)
  const count = flags.filter(Boolean).length
  if (!count) return null
  return sizes.map((size, a) => {
    const out = new Float32Array(count * 3 * size)
    const span = 3 * size
    const before = first[a]!.length / span
    let w = 0
    flags.forEach((flag, t) => {
      if (!flag) return
      const from = t < before ? first[a]! : second[a]!
      const at = (t < before ? t : t - before) * span
      out.set(from.subarray(at, at + span), w)
      w += span
    })
    return out
  })
}

/**
 * The triangles of a strip as the body has them when it is cut: as the job read it, or with the triangles the door's skin reached replaced by what its
 * cut left of them (the body `DoorSkinCache.assemble` makes of a mesh unchanged since the job).
 */
function trianglesOf(mesh: Pick<DoorStripMesh, 'sizes' | 'arrays' | 'index'>, skin: DoorSkinDoorResult['cuts'][number] | undefined): CutTri[] {
  const used = mesh.sizes.map((_, a) => a)
  const triangles = ((mesh.index ? mesh.index.length : mesh.arrays[0]!.length / 3) / 3) | 0
  const replaced = new Map<number, number>()
  skin?.touched.forEach((t, i) => replaced.set(t, i))
  const tris: CutTri[] = []
  for (let t = 0; t < triangles; t++) {
    const i = replaced.get(t)
    if (i === undefined) {
      tris.push(readTri(mesh, used, t))
      continue
    }
    for (let k = skin!.keptStart[i]!; k < skin!.keptStart[i + 1]!; k++) {
      const tri: CutTri = []
      for (let c = 0; c < 3; c++) {
        const v: number[] = []
        mesh.sizes.forEach((size, a) => {
          for (let q = 0; q < size; q++) v.push(skin!.kept[a]![(k * 3 + c) * size + q]!)
        })
        tri.push(v)
      }
      tris.push(tri)
    }
  }
  return tris
}

/** One strip cut at a door's edges, as `cutStripOverDoor` cuts it. */
function cutStrip(mesh: Pick<DoorStripMesh, 'sizes' | 'arrays' | 'index' | 'rel'>, skin: DoorSkinDoorResult['cuts'][number] | undefined, x0: number, x1: number): DoorStripCut {
  const tris = trianglesOf(mesh, skin)
  const at = new Float64Array(3)
  const along = (x: number, y: number, z: number): number => applyTo(mesh.rel, x, y, z, at)[0]!
  // a negative distance is what a cut takes away
  const over = keep(
    keep(tris, (x, y, z) => along(x, y, z) - x0),
    (x, y, z) => x1 - along(x, y, z),
  )
  const after = keep(tris, (x, y, z) => along(x, y, z) - x1)
  const before = keep(tris, (x, y, z) => x0 - along(x, y, z))
  // the normals are in both parts joined, as the attributes of the geometries the cut made
  const sizes = [...mesh.sizes, 3]
  return { skinned: !!skin, over: filled(over, mesh.sizes), rest: joined(filled(before, mesh.sizes), filled(after, mesh.sizes), sizes) }
}

/** Every strip of the job cut at its door's edges, in the job's order, after the doors' skins were cut (`doors`). */
export function cutDoorStrips(job: DoorSkinJob, doors: readonly DoorSkinDoorResult[]): DoorStripCut[] {
  const strips = job.strips
  if (!strips) return []
  return strips.cuts.map((cut) => {
    if (!cut.skin) return cutStrip(strips.meshes[cut.mesh]!, undefined, cut.x0, cut.x1)
    const skin = doors[cut.door]!.cuts.find((c) => c.mesh === cut.mesh)
    return cutStrip(job.meshes[cut.mesh]!, skin, cut.x0, cut.x1)
  })
}

/** The buffers of the strips' answer, to transfer back. */
export function doorStripBuffers(cuts: readonly DoorStripCut[]): ArrayBuffer[] {
  return cuts.flatMap((cut) => [...cut.over, ...(cut.rest ?? [])].map((a) => a.buffer as ArrayBuffer))
}
