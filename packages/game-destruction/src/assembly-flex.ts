import { rotateVec, vec } from './math'
import type { AssemblyFlex, FlexLinear, FlexLoad, FlexMatrixShape, JointKind, MaterialDef, Quat, Vec3 } from './types'

export type { AssemblyFlex, FlexLoad } from './types'

/*
 * How an assembly of parts (a table, a bench, a frame of boards) gives under its own weight: spec 023.
 *
 * Each part is a beam along its longest side, of its material's stiffness (`MaterialDef.elastic`) and of its own section; each joint is the springs of its fasteners
 * (`JOINT_FASTENERS`), or rigid when it is glued or welded; the feet stand on the floor and only push. The frame is solved as it stands (first order, small displacements)
 * twice: with the parts it has just lost (`lost`) and without them. What comes out is where the weight goes once it sags (`shift`), and the motion the sudden loss of
 * a support starts (`spin`): the elastic energy the frame lets go of between the two shapes, turned about the edge of its feet it is nearest to going over.
 *
 * Every number here is a property of a material or a rule of a standard, with its source in `specs/023-flexao-de-moveis/spec.md`. Nothing is tuned to a piece of furniture.
 */

/** A part of the assembly, in the frame of its object: a box of `dims` (its own axes) turned by `rotation` about its middle `position`. */
export interface FlexPart {
  readonly id: string
  readonly material: MaterialDef
  readonly dims: Vec3
  readonly position: Vec3
  readonly rotation: Quat
  readonly mass: number
  /** The axis of its own the grain runs along (`PartSpec.grain`); default the longest. */
  readonly grain?: 0 | 1 | 2
  /** A cylinder (its axis is its own y): a round section when it is the longest side. */
  readonly round?: boolean
}

export interface FlexJoint {
  readonly a: string
  readonly b: string
  readonly kind: JointKind
  /** Where the joint is (object frame), used when the two parts do not touch as drawn. */
  readonly position: Vec3
}


export interface AssemblyFlexInput {
  /** Every part that holds or held: what is left and what has just gone (`lost`). */
  readonly parts: readonly FlexPart[]
  /** The closed joints between them (and the ones the lost parts had). */
  readonly joints: readonly FlexJoint[]
  /** Ids of the parts that went just now: the frame stood with them, and stands without them. */
  readonly lost?: readonly string[]
  readonly loads?: readonly FlexLoad[]
  /** Height of the floor it stands on (object frame); default the lowest point of the parts. */
  readonly floor?: number
  /** Static friction of the feet on the floor (the pair, as the pieces mix it); default wood on wood, 0.4. */
  readonly friction?: number
  /** m/s² (default 9.81). */
  readonly gravity?: number
  /** @internal What the frame is solved with; default the kernel's sparse matrix. A test gives a dense one and compares. */
  readonly linear?: FlexLinear
}


/** A fastener of a joint kind as the catalogue's furniture is built: its diameter (mm) and how its stiffness is taken (spec 023, table 2). */
interface Fastener {
  readonly diameterMm: number
  /** `predrilled`: EN 1995-1-1 table 7.1, rho^1.5 d / 23 (screws, bolts, dowels); `driven`: rho^1.5 d^0.8 / 30 (nails without pre-drilling). */
  readonly lateral: 'predrilled' | 'driven'
  /** Largest spacing (m) along a seam: EN 1995-1-1 10.8.2, 150 mm for nails and 200 mm for screws along the edge of a sheet. */
  readonly spacing: number
}

/** The joints that carry a moment through fasteners. The others are rigid (`RIGID_KINDS`) or carry none (a hinge, a clip, what only rests). */
export const JOINT_FASTENERS: Partial<Record<JointKind, Fastener>> = {
  screw: { diameterMm: 4.5, lateral: 'predrilled', spacing: 0.2 },
  bolt: { diameterMm: 8, lateral: 'predrilled', spacing: 0.2 },
  nail: { diameterMm: 3, lateral: 'driven', spacing: 0.15 },
}
/** Glued, welded, cast or laid in mortar: the joint does not slip (it is as stiff as what it joins). */
const RIGID_KINDS: ReadonlySet<JointKind> = new Set<JointKind>(['glue', 'weld', 'fused', 'mortar', 'rebar'])

/** Stiffness of a joint that does not slip and of the floor under a foot (N/m, N m/rad): four orders above a wooden beam's, so their own give is under a micron. */
const RIGID_PUSH = 1e10
const RIGID_TURN = 1e8
/** Metres two parts may be apart and still touch (`inferJoints`). */
const TOUCH = 0.01
/** A part's lowest point this close (m) to the floor is a foot. */
const FOOT_BAND = 0.03
/** Stations a seam's fasteners are gathered in, at most: each stands for the fasteners around it. */
const SEAM_STATIONS = 5
/** Pieces a beam at least `SLENDER` times as long as it is wide is cut into at least, so that its weight is spread along it. */
const BEAM_PIECES = 4
/** Points along a part its sag is told at (`AssemblyFlex.settlement`): its ends and the cuts of a slender beam (`BEAM_PIECES`), between which the drawing goes straight. */
const SAG_STATIONS = BEAM_PIECES + 1
const SLENDER = 4
/** Degrees of freedom past which the frame is not solved (a piece of hundreds of parts): the caller keeps the rigid answer. */
const MAX_DOF = 1500
/** A displacement past this (m) is no small displacement: the frame is a mechanism, not a structure. */
const MECHANISM = 0.5
/** Share of the largest stiffness added to every degree of freedom, so that one no spring holds (a leg turning on its one screw) is not a division by zero. */
/**
 * Static friction of a foot on the floor when the caller gives none: wood against wood, the lowest of the dry pairs of the kit's friction table (`friction.ts` of
 * `game-destruction-three`; The Engineering ToolBox, "Friction and Friction Coefficients": wood 0.25-0.5).
 */
const FOOT_FRICTION = 0.4
/** Cosine to the vertical from which a beam is upright (within 25°). */
const UPRIGHT = 0.9
const SOFT = 1e-11
const GRAVITY = 9.81
/** EN 1995-1-1 8.7.2: screws in withdrawal, least spacing across the grain 5d and least distance of the screw to an edge 4d, to an end 10d; least threaded length in the wood 6d. */
const EDGE_D = 4
const ROW_D = 5
const END_D = 10
const THREAD_D = 6

const isWood = (m: MaterialDef): boolean => !!m.tags && m.tags.includes('wood')

/**
 * Stiffness of one fastener (N/m): across its length (`lateral`, EN 1995-1-1 table 7.1 with the mean density of the two parts, twice that against steel) and along it
 * (`axial`, Blass, Bejtka and Uibel 2006: 234 (rho d)^0.2 l^0.4 N/mm with l the threaded length in the wood). Null when no wood takes it (steel bolted to steel): rigid.
 */
export function fastenerStiffness(kind: JointKind, a: MaterialDef, b: MaterialDef): { lateral: number; axial: number; diameter: number; spacing: number } | null {
  const f = JOINT_FASTENERS[kind]
  if (!f) return null
  const woods = [a, b].filter(isWood)
  if (woods.length === 0) return null
  const density = woods.length === 2 ? Math.sqrt(a.density * b.density) : woods[0]!.density
  const d = f.diameterMm
  const perMm = f.lateral === 'predrilled' ? (density ** 1.5 * d) / 23 : (density ** 1.5 * d ** 0.8) / 30
  const lateral = perMm * 1000 * (woods.length === 1 ? 2 : 1)
  // a nail and a bolt have no rule of their own along their length: taken as stiff along as across (spec 023, "o que não tem norma")
  const axial = kind === 'screw' ? 234 * (density * d) ** 0.2 * (THREAD_D * d) ** 0.4 * 1000 : lateral
  return { lateral, axial, diameter: d / 1000, spacing: f.spacing }
}

/** Torsion constant of a solid rectangle `b` by `t` (m⁴): b t³ (1/3 - 0.21 t/b (1 - t⁴ / 12 b⁴)), t the smaller (Roark, table 10.1). */
export function torsionConstant(side: number, other: number): number {
  const b = Math.max(side, other)
  const t = Math.min(side, other)
  if (b <= 0) return 0
  const r = t / b
  return b * t ** 3 * (1 / 3 - 0.21 * r * (1 - r ** 4 / 12))
}

interface Node {
  readonly at: Vec3
}
interface Element {
  readonly dofs: readonly number[]
  readonly k: Float64Array
  /** Parts it needs: a beam its own, a joint both. */
  readonly parts: readonly string[]
  /** Where each number of `k` goes in a matrix of the frame's shape (`placeOf`); -1 for the upper half, which is not kept. */
  readonly places: Int32Array
}
/** The places of an element not yet numbered. */
const NO_PLACES = new Int32Array(0)
interface Support {
  readonly part: string
  readonly node: number
  readonly arm: Vec3
  readonly at: Vec3
}
interface MassPoint {
  readonly part: string | null
  readonly node: number
  readonly arm: Vec3
  readonly mass: number
}
interface Beam {
  readonly part: FlexPart
  readonly axis: Vec3
  readonly u: Vec3
  readonly v: Vec3
  readonly length: number
  /** Stations along the axis (from the middle), and the node at each, once built. */
  stations: number[]
  nodes: number[]
  readonly min: Vec3
  readonly max: Vec3
}

const AXES: readonly Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]

function beamOf(part: FlexPart): Beam {
  const d = part.dims
  let a = 0
  if (d[1] > d[a]) a = 1
  if (d[2] > d[a]) a = 2
  const ui = (a + 1) % 3
  const vi = (a + 2) % 3
  const axis = rotateVec(part.rotation, AXES[a]!)
  const u = rotateVec(part.rotation, AXES[ui]!)
  const v = rotateVec(part.rotation, AXES[vi]!)
  const min: Vec3 = [Infinity, Infinity, Infinity]
  const max: Vec3 = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < 8; i++) {
    const c = cornerOf(part, i)
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k]!, c[k]!)
      max[k] = Math.max(max[k]!, c[k]!)
    }
  }
  return { part, axis, u, v, length: d[a], stations: [], nodes: [], min, max }
}

function cornerOf(part: FlexPart, i: number): Vec3 {
  const d = part.dims
  const local: Vec3 = [(i & 1 ? 0.5 : -0.5) * d[0], (i & 2 ? 0.5 : -0.5) * d[1], (i & 4 ? 0.5 : -0.5) * d[2]]
  return vec.add(part.position, rotateVec(part.rotation, local))
}

/** Section of a beam: area, the two second moments (about `u` and about `v`) and the torsion constant, and the moduli along it. */
function sectionOf(beam: Beam): { area: number; iu: number; iv: number; j: number; e: number; g: number } | null {
  const elastic = beam.part.material.elastic
  if (!elastic) return null
  const d = beam.part.dims
  let a = 0
  if (d[1] > d[a]) a = 1
  if (d[2] > d[a]) a = 2
  const du = d[(a + 1) % 3]!
  const dv = d[(a + 2) % 3]!
  const along = beam.part.grain === undefined || beam.part.grain === a
  const e = (along ? elastic.alongGPa : (elastic.acrossGPa ?? elastic.alongGPa)) * 1e9
  const g = elastic.shearGPa * 1e9
  if (beam.part.round && a === 1) {
    const r = du / 2
    const i = (Math.PI * r ** 4) / 4
    return { area: Math.PI * r * r, iu: i, iv: i, j: 2 * i, e, g }
  }
  // bending about `u` moves it along `v`: the section is `du` wide and `dv` deep that way
  return { area: du * dv, iu: (du * dv ** 3) / 12, iv: (dv * du ** 3) / 12, j: torsionConstant(du, dv), e, g }
}

/** The 12 x 12 stiffness of a beam of `length` in its own axes (x along it, y its `u`, z its `v`), Euler-Bernoulli (Przemieniecki 1968, eq. 5.116). */
function beamLocal(s: { area: number; iu: number; iv: number; j: number; e: number; g: number }, length: number): Float64Array {
  const k = new Float64Array(144)
  const set = (i: number, j: number, value: number): void => {
    k[i * 12 + j] = value
    k[j * 12 + i] = value
  }
  const L = length
  const ea = (s.e * s.area) / L
  const gj = (s.g * s.j) / L
  // bending in the x-y plane turns about z (`v`): its second moment is `iv`; in the x-z plane about y (`u`): `iu`
  const z = s.e * s.iv
  const y = s.e * s.iu
  set(0, 0, ea); set(0, 6, -ea); set(6, 6, ea)
  set(3, 3, gj); set(3, 9, -gj); set(9, 9, gj)
  set(1, 1, (12 * z) / L ** 3); set(1, 5, (6 * z) / L ** 2); set(1, 7, (-12 * z) / L ** 3); set(1, 11, (6 * z) / L ** 2)
  set(5, 5, (4 * z) / L); set(5, 7, (-6 * z) / L ** 2); set(5, 11, (2 * z) / L)
  set(7, 7, (12 * z) / L ** 3); set(7, 11, (-6 * z) / L ** 2); set(11, 11, (4 * z) / L)
  set(2, 2, (12 * y) / L ** 3); set(2, 4, (-6 * y) / L ** 2); set(2, 8, (-12 * y) / L ** 3); set(2, 10, (-6 * y) / L ** 2)
  set(4, 4, (4 * y) / L); set(4, 8, (6 * y) / L ** 2); set(4, 10, (2 * y) / L)
  set(8, 8, (12 * y) / L ** 3); set(8, 10, (6 * y) / L ** 2); set(10, 10, (4 * y) / L)
  return k
}

/** `k` (n x n, in a frame whose axes are the columns x, y, z) in the object's frame: T k Tᵀ, T the frame's axes in blocks of three. */
function toObjectFrame(k: Float64Array, n: number, x: Vec3, y: Vec3, z: Vec3): Float64Array {
  const r = [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]
  const half = new Float64Array(n * n)
  const out = new Float64Array(n * n)
  // half = T k
  for (let block = 0; block < n; block += 3) {
    for (let col = 0; col < n; col++) {
      for (let i = 0; i < 3; i++) {
        let sum = 0
        for (let m = 0; m < 3; m++) sum += r[i * 3 + m]! * k[(block + m) * n + col]!
        half[(block + i) * n + col] = sum
      }
    }
  }
  // out = half Tᵀ
  for (let row = 0; row < n; row++) {
    for (let block = 0; block < n; block += 3) {
      for (let i = 0; i < 3; i++) {
        let sum = 0
        for (let m = 0; m < 3; m++) sum += half[row * n + block + m]! * r[i * 3 + m]!
        out[row * n + block + i] = sum
      }
    }
  }
  return out
}

/** The displacement of a point held rigidly `arm` from a node, from the node's six: u + theta x arm, as a 3 x 6 matrix (rows x, y, z). */
function armRows(arm: Vec3): number[][] {
  const [x, y, z] = arm
  return [
    [1, 0, 0, 0, z, -y],
    [0, 1, 0, -z, 0, x],
    [0, 0, 1, y, -x, 0],
  ]
}

/** What the fasteners of a joint between two parts are worth where the parts meet: stations (object frame), each with its six springs in the frame of the face. */
interface Station {
  readonly at: Vec3
  /** Axes of the face: its normal, along it, across it. */
  readonly frame: readonly [Vec3, Vec3, Vec3]
  /** Springs along the three axes (N/m) and about them (N m/rad). */
  readonly push: Vec3
  readonly turn: Vec3
}

function stationsOf(joint: FlexJoint, a: Beam, b: Beam): Station[] {
  const lo: Vec3 = [0, 0, 0]
  const hi: Vec3 = [0, 0, 0]
  let touching = true
  for (let k = 0; k < 3; k++) {
    lo[k] = Math.max(a.min[k]!, b.min[k]!)
    hi[k] = Math.min(a.max[k]!, b.max[k]!)
    if (hi[k]! < lo[k]! - TOUCH) touching = false
  }
  const rigid = RIGID_KINDS.has(joint.kind)
  const fastener = rigid ? null : fastenerStiffness(joint.kind, a.part.material, b.part.material)
  // steel bolted or screwed to steel: no wood gives under the fastener
  const stiff = rigid || (!fastener && JOINT_FASTENERS[joint.kind] !== undefined)
  if (!stiff && !fastener) return []
  if (!touching) {
    // not touching as drawn: one point where the spec puts the joint, which holds no moment unless it is rigid
    const frame: [Vec3, Vec3, Vec3] = [[0, 1, 0], [1, 0, 0], [0, 0, 1]]
    if (stiff || !fastener) return [{ at: joint.position, frame, push: [RIGID_PUSH, RIGID_PUSH, RIGID_PUSH], turn: [RIGID_TURN, RIGID_TURN, RIGID_TURN] }]
    return [{ at: joint.position, frame, push: [fastener.axial, fastener.lateral, fastener.lateral], turn: [0, 0, 0] }]
  }
  const size: Vec3 = [Math.max(0, hi[0] - lo[0]), Math.max(0, hi[1] - lo[1]), Math.max(0, hi[2] - lo[2])]
  const middle: Vec3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2]
  // the face the two meet on: thinnest way is its normal, longest way runs along it
  let n = 0
  if (size[1] < size[n]!) n = 1
  if (size[2] < size[n]!) n = 2
  let w = (n + 1) % 3
  let c = (n + 2) % 3
  if (size[c]! > size[w]!) [w, c] = [c, w]
  const frame: [Vec3, Vec3, Vec3] = [AXES[n]!, AXES[w]!, AXES[c]!]
  const along = size[w]!
  const across = size[c]!
  const d = fastener?.diameter ?? 0.005
  const spacing = fastener?.spacing ?? 0.2
  const end = END_D * d
  const count = along > 2 * end ? 1 + Math.ceil((along - 2 * end) / spacing) : 1
  const stations = Math.min(count, SEAM_STATIONS)
  const each = count / stations
  const out: Station[] = []
  for (let s = 0; s < stations; s++) {
    const t = stations === 1 ? 0 : -along / 2 + end + ((along - 2 * end) * s) / (stations - 1)
    const at: Vec3 = [middle[0], middle[1], middle[2]]
    at[w] = middle[w]! + t
    if (stiff || !fastener) {
      out.push({ at, frame, push: [RIGID_PUSH, RIGID_PUSH, RIGID_PUSH], turn: [RIGID_TURN, RIGID_TURN, RIGID_TURN] })
      continue
    }
    // two rows when the face is wide enough for them (edge distance 4d each side, 5d between); the joint turns about the edge it presses on, so a fastener `r` from that
    // edge holds the turn with `axial r²`
    const rows = across >= (2 * EDGE_D + ROW_D) * d ? [EDGE_D * d, across - EDGE_D * d] : [across / 2]
    const pry = rows.reduce((sum, r) => sum + r * r, 0) * fastener.axial * each
    // a joint of one station is held along the face too, by the same prying about its end; a seam is held that way by its stations being apart
    const lone = stations === 1
    const pryAlong = lone ? (along / 2) ** 2 * fastener.axial * rows.length : 0
    const twist = lone && rows.length > 1 ? rows.reduce((sum, r) => sum + (r - across / 2) ** 2, 0) * fastener.lateral : 0
    out.push({ at, frame, push: [fastener.axial * rows.length * each, fastener.lateral * rows.length * each, fastener.lateral * rows.length * each], turn: [twist, pry, pryAlong] })
  }
  return out
}

/**
 * The shape of a frame's stiffness matrix, kept sparse: of each column, the diagonal and only the rows below it that the factoring ever fills. A frame joins a node to
 * the few nodes it touches, so a column holds some tens of numbers where the dense matrix held over a thousand: what makes a wardrobe of sixty parts cost little more
 * than a table. The values of a matrix of this shape are one array: the diagonal first (entry j), then the entries below it column by column (`n + p`).
 */
interface Sparse {
  /** Degrees of freedom: six per node. */
  readonly n: number
  /** Where the entries below the diagonal of each column start (one more than the columns: the end). */
  readonly start: Int32Array
  /** The row of each entry below the diagonal, ascending down a column. */
  readonly rows: Int32Array
  /** Where the nodes below each node start in `below` (one more than the nodes). */
  readonly nodeStart: Int32Array
  /** The nodes whose rows each node's columns hold, ascending. */
  readonly below: Int32Array
  /** Where the nodes before each node start in `before` (one more than the nodes). */
  readonly beforeStart: Int32Array
  /** The nodes whose columns hold each node's rows, ascending. */
  readonly before: Int32Array
  /** Numbers a matrix of this shape takes. */
  readonly size: number
  /** The rows from here on are of the nodes numbered last (the ones with a foot): what changes of the matrix as a foot lets go is all in them. */
  readonly head: number
  /** Of each column, where its rows from `head` on start. */
  readonly tail: Int32Array
}

/**
 * The rank of each node and the shape of the matrix in that numbering. The nodes are taken one at a time, the one joined to the fewest still left first (minimum degree,
 * the first made among equals), and the ones it was joined to become joined to one another: that is what factoring fills, and taking the least joined first keeps it
 * small. Numbered along the longest side of the assembly, a dressing table had rows seven hundred wide and cost thirty times what it does this way. The nodes in `last`
 * (the ones with a foot) are taken after all the others: which feet hold is found by solving again and again, and only their rows are factored again each time.
 */
function sparseOf(count: number, pairs: ReadonlyArray<readonly [number, number]>, last: ReadonlySet<number>): { order: Int32Array; shape: Sparse } {
  const joined: Array<Set<number>> = Array.from({ length: count }, () => new Set<number>())
  for (const [a, b] of pairs) {
    if (a === b) continue
    joined[a]!.add(b)
    joined[b]!.add(a)
  }
  const order = new Int32Array(count).fill(-1)
  /** Of each rank, the nodes (as made) its columns hold. */
  const held: number[][] = []
  for (let rank = 0; rank < count; rank++) {
    const feet = rank >= count - last.size
    let least = -1
    for (let i = 0; i < count; i++) if (order[i] === -1 && last.has(i) === feet && (least === -1 || joined[i]!.size < joined[least]!.size)) least = i
    order[least] = rank
    const others = [...joined[least]!]
    held.push(others)
    for (const a of others) {
      joined[a]!.delete(least)
      for (const b of others) if (a !== b) joined[a]!.add(b)
    }
  }
  const nodeStart = new Int32Array(count + 1)
  for (let rank = 0; rank < count; rank++) nodeStart[rank + 1] = nodeStart[rank]! + held[rank]!.length
  const below = new Int32Array(nodeStart[count]!)
  const beforeStart = new Int32Array(count + 1)
  for (let rank = 0; rank < count; rank++) {
    const ranks = held[rank]!.map((node) => order[node]!).sort((p, q) => p - q)
    below.set(ranks, nodeStart[rank]!)
    for (const other of ranks) beforeStart[other + 1] = beforeStart[other + 1]! + 1
  }
  for (let rank = 0; rank < count; rank++) beforeStart[rank + 1] = beforeStart[rank + 1]! + beforeStart[rank]!
  const before = new Int32Array(beforeStart[count]!)
  const filled = beforeStart.slice(0, count)
  for (let rank = 0; rank < count; rank++) for (let t = nodeStart[rank]!; t < nodeStart[rank + 1]!; t++) before[filled[below[t]!]!++] = rank
  const n = count * 6
  const start = new Int32Array(n + 1)
  for (let j = 0; j < n; j++) {
    const rank = Math.floor(j / 6)
    start[j + 1] = start[j]! + (5 - (j % 6)) + 6 * (nodeStart[rank + 1]! - nodeStart[rank]!)
  }
  const rows = new Int32Array(start[n]!)
  for (let j = 0; j < n; j++) {
    const rank = Math.floor(j / 6)
    let p = start[j]!
    for (let i = j + 1; i < rank * 6 + 6; i++) rows[p++] = i
    for (let t = nodeStart[rank]!; t < nodeStart[rank + 1]!; t++) for (let c = 0; c < 6; c++) rows[p++] = below[t]! * 6 + c
  }
  const head = (count - last.size) * 6
  const tail = start.slice(0, n)
  for (let j = 0; j < head; j++) while (tail[j]! < start[j + 1]! && rows[tail[j]!]! < head) tail[j] = tail[j]! + 1
  return { order, shape: { n, start, rows, nodeStart, below, beforeStart, before, size: n + rows.length, head, tail } }
}

/**
 * Where the entry (i, j) of the lower half (j not past i) of a matrix of `shape` is kept. The two must be of the same node or of nodes the shape was made with as
 * joined.
 */
function placeOf(shape: Sparse, i: number, j: number): number {
  if (i === j) return i
  const rank = Math.floor(j / 6)
  const other = Math.floor(i / 6)
  const index = shape.n + shape.start[j]!
  if (other === rank) return index + i - j - 1
  let t = shape.nodeStart[rank]!
  const end = shape.nodeStart[rank + 1]!
  while (t < end && shape.below[t] !== other) t++
  if (t === end) throw new Error(`assemblyFlex: (${i}, ${j}) is of two nodes the matrix was not made with as joined`)
  return index + 5 - (j % 6) + 6 * (t - shape.nodeStart[rank]!) + (i % 6)
}

/** Adds `value` at (i, j) and (j, i) of the symmetric matrix `k` of `shape`: only the lower half is kept, so the upper half of what is added is dropped. */
function addAt(shape: FlexMatrixShape, k: Float64Array, i: number, j: number, value: number): void {
  if (j > i) return
  const index = shape.placeOf(i, j)
  k[index] = k[index]! + value
}

/** k x into `out`, of the symmetric matrix `k` of `shape` (its lower half kept: each entry below the diagonal counts for (i, j) and for (j, i)). */
function multiply(shape: Sparse, k: Float64Array, x: Float64Array, out: Float64Array): void {
  const { n, start, rows } = shape
  for (let j = 0; j < n; j++) out[j] = k[j]! * x[j]!
  for (let j = 0; j < n; j++) {
    const xj = x[j]!
    for (let p = start[j]!; p < start[j + 1]!; p++) {
      const i = rows[p]!
      const value = k[n + p]!
      out[i] = out[i]! + value * xj
      out[j] = out[j]! + value * x[i]!
    }
  }
}

/**
 * Cholesky of a symmetric positive matrix (`k` of `shape`), in place: k = L Lᵀ row by row, the row of L being what solves the rows above it against the row of k, column
 * by column from the left. Only the rows `from` (0, or the shape's `head` with the rows before it factored already) to `to` are factored. False when it is not positive
 * (a mechanism).
 */
function factor(shape: Sparse, k: Float64Array, from: number, to: number): boolean {
  const { n, start, rows, beforeStart, before } = shape
  const next = from === 0 ? start.slice(0, n) : shape.tail.slice()
  const x = new Float64Array(n)
  const columns = new Int32Array(n)
  for (let i = from; i < to; i++) {
    const rank = Math.floor(i / 6)
    let count = 0
    for (let t = beforeStart[rank]!; t < beforeStart[rank + 1]!; t++) for (let c = 0; c < 6; c++) columns[count++] = before[t]! * 6 + c
    for (let j = rank * 6; j < i; j++) columns[count++] = j
    for (let c = 0; c < count; c++) {
      const j = columns[c]!
      x[j] = k[n + next[j]!]!
    }
    let diagonal = k[i]!
    for (let c = 0; c < count; c++) {
      const j = columns[c]!
      const value = x[j]! / k[j]!
      x[j] = 0
      const end = next[j]!
      for (let p = start[j]!; p < end; p++) x[rows[p]!] = x[rows[p]!]! - k[n + p]! * value
      diagonal -= value * value
      k[n + end] = value
      next[j] = end + 1
    }
    if (!(diagonal > 0)) return false
    k[i] = Math.sqrt(diagonal)
  }
  return true
}

/** Solves k x = f in place of `f`, with `k` factored (`factor`). */
function substitute(shape: Sparse, k: Float64Array, f: Float64Array): void {
  const { n, start, rows } = shape
  for (let j = 0; j < n; j++) {
    const value = f[j]! / k[j]!
    f[j] = value
    for (let p = start[j]!; p < start[j + 1]!; p++) f[rows[p]!] = f[rows[p]!]! - k[n + p]! * value
  }
  for (let j = n - 1; j >= 0; j--) {
    let sum = f[j]!
    for (let p = start[j]!; p < start[j + 1]!; p++) sum -= k[n + p]! * f[rows[p]!]!
    f[j] = sum / k[j]!
  }
}

/** The convex hull of points on the floor (x, z), counter-clockwise seen from above (y up: x to the right, z toward the viewer is clockwise in x-z, so the turn test is flipped). */
/** The sparse matrix the frame is solved with (`sparseOf`), as the kernel uses it. */
const sparseLinear: FlexLinear = (count, pairs, last) => {
  const { order, shape } = sparseOf(count, pairs, last)
  return {
    order,
    size: shape.size,
    head: shape.head,
    placeOf: (i, j) => placeOf(shape, i, j),
    factor: (k, from, to) => factor(shape, k, from, to),
    substitute: (k, f) => substitute(shape, k, f),
    multiply: (k, x, out) => multiply(shape, k, x, out),
  }
}

function hullOf(points: ReadonlyArray<readonly [number, number]>): Array<[number, number]> {
  const sorted = [...points].sort((p, q) => p[0] - q[0] || p[1] - q[1])
  const turn = (o: readonly [number, number], p: readonly [number, number], q: readonly [number, number]): number => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0])
  const lower: Array<[number, number]> = []
  for (const p of sorted) {
    while (lower.length >= 2 && turn(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 1e-12) lower.pop()
    lower.push([p[0], p[1]])
  }
  const upper: Array<[number, number]> = []
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i]!
    while (upper.length >= 2 && turn(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 1e-12) upper.pop()
    upper.push([p[0], p[1]])
  }
  lower.pop()
  upper.pop()
  return [...lower, ...upper]
}

interface Frame {
  readonly nodes: Node[]
  readonly beams: Map<string, Beam>
  readonly elements: Element[]
  readonly supports: Support[]
  readonly order: Int32Array
  /** The shape every stiffness matrix of the frame is kept in. */
  readonly shape: FlexMatrixShape
}

interface Solved {
  readonly u: Float64Array
  /** The frame's own stiffness, without the floor: the floor holds the feet and stores nothing (`released`). */
  readonly structure: Float64Array
  /** The weights on its nodes. */
  readonly load: Float64Array
  readonly holding: Support[]
  readonly masses: MassPoint[]
  readonly standing: ReadonlySet<string>
}

/**
 * The frame of an assembly, solved with and without the parts it has just lost. Null when it cannot be told as a frame: a part that holds (a foot, or joined by what
 * holds) of a material without stiffness data (`MaterialDef.elastic`), fewer than three feet off one line, too many parts, or a mechanism. The caller then keeps what a
 * rigid body does. A part without that data that is only carried (tied on, lying on) weighs on what carries it.
 */
export function assemblyFlex(input: AssemblyFlexInput): AssemblyFlex | null {
  const g = input.gravity ?? GRAVITY
  const lost = new Set(input.lost ?? [])
  const beams = new Map<string, Beam>()
  for (const part of input.parts) {
    if (part.mass <= 0 || Math.max(...part.dims) <= 0) continue
    beams.set(part.id, beamOf(part))
  }
  if (beams.size === 0) return null
  const floor = input.floor ?? Math.min(...[...beams.values()].map((b) => b.min[1]))
  const joints = input.joints.filter((j) => beams.has(j.a) && beams.has(j.b) && j.a !== j.b)
  const structural = (j: FlexJoint): boolean => RIGID_KINDS.has(j.kind) || JOINT_FASTENERS[j.kind] !== undefined

  // ---- stations: where each beam is cut (its ends, its even pieces, its joints, its feet)
  const stationed = new Map<FlexJoint, Station[]>()
  const along = (beam: Beam, p: Vec3): number => Math.max(-beam.length / 2, Math.min(beam.length / 2, vec.dot(vec.sub(p, beam.part.position), beam.axis)))
  for (const beam of beams.values()) beam.stations.push(-beam.length / 2, beam.length / 2)
  for (const joint of joints) {
    if (!structural(joint)) continue
    const a = beams.get(joint.a)!
    const b = beams.get(joint.b)!
    const stations = stationsOf(joint, a, b)
    stationed.set(joint, stations)
    for (const s of stations) {
      a.stations.push(along(a, s.at))
      b.stations.push(along(b, s.at))
    }
  }
  const footPoints = new Map<string, Vec3[]>()
  for (const beam of beams.values()) {
    if (beam.min[1] > floor + FOOT_BAND) continue
    const corners: Vec3[] = []
    for (let i = 0; i < 8; i++) {
      const c = cornerOf(beam.part, i)
      if (c[1] <= beam.min[1] + 0.005) corners.push(c)
    }
    footPoints.set(beam.part.id, corners)
    for (const c of corners) beam.stations.push(along(beam, c))
  }

  // ---- nodes, ordered along the longest side of the assembly so that the matrix is a narrow band
  const nodes: Node[] = []
  for (const beam of beams.values()) {
    // stations closer than half the beam's thinner side are one section of it (what joins there is held from it by a rigid arm)
    const sides = beam.part.dims.filter((d) => d !== beam.length)
    const merge = Math.max(0.002, 0.5 * Math.min(...sides, beam.length))
    const sorted = [...beam.stations].sort((p, q) => p - q)
    const met: number[] = []
    for (const s of sorted) if (met.length === 0 || s - met[met.length - 1]! > merge) met.push(s)
    // the far end is a station of its own even when one falls just short of it
    if (met.length > 1 && beam.length / 2 - met[met.length - 1]! > 0) met[met.length - 1] = beam.length / 2
    // a slender beam is cut where its stations leave it long, so that its weight is spread along it
    // (an upright one carries its weight along itself, and bends by none of it)
    const longest = beam.length >= SLENDER * Math.max(...sides, 0) && Math.abs(beam.axis[1]) < UPRIGHT ? beam.length / BEAM_PIECES : Infinity
    const kept: number[] = []
    for (const [i, s] of met.entries()) {
      const from = met[i - 1]
      if (from !== undefined && s - from > longest * 1.01) {
        const cuts = Math.ceil((s - from) / longest)
        for (let c = 1; c < cuts; c++) kept.push(from + ((s - from) * c) / cuts)
      }
      kept.push(s)
    }
    beam.stations = kept
    beam.nodes = kept.map((s) => nodes.push({ at: vec.madd(beam.part.position, beam.axis, s) }) - 1)
  }
  if (nodes.length * 6 > MAX_DOF) return null
  // numbered as made while the elements are told; then renumbered so that factoring the matrix fills little (`sparseOf`)
  const order = new Int32Array(nodes.length)
  for (let i = 0; i < nodes.length; i++) order[i] = i
  const dofsOf = (node: number): number[] => [0, 1, 2, 3, 4, 5].map((i) => order[node]! * 6 + i)
  const nearest = (beam: Beam, p: Vec3): number => {
    const t = along(beam, p)
    let best = 0
    for (let i = 1; i < beam.stations.length; i++) if (Math.abs(beam.stations[i]! - t) < Math.abs(beam.stations[best]! - t)) best = i
    return beam.nodes[best]!
  }

  // ---- elements
  const made: Element[] = []
  for (const beam of beams.values()) {
    const section = sectionOf(beam)
    if (!section) {
      // a material that does not say how stiff it is holds nothing up: carried (a cloth tied over a table top) it only weighs on what carries it, and is no beam of
      // the frame; with a foot on the floor, or joined by what holds, the frame would stand on it and cannot be told
      const id = beam.part.id
      if (footPoints.has(id) || joints.some((j) => structural(j) && (j.a === id || j.b === id))) return null
      continue
    }
    for (let i = 0; i + 1 < beam.nodes.length; i++) {
      const length = beam.stations[i + 1]! - beam.stations[i]!
      const k = toObjectFrame(beamLocal(section, length), 12, beam.axis, beam.u, beam.v)
      made.push({ dofs: [...dofsOf(beam.nodes[i]!), ...dofsOf(beam.nodes[i + 1]!)], k, parts: [beam.part.id], places: NO_PLACES })
    }
  }
  for (const [joint, stations] of stationed) {
    const a = beams.get(joint.a)!
    const b = beams.get(joint.b)!
    for (const s of stations) {
      const na = nearest(a, s.at)
      const nb = nearest(b, s.at)
      const ra = armRows(vec.sub(s.at, nodes[na]!.at))
      const rb = armRows(vec.sub(s.at, nodes[nb]!.at))
      // the six a joint gives by: the point of b against the point of a (3), and the turn of b against the turn of a (3), as rows over the twelve of the two nodes
      const rows: number[][] = []
      for (let i = 0; i < 3; i++) rows.push([...ra[i]!.map((x) => -x), ...rb[i]!])
      for (let i = 0; i < 3; i++) {
        const row = new Array<number>(12).fill(0)
        row[3 + i] = -1
        row[9 + i] = 1
        rows.push(row)
      }
      // springs in the face's frame: project each axis
      const k = new Float64Array(144)
      for (let axis = 0; axis < 3; axis++) {
        const e = s.frame[axis]!
        for (const [stiffness, base] of [[s.push[axis]!, 0], [s.turn[axis]!, 3]] as const) {
          if (stiffness === 0) continue
          const b12 = new Array<number>(12).fill(0)
          for (let i = 0; i < 3; i++) for (let m = 0; m < 12; m++) b12[m] = b12[m]! + e[i]! * rows[base + i]![m]!
          for (let p = 0; p < 12; p++) for (let q = 0; q < 12; q++) k[p * 12 + q] = k[p * 12 + q]! + stiffness * b12[p]! * b12[q]!
        }
      }
      made.push({ dofs: [...dofsOf(na), ...dofsOf(nb)], k, parts: [joint.a, joint.b], places: NO_PLACES })
    }
  }
  const supports: Support[] = []
  for (const [id, corners] of footPoints) {
    const beam = beams.get(id)!
    for (const at of corners) {
      const node = nearest(beam, at)
      supports.push({ part: id, node, arm: vec.sub(at, nodes[node]!.at), at })
    }
  }
  const shape = (input.linear ?? sparseLinear)(nodes.length, made.map((element) => [Math.floor(element.dofs[0]! / 6), Math.floor(element.dofs[6]! / 6)]), new Set(supports.map((s) => s.node)))
  order.set(shape.order)
  const elements: Element[] = made.map((element) => {
    const dofs = element.dofs.map((dof) => order[Math.floor(dof / 6)]! * 6 + (dof % 6))
    const places = new Int32Array(dofs.length * dofs.length)
    for (let p = 0; p < dofs.length; p++) for (let q = 0; q < dofs.length; q++) places[p * dofs.length + q] = dofs[q]! > dofs[p]! ? -1 : shape.placeOf(dofs[p]!, dofs[q]!)
    return { ...element, dofs, places }
  })
  const frame: Frame = { nodes, beams, elements, supports, order, shape }

  // whole first: what it stood on then is where the search for what it stands on now starts
  const before = lost.size > 0 ? solveFrame(frame, input, joints, structural, new Set(), g, null) : null
  const after = solveFrame(frame, input, joints, structural, lost, g, before)
  if (!after) return null

  // its own parts (what the result says of it), and all that weighs on its feet (what decides whether it goes over)
  let mass = 0
  const centre: Vec3 = [0, 0, 0]
  const shift: Vec3 = [0, 0, 0]
  let all = 0
  const allCentre: Vec3 = [0, 0, 0]
  const moved = (s: Solved, point: MassPoint | Support): Vec3 => {
    const base = order[point.node]! * 6
    const theta: Vec3 = [s.u[base + 3]!, s.u[base + 4]!, s.u[base + 5]!]
    return vec.add([s.u[base]!, s.u[base + 1]!, s.u[base + 2]!], vec.cross(theta, point.arm))
  }
  for (const p of after.masses) {
    const at = vec.add(nodes[p.node]!.at, p.arm)
    const by = moved(after, p)
    all += p.mass
    for (let k = 0; k < 3; k++) allCentre[k] = allCentre[k]! + (at[k]! + by[k]!) * p.mass
    if (p.part === null) continue
    mass += p.mass
    for (let k = 0; k < 3; k++) {
      centre[k] = centre[k]! + at[k]! * p.mass
      shift[k] = shift[k]! + by[k]! * p.mass
    }
  }
  if (mass <= 0) return null
  for (let k = 0; k < 3; k++) {
    centre[k] = centre[k]! / mass
    shift[k] = shift[k]! / mass
    allCentre[k] = allCentre[k]! / all
  }
  const feet = after.holding.map((s) => s.at)

  let released = 0
  let spin: AssemblyFlex['spin'] = null
  if (before) {
    const n = nodes.length * 6
    const delta = new Float64Array(n)
    for (let i = 0; i < n; i++) delta[i] = after.u[i]! - before.u[i]!
    // the parts that went take their own nodes with them
    for (const beam of beams.values()) if (!after.standing.has(beam.part.id)) for (const node of beam.nodes) for (const dof of dofsOf(node)) delta[dof] = 0
    // the drop in what the frame stores and the height of its weights from the shape it had to the one it settles in; the floor only holds its feet. Measured with the
    // floor's own springs, a foot that slid before and grips now (or one that was lifted and is held) counted a million joules of a spring that does not exist.
    // With d = had - u: Π(had) - Π(u) = ½ dᵀ K d + dᵀ (K u - L), the two terms told from the change itself. Told as the difference of the two potentials, each of them
    // a joule or more against the millijoules let go, the last digits were the order of the sums': the sparse and the dense solves of a wardrobe were 5e-6 apart in it,
    // and how fast it falls over with them, on one Node and not on another (catalogue-frame-gives, Node 24)
    const d = new Float64Array(n)
    for (let i = 0; i < n; i++) d[i] = -delta[i]!
    const kd = new Float64Array(n)
    frame.shape.multiply(after.structure, d, kd)
    const ku = new Float64Array(n)
    frame.shape.multiply(after.structure, after.u, ku)
    let change = 0
    for (let i = 0; i < n; i++) change += d[i]! * (0.5 * kd[i]! + (ku[i]! - after.load[i]!))
    released = Math.max(0, change)
    spin = spinOf({ frame, after, delta, released, centre: allCentre, mass: all, floor, g })
  }

  return {
    mass,
    centre,
    shift,
    released,
    spin,
    feet,
    deflection(id, point) {
      const beam = beams.get(id)
      if (!beam || !after.standing.has(id)) return null
      const node = nearest(beam, point)
      return moved(after, { part: id, node, arm: vec.sub(point, nodes[node]!.at), mass: 0 })
    },
    settlement(id) {
      const beam = beams.get(id)
      if (!beam) return null
      // a part of the frame goes down as its own sections do; one that is carried, as the section of what carries it
      const carrier = after.standing.has(id) ? null : after.masses.find((p) => p.part === id)
      if (!after.standing.has(id) && !carrier) return null
      const from = vec.madd(beam.part.position, beam.axis, -beam.length / 2)
      const to = vec.madd(beam.part.position, beam.axis, beam.length / 2)
      const drop: number[] = []
      // and its sections turn as the node they are of did: a board twisted along its length has one edge lower than the other
      const turn: Vec3[] = []
      for (let i = 0; i < SAG_STATIONS; i++) {
        const point = vec.madd(from, beam.axis, (beam.length * i) / (SAG_STATIONS - 1))
        const node = carrier ? carrier.node : nearest(beam, point)
        drop.push(-moved(after, { part: id, node, arm: vec.sub(point, nodes[node]!.at), mass: 0 })[1])
        const base = order[node]! * 6
        turn.push([after.u[base + 3]!, after.u[base + 4]!, after.u[base + 5]!])
      }
      return { from, to, drop, turn }
    },
  }
}

/** The parts that stand: joined, through joints that hold a moment or do not slip, to a part that has a foot on the floor. The others are carried (their weight only). */
function standingParts(frame: Frame, joints: readonly FlexJoint[], structural: (j: FlexJoint) => boolean, gone: ReadonlySet<string>): Set<string> {
  const standing = new Set<string>()
  const queue: string[] = []
  for (const s of frame.supports) {
    if (gone.has(s.part) || standing.has(s.part)) continue
    standing.add(s.part)
    queue.push(s.part)
  }
  while (queue.length > 0) {
    const id = queue.pop()!
    for (const j of joints) {
      if (!structural(j) || (j.a !== id && j.b !== id)) continue
      const other = j.a === id ? j.b : j.a
      if (gone.has(other) || standing.has(other)) continue
      standing.add(other)
      queue.push(other)
    }
  }
  return standing
}

function solveFrame(frame: Frame, input: AssemblyFlexInput, joints: readonly FlexJoint[], structural: (j: FlexJoint) => boolean, gone: ReadonlySet<string>, g: number, from: Solved | null): Solved | null {
  const { nodes, beams, order, shape } = frame
  const n = nodes.length * 6
  const standing = standingParts(frame, joints, structural, gone)
  if (standing.size === 0) return null
  const nearestNode = (p: Vec3, among: Iterable<string>): number => {
    let best = -1
    let bestDistance = Infinity
    for (const id of among) {
      const beam = beams.get(id)!
      for (const node of beam.nodes) {
        const d = vec.distance(nodes[node]!.at, p)
        if (d < bestDistance) {
          bestDistance = d
          best = node
        }
      }
    }
    return best
  }

  // ---- what weighs: each beam's own mass at its nodes, what is carried (joined by what holds no moment, or lying on it) at the node nearest to it, and the loads
  const masses: MassPoint[] = []
  for (const id of standing) {
    const beam = beams.get(id)!
    const perMetre = beam.part.mass / beam.length
    for (let i = 0; i < beam.nodes.length; i++) {
      const before = i > 0 ? beam.stations[i]! - beam.stations[i - 1]! : 0
      const next = i + 1 < beam.nodes.length ? beam.stations[i + 1]! - beam.stations[i]! : 0
      masses.push({ part: id, node: beam.nodes[i]!, arm: [0, 0, 0], mass: (perMetre * (before + next)) / 2 })
    }
  }
  const carried = new Map<string, string>()
  let grew = true
  while (grew) {
    grew = false
    for (const j of joints) {
      for (const [id, host] of [[j.a, j.b], [j.b, j.a]] as const) {
        if (gone.has(id) || gone.has(host) || standing.has(id) || carried.has(id)) continue
        if (!standing.has(host) && !carried.has(host)) continue
        carried.set(id, standing.has(host) ? host : carried.get(host)!)
        grew = true
      }
    }
  }
  for (const [id, host] of carried) {
    const part = beams.get(id)!.part
    const node = nearestNode(part.position, [host])
    masses.push({ part: id, node, arm: vec.sub(part.position, nodes[node]!.at), mass: part.mass })
  }
  for (const load of input.loads ?? []) {
    if (load.mass <= 0) continue
    const node = nearestNode(load.position, standing)
    masses.push({ part: null, node, arm: vec.sub(load.position, nodes[node]!.at), mass: load.mass })
  }

  const f = new Float64Array(n)
  for (const p of masses) {
    const base = order[p.node]! * 6
    const weight = -p.mass * g
    f[base + 1] = f[base + 1]! + weight
    // moment of the weight about the node: arm x (0, w, 0)
    f[base + 3] = f[base + 3]! - p.arm[2] * weight
    f[base + 5] = f[base + 5]! + p.arm[0] * weight
  }

  const structure = new Float64Array(shape.size)
  let largest = 0
  for (const element of frame.elements) {
    if (!element.parts.every((id) => standing.has(id))) continue
    const { places, k } = element
    for (let t = 0; t < places.length; t++) if (places[t]! >= 0) structure[places[t]!] = structure[places[t]!]! + k[t]!
  }
  for (let i = 0; i < n; i++) largest = Math.max(largest, structure[i]!)
  if (largest <= 0) return null
  // a degree of freedom nothing holds: a node of a part that went (kept still), or a turn no spring takes (kept by `SOFT`)
  const free = new Uint8Array(n)
  for (const id of standing) for (const node of beams.get(id)!.nodes) for (let i = 0; i < 6; i++) free[order[node]! * 6 + i] = 1
  for (let i = 0; i < n; i++) {
    if (!free[i]) {
      structure[i] = largest
      f[i] = 0
    } else addAt(shape, structure, i, i, largest * SOFT)
  }

  // ---- the feet only push, and grip the floor by friction: solved with every foot held and gripping, then again as the ones that pull let go, the ones that go under the floor
  // hold, and the ones pushed sideways by more than friction takes slide
  const feet = frame.supports.filter((s) => standing.has(s.part))
  const holds = feet.map((s) => !from || from.holding.includes(s))
  const footed = [...new Set(feet.map((s) => s.part))]
  const grips = new Map(footed.map((id) => [id, true]))
  const friction = input.friction ?? FOOT_FRICTION
  // the rows of the nodes without a foot are the same whatever the feet do: factored once, and each round only the rows of the feet
  const factored = structure.slice()
  if (!shape.factor(factored, 0, shape.head)) return null
  const k = new Float64Array(shape.size)
  const u = new Float64Array(n)
  const build = (from: Float64Array): void => {
    k.set(from)
    const held = new Map<string, Support[]>()
    feet.forEach((s, index) => {
      if (!holds[index]) return
      const row = armRows(s.arm)[1]!
      const base = order[s.node]! * 6
      for (let p = 0; p < 6; p++) for (let q = 0; q < 6; q++) addAt(shape, k, base + p, base + q, RIGID_PUSH * row[p]! * row[q]!)
      held.set(s.part, [...(held.get(s.part) ?? []), s])
    })
    // a part that grips is kept from sliding at the middle of the feet it stands on
    for (const [id, points] of held) {
      const { node, arm } = gripOf(points)
      // and from spinning where it stands, sliding or not: nothing here turns a foot about the upright
      const upright = order[node]! * 6 + 4
      addAt(shape, k, upright, upright, RIGID_TURN)
      if (!grips.get(id)) continue
      const rows = armRows(arm)
      const base = order[node]! * 6
      for (const row of [rows[0]!, rows[2]!]) for (let p = 0; p < 6; p++) for (let q = 0; q < 6; q++) addAt(shape, k, base + p, base + q, RIGID_PUSH * row[p]! * row[q]!)
    }
  }
  const liftOf = (s: Support): number => {
    const base = order[s.node]! * 6
    return u[base + 1]! + (u[base + 5]! * s.arm[0] - u[base + 3]! * s.arm[2])
  }
  const rounds = 4 * feet.length + 2 * footed.length + 4
  for (let round = 0; round < rounds; round++) {
    build(factored)
    u.set(f)
    if (!shape.factor(k, shape.head, n)) return null
    shape.substitute(k, u)
    // then one foot of each part changes per round (the one that pulls hardest, else the one deepest under the floor): changing several of a part at once goes round in
    // circles. Past half the rounds, one foot of the whole.
    const pull = 1e-12
    const sink = -1e-9
    if (round === 0) {
      // the first time every foot that pulls lets go at once: most of them are the corners a leaning leg lifts
      let any = false
      feet.forEach((s, index) => {
        if (!holds[index] || liftOf(s) <= pull) return
        holds[index] = false
        any = true
      })
      if (any) continue
    }
    const worstOf = new Map<string, { index: number; by: number; pulls: boolean }>()
    feet.forEach((s, index) => {
      const lift = liftOf(s)
      const pulls = holds[index]! && lift > pull
      if (!pulls && !(!holds[index] && lift < sink)) return
      const key = round < rounds / 2 ? s.part : ''
      const by = Math.abs(lift)
      const now = worstOf.get(key)
      // a pull is counted in metres of a spring that stiff, a sink in metres of free fall: a pull goes first
      if (!now || (pulls && !now.pulls) || (pulls === now.pulls && by > now.by)) worstOf.set(key, { index, by, pulls })
    })
    if (worstOf.size > 0) {
      for (const change of worstOf.values()) holds[change.index] = !change.pulls
      continue
    }
    // friction: the part pushed sideways the hardest for the weight on it slides, while another still grips (what keeps the whole from drifting)
    let slides: string | null = null
    let over = 1
    let gripping = 0
    for (const id of footed) {
      const points = feet.filter((s, index) => s.part === id && holds[index])
      if (points.length === 0 || !grips.get(id)) continue
      gripping++
      let weight = 0
      for (const s of points) weight += -RIGID_PUSH * liftOf(s)
      const { node, arm } = gripOf(points)
      const base = order[node]! * 6
      const x = u[base]! + (u[base + 4]! * arm[2] - u[base + 5]! * arm[1])
      const z = u[base + 2]! + (u[base + 3]! * arm[1] - u[base + 4]! * arm[0])
      const ratio = (RIGID_PUSH * Math.hypot(x, z)) / Math.max(friction * weight, 1e-9)
      if (ratio > over) {
        over = ratio
        slides = id
      }
    }
    if (slides !== null && gripping > 1) {
      grips.set(slides, false)
      continue
    }
    let worst = 0
    for (let i = 0; i < n; i++) if (free[i]) worst = Math.max(worst, Math.abs(u[i]!))
    if (worst > MECHANISM) return null
    const holding = feet.filter((_, index) => holds[index])
    if (holding.length < 3) return null
    return { u: u.slice(), structure, load: f, holding, masses, standing }
  }
  return null
}

/** Where a part grips the floor: the middle of the feet it stands on, held from the node of the first. */
function gripOf(points: readonly Support[]): { node: number; arm: Vec3 } {
  const first = points[0]!
  let arm: Vec3 = [0, 0, 0]
  for (const s of points) arm = vec.add(arm, vec.sub(s.at, vec.sub(first.at, first.arm)))
  return { node: first.node, arm: vec.scale(arm, 1 / points.length) }
}

interface SpinInput {
  readonly frame: Frame
  readonly after: Solved
  readonly delta: Float64Array
  readonly released: number
  /** Centre of mass as it stands once sagged. */
  readonly centre: Vec3
  readonly mass: number
  readonly floor: number
  readonly g: number
}

/**
 * The frame goes from the shape it had to the one it settles in, and passes it with the energy it let go as speed, every point along its own displacement. The share of that
 * motion which is the whole piece turning about an edge of its feet is its moment of momentum about the edge over its moment of inertia about it; the edge taken is the one
 * where that turn comes nearest to (or goes past) what it takes to carry the centre of mass over it.
 */
function spinOf(input: SpinInput): AssemblyFlex['spin'] {
  const { frame, after, delta, released, centre, mass, floor, g } = input
  if (!(released > 0)) return null
  const { nodes, order } = frame
  const points = after.masses.map((p) => {
    const base = order[p.node]! * 6
    const theta: Vec3 = [delta[base + 3]!, delta[base + 4]!, delta[base + 5]!]
    return { at: vec.add(nodes[p.node]!.at, p.arm), by: vec.add([delta[base]!, delta[base + 1]!, delta[base + 2]!], vec.cross(theta, p.arm)), mass: p.mass }
  })
  let moving = 0
  for (const p of points) moving += p.mass * vec.dot(p.by, p.by)
  if (!(moving > 0)) return null
  // speed of each point = `scale` times its displacement, the whole carrying the energy let go
  const scale = Math.sqrt((2 * released) / moving)
  const hull = hullOf(after.holding.map((s) => [s.at[0], s.at[2]] as const))
  if (hull.length < 3) return null
  let best: { point: Vec3; axis: Vec3; rate: number; margin: number; energy: number; barrier: number } | null = null
  for (let i = 0; i < hull.length; i++) {
    const p = hull[i]!
    const q = hull[(i + 1) % hull.length]!
    const length = Math.hypot(q[0] - p[0], q[1] - p[1])
    if (length < 1e-9) continue
    const point: Vec3 = [p[0], floor, p[1]]
    let axis: Vec3 = [(q[0] - p[0]) / length, 0, (q[1] - p[1]) / length]
    // outward is away from the centre of mass, level; turning about `axis` by the right hand must carry the top of the piece that way: axis x up = outward
    const inward: Vec3 = [centre[0] - point[0], 0, centre[2] - point[2]]
    let out = vec.cross(axis, [0, 1, 0])
    if (vec.dot(out, inward) > 0) {
      axis = vec.scale(axis, -1)
      out = vec.scale(out, -1)
    }
    const depth = -vec.dot(out, inward)
    let momentum = 0
    let inertia = 0
    for (const m of points) {
      const r = vec.sub(m.at, point)
      const off = vec.sub(r, vec.scale(axis, vec.dot(r, axis)))
      momentum += m.mass * vec.dot(vec.cross(r, vec.scale(m.by, scale)), axis)
      inertia += m.mass * vec.dot(off, off)
    }
    if (!(inertia > 0)) continue
    const rate = momentum / inertia
    if (!(rate > 0)) continue
    // what it has, against what it takes to lift the centre of mass over the edge
    const height = centre[1] - floor
    const barrier = depth > 0 ? mass * g * (Math.hypot(height, depth) - height) : 0
    const energy = 0.5 * inertia * rate * rate
    const margin = energy - barrier
    if (!best || margin > best.margin) best = { point, axis, rate, margin, energy, barrier }
  }
  return best ? { point: best.point, axis: best.axis, rate: best.rate, energy: best.energy, barrier: best.barrier } : null
}
