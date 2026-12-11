/**
 * The skin a door takes off the body when it first swings or is torn off (`VehicleVisuals.takeSkin`), cut ahead of time by a worker: the cut of
 * the body's meshes inside the door's rectangle, the smoothing of the cut piece, its split into the door's skin and what lay deeper in the body,
 * and the welded edges of the shell that closes it. Plain numbers in and out (CLAUDE.md §14): the same arithmetic as the cut done in the frame
 * (`cutGeometry` with one rectangle, `crease`, `splitDoorSkin`, `sideFaceBottom`, `doorShell`), so a door the car takes from this cache is
 * the door it would have cut then, as long as the car's pose and meshes are the ones the job was made of.
 */
import { WORKER_KIND_DEFAULTS, WORKER_KIND_ID } from '@adatechnology/game-contracts'
import type { TaskKind } from '@adatechnology/game-contracts'
import { doorShellEdges } from './door-shell'
import type { DoorShellEdges } from './door-shell'
import { buildShell, shellBuffers } from './door-shell-build'
import type { BuiltShell } from './door-shell-build'
import { LID_OUTWARD, lidSdfOf } from './lid-opening'
import type { LidSdfShape } from './lid-opening'

/** The skin's outer surface is looked for in bands this tall: the side of a car leans in towards the roof (`splitDoorSkin`). */
const SKIN_BAND = 0.05
/** Deep in the cut, a face turned down or along the car this much (the normal's component) is the body behind the door. */
const BODY_FACING = 0.5
/** Per triangle: the centre's height and depth across the car, and the normal's height and length components. */
const FIELDS = 4
/** A door's skin reaches down to where the side is still within this of its outermost, metres: below, the side turns in under the car (the rocker). */
const DOOR_FACE_TUCK = 0.04
/** That is measured over the middle of the door, this far in from its edges (metres), clear of the wheel arch. */
const DOOR_FACE_INSET = 0.12
/** The cut is this far over the lowest row of the face, metres: a cut along a row of vertices leaves slivers the fold cannot close. */
const DOOR_FACE_OVER_ROW = 0.004
/** The angle under which the cut piece's normals are smoothed, degrees (the cut's `crease`). */
const PIECE_CREASE_DEG = 42

/** A mesh the job reads: its attributes in the geometry's own order, its index, and its frames (16 numbers, column-major, as `Matrix4.elements`). */
export type DoorSkinMesh = {
  readonly names: readonly string[]
  readonly sizes: readonly number[]
  readonly arrays: readonly Float32Array[]
  readonly index: Uint32Array | null
  /** From the mesh's coordinates to the vehicle's (`inverse(vehicle.matrixWorld) × mesh.matrixWorld`). */
  readonly rel: Float64Array
  /** From a piece cut out of it, hung on the vehicle where the mesh is, to the vehicle's coordinates. */
  readonly piece: Float64Array
  /** The geometry's bounding box, min then max: what a mesh that goes whole with the door is measured by. */
  readonly box: Float64Array
}

/** A lid (the leaf at the rear: a trunk lid, a tailgate) cut by a region in place of a door's rectangle (`cutPanel`'s `region`): its shape as numbers, the side its skin faces and how much a face may turn from it. */
export type DoorSkinLid = {
  readonly shape: LidSdfShape
  /** Null: every face inside the region is the leaf's. */
  readonly outward: readonly [number, number, number] | null
  readonly facing: number
}

/** One door: its zone's box, the rectangle the cut takes, and the meshes it cuts (`whole`: the mesh goes with the door as it is). */
export type DoorSkinDoor = {
  readonly id: string
  /** x0, y0, z0, x1, y1, z1 in the vehicle's frame. */
  readonly box: readonly number[]
  /** The axis across the door (the zone's direction), and the rectangle on the two others: u0, u1, the lowest v, the top v. */
  readonly axis: number
  readonly rect: readonly number[]
  readonly side: number
  /** How deep behind the outer surface the door's skin reaches, metres (`DOOR_SKIN_DEPTH`). */
  readonly depth: number
  /** A piece is a panel of the shell when the middle of its three sizes is at least this, metres (`DOOR_SHELL_PANEL`). */
  readonly panel: number
  readonly targets: readonly { readonly mesh: number; readonly whole: boolean }[]
  /** A lid, not a door: it is cut by this region (the rectangle, the side's face and the skin's split are a door's), and its skin is all of what it takes. */
  readonly lid?: DoorSkinLid
  /** Where the shell's flat inner panel stands (`doorShell`'s `flat`: the door card's plane), when the car knew it at the job; a leaf whose card stands elsewhere has its shell made again. */
  readonly flat?: number
}

export type DoorSkinJob = {
  readonly meshes: readonly DoorSkinMesh[]
  /** The body's skin meshes (`c.deform`), where the side's face is looked for. */
  readonly deform: readonly number[]
  readonly doors: readonly DoorSkinDoor[]
}

/** What a door's cut does to one mesh it cuts. */
export type DoorSkinCut = {
  readonly mesh: number
  /** The triangles the cut reached (of the mesh without its index), ascending. */
  readonly touched: Int32Array
  /** The triangles left of `touched[i]` are `keptStart[i]` to `keptStart[i + 1]` of `kept`. */
  readonly keptStart: Int32Array
  /** What is left of the triangles reached, per attribute the cut keeps (position, then color and uv when the mesh has them). */
  readonly kept: readonly Float32Array[]
  readonly names: readonly string[]
  readonly sizes: readonly number[]
  /** The piece cut out, smoothed: the same attributes, then `normal`. */
  readonly piece: readonly Float32Array[]
}

/** One part of a door, in the order of its targets: a piece cut out (`cut`, an index into `cuts`) or a mesh that goes whole. */
export type DoorSkinPart = {
  readonly mesh: number
  readonly cut: number
  /** Per triangle of the part (without its index): 1 for the door's skin, 0 for what lay deeper in the body. */
  readonly skin: Uint8Array
  /** Whether the part is a panel the shell closes. */
  readonly panel: boolean
}

export type DoorSkinDoorResult = {
  readonly id: string
  /** Where the side stops being a face under the door (`sideFaceBottom`), and the rectangle's lowest v it gave. */
  readonly bottom: number
  readonly cuts: readonly DoorSkinCut[]
  readonly parts: readonly DoorSkinPart[]
  /** The panels' corners in the vehicle's frame (the shell's skin), and its welded corners and free edges. */
  readonly shellPositions: Float64Array
  readonly shellPoints: Float64Array
  readonly shellFree: Int32Array
  /** The corner each welded corner is (`DoorShellEdges.first`). */
  readonly shellFirst: Int32Array
  /** The shell closed and ready (`buildShell`), or null when the skin has no corners. */
  readonly shell: BuiltShell | null
}

export type DoorSkinResult = {
  readonly doors: readonly DoorSkinDoorResult[]
  /** Per mesh a door cuts, its triangles by `triangleHash` (ascending, then by triangle): a triangle of the mesh as it stands is found among them. */
  readonly lookup: readonly { readonly mesh: number; readonly hashes: Uint32Array; readonly order: Uint32Array }[]
}

/** `Vector3.applyMatrix4`, with its divide by w. */
function applyTo(e: ArrayLike<number>, x: number, y: number, z: number, out: Float64Array): Float64Array {
  const w = 1 / (e[3]! * x + e[7]! * y + e[11]! * z + e[15]!)
  out[0] = (e[0]! * x + e[4]! * y + e[8]! * z + e[12]!) * w
  out[1] = (e[1]! * x + e[5]! * y + e[9]! * z + e[13]!) * w
  out[2] = (e[2]! * x + e[6]! * y + e[10]! * z + e[14]!) * w
  return out
}

type CutVertex = number[]
type CutTri = CutVertex[]

/** The cut's signed distance of a door's rectangle, seen from a mesh's frame (negative inside), as `cutPanel` measures it. */
function rectSdf(door: DoorSkinDoor, rect: readonly number[], rel: Float64Array): (x: number, y: number, z: number) => number {
  const a = door.axis
  const ax = [0, 1, 2].filter((k) => k !== a) as [number, number]
  const lo = door.box[a]!
  const hi = door.box[a + 3]!
  const v = new Float64Array(3)
  return (x, y, z) => {
    applyTo(rel, x, y, z, v)
    let q = -1e9
    q = Math.max(q, rect[0]! - v[ax[0]]!, v[ax[0]]! - rect[1]!, rect[2]! - v[ax[1]]!, v[ax[1]]! - rect[3]!)
    q = Math.max(q, lo - v[a]!, v[a]! - hi)
    return q
  }
}

/** A lid's region seen from a mesh's frame (`cutPanel`: the corner through the mesh's matrix, then the region's own distance). */
function lidSdf(shape: LidSdfShape, rel: Float64Array): (x: number, y: number, z: number) => number {
  const sdf = lidSdfOf(shape)
  const v = new Float64Array(3)
  return (x, y, z) => {
    applyTo(rel, x, y, z, v)
    return sdf(v[0]!, v[1]!, v[2]!)
  }
}

/**
 * `cutPanel`'s `sel` for a region that has a side its skin faces: the triangle's normal, turned by the mesh's normal matrix, is within `facing` (a cosine) of
 * `outward`. `Matrix3.getNormalMatrix`, `Vector3.crossVectors`, `applyMatrix3` and `normalize` of three.js, written out on the same numbers in the same order.
 */
function facingOf(rel: ArrayLike<number>, outward: readonly number[], facing: number): (t: CutTri) => boolean {
  const n11 = rel[0]!
  const n21 = rel[1]!
  const n31 = rel[2]!
  const n12 = rel[4]!
  const n22 = rel[5]!
  const n32 = rel[6]!
  const n13 = rel[8]!
  const n23 = rel[9]!
  const n33 = rel[10]!
  const t11 = n33 * n22 - n32 * n23
  const t12 = n32 * n13 - n33 * n12
  const t13 = n23 * n12 - n22 * n13
  const det = n11 * t11 + n21 * t12 + n31 * t13
  const e = new Float64Array(9)
  if (det !== 0) {
    const detInv = 1 / det
    e[0] = t11 * detInv
    e[1] = (n31 * n23 - n33 * n21) * detInv
    e[2] = (n32 * n21 - n31 * n22) * detInv
    e[3] = t12 * detInv
    e[4] = (n33 * n11 - n31 * n13) * detInv
    e[5] = (n31 * n12 - n32 * n11) * detInv
    e[6] = t13 * detInv
    e[7] = (n21 * n13 - n23 * n11) * detInv
    e[8] = (n22 * n11 - n21 * n12) * detInv
  }
  // the transpose
  let tmp = e[1]!
  e[1] = e[3]!
  e[3] = tmp
  tmp = e[2]!
  e[2] = e[6]!
  e[6] = tmp
  tmp = e[5]!
  e[5] = e[7]!
  e[7] = tmp
  const ox = outward[0]!
  const oy = outward[1]!
  const oz = outward[2]!
  return (t) => {
    const A = t[0]!
    const B = t[1]!
    const C = t[2]!
    const e1x = B[0]! - A[0]!
    const e1y = B[1]! - A[1]!
    const e1z = B[2]! - A[2]!
    const e2x = C[0]! - A[0]!
    const e2y = C[1]! - A[1]!
    const e2z = C[2]! - A[2]!
    let nx = e1y * e2z - e1z * e2y
    let ny = e1z * e2x - e1x * e2z
    let nz = e1x * e2y - e1y * e2x
    const scale = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz)
    nx *= scale
    ny *= scale
    nz *= scale
    let x = e[0]! * nx + e[3]! * ny + e[6]! * nz
    let y = e[1]! * nx + e[4]! * ny + e[7]! * nz
    let z = e[2]! * nx + e[5]! * ny + e[8]! * nz
    const unit = 1 / (Math.sqrt(x * x + y * y + z * z) || 1)
    x *= unit
    y *= unit
    z *= unit
    return x * ox + y * oy + z * oz > facing
  }
}

/** A triangle of a mesh (without its index) with the attributes the cut keeps, each corner one list (`cutGeometry`'s `readTri`). */
function readTri(mesh: DoorSkinMesh, used: readonly number[], t: number): CutTri {
  const tri: CutTri = []
  for (let k = 0; k < 3; k++) {
    const vi = mesh.index ? mesh.index[t * 3 + k]! : t * 3 + k
    const v: CutVertex = []
    for (const a of used) {
      const size = mesh.sizes[a]!
      const array = mesh.arrays[a]!
      for (let q = 0; q < size; q++) v.push(array[vi * size + q]!)
    }
    tri.push(v)
  }
  return tri
}

function lerp(P: CutVertex, Q: CutVertex, k: number): CutVertex {
  const o = new Array<number>(P.length)
  for (let i = 0; i < P.length; i++) o[i] = P[i]! + (Q[i]! - P[i]!) * k
  return o
}

function clip(t: CutTri, d: readonly number[], s: number): CutTri {
  const out: CutTri = []
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3
    const di = s * d[i]!
    const dj = s * d[j]!
    if (di >= 0) out.push(t[i]!)
    if (di >= 0 !== dj >= 0) out.push(lerp(t[i]!, t[j]!, di / (di - dj)))
  }
  return out
}

function fan(poly: CutTri, arr: CutTri[]): void {
  for (let i = 1; i < poly.length - 1; i++) arr.push([poly[0]!, poly[i]!, poly[i + 1]!])
}

/** Whether the cut leaves a triangle as it is: too small to have a normal, or with no corner inside (`cutGeometry`'s `testTri`). */
function degenerate(t: CutTri): boolean {
  const A = t[0]!
  const B = t[1]!
  const C = t[2]!
  const e1x = B[0]! - A[0]!
  const e1y = B[1]! - A[1]!
  const e1z = B[2]! - A[2]!
  const e2x = C[0]! - A[0]!
  const e2y = C[1]! - A[1]!
  const e2z = C[2]! - A[2]!
  const nx = e1y * e2z - e1z * e2y
  const ny = e1z * e2x - e1x * e2z
  const nz = e1x * e2y - e1y * e2x
  return Math.sqrt(nx * nx + ny * ny + nz * nz) < 1e-12
}

function trianglesOf(mesh: DoorSkinMesh): number {
  return ((mesh.index ? mesh.index.length : mesh.arrays[0]!.length / mesh.sizes[0]!) / 3) | 0
}

/** Triangles into one array per attribute (`cutGeometry`'s `fill`). */
function fillTris(tris: readonly CutTri[], sizes: readonly number[]): Float32Array[] {
  const out = sizes.map((size) => new Float32Array(tris.length * 3 * size))
  const w = sizes.map(() => 0)
  for (const t of tris) {
    let off = 0
    sizes.forEach((size, a) => {
      for (let k = 0; k < 3; k++) for (let q = 0; q < size; q++) out[a]![w[a]!++] = t[k]![off + q]!
      off += size
    })
  }
  return out
}

/** The normals of `crease(piece, deg)`: flat face normals averaged over the corners that meet within 1/2000 and turn less than `deg` (geometry.ts). */
export function creaseNormals(P: ArrayLike<number>, deg: number): Float32Array {
  const n = (P.length / 3) | 0
  const faces = n / 3
  const FN = new Float64Array(faces * 3)
  const out = new Float32Array(n * 3)
  for (let f = 0; f < faces; f++) {
    const o = 9 * f
    const e1x = P[o + 6]! - P[o + 3]!
    const e1y = P[o + 7]! - P[o + 4]!
    const e1z = P[o + 8]! - P[o + 5]!
    const e2x = P[o]! - P[o + 3]!
    const e2y = P[o + 1]! - P[o + 4]!
    const e2z = P[o + 2]! - P[o + 5]!
    let nx = e1y * e2z - e1z * e2y
    let ny = e1z * e2x - e1x * e2z
    let nz = e1x * e2y - e1y * e2x
    if (nx * nx + ny * ny + nz * nz > 1e-20) {
      const inv = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1)
      nx *= inv
      ny *= inv
      nz *= inv
    }
    FN[3 * f] = nx
    FN[3 * f + 1] = ny
    FN[3 * f + 2] = nz
  }
  let size = 16
  while (size < n * 2) size *= 2
  const mask = size - 1
  const slot = new Int32Array(size).fill(-1)
  const gx = new Int32Array(n)
  const gy = new Int32Array(n)
  const gz = new Int32Array(n)
  const groupOf = new Int32Array(n)
  let groups = 0
  for (let at = 0; at < n; at++) {
    const x = Math.round(P[3 * at]! * 2000) | 0
    const y = Math.round(P[3 * at + 1]! * 2000) | 0
    const z = Math.round(P[3 * at + 2]! * 2000) | 0
    let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & mask
    let g = slot[h]!
    while (g >= 0 && (gx[g] !== x || gy[g] !== y || gz[g] !== z)) {
      h = (h + 1) & mask
      g = slot[h]!
    }
    if (g < 0) {
      g = groups++
      slot[h] = g
      gx[g] = x
      gy[g] = y
      gz[g] = z
    }
    groupOf[at] = g
  }
  const start = new Int32Array(groups + 1)
  for (let i = 0; i < n; i++) start[groupOf[i]! + 1]!++
  for (let g = 0; g < groups; g++) start[g + 1]! += start[g]!
  const fill = start.slice(0, groups)
  const members = new Int32Array(n)
  for (let i = 0; i < n; i++) members[fill[groupOf[i]!]!++] = (i / 3) | 0
  const cs = Math.cos((deg * Math.PI) / 180)
  for (let at = 0; at < n; at++) {
    const fi = ((at / 3) | 0) * 3
    const g = groupOf[at]!
    let sx = 0
    let sy = 0
    let sz = 0
    for (let j = start[g]!, end = start[g + 1]!; j < end; j++) {
      const o = members[j]! * 3
      if (FN[o]! * FN[fi]! + FN[o + 1]! * FN[fi + 1]! + FN[o + 2]! * FN[fi + 2]! >= cs) {
        sx += FN[o]!
        sy += FN[o + 1]!
        sz += FN[o + 2]!
      }
    }
    if (sx * sx + sy * sy + sz * sz < 1e-20) {
      sx = FN[fi]!
      sy = FN[fi + 1]!
      sz = FN[fi + 2]!
    }
    const inv = 1 / (Math.sqrt(sx * sx + sy * sy + sz * sz) || 1)
    out[3 * at] = sx * inv
    out[3 * at + 1] = sy * inv
    out[3 * at + 2] = sz * inv
  }
  return out
}

/** A piece for `skinFlagsOf`: its corners (three per triangle, no index) and its matrix to the vehicle's frame. */
export type SkinPiece = { readonly positions: ArrayLike<number>; readonly matrix: ArrayLike<number> }

/**
 * Per triangle of each piece cut for a door: 1 for the door (within `depth` of the outer surface at each height), 0 for what the cut reached inside the body (`splitDoorSkin`).
 */
export function skinFlagsOf(pieces: readonly SkinPiece[], side: number, depth: number): Uint8Array[] {
  const c = [new Float64Array(3), new Float64Array(3), new Float64Array(3)] as const
  const centres = pieces.map(({ positions: P, matrix }) => {
    const out = new Float32Array(((P.length / 9) | 0) * FIELDS)
    for (let t = 0; t * 9 + 8 < P.length; t++) {
      let y = 0
      let across = 0
      for (let k = 0; k < 3; k++) {
        applyTo(matrix, P[t * 9 + k * 3]!, P[t * 9 + k * 3 + 1]!, P[t * 9 + k * 3 + 2]!, c[k])
        y += c[k][1]! / 3
        across += (side * c[k][2]!) / 3
      }
      out[t * FIELDS] = y
      out[t * FIELDS + 1] = across
      // Triangle.getNormal: (c - b) x (a - b), normalised
      const ux = c[2][0]! - c[1][0]!
      const uy = c[2][1]! - c[1][1]!
      const uz = c[2][2]! - c[1][2]!
      const vx = c[0][0]! - c[1][0]!
      const vy = c[0][1]! - c[1][1]!
      const vz = c[0][2]! - c[1][2]!
      let nx = uy * vz - uz * vy
      let ny = uz * vx - ux * vz
      const nz = ux * vy - uy * vx
      const lengthSq = nx * nx + ny * ny + nz * nz
      if (lengthSq > 0) {
        const s = 1 / Math.sqrt(lengthSq)
        nx *= s
        ny *= s
      } else {
        nx = 0
        ny = 0
      }
      out[t * FIELDS + 2] = ny
      out[t * FIELDS + 3] = nx
    }
    return out
  })
  const outer = new Map<number, number>()
  for (const out of centres)
    for (let t = 0; t * FIELDS < out.length; t++) {
      const band = Math.floor(out[t * FIELDS]! / SKIN_BAND)
      outer.set(band, Math.max(outer.get(band) ?? -Infinity, out[t * FIELDS + 1]!))
    }
  const surfaceAt = (y: number): number => {
    const band = Math.floor(y / SKIN_BAND)
    return Math.max(outer.get(band - 1) ?? -Infinity, outer.get(band) ?? -Infinity, outer.get(band + 1) ?? -Infinity)
  }
  return centres.map((out) => {
    const flags = new Uint8Array(out.length / FIELDS)
    for (let t = 0; t < flags.length; t++) {
      const f = t * FIELDS
      // deep inside, what faces down (the top of a wheel house) or along the car (its walls) is the body's
      const body = out[f + 1]! < surfaceAt(out[f]!) - depth && (out[f + 2]! < -BODY_FACING || Math.abs(out[f + 3]!) > BODY_FACING)
      flags[t] = body ? 0 : 1
    }
    return flags
  })
}

/** A mesh for `sideFaceBottomOf`: its corners (three numbers each, with or without an index) and its matrix to the vehicle's frame. */
export type FacePiece = { readonly positions: ArrayLike<number>; readonly count: number; readonly matrix: ArrayLike<number> }

/**
 * The height where the body's side under a door stops being a face and turns in under the car (`sideFaceBottom`): the lowest point of the skin, over the
 * middle of the door, that stands within `DOOR_FACE_TUCK` of the side's outermost, a few millimetres over it. -Infinity when the skin has none there.
 */
export function sideFaceBottomOf(meshes: readonly FacePiece[], box: { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number }, side: number): number {
  const x0 = box.x0 + DOOR_FACE_INSET
  const x1 = box.x1 - DOOR_FACE_INSET
  const p = new Float64Array(3)
  const points: number[] = []
  let out = -Infinity
  for (const mesh of meshes) {
    const P = mesh.positions
    for (let i = 0; i < mesh.count; i++) {
      applyTo(mesh.matrix, P[i * 3]!, P[i * 3 + 1]!, P[i * 3 + 2]!, p)
      if (p[0]! < x0 || p[0]! > x1 || p[1]! < box.y0 || p[1]! > box.y1 || side * p[2]! <= 0) continue
      points.push(p[1]!, side * p[2]!)
      if (side * p[2]! > out) out = side * p[2]!
    }
  }
  let bottom = Infinity
  for (let i = 0; i < points.length; i += 2) if (points[i + 1]! >= out - DOOR_FACE_TUCK && points[i]! < bottom) bottom = points[i]!
  return Number.isFinite(bottom) ? bottom + DOOR_FACE_OVER_ROW : -Infinity
}

/** The corners of a mesh without its index, per attribute (`toNonIndexed`). */
function unindexed(mesh: DoorSkinMesh, a: number): Float32Array {
  const array = mesh.arrays[a]!
  if (!mesh.index) return array
  const size = mesh.sizes[a]!
  const out = new Float32Array(mesh.index.length * size)
  for (let i = 0; i < mesh.index.length; i++) for (let q = 0; q < size; q++) out[i * size + q] = array[mesh.index[i]! * size + q]!
  return out
}

/** The box of corners after a matrix, as `Box3.applyMatrix4` gives it: its 8 corners moved. */
function boxAfter(min: readonly number[], max: readonly number[], m: ArrayLike<number>): { min: number[]; max: number[] } {
  const lo = [Infinity, Infinity, Infinity]
  const hi = [-Infinity, -Infinity, -Infinity]
  const p = new Float64Array(3)
  for (let i = 0; i < 8; i++) {
    applyTo(m, i & 4 ? max[0]! : min[0]!, i & 2 ? max[1]! : min[1]!, i & 1 ? max[2]! : min[2]!, p)
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k]!, p[k]!)
      hi[k] = Math.max(hi[k]!, p[k]!)
    }
  }
  return { min: lo, max: hi }
}

/** Min and max of the corners of the triangles `wanted` keeps (all of them without it): `computeBoundingBox`. */
function cornerBox(P: ArrayLike<number>, flags: Uint8Array | null, wanted: number): { min: number[]; max: number[] } {
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i * 3 < P.length; i++) {
    if (flags && flags[(i / 3) | 0] !== wanted) continue
    for (let k = 0; k < 3; k++) {
      const v = P[i * 3 + k]!
      if (v < min[k]!) min[k] = v
      if (v > max[k]!) max[k] = v
    }
  }
  return { min, max }
}

/** The corners of the triangles a flag keeps. */
function pickCorners(P: Float32Array, flags: Uint8Array, wanted: number): Float32Array {
  let count = 0
  for (const f of flags) if (f === wanted) count++
  const out = new Float32Array(count * 9)
  let w = 0
  flags.forEach((f, t) => {
    if (f !== wanted) return
    out.set(P.subarray(t * 9, t * 9 + 9), w)
    w += 9
  })
  return out
}

/** Whether a triangle of the corners, read as the body stores them (float32), has any corner inside `sdf`. */
function reaches(t: CutTri, sdf: (x: number, y: number, z: number) => number, selects: ((t: CutTri) => boolean) | null): boolean {
  const f = t.map((v) => [Math.fround(v[0]!), Math.fround(v[1]!), Math.fround(v[2]!)])
  if (degenerate(f)) return false
  if (selects && !selects(f)) return false
  return f.some((v) => sdf(v[0]!, v[1]!, v[2]!) < 0)
}

/** One door's cut of the original meshes. */
export function cutDoor(job: DoorSkinJob, door: DoorSkinDoor): DoorSkinDoorResult {
  const { meshes } = job
  const box = { x0: door.box[0]!, y0: door.box[1]!, x1: door.box[3]!, y1: door.box[4]! }
  const faces = door.lid ? [] : job.deform.map((i) => ({ positions: meshes[i]!.arrays[0]!, count: meshes[i]!.arrays[0]!.length / 3, matrix: meshes[i]!.rel }))
  // a lid has no side face under it: its region is the whole cut
  const bottom = door.lid ? door.rect[2]! : sideFaceBottomOf(faces, box, door.side)
  const rect = [door.rect[0]!, door.rect[1]!, Math.max(door.rect[2]!, bottom), door.rect[3]!]
  const cuts: DoorSkinCut[] = []
  const parts: { mesh: number; cut: number; positions: Float32Array; matrix: Float64Array; whole: boolean }[] = []
  for (const target of door.targets) {
    const mesh = meshes[target.mesh]!
    if (!mesh.arrays[0]!.length) continue
    if (target.whole) {
      parts.push({ mesh: target.mesh, cut: -1, positions: unindexed(mesh, 0), matrix: mesh.rel, whole: true })
      continue
    }
    const used = mesh.names.flatMap((name, a) => (name === 'position' ? [a] : []))
    for (const name of ['color', 'uv']) {
      const a = mesh.names.indexOf(name)
      if (a >= 0) used.push(a)
    }
    const sdf = door.lid ? lidSdf(door.lid.shape, mesh.rel) : rectSdf(door, rect, mesh.rel)
    const selects = door.lid?.outward ? facingOf(mesh.rel, door.lid.outward, door.lid.facing) : null
    const touched: number[] = []
    const keptStart: number[] = [0]
    const kept: CutTri[] = []
    const rem: CutTri[] = []
    const triangles = trianglesOf(mesh)
    for (let t = 0; t < triangles; t++) {
      const tri = readTri(mesh, used, t)
      if (degenerate(tri)) continue
      if (selects && !selects(tri)) continue
      const d = [sdf(tri[0]![0]!, tri[0]![1]!, tri[0]![2]!), sdf(tri[1]![0]!, tri[1]![1]!, tri[1]![2]!), sdf(tri[2]![0]!, tri[2]![1]!, tri[2]![2]!)]
      const ins = (d[0]! < 0 ? 1 : 0) + (d[1]! < 0 ? 1 : 0) + (d[2]! < 0 ? 1 : 0)
      if (ins === 0) continue
      touched.push(t)
      if (ins === 3) rem.push(tri)
      else {
        fan(clip(tri, d, 1), kept)
        fan(clip(tri, d, -1), rem)
      }
      keptStart.push(kept.length)
    }
    if (!rem.length) continue
    const sizes = used.map((a) => mesh.sizes[a]!)
    const piece = fillTris(rem, sizes)
    piece.push(creaseNormals(piece[0]!, PIECE_CREASE_DEG))
    cuts.push({ mesh: target.mesh, touched: Int32Array.from(touched), keptStart: Int32Array.from(keptStart), kept: fillTris(kept, sizes), names: used.map((a) => mesh.names[a]!), sizes, piece })
    parts.push({ mesh: target.mesh, cut: cuts.length - 1, positions: piece[0]!, matrix: mesh.piece, whole: false })
  }
  // a lid's skin is all of what its region took: nothing lay deeper that goes back to the body
  const flags = door.lid
    ? parts.map((p) => new Uint8Array(p.positions.length / 9).fill(1))
    : skinFlagsOf(
        parts.map((p) => ({ positions: p.positions, matrix: p.matrix })),
        door.side < 0 ? -1 : 1,
        door.depth,
      )
  const shellCorners: Float32Array[] = []
  const shellMatrices: Float64Array[] = []
  const out: DoorSkinPart[] = parts.map((p, i) => {
    const skin = flags[i]!
    const both = skin.includes(1) && skin.includes(0)
    // the part as the shell finds it: its skin once the deep part went back to the body, otherwise all of it (a whole mesh by the box it had)
    const corners = both ? pickCorners(p.positions, skin, 1) : p.positions
    const own = both || !p.whole ? cornerBox(corners, null, 1) : { min: Array.from(meshes[p.mesh]!.box.subarray(0, 3)), max: Array.from(meshes[p.mesh]!.box.subarray(3, 6)) }
    const b = boxAfter(own.min, own.max, p.matrix)
    const size = [b.max[0]! - b.min[0]!, b.max[1]! - b.min[1]!, b.max[2]! - b.min[2]!].sort((x, y) => x - y)
    const panel = size[1]! >= door.panel
    if (panel) {
      shellCorners.push(corners)
      shellMatrices.push(p.matrix)
    }
    return { mesh: p.mesh, cut: p.cut, skin, panel }
  })
  const positions: number[] = []
  const at = new Float64Array(3)
  shellCorners.forEach((P, i) => {
    for (let k = 0; k * 3 < P.length; k++) {
      applyTo(shellMatrices[i]!, P[k * 3]!, P[k * 3 + 1]!, P[k * 3 + 2]!, at)
      positions.push(at[0]!, at[1]!, at[2]!)
    }
  })
  const edges: DoorShellEdges = positions.length ? doorShellEdges(positions) : { points: new Float64Array(0), free: new Int32Array(0), first: new Int32Array(0) }
  // a lid is closed towards the inside of its trunk, forwards and down; a door across the car, its inner panel on the door card's plane
  const shell = buildShell(positions, edges, door.side < 0 ? -1 : 1, door.lid ? (door.lid.outward ?? LID_OUTWARD) : undefined, door.flat)
  return { id: door.id, bottom: rect[2]!, cuts, parts: out, shellPositions: Float64Array.from(positions), shellPoints: Float64Array.from(edges.points), shellFree: Int32Array.from(edges.free), shellFirst: Int32Array.from(edges.first ?? []), shell }
}

/**
 * Whether a door's cut reaches a triangle of a mesh (its corners at `o` in `P`, without an index): not too small to have a normal, a corner inside
 * the rectangle (`rect` with the bottom the job measured). The cut leaves every other triangle as it is.
 */
export function doorReaches(door: DoorSkinDoor, rect: readonly number[], rel: ArrayLike<number>): (P: ArrayLike<number>, o: number) => boolean {
  const own = Float64Array.from(rel)
  const sdf = door.lid ? lidSdf(door.lid.shape, own) : rectSdf(door, rect, own)
  const selects = door.lid?.outward ? facingOf(own, door.lid.outward, door.lid.facing) : null
  return (P, o) => {
    const t: CutTri = [
      [P[o]!, P[o + 1]!, P[o + 2]!],
      [P[o + 3]!, P[o + 4]!, P[o + 5]!],
      [P[o + 6]!, P[o + 7]!, P[o + 8]!],
    ]
    return reaches(t, sdf, selects)
  }
}

/**
 * Every door of a car cut from its meshes as they stand: what each takes, alone. A door taken after another is checked against the body as it is
 * then (`door-skin-cache.ts`): the triangles it reaches must be the ones the job cut, and nothing the first left may reach into it.
 */
export function cutDoorSkins(job: DoorSkinJob): DoorSkinResult {
  const cutMeshes = [...new Set(job.doors.flatMap((door) => door.targets.filter((t) => !t.whole).map((t) => t.mesh)))]
  const lookup = cutMeshes.map((i) => {
    const mesh = job.meshes[i]!
    const P = new Uint32Array(mesh.arrays[0]!.buffer, mesh.arrays[0]!.byteOffset, mesh.arrays[0]!.length)
    const n = trianglesOf(mesh)
    const all = new Uint32Array(n)
    for (let t = 0; t < n; t++) all[t] = triangleHash(P, mesh.index, t)
    const order = Uint32Array.from({ length: n }, (_, t) => t).sort((a, b) => all[a]! - all[b]! || a - b)
    return { mesh: i, hashes: Uint32Array.from(order, (t) => all[t]!), order }
  })
  return { doors: job.doors.map((door) => cutDoor(job, door)), lookup }
}

/** A hash of the bits of a triangle's corners (positions as 32-bit words, through the index when there is one). */
export function triangleHash(P: Uint32Array, index: ArrayLike<number> | null, t: number): number {
  let h = 2166136261
  for (let c = 0; c < 3; c++) {
    const v = index ? index[t * 3 + c]! : t * 3 + c
    for (let q = 0; q < 3; q++) h = Math.imul(h ^ P[v * 3 + q]!, 16777619) >>> 0
  }
  return h
}

const WARMUP: DoorSkinJob = {
  meshes: [
    {
      names: ['position'],
      sizes: [3],
      arrays: [Float32Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0)],
      index: null,
      rel: Float64Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1),
      piece: Float64Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1),
      box: Float64Array.of(0, 0, 0, 1, 1, 0),
    },
  ],
  deform: [0],
  doors: [{ id: 'door', box: [0.2, 0.2, -0.1, 0.8, 0.8, 0.1], axis: 2, rect: [0.25, 0.75, 0.25, 0.75], side: 1, depth: 0.09, panel: 0.1, targets: [{ mesh: 0, whole: false }] }],
}

/**
 * The doors of a car cut ahead of time as a task kind of the worker coordinator (`vehicles.door-skin`, lane `build`, CLAUDE.md §14): the meshes' arrays in (copies the car
 * hands over), each door's cut, piece, split and shell edges out, transferred back. The car keeps the answer until a door comes off; a dent on a mesh it read makes the job again.
 */
export const doorSkinKind: TaskKind<DoorSkinJob, DoorSkinResult> = Object.freeze({
  id: WORKER_KIND_ID.VEHICLE_DOOR_SKIN,
  kind: 'task' as const,
  ...WORKER_KIND_DEFAULTS[WORKER_KIND_ID.VEHICLE_DOOR_SKIN],
  run: cutDoorSkins,
  transferOutput: (result: DoorSkinResult): ArrayBuffer[] => [
    ...result.lookup.flatMap((l) => [l.hashes.buffer as ArrayBuffer, l.order.buffer as ArrayBuffer]),
    ...result.doors.flatMap((d) => [
      d.shellPositions.buffer as ArrayBuffer,
      d.shellPoints.buffer as ArrayBuffer,
      d.shellFree.buffer as ArrayBuffer,
      d.shellFirst.buffer as ArrayBuffer,
      ...shellBuffers(d.shell),
      ...d.parts.map((p) => p.skin.buffer as ArrayBuffer),
      ...d.cuts.flatMap((c) => [c.touched.buffer as ArrayBuffer, c.keptStart.buffer as ArrayBuffer, ...c.kept.map((a) => a.buffer as ArrayBuffer), ...c.piece.map((a) => a.buffer as ArrayBuffer)]),
    ]),
  ],
  warmup: WARMUP,
})
