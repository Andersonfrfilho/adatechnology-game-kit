/**
 * What a blast does to a car's body, as one pure kernel over typed arrays (CLAUDE.md §14, lane `sim`, `vehicles.door-tear`): the dent of the blast's impacts on every
 * mesh they reach (`dentVertices`, the same arithmetic `kit.impact` dents with on the main thread), the normals and bounds of what was dented, then the cut of every door
 * and lid the blast tears, in the order of their ids, each on the body as the dent and the doors before it left it. A worker runs it whole (`blastShape`); the main thread
 * runs it in pieces the queue slices (`BlastShape.dentMesh`, `BlastShape.cutDoor`), and the bytes are the same.
 */
import { dentVertices, positionBounds } from '../impact-dent'
import { triBlocksOf } from '../tri-index'
import type { DentSpec } from '../impact-dent'
import { creaseNormals, cutDoor } from './door-skin-kind'
import type { DoorSkinCut, DoorSkinDoorResult, DoorSkinJob, DoorSkinMesh } from './door-skin-kind'

/** The angle under which the dented body's normals are smoothed, degrees (`crease(g, 42)` of `kit.impact`). */
const DENT_CREASE_DEG = 42

/** What a door's cut does to one mesh it cuts, ready: the piece cut out and the body the mesh keeps. */
export type DoorTearCut = {
  readonly mesh: number
  readonly names: readonly string[]
  readonly sizes: readonly number[]
  /** The piece cut out, smoothed: the attributes `names` gives, then `normal`. */
  readonly piece: readonly Float32Array[]
  /** The mesh as it stays on the body, without an index: one array per attribute of `names`. */
  readonly body: readonly Float32Array[]
  /** The min and max of each triangle of `body` (6 numbers), as the triangle index of the body stores them. */
  readonly boxes: Float64Array
  /** The blocks and sub-boxes over `boxes` (`triBlocksOf`) and the bounds of `body` (`positionBounds`), for the mesh to keep them ready. */
  readonly blocks: Float64Array
  readonly subs: Float64Array
  readonly bounds: Float64Array
}

/** One door's cut, ready: `cuts` and `parts` as `DoorSkinDoorResult` has them (a part's `cut` indexes `cuts`), the shell as the cut measured it. */
export type DoorTearResult = Omit<DoorSkinDoorResult, 'cuts'> & { readonly cuts: readonly DoorTearCut[] }

/** A mesh the blast's impacts may reach: its inverse frame, its bounding sphere as it stands (x, y, z, radius), the rest positions the dent never leaves by more than the impact's depth, and whether its normals are smoothed. */
export type BlastDentMesh = {
  /** The mesh, an index of `cut.meshes`. */
  readonly mesh: number
  /** From the vehicle's coordinates to the mesh's (the inverse of the mesh's `rel`). */
  readonly irel: Float64Array
  readonly sphere: Float64Array
  /** The vertices as they started, or null when the mesh was never dented (the kernel takes them from its first dent). */
  readonly p0: Float32Array | null
  /** A mesh without an index drawn with creased normals: the kernel gives its normals. Any other gets them from the main thread. */
  readonly smooth: boolean
  /** The impacts of the job (indexes of `dents`) to hang on this mesh, in order: the ones already hung on it are not. */
  readonly specs: readonly number[]
  /**
   * The mesh's frame as each impact of `specs` found it, when a leaf it hangs on (a hood that pops, a door that swings or flies) has moved since: 32 numbers per impact, its
   * `rel` and then its `irel`. Null when every impact found the mesh where it stands (`rel` of the mesh and `irel`): the dent is the blast's, never where the leaf has gone by the job.
   */
  readonly frames: Float64Array | null
}

export type BlastShapeJob = {
  /** The meshes (the position of each is the first array: what the dent changes), the body's skin among them, and the doors to cut, by id. */
  readonly cut: DoorSkinJob
  /** The impacts of the blast, in order. */
  readonly dents: readonly DentSpec[]
  readonly dentMeshes: readonly BlastDentMesh[]
}

/** A mesh the dent changed: its positions, normals (null: the main thread smooths them), the rest positions it was first dented from (null: it had them), and its bounds (`positionBounds`). */
export type BlastDentResult = {
  readonly mesh: number
  readonly positions: Float32Array
  readonly normals: Float32Array | null
  readonly p0: Float32Array | null
  readonly bounds: Float64Array
}

export type BlastShapeResult = {
  /** By `dentMeshes`: null for a mesh the blast did not reach. */
  readonly dents: readonly (BlastDentResult | null)[]
  /** One per door of the job, in its order. */
  readonly doors: readonly DoorTearResult[]
}

/** The mesh a cut leaves: every triangle in order, the ones the cut reached replaced by what is left of them, and the boxes of the triangles. */
function bodyOf(mesh: DoorSkinMesh, cut: DoorSkinCut): { body: Float32Array[]; boxes: Float64Array } {
  const triangles = ((mesh.index ? mesh.index.length : mesh.arrays[0]!.length / mesh.sizes[0]!) / 3) | 0
  const kept = cut.keptStart[cut.keptStart.length - 1]!
  const total = triangles - cut.touched.length + kept
  const at = cut.names.map((name) => mesh.names.indexOf(name))
  const body = cut.sizes.map((size) => new Float32Array(total * 3 * size))
  const w = cut.sizes.map(() => 0)
  let next = 0
  for (let t = 0; t < triangles; t++) {
    if (next < cut.touched.length && cut.touched[next] === t) {
      cut.sizes.forEach((size, a) => {
        const part = cut.kept[a]!.subarray(cut.keptStart[next]! * 3 * size, cut.keptStart[next + 1]! * 3 * size)
        body[a]!.set(part, w[a])
        w[a]! += part.length
      })
      next++
      continue
    }
    cut.sizes.forEach((size, a) => {
      const A = mesh.arrays[at[a]!]!
      const o = body[a]!
      for (let c = 0; c < 3; c++) {
        const v = mesh.index ? mesh.index[t * 3 + c]! : t * 3 + c
        for (let q = 0; q < size; q++) o[w[a]!++] = A[v * size + q]!
      }
    })
  }
  const P = body[0]!
  const boxes = new Float64Array(total * 6)
  for (let t = 0; t < total; t++) {
    const o = t * 9
    for (let k = 0; k < 3; k++) {
      boxes[t * 6 + k] = Math.min(P[o + k]!, P[o + 3 + k]!, P[o + 6 + k]!)
      boxes[t * 6 + 3 + k] = Math.max(P[o + k]!, P[o + 3 + k]!, P[o + 6 + k]!)
    }
  }
  return { body, boxes }
}

/** `Vector3.setFromMatrixScale`: the length of each of the matrix's first three columns. */
function scaleOf(e: ArrayLike<number>): [number, number, number] {
  return [Math.sqrt(e[0]! * e[0]! + e[1]! * e[1]! + e[2]! * e[2]!), Math.sqrt(e[4]! * e[4]! + e[5]! * e[5]! + e[6]! * e[6]!), Math.sqrt(e[8]! * e[8]! + e[9]! * e[9]! + e[10]! * e[10]!)]
}

/**
 * One run of the kernel, step by step: `dentMesh(k)` for each mesh of the job, then `cutDoor(d)` for each door in order. A step asked for out of order makes the ones before it
 * first, so the main thread may take them in slices of the queue and the worker all at once, with the same bytes.
 */
export class BlastShape {
  private readonly meshes: DoorSkinMesh[]
  private readonly dented: (BlastDentResult | null | undefined)[]
  private readonly doors: DoorTearResult[] = []

  constructor(readonly job: BlastShapeJob) {
    this.meshes = job.cut.meshes.slice()
    this.dented = job.dentMeshes.map(() => undefined)
  }

  /** The dent of every impact of the job on the mesh `k` of `dentMeshes` (null: none reached it), its normals and its bounds. */
  dentMesh(k: number): BlastDentResult | null {
    const done = this.dented[k]
    if (done !== undefined) return done
    const dm = this.job.dentMeshes[k]!
    const mesh = this.meshes[dm.mesh]!
    const count = (mesh.arrays[0]!.length / 3) | 0
    let positions: Float32Array | null = null
    let p0 = dm.p0
    let madeP0 = false
    let moved = false
    let [sx, sy, sz, sr] = [dm.sphere[0]!, dm.sphere[1]!, dm.sphere[2]!, dm.sphere[3]!]
    const [kx, ky, kz] = scaleOf(mesh.rel)
    const maxScale = Math.max(kx, ky, kz)
    const minScale = Math.min(kx, ky, kz)
    const bounds = new Float64Array(10)
    for (let j = 0; j < dm.specs.length; j++) {
      const spec = this.job.dents[dm.specs[j]!]!
      const e = dm.frames ? dm.frames.subarray(32 * j, 32 * j + 16) : mesh.rel
      // the sphere test of `kit.impact`: the sphere's centre in the vehicle's space, against the impact's reach
      const w = 1 / (e[3]! * sx + e[7]! * sy + e[11]! * sz + e[15]!)
      const cx = (e[0]! * sx + e[4]! * sy + e[8]! * sz + e[12]!) * w
      const cy = (e[1]! * sx + e[5]! * sy + e[9]! * sz + e[13]!) * w
      const cz = (e[2]! * sx + e[6]! * sy + e[10]! * sz + e[14]!) * w
      const qx = cx - spec.px
      const qy = cy - spec.py
      const qz = cz - spec.pz
      if (Math.sqrt(qx * qx + qy * qy + qz * qz) > spec.R + sr * maxScale) continue
      positions ??= mesh.arrays[0]!.slice()
      if (!p0) {
        p0 = positions.slice()
        madeP0 = true
      }
      // the impact's point in the mesh's own space, and how far from it a vertex can be reached
      const i = dm.frames ? dm.frames.subarray(32 * j + 16, 32 * j + 32) : dm.irel
      const iw = 1 / (i[3]! * spec.px + i[7]! * spec.py + i[11]! * spec.pz + i[15]!)
      const lx = (i[0]! * spec.px + i[4]! * spec.py + i[8]! * spec.pz + i[12]!) * iw
      const ly = (i[1]! * spec.px + i[5]! * spec.py + i[9]! * spec.pz + i[13]!) * iw
      const lz = (i[2]! * spec.px + i[6]! * spec.py + i[10]! * spec.pz + i[14]!) * iw
      const reach = spec.R / Math.max(1e-6, minScale)
      if (dentVertices(positions, p0, count, e, i, lx, ly, lz, reach * reach, spec)) {
        moved = true
        positionBounds(positions, count, bounds)
        sx = bounds[6]!
        sy = bounds[7]!
        sz = bounds[8]!
        sr = bounds[9]!
      }
    }
    // a mesh the impacts reached but moved no vertex of is as it was
    const result = positions && moved ? { mesh: dm.mesh, positions, normals: dm.smooth ? creaseNormals(positions, DENT_CREASE_DEG) : null, p0: madeP0 ? p0 : null, bounds } : null
    this.dented[k] = result
    if (result) this.meshes[dm.mesh] = { ...mesh, arrays: [result.positions, ...mesh.arrays.slice(1)], box: Float64Array.of(bounds[0]!, bounds[1]!, bounds[2]!, bounds[3]!, bounds[4]!, bounds[5]!) }
    return result
  }

  /** The dent of mesh `k` if it has been made already: its result, null (not reached) or undefined (not made yet). */
  dentedMesh(k: number): BlastDentResult | null | undefined {
    return this.dented[k]
  }

  /** The cut of door `d` of the job, on the body as the dent and the doors before it left it. */
  cutDoor(d: number): DoorTearResult {
    for (let k = 0; k < this.dented.length; k++) this.dentMesh(k)
    while (this.doors.length <= d) {
      const door = cutDoor({ ...this.job.cut, meshes: this.meshes }, this.job.cut.doors[this.doors.length]!)
      const cuts: DoorTearCut[] = door.cuts.map((cut) => {
        const { body, boxes } = bodyOf(this.meshes[cut.mesh]!, cut)
        const built = triBlocksOf(boxes)
        const bounds = new Float64Array(10)
        positionBounds(body[0]!, body[0]!.length / 3, bounds)
        return { mesh: cut.mesh, names: cut.names, sizes: cut.sizes, piece: cut.piece, body, boxes, blocks: built.blocks, subs: built.subs, bounds }
      })
      // the doors after this one read the body it left
      for (const cut of cuts) this.meshes[cut.mesh] = { ...this.meshes[cut.mesh]!, names: cut.names, sizes: cut.sizes, arrays: cut.body, index: null }
      this.doors.push({ id: door.id, bottom: door.bottom, cuts, parts: door.parts, shellPositions: door.shellPositions, shellPoints: door.shellPoints, shellFree: door.shellFree, shellFirst: door.shellFirst, shell: door.shell })
    }
    return this.doors[d]!
  }

  result(): BlastShapeResult {
    for (let d = 0; d < this.job.cut.doors.length; d++) this.cutDoor(d)
    for (let k = 0; k < this.dented.length; k++) this.dentMesh(k)
    return { dents: this.dented as (BlastDentResult | null)[], doors: this.doors }
  }
}

/** The whole kernel: the dent of the blast and the cut of every torn door. */
export function blastShape(job: BlastShapeJob): BlastShapeResult {
  return new BlastShape(job).result()
}
