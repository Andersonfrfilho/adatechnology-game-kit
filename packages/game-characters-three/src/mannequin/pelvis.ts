import { applyStencil, unpackStencil } from '@adatechnology/game-shapes'
import type { Stencil } from '@adatechnology/game-shapes'

import { monotone, ringPoint, smooth, smoother } from './loft'
import type { Ring } from './loft'
import { LEVELS, MC, NC, SADDLE, cageLayout, topologyKey } from './pelvis-topology'
import { PELVIS_STENCILS } from './pelvis-stencils.generated'

/**
 * The lower trunk: the trunk from the lowest ribs down, the pelvis and both thighs down to the knees as ONE closed branching surface (spec 027, the skin's lower trunk), built as a
 * pants-shaped cage subdivided twice by Catmull-Clark (`@adatechnology/game-shapes`, the stencils generated at build time: pelvis-topology.ts, scripts/gen-pelvis-stencils.ts), the measured
 * rings imposed by a linear fit of the cage, and the junction between the split and the crotch ring drawn along each column as a quintic.
 *
 * The cage:
 * - trunk: rings of MC vertices from the top (the seam) through every measured torso level, two rings evenly between the lowest level above the hips and the hips, the hips, and the
 *   split ring a share of the hips-to-crotch drop under the hips (the hips row is flat, its one-ring support is the blend, hips and split rings, all flat);
 * - the split ring's left half (front midline F to back midline B) and SADDLE vertices in the midplane are the first ring of the left thigh (NC vertices), its right half and the
 *   same saddle vertices the right's. F and B are the two extraordinary vertices (valence 6);
 * - each thigh: its crotch ring (the proximal station), its mid station, a ring half way to the distal station, the knee-side end.
 * The junction rows (between the thigh's first ring and its crotch ring) are not the subdivided ones: at the valence-6 F the subdivided column turns by about 60 degrees (the six edges
 * share the tangent plane at 60 degrees each; the column leaves along the edge 120 degrees from the one it came in by), so no spacing of the rows along it reads as a real turn. Each
 * junction column is a quintic Hermite curve from its first-ring vertex, leaving along the column above it (the trunk's, or across the midline for a saddle vertex) with its
 * curvature, to its crotch-ring vertex, arriving along the thigh's column below it with that column's curvature (G2 at both ends, where the old biarc was only G1); its rows are
 * spaced geometrically from the trunk's last span to the thigh's first, so the spacing does not jump at either end.
 * The skin follows four bones (the fold is the skinning's, in mannequin.ts): each vertex takes a share of each hip's turn, all of its hip's on a thigh ring (so the thigh turns rigidly
 * with it), half and half on the midline going to all of its side's at the hip joint's x; the vertices above the lumbosacral joint go over to the lumbar joint (mannequin.ts).
 */

export type LowerTrunkSpec = {
  readonly longCleft?: boolean
  /** The piece's top (pelvis-node y: the thoracic joint, at the lowest ribs, less its gap). */
  readonly top: number
  /** The lumbosacral joint's pelvis-node height (the gluteal cleft fades into the sacrum below it). */
  readonly lumbarY: number
  /** The hip joints in the pelvis node's frame: the left at (+x, y, z), the right mirrored. */
  readonly hip: readonly [number, number, number]
  /** The pelvis-node height of the hips' torso level (its ring carries the station); the section is held below it. */
  readonly hipsY: number
  /** The trunk's surface at pelvis-node height `y` (the torso levels' curves: breadth, depth in front of and behind the spine line, exponent) and the bone's breadth under it (the calliper's at a level that has one, the iliac crest; else the skin's). */
  readonly trunkAt: (y: number) => { readonly breadth: number; readonly bone: number; readonly front: number; readonly back: number; readonly shape: number }
  /** The torso levels inside the piece above the hips, pelvis-node heights (each gets a ring that is its section). */
  readonly levels: readonly { readonly y: number; readonly id: string }[]
  /** The left thigh's rings in the hip node's frame, from its section at the crotch (the `proximal` station) to its knee-side end: a ring's `y` is minus its distance from the joint. */
  readonly thighRings: readonly Ring[]
  /** Vertices around a thigh ring: a multiple of 8 (the trunk ring has one and a half times as many). */
  readonly segments: number
  /** How far the gluteal fold lies under the crotch at its lowest, behind the middle of the thigh (the measures' crotch height less their gluteal fold height), metres. */
  readonly foldBelowCrotch: number
}

export type LowerTrunk = {
  /** Vertex positions in the pelvis node's frame (x, y, z). */
  readonly positions: Float32Array
  readonly indices: readonly number[]
  /** Per vertex, the share of the left hip's turn and of the right hip's it takes: at most one of them is not 0 (a vertex never takes the other side's hip), they sum to at most 1 (the pelvis takes the rest: all of it on the midplane). */
  readonly share: Float32Array
  /** Pairs (copy, source) of vertices: a cap's copy of its ring's vertex, which follows the source wherever the skinning moves it (the cap never parts from the ring). */
  readonly copies: readonly number[]
  /** The trunk rings (top to the split), for the checks that read sections. */
  readonly rings: readonly Ring[]
  /** The pelvis-node heights of the split and of the crotch (the saddle's lowest point, the thighs' crotch station). */
  readonly splitY: number
  readonly crotchY: number
  /** Indices of the vertices of each thigh's crotch ring, in the loft's order (k = 0 straight ahead, turning towards +x). */
  readonly crotchRings: { readonly L: readonly number[]; readonly R: readonly number[] }
  /** Per vertex, its thigh's side on a thigh ring below the split or on a knee-side cap (left +1, right -1), 0 elsewhere (the trunk, the split ring, the saddle). */
  readonly thighSide: Int8Array
  /** The measured rings (pelvis-node y; `side` for a thigh's, whose ring is the vertices of that side of the midline at that height). */
  readonly stations: readonly { readonly id: string; readonly y: number; readonly side?: 1 | -1 }[]
  /** The surface's columns, each from a thigh's crotch ring up through the step rings and (off the saddle) the trunk to the top ring: the order the skinning's fold must keep. */
  readonly columns: readonly (readonly number[])[]
  /** Every column of each thigh from its knee-side end up through the junction to the split ring, and on up the trunk off the saddle: the order the fold (rule 1b) keeps, the rigid thigh included. */
  readonly chains: readonly (readonly number[])[]
  /** The cage the surface is subdivided from (x, y, z per cage vertex, pelvis-node frame) and its size (trunk rows, rows under a thigh's first ring): pelvis-topology.ts. */
  readonly cage: Float64Array
  readonly cageRows: readonly [number, number]
}



const TAU = Math.PI * 2
/** At most this many Newton steps of the fit (each realizes the measured rows only); it stops at FIT_TOLERANCE, metres (the station check's tolerance is 0.5 mm). */
const FIT_PASSES = 6
const FIT_TOLERANCE = 1e-5
/**
 * The split ring this share of the hips-to-crotch drop under the hips. The junction column from F to its crotch-ring vertex is an S: its sharpest radius
 * is about the drop it has over twice the sine of its turn, so the split sits high (70 % of the drop above the crotch): child 3.6 cm for a 2.6 cm offset, a radius near 1.9 cm.
 */
const SPLIT_OF_DROP = 0.3
/**
 * Cage rings between the lowest measured level above the hips (the iliac crest) and the hips, each at this share of the way from the crest down. The front turns from the hips' section
 * to the crest's over those 14 cm and has to be at rest at the crest, so the rings crowd towards it: evenly spaced (thirds), the 4.8 cm between the crest and the ring under it left the
 * crest the one ring that turned the front (4.4 to 8.6 degrees per centimetre across it against 2.7 to 5.2 anywhere within 7 cm: the guard of mannequin-lower-trunk-shading). The
 * shares are the middle of a run of neighbours (0.26 to 0.30, 0.63 to 0.69) that keep every shading and surface guard of the package green; 0.24 and 0.32 do not.
 */
const BLEND_BELOW_CREST: readonly number[] = [0.28, 0.66]
const BLEND_RINGS = BLEND_BELOW_CREST.length
/**
 * The inguinal crease fades out over this share of its length at its upper end (the anterior hip bone): over the top quarter it turned the front of the thin and strong bodies faster
 * than the torso does anywhere (9.5 to 11 degrees per centimetre at its end against 7.8 to 10.4).
 */
const CREASE_TOP_FADE = 0.7
/** Spans of the junction column, first ring to crotch ring (the 4 subdivided rows would be 1.6 to 1.8 cm apart: no column turning at 1.5 to 2 cm radius reads as a turn at that spacing). */
const JUNCTION_SPANS = 8
/** Passes of averaging of the z of a junction column that was cut at its ends' front (see the junction). */
const ROUND_PASSES = 3
/**
 * The web (the saddle's lowest point) lies the larger of this and the gap between the thighs at the crotch ring above the crotch (the U under it is then a quarter circle). The cage keeps
 * the same gap: a thigh's cage vertex stays at least this far on its own side of the midplane, and each saddle vertex sits this far over its crotch-ring vertex (see `placeSaddle`).
 */
const WEB_LIFT = 0.001
/**
 * The F and B columns leave their vertex this far from the trunk column, towards their thigh (radians): the six edges at F cannot all be straight, and the guard reads a kink of
 * angle a at F as a radius of 7.5 mm / (2 sin(a / 2)): 15 degrees reads as 2.9 cm (the bound is 2 cm). The saddle columns between F and the first saddle vertex lean from the chain
 * (the saddle's midline) to across it in the same span, in the tangent plane at their vertex (x and the chain's direction both lie in it), so the two sides stay one smooth surface.
 */
const FB_TILT = (15 * Math.PI) / 180

/** Ratios of the drawing ported from pelvis.ts (same meaning, see there). */
const CLEFT_OF_DEPTH = 0.1
const CLEFT_HALF_OF_BREADTH = 0.08
const CLEFT_FADE_OF_TOP = 0.7
const SHAPE_CAP = 2.6
const FOLD_OF_THIGH_DEPTH = 0.012
const FOLD_LATERAL_RISE = 0.28
const FOLD_HALF_WIDTH = 0.5
/** The anterior superior iliac spine (the inguinal crease's upper end) is this share of the half bone breadth out, at the first torso level above the hips (the iliac crest): a share of the bone, not of the skin over it. */
const ASIS_OF_HALF_BREADTH = 0.72
const CREASE_OF_DEPTH = 0.05
const CREASE_WIDTH_OF_DEPTH = 0.12
/** The crease's reach in widths: its compact profile matches exp(-d^2) in depth and curvature at the centre. */
const CREASE_REACH = Math.sqrt(3)
const MIDLINE_BAND_OF_HIP = 1.6
/** How much of the midline's hold on a point a distance `x` from it the pelvis keeps (1 on the midline, 0 past the band): the share of the hips' turn a point takes is the rest of it. `hipX` is the hip joint's x. */
export const midlineHeldAt = (x: number, hipX: number): number => 1 - smooth(Math.abs(x) / (MIDLINE_BAND_OF_HIP * hipX))

type Topology = {
  /** The two levels: cage -> level 1, level 1 -> level 2 (applied in turn). */
  readonly levels: readonly [Stencil, Stencil]
  /** Final grids: the trunk (rows from the top, 4 MC columns), each thigh (rows from its first ring, 4 NC columns). */
  readonly trunk: readonly (readonly number[])[]
  readonly thighs: readonly [readonly (readonly number[])[], readonly (readonly number[])[]]
}

/** The stencils of a cage size, from the data the build step generated (scripts/gen-pelvis-stencils.ts); unpacked once per size. */
const topologies = new Map<string, Topology>()
const topologyOf = (rowsT: number, rowsL: number): Topology => {
  const key = topologyKey(rowsT, rowsL)
  const known = topologies.get(key)
  if (known) return known
  const data = PELVIS_STENCILS[key]
  if (!data) throw new RangeError(`no stencils for a lower trunk cage of ${rowsT} trunk rows and ${rowsL} thigh rows: add [${rowsT}, ${rowsL}] to PELVIS_CAGES in scripts/gen-pelvis-stencils.ts and run pnpm gen:pelvis-stencils`)
  const topology: Topology = { levels: [unpackStencil(data.levels[0]!), unpackStencil(data.levels[1]!)], trunk: data.trunk, thighs: [data.thighs[0]!, data.thighs[1]!] }
  topologies.set(key, topology)
  return topology
}

type Order = {
  /** Final vertex -> subdivided vertex (-1: a junction vertex, drawn by the junction curves). */
  readonly order: Int32Array
  readonly count: number
  readonly trunkRows: readonly (readonly number[])[]
  /** Each thigh's final rows: its first ring, the JUNCTION_SPANS - 1 junction rows, the crotch ring and the subdivided rows under it. */
  readonly thighRows: readonly (readonly (readonly number[])[])[]
  readonly saddleOut: readonly number[]
  /** 1 for the trunk's vertices and the saddle's (the cleft reads them), by final index. */
  readonly trunkSide: Uint8Array
  /** For a final vertex of the split row, its trunk column j; else -1. */
  readonly splitColumn: Int32Array
}
/** The final vertex order of a topology (topology only, so one per topology: the keys are the few cage sizes the bodies use; a WeakMap, it goes with the topology). */
const orders = new WeakMap<Topology, Order>()
const orderOf = (topo: Topology): Order => {
  const known = orders.get(topo)
  if (known) return known
  const order: number[] = []
  const outOf = new Map<number, number>()
  const take = (v: number): number => {
    let o = outOf.get(v)
    if (o === undefined) {
      o = order.length
      outOf.set(v, o)
      order.push(v)
    }
    return o
  }
  const n = topo.thighs[0]![0]!.length
  const crotchRow = 2 ** LEVELS
  const trunkRows = topo.trunk.map((row) => row.map(take))
  // per thigh: the first ring, the junction rows (new vertices, a block of n each), the crotch ring and the rows under it (blocks of n, consecutive: the checks read them so)
  const thighRows = topo.thighs.map((grid) => {
    const first = grid[0]!.map(take)
    const junction = Array.from({ length: JUNCTION_SPANS - 1 }, () => Array.from({ length: n }, () => order.push(-1) - 1))
    return [first, ...junction, ...grid.slice(crotchRow).map((row) => row.map(take))]
  })
  const split = trunkRows[trunkRows.length - 1]!
  const saddleOut = thighRows[0]![0]!.filter((o) => !split.includes(o))
  const trunkSide = new Uint8Array(order.length)
  for (const o of [...trunkRows.flat(), ...saddleOut]) trunkSide[o] = 1
  const splitColumn = new Int32Array(order.length).fill(-1)
  split.forEach((o, j) => (splitColumn[o] = j))
  const out: Order = { order: Int32Array.from(order), count: order.length, trunkRows, thighRows, saddleOut, trunkSide, splitColumn }
  orders.set(topo, out)
  return out
}
/**
 * Catmull-Rom along a column held in a flat buffer (x, y, z per point, m points), coordinate d at parameter t (0 .. m - 1), the ends extended in a line. No allocation: the build calls it
 * some ten thousand times (a version that allocated per call took most of 15 to 19 ms).
 */
const crAt = (buf: Float64Array, m: number, t: number, d: number): number => {
  const last = m - 1
  const i = Math.max(0, Math.min(last - 1, Math.floor(t)))
  const u = t - i
  const b = buf[i * 3 + d]!
  const c = buf[(i + 1) * 3 + d]!
  const a = i - 1 < 0 ? 2 * b - c : buf[(i - 1) * 3 + d]!
  const e = i + 2 > last ? 2 * c - b : buf[(i + 2) * 3 + d]!
  return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - e) * u * u + (3 * b - a - 3 * c + e) * u * u * u)
}

/** The parameter near `guess` (within one span either side) where the column is at height y: the bracketing span of the points, then 16 bisections of the cubic; undefined if none. */
const atHeight = (buf: Float64Array, m: number, y: number, guess: number): number | undefined => {
  let best: number | undefined
  const from = Math.max(0, Math.floor(guess) - 1)
  const to = Math.min(m - 2, Math.floor(guess) + 1)
  for (let j = from; j <= to; j++) {
    let a = j
    let b = j + 1
    let fa = crAt(buf, m, a, 1) - y
    const fb = crAt(buf, m, b, 1) - y
    if (fa * fb > 0) continue
    for (let it = 0; it < 16; it++) {
      const mid = (a + b) / 2
      const fm = crAt(buf, m, mid, 1) - y
      if (fa * fm <= 0) b = mid
      else [a, fa] = [mid, fm]
    }
    const t = (a + b) / 2
    if (best === undefined || Math.abs(t - guess) < Math.abs(best - guess)) best = t
  }
  return best
}

/** Gaussian elimination with partial pivoting of the dense n x n system A x = b (A row-major, overwritten); a singular column leaves its unknown at 0. */
const solveDense = (A: Float64Array, b: Float64Array, n: number): Float64Array => {
  const x = new Float64Array(n)
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r * n + c]!) > Math.abs(A[p * n + c]!)) p = r
    if (Math.abs(A[p * n + c]!) < 1e-14) continue
    if (p !== c) {
      for (let k = 0; k < n; k++) [A[c * n + k], A[p * n + k]] = [A[p * n + k]!, A[c * n + k]!]
      ;[b[c], b[p]] = [b[p]!, b[c]!]
    }
    for (let r = c + 1; r < n; r++) {
      const f = A[r * n + c]! / A[c * n + c]!
      if (f === 0) continue
      for (let k = c; k < n; k++) A[r * n + k] = A[r * n + k]! - f * A[c * n + k]!
      b[r] = b[r]! - f * b[c]!
    }
  }
  for (let c = n - 1; c >= 0; c--) {
    if (Math.abs(A[c * n + c]!) < 1e-14) continue
    let s = b[c]!
    for (let k = c + 1; k < n; k++) s -= A[c * n + k]! * x[k]!
    x[c] = s / A[c * n + c]!
  }
  return x
}

/**
 * One circular arc from p (leaving along the unit tangent t) to e, as the function of its length: writes the point at length s into out[at .. at + 2]. A straight segment when e is
 * on the tangent line.
 */
type Arc = { readonly length: number; readonly point: (s: number, out: Float64Array, at: number) => void }
const arcOf = (p: readonly number[], t: readonly number[], e: readonly number[]): Arc => {
  const c = [e[0]! - p[0]!, e[1]! - p[1]!, e[2]! - p[2]!]
  const along = c[0]! * t[0]! + c[1]! * t[1]! + c[2]! * t[2]!
  const nv = [c[0]! - along * t[0]!, c[1]! - along * t[1]!, c[2]! - along * t[2]!]
  const across = Math.hypot(nv[0]!, nv[1]!, nv[2]!)
  const chord = Math.hypot(c[0]!, c[1]!, c[2]!)
  if (across < 1e-9 * Math.max(chord, 1e-9)) {
    return { length: chord, point: (s, out, at) => { for (let d = 0; d < 3; d++) out[at + d] = p[d]! + (c[d]! * s) / (chord || 1) } }
  }
  const nu = nv.map((v) => v / across)
  const radius = (chord * chord) / (2 * across)
  const angle = 2 * Math.atan2(across, along)
  return {
    length: radius * angle,
    point: (s, out, at) => {
      const phi = s / radius
      const a = radius * Math.sin(phi)
      const b = radius * (1 - Math.cos(phi))
      for (let d = 0; d < 3; d++) out[at + d] = p[d]! + a * t[d]! + b * nu[d]!
    },
  }
}

/**
 * The biarc from p0 (unit tangent t0) to p1 (arriving along unit t1) with equal tangent legs d: the meeting point is the middle of q0 = p0 + d t0 and q1 = p1 - d t1, |q1 - q0| = 2d
 * (Bolton 1975; the equal-leg choice gives the two equal arcs of a symmetric S). Writes `count` points at equal lengths strictly between the ends into out.
 */
const biarc = (p0: readonly number[], t0: readonly number[], p1: readonly number[], t1: readonly number[], count: number, out: Float64Array): void => {
  const v = [p1[0]! - p0[0]!, p1[1]! - p0[1]!, p1[2]! - p0[2]!]
  const t = [t0[0]! + t1[0]!, t0[1]! + t1[1]!, t0[2]! + t1[2]!]
  const vt = v[0]! * t[0]! + v[1]! * t[1]! + v[2]! * t[2]!
  const vv = v[0]! * v[0]! + v[1]! * v[1]! + v[2]! * v[2]!
  const A = 2 * (t0[0]! * t1[0]! + t0[1]! * t1[1]! + t0[2]! * t1[2]!) - 2
  const d = Math.abs(A) < 1e-9 ? vv / (2 * Math.max(vt, 1e-12)) : (vt - Math.sqrt(Math.max(0, vt * vt - A * vv))) / A
  const q0 = [p0[0]! + d * t0[0]!, p0[1]! + d * t0[1]!, p0[2]! + d * t0[2]!]
  const q1 = [p1[0]! - d * t1[0]!, p1[1]! - d * t1[1]!, p1[2]! - d * t1[2]!]
  const m = [(q0[0]! + q1[0]!) / 2, (q0[1]! + q1[1]!) / 2, (q0[2]! + q1[2]!) / 2]
  const span = Math.hypot(q1[0]! - q0[0]!, q1[1]! - q0[1]!, q1[2]! - q0[2]!) || 1
  const tm = [(q1[0]! - q0[0]!) / span, (q1[1]! - q0[1]!) / span, (q1[2]! - q0[2]!) / span]
  const first = arcOf(p0, t0, m)
  const second = arcOf(m, tm, p1)
  const total = first.length + second.length
  for (let i = 1; i <= count; i++) {
    const s = (i / (count + 1)) * total
    if (s <= first.length) first.point(s, out, (i - 1) * 3)
    else second.point(s - first.length, out, (i - 1) * 3)
  }
}

/**
 * The quintic Hermite curve from p0 to p1 with first derivatives v0, v1 and second derivatives a0, a1 at its ends (so it meets the curves on either side in position, tangent and
 * curvature), written into out at the shares `at` of its length (each strictly between 0 and 1): its length read on SAMPLES chords.
 */
const QUINTIC_SAMPLES = 64
const quintic = (p0: readonly number[], v0: readonly number[], a0: readonly number[], p1: readonly number[], v1: readonly number[], a1: readonly number[], at: readonly number[], out: Float64Array): void => {
  const point = (u: number, d: number): number => {
    const u2 = u * u
    const u3 = u2 * u
    const u4 = u3 * u
    const u5 = u4 * u
    return (
      (1 - 10 * u3 + 15 * u4 - 6 * u5) * p0[d]! +
      (u - 6 * u3 + 8 * u4 - 3 * u5) * v0[d]! +
      (0.5 * u2 - 1.5 * u3 + 1.5 * u4 - 0.5 * u5) * a0[d]! +
      (0.5 * u3 - u4 + 0.5 * u5) * a1[d]! +
      (-4 * u3 + 7 * u4 - 3 * u5) * v1[d]! +
      (10 * u3 - 15 * u4 + 6 * u5) * p1[d]!
    )
  }
  const cum = new Float64Array(QUINTIC_SAMPLES + 1)
  for (let i = 1; i <= QUINTIC_SAMPLES; i++) {
    const [u, w] = [(i - 1) / QUINTIC_SAMPLES, i / QUINTIC_SAMPLES]
    cum[i] = cum[i - 1]! + Math.hypot(point(w, 0) - point(u, 0), point(w, 1) - point(u, 1), point(w, 2) - point(u, 2))
  }
  let i = 1
  at.forEach((share, k) => {
    const target = share * cum[QUINTIC_SAMPLES]!
    while (i < QUINTIC_SAMPLES && cum[i]! < target) i++
    const u = (i - 1 + (target - cum[i - 1]!) / Math.max(cum[i]! - cum[i - 1]!, 1e-12)) / QUINTIC_SAMPLES
    for (let d = 0; d < 3; d++) out[k * 3 + d] = point(u, d)
  })
}

/** The curvature vector (1/m, towards the centre) of the polyline a, b, c at b: the second derivative by arc length, less its part along the tangent. */
const curvatureAt = (a: readonly number[], b: readonly number[], c: readonly number[]): number[] => {
  const h1 = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!) || 1e-12
  const h2 = Math.hypot(c[0]! - b[0]!, c[1]! - b[1]!, c[2]! - b[2]!) || 1e-12
  const k = [0, 1, 2].map((d) => (2 * ((c[d]! - b[d]!) / h2 - (b[d]! - a[d]!) / h1)) / (h1 + h2))
  const t = [0, 1, 2].map((d) => c[d]! - a[d]!)
  const tl = Math.hypot(t[0]!, t[1]!, t[2]!) || 1
  const along = (k[0]! * t[0]! + k[1]! * t[1]! + k[2]! * t[2]!) / tl
  return [0, 1, 2].map((d) => k[d]! - (along * t[d]!) / tl)
}

/** The geometric ratio r of `count` spans whose sum is `total`, the first being `first` times r ** `from` (bisection). */
const ratioOf = (first: number, count: number, total: number, from = 0): number => {
  const sum = (r: number): number => {
    let s = 0
    for (let i = 0; i < count; i++) s += first * r ** (from + i)
    return s
  }
  let [lo, hi] = [0.2, 5]
  for (let it = 0; it < 60; it++) {
    const mid = (lo + hi) / 2
    if (sum(mid) < total) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

export const lowerTrunk = (spec: LowerTrunkSpec): LowerTrunk => {
  const n = spec.segments
  if (n !== NC * 2 ** LEVELS) throw new RangeError(`segments ${n} must be ${NC * 2 ** LEVELS} (the cage's ${NC} subdivided ${LEVELS} times)`)
  const [hx, hy, hz] = spec.hip
  const crotchRing = spec.thighRings[0]!
  const crotchY = hy + crotchRing.y
  const hipsY = spec.hipsY
  const hips = spec.trunkAt(hipsY)
  const above = spec.levels.filter((l) => l.y > hipsY + 1e-9 && l.y < spec.top - 1e-9).sort((a, b) => b.y - a.y)
  const blendTop = Math.min(spec.top, ...above.map((l) => l.y))
  const splitCageY = hipsY - SPLIT_OF_DROP * (hipsY - crotchY)
  const blends = BLEND_BELOW_CREST.map((u) => blendTop - u * (blendTop - hipsY))
  const trunkYs = [spec.top, ...above.map((l) => l.y), ...blends, hipsY, splitCageY]
  const trunkIds: (string | undefined)[] = [undefined, ...above.map((l) => l.id), ...blends.map(() => undefined), 'torso.hips', undefined]
  const rowsT = trunkYs.length
  const hipsRing = rowsT - 2
  // the thigh's cage rings below its first ring: the crotch (proximal), mid, half way to distal, the knee-side end. The distal station is a subdivided row slid onto its height
  const stationRing = (id: string): Ring => spec.thighRings.find((r) => r.station?.endsWith(id))!
  const mid = stationRing('.mid')
  const distal = stationRing('.distal')
  const end = spec.thighRings[spec.thighRings.length - 1]!
  const between = spec.thighRings.reduce((a, r) => (Math.abs(r.y - (mid.y + distal.y) / 2) < Math.abs(a.y - (mid.y + distal.y) / 2) ? r : a))
  const thighCage: readonly Ring[] = [crotchRing, mid, between, end]
  const rowsL = thighCage.length
  const topo = topologyOf(rowsT, rowsL)
  const layout = cageLayout(rowsT, rowsL)
  const innerGap = hx + (crotchRing.cx ?? 0) - crotchRing.breadth / 2
  const webLift = Math.max(WEB_LIFT, innerGap)

  // ---- the trunk's section at a height (pelvis.ts's trunkOutline without the cleft, which is a relief added after the subdivision)
  const thighBack = crotchRing.depth / 2 - hz - (crotchRing.cz ?? 0)
  // the buttock rounds in under the hips down to the thigh's back at the crotch ring, so the split ring is on its convex round. It reached the thigh's back at the split (by 0.7 at most):
  // the cage then turned in at the split ring and straight down to the crotch ring, and the junction drew that turn as a dent in every body just under the split (child 1.4 mm at 20 mm over
  // the crotch, in the gluteal fold guard's window; adults 0.3 to 0.8 mm)
  const buttockRound = Math.max(0, 1 - thighBack / hips.back)
  const thighFront = hz + (crotchRing.cz ?? 0) + crotchRing.depth / 2
  const section = (y: number): Ring & { readonly front: number; readonly back: number } => {
    const over = y >= hipsY
    const w = over ? smoother((y - hipsY) / (blendTop - hipsY)) : 0
    const here = spec.trunkAt(Math.max(y, hipsY))
    const lerp = (a: number, b: number): number => a + (b - a) * w
    const front = lerp(hips.front, here.front) + (over ? 0 : (thighFront - hips.front) * smooth((hipsY - y) / (hipsY - splitCageY)))
    const back = lerp(hips.back, here.back) * (over ? 1 : 1 - buttockRound * ((hipsY - y) / (hipsY - crotchY)) ** 2)
    return { y, breadth: lerp(hips.breadth, here.breadth), depth: front + back, cz: (front - back) / 2, shape: lerp(Math.min(hips.shape, SHAPE_CAP), here.shape), frontPower: lerp(hips.shape, here.shape), front, back }
  }
  /** MC points of the section at y: each quarter at equal steps of length, so the extremes (front, side, back) are cage vertices; j = 0 the front midline, turning towards +x. */
  const sectionPoints = (y: number): [number, number][] => {
    const ring = section(y)
    const quarter = MC / 4
    const half: [number, number][] = []
    for (let q = 0; q < 2; q++) {
      const fine = 96
      const pts = Array.from({ length: fine + 1 }, (_, i) => ringPoint(ring, ((q + i / fine) * Math.PI) / 2))
      const cum = [0]
      for (let i = 1; i <= fine; i++) cum.push(cum[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]))
      for (let s = 0; s < quarter; s++) {
        const target = (s / quarter) * cum[fine]!
        let i = 0
        while (i < fine - 1 && cum[i + 1]! < target) i++
        const t = (target - cum[i]!) / (cum[i + 1]! - cum[i]! || 1)
        half.push([pts[i]![0] + (pts[i + 1]![0] - pts[i]![0]) * t, pts[i]![1] + (pts[i + 1]![1] - pts[i]![1]) * t])
      }
    }
    half.push(ringPoint(ring, Math.PI))
    half[0] = [0, half[0]![1]]
    half[MC / 2] = [0, half[MC / 2]![1]]
    return [...half, ...half.slice(1, MC / 2).reverse().map(([x, z]): [number, number] => [-x, z])]
  }
  const thighPoint = (side: 1 | -1, k: number, ring: Ring): [number, number, number] => {
    const [x, z] = ringPoint(ring, side * (k / NC) * TAU)
    return [side * (hx + x), hy + ring.y, hz + z]
  }

  // ---- the cage
  const cage = new Float64Array(layout.count * 3)
  const put = (v: number, p: readonly number[]): void => {
    cage[v * 3] = p[0]!
    cage[v * 3 + 1] = p[1]!
    cage[v * 3 + 2] = p[2]!
  }
  trunkYs.forEach((y, r) => sectionPoints(y).forEach(([x, z], j) => put(layout.T(r, j), [x, y, z])))
  // the saddle's vertices are placed from the thighs' crotch rings (placeSaddle, after the thighs' cage rings)
  thighCage.forEach((ring, i) => {
    for (let k = 0; k < NC; k++) {
      put(layout.L(0, i + 1, k), thighPoint(1, k, ring))
      put(layout.L(1, i + 1, k), thighPoint(-1, k, ring))
    }
  })

  const { order, count, trunkRows, thighRows, trunkSide, splitColumn } = orderOf(topo)
  const crotchRow = 2 ** LEVELS
  const J = JUNCTION_SPANS
  const finalRow = (i: number): number => i * 2 ** LEVELS
  /** The final row of a subdivided thigh row at or under the crotch ring. */
  const outRow = (i: number): number => J + i - crotchRow
  const ccRows = topo.thighs
  const [level1, level2] = topo.levels
  const l1 = new Float64Array(level1.count * 3)
  const raw = new Float64Array(level2.count * 3)
  const pos = new Float64Array(count * 3)
  const stationRowsT = trunkIds.map((id, r) => (id || r === 0 ? r : -1)).filter((r) => r >= 0)
  // the rings fitted to the section but measuring nothing: the blend rings between the lowest level and the hips
  const shapedRowsT = blends.map((_, i) => hipsRing - BLEND_RINGS + i)
  const rowY = (rows: readonly number[], from: Float64Array): number => {
    let s = 0
    for (const o of rows) s += from[o * 3 + 1]!
    return s / rows.length
  }
  const cleftDepth = CLEFT_OF_DEPTH * (hips.front + hips.back)
  const cleftHalf = CLEFT_HALF_OF_BREADTH * hips.breadth
  const cleftTop = hipsY + CLEFT_FADE_OF_TOP * (spec.lumbarY - hipsY)
  // the spine is bone: on the skin's breadth (bicristal plus the tissue over the crest, since the crest station has the skin's) it stood 0.72 of the tissue further out (17 mm on full_f),
  // and the crease's flank came to half the hips' half breadth, where g2 reads the front's azimuth (full_f 10.3 -> 5.9 degrees against the superellipse's 7.4)
  const asis = { x: ASIS_OF_HALF_BREADTH * (spec.trunkAt(blendTop).bone / 2), y: blendTop }
  const creaseDepth = CREASE_OF_DEPTH * (hips.front + hips.back)
  const creaseWidth = CREASE_WIDTH_OF_DEPTH * (hips.front + hips.back)
  const thighCentreX = hx + (crotchRing.cx ?? 0)
  /** Subdivided positions of the raw (level 2) vertices `list` only: level 1 whole (a quarter of the vertices), then the rows of level 2 asked for. */
  const subdivide = (list: Iterable<number>): void => {
    applyStencil(level1, cage, l1)
    const { offsets, sources, weights } = level2
    for (const r of list) {
      let x = 0
      let y = 0
      let z = 0
      for (let i = offsets[r]!; i < offsets[r + 1]!; i++) {
        const s = sources[i]! * 3
        const w = weights[i]!
        x += w * l1[s]!
        y += w * l1[s + 1]!
        z += w * l1[s + 2]!
      }
      raw[r * 3] = x
      raw[r * 3 + 1] = y
      raw[r * 3 + 2] = z
    }
  }
  const fromRaw = (o: number): void => {
    const r = order[o]!
    pos[o * 3] = raw[r * 3]!
    pos[o * 3 + 1] = raw[r * 3 + 1]!
    pos[o * 3 + 2] = raw[r * 3 + 2]!
  }
  // the subdivided row that carries the distal station: of the rows between the last two cage rings, the one nearest its height on the cage as built
  const rawRowY = (i: number): number => ccRows[0]![i]!.reduce((s, r) => s + raw[r * 3 + 1]!, 0) / n
  subdivide(ccRows[0]!.slice(finalRow(rowsL - 1), finalRow(rowsL) + 1).flat())
  const distalRow = (() => {
    let best = finalRow(rowsL - 1) + 1
    for (let i = finalRow(rowsL - 1) + 1; i < finalRow(rowsL); i++) if (Math.abs(rawRowY(i) - (hy + distal.y)) < Math.abs(rawRowY(best) - (hy + distal.y))) best = i
    return best
  })()
  const lastRow = ccRows[0]!.length - 1
  const sections = new Map<number, ReturnType<typeof section>>()
  const sectionAt = (y: number): ReturnType<typeof section> => {
    let s = sections.get(y)
    if (!s) {
      s = section(y)
      sections.set(y, s)
    }
    return s
  }
  /** The reliefs of one vertex, in z only (the rows stay flat): the gluteal cleft (deepest at the hips, fading into the sacrum above and into the saddle below), the inguinal crease. */
  const relief = (o: number): void => {
    const x = pos[o * 3]!
    const y = pos[o * 3 + 1]!
    const z = pos[o * 3 + 2]!
    let dz = 0
    if (spec.longCleft) {
      // Continue the midline across the branching rows, tapering toward
      // the saddle instead of closing the groove at the top of the thighs.
      const width = 0.84 * cleftHalf
      const drop = hipsY - crotchY
      const lower = smooth((y - crotchY - 0.07 * drop) / (0.66 * drop))
      const upper = smooth((cleftTop - y) / (cleftTop - hipsY))
      const rear = smooth((hz - z) / (0.55 * hips.back))
      dz += 0.91 * cleftDepth * lower * upper * rear * Math.max(0, 1 - (x / width) ** 2) ** 2
    } else if (trunkSide[o] === 1) {
      const s = sectionAt(y)
      const depthHere = y >= hipsY ? (y >= cleftTop ? 0 : 1 - smooth((y - hipsY) / (cleftTop - hipsY))) : smooth((y - splitCageY) / (hipsY - splitCageY))
      const behind = smooth(-2 * ((z - (s.cz ?? 0)) / (s.depth / 2)))
      dz += cleftDepth * depthHere * behind * Math.max(0, 1 - (x / cleftHalf) ** 2) ** 2
    }
    if (y > crotchY && y < asis.y) {
      const u = (y - crotchY) / (asis.y - crotchY)
      const d = (Math.abs(x) - u * asis.x) / creaseWidth
      const front = smooth((z - hz) / (0.25 * (hips.front + hips.back)))
      // a compact C2 profile, (1 - (d / r)^2)^3 with r = sqrt(3) widths (same depth, same curvature at its centre as pelvis.ts's exp(-d^2)), nothing past r. The Gaussian's
      // tail sloped the front up to two widths out: it alone made g2 red on full_f and thin_m, the band of g1 on thin_m and the fold under F on thin_f (probe: crease off, all green)
      const t = (d * d) / CREASE_REACH ** 2
      const profile = t < 1 ? (1 - t) ** 3 : 0
      dz -= creaseDepth * profile * smooth(Math.abs(x) / creaseWidth) * front * smooth(u / 0.25) * (1 - smooth((u - (1 - CREASE_TOP_FADE)) / CREASE_TOP_FADE))
    }
    pos[o * 3 + 2] = z + dz
  }
  const column = new Float64Array(ccRows[0]!.length * 3)
  /** The height a subdivided thigh row at or under the crotch ring is put on (the crotch ring and the stations at theirs, the cage rings at theirs, the others at their row's mean). */
  const graded: number[] = []
  const heightOf = (i: number, rows: readonly (readonly number[])[]): number => {
    if (i === crotchRow) return crotchY
    if (graded.length > 0 && i > crotchRow && i < finalRow(2)) return graded[i - crotchRow - 1]!
    if (i === distalRow) return hy + distal.y
    if (i % 2 ** LEVELS === 0) return hy + thighCage[i / 2 ** LEVELS - 1]!.y
    return rows[i]!.reduce((s, r) => s + raw[r * 3 + 1]!, 0) / n
  }
  /** Slides the subdivided thigh rows `which` (at or under the crotch ring) of thigh h along their columns onto their heights, writing the final vertices. Reads ccRows[from .. to]. */
  const slide = (h: number, which: readonly number[], from: number, to: number): void => {
    const rows = ccRows[h]!
    const m = to - from + 1
    const heights = which.map((i) => heightOf(i, rows))
    for (let k = 0; k < n; k++) {
      for (let i = from; i <= to; i++) {
        const r = rows[i]![k]!
        column[(i - from) * 3] = raw[r * 3]!
        column[(i - from) * 3 + 1] = raw[r * 3 + 1]!
        column[(i - from) * 3 + 2] = raw[r * 3 + 2]!
      }
      which.forEach((i, w) => {
        const t = atHeight(column, m, heights[w]!, i - from) ?? i - from
        const o = thighRows[h]![outRow(i)]![k]!
        pos[o * 3] = crAt(column, m, t, 0)
        pos[o * 3 + 1] = heights[w]!
        pos[o * 3 + 2] = crAt(column, m, t, 2)
      })
    }
  }
  /** The trunk rows down to the hips at one height each (the measured ones exactly theirs). */
  const flattenTrunk = (rows: readonly number[]): void => {
    for (const r of rows) {
      const cageRow = r % 2 ** LEVELS === 0 ? r / 2 ** LEVELS : -1
      const y = stationRowsT.includes(cageRow) && cageRow > 0 ? trunkYs[cageRow]! : rowY(trunkRows[r]!, pos)
      for (const o of trunkRows[r]!) pos[o * 3 + 1] = y
    }
  }

  /**
   * The gluteal fold on the split columns (pelvis.ts, ported): a dent in z, a field of the height's share of the junction (0 at the split, 1 at the crotch ring) behind the thigh, centred
   * behind the thigh's centre at the measured fold height (`foldBelowCrotch` under the crotch: Hsiao 2003) and FOLD_LATERAL_RISE of the junction higher at its sides (declared). It
   * spans the crotch ring, so it goes on into the thigh's rows under it, the crotch ring's included (the fit measures that ring with it). Centred above the crotch ring (0.78 of the
   * junction, about 1.8 cm over the crotch on the surface, where the source has it 1.3 to 2.1 cm under), its lower flank was the steepest turn of the band at the crotch ring. Put on the junction rows only, it stopped at the crotch ring at two thirds of its depth: a step of 2 to 3 mm the light
   * drew across the back of the thigh (turning 10 to 27 degrees per centimetre there against 1.3 to 2 on the rest of the thigh).
   */
  const foldAt = (h: number, k: number, o: number): number => {
    const rows = thighRows[h]!
    if (splitColumn[rows[0]![k]!]! < 0) return 0
    const side = h === 0 ? 1 : -1
    const t = (splitCageY - pos[o * 3 + 1]!) / (splitCageY - crotchY)
    const behind = Math.max(0, -Math.cos((k / n) * TAU))
    const lateral = Math.max(-1, Math.min(1, (side * pos[rows[J]![k]! * 3]! - thighCentreX) / (crotchRing.breadth / 2)))
    const at = 1 + spec.foldBelowCrotch / (splitCageY - crotchY) - FOLD_LATERAL_RISE * lateral * lateral
    const bump = Math.max(0, 1 - ((t - at) / FOLD_HALF_WIDTH) ** 2) ** 2
    return FOLD_OF_THIGH_DEPTH * crotchRing.depth * behind * behind * bump
  }

  // ---- the fit (Newton on the exact linear map, 3 to 5 passes: fixed-point passes took 6 to 8, each subdividing the whole mesh). The subdivision is linear in the cage, so every measured extreme (the row's widest,
  // front-most... vertex) and every row's mean height is a fixed weighted sum of cage vertices: its stencil row. Each measured cage ring moves by an affine (scale about its centre in
  // x and in z, shift in x, z, y); the Jacobian of the measures in those parameters is read straight from the stencil rows of the extremes, and the small dense systems (x, z and y
  // apart: the affine does not mix them) are solved at once. The cleft and the slide of the thigh rows are the only non-linear parts and are small: 3 or 4 steps reach 0.01 mm.
  // Each step subdivides only the measured rows (the trunk's, the left thigh's crotch, mid and distal rows and the column stretches the slides read).
  // `breadthOnly`: a ring held only to its breadth (its depth, centre and height are the subdivision's): the split ring
  type Target = { readonly rows: readonly number[]; readonly cage: readonly number[]; readonly y: number; readonly breadth: number; readonly depth: number; readonly cx: number; readonly cz: number; readonly flatY: boolean; readonly thigh: boolean; readonly breadthOnly?: boolean }
  const targets: Target[] = []
  for (const r of [...stationRowsT, ...shapedRowsT]) {
    const s = section(trunkYs[r]!)
    targets.push({ rows: trunkRows[finalRow(r)]!, cage: Array.from({ length: MC }, (_, j) => layout.T(r, j)), y: trunkYs[r]!, breadth: s.breadth, depth: s.depth, cx: 0, cz: s.cz ?? 0, flatY: r > 0, thigh: false })
  }
  // the split ring measures nothing, but the frontal outline passes it between rings held to their breadth (the hips, the thighs' crotch and mid rings): left to the subdivision it fell
  // 1.5 to 2.2 mm inside them, the one notch of the side of the hip seen from the front (boneco/silhueta/estacoes.md). It is held to the outline there: the monotone curve through the
  // outer edges of those rings (the hips' half breadth, the thighs' outer edges), the curve the measures keep from widening again under the hips
  {
    const r = rowsT - 1
    const s = section(trunkYs[r]!)
    const outer = (ring: Ring): number => hx + (ring.cx ?? 0) + ring.breadth / 2
    const outline = monotone([hy + mid.y, crotchY, hipsY], [outer(mid), outer(crotchRing), hips.breadth / 2])
    targets.push({ rows: trunkRows[finalRow(r)]!, cage: Array.from({ length: MC }, (_, j) => layout.T(r, j)), y: trunkYs[r]!, breadth: 2 * outline(trunkYs[r]!), depth: s.depth, cx: 0, cz: s.cz ?? 0, flatY: false, thigh: false, breadthOnly: true })
  }
  const thighTarget = (ring: Ring, row: number, cageRing: number, flatY: boolean): Target => ({ rows: thighRows[0]![outRow(row)]!, cage: Array.from({ length: NC }, (_, k) => layout.L(0, cageRing, k)), y: hy + ring.y, breadth: ring.breadth, depth: ring.depth, cx: hx + (ring.cx ?? 0), cz: hz + (ring.cz ?? 0), flatY, thigh: true })
  targets.push(thighTarget(crotchRing, crotchRow, 1, true), thighTarget(mid, finalRow(2), 2, true), thighTarget(distal, distalRow, rowsL, false))
  const mirror = (): void => {
    for (let i = 1; i <= rowsL; i++) {
      for (let k = 0; k < NC; k++) {
        const l = layout.L(0, i, k)
        const r = layout.L(1, i, (NC - k) % NC)
        if (i === 1 && cage[l * 3]! < webLift) cage[l * 3] = webLift
        cage[r * 3] = -cage[l * 3]!
        cage[r * 3 + 1] = cage[l * 3 + 1]!
        cage[r * 3 + 2] = cage[l * 3 + 2]!
      }
    }
  }
  /**
   * The rest cage must not cross itself, or its subdivision and limit surface cross too (spec 027, boneco/LEIA.md round 12: 5 to 85 crossing triangle pairs of the level-2 surface and 6 to 73 of the
   * limit surface in 7 of the 9 bodies, at the midline under the crotch, and the saddle's quads folded 98 to 167 degrees in all 9). Two causes, both in the cage: the fit inflates each
   * thigh's cage ring so that its subdivision reaches the measured section, and where the thighs touch (the gap under 1 mm) the inner cage vertices went past the midplane into the other
   * thigh's (x -0.24 to -0.45 cm); and the web was fitted down to the crotch through the saddle's middle cage vertex, which went 2.8 to 3.8 cm under the crotch ring's cage vertices it is
   * joined to, so the quads between them stood upside down. Now a thigh's crotch-ring cage stays on its own side (`mirror`; where the thighs press together the drawn crotch
   * section flattens on its inner side: 0.8 to 2.2 mm narrower in 7 of the 9 bodies, its depth and girth kept, the flat side adding 2.4 to 4 mm of girth, so no depth is added), the web is no longer fitted down through the saddle, and each saddle vertex is placed as the build draws the chain (over its own crotch-ring vertex, the gap above it): the U is the cage's own.
   */
  const placeSaddle = (): void => {
    for (let s = 0; s < SADDLE; s++) {
      const ring = layout.L(0, 1, NC - 2 - s)
      cage[layout.saddle(s) * 3] = 0
      cage[layout.saddle(s) * 3 + 1] = cage[ring * 3 + 1]! + webLift
      cage[layout.saddle(s) * 3 + 2] = cage[ring * 3 + 2]!
    }
  }
  mirror()
  placeSaddle()
  const trunkTargetRows = targets.filter((t) => !t.thigh).flatMap((t) => t.rows)
  const fitRaw = new Set<number>()
  for (const o of trunkTargetRows) fitRaw.add(order[o]!)
  ccRows[0]!.forEach((row, i) => {
    if (i <= crotchRow + 2 || i === finalRow(2) || Math.abs(i - distalRow) <= 2) for (const r of row) fitRaw.add(r)
  })
  const fitList = [...fitRaw]
  const flatTrunkRows = Array.from({ length: finalRow(hipsRing) + 1 }, (_, r) => r)
  const targetTrunkRows = [...stationRowsT, ...shapedRowsT].map(finalRow)
  // which target ring each cage vertex belongs to (-1: none)
  const ringOf = new Int32Array(layout.count).fill(-1)
  targets.forEach((t, i) => {
    for (const v of t.cage) ringOf[v] = i
  })
  const T = targets.length
  const residuals: number[] = []
  /** Adds the stencil row of raw vertex r, times scale, per target ring: sum w (into w1), sum w (c - centre) for coordinate d (into wc). */
  const accumulate = (r: number, scale: number, d: number, w1: Float64Array, wc: Float64Array): void => {
    // the level-2 row composed with the level-1 rows it reads: the weights of r on the cage
    for (let i = level2.offsets[r]!; i < level2.offsets[r + 1]!; i++) {
      const s = level2.sources[i]!
      const w2 = level2.weights[i]! * scale
      for (let q = level1.offsets[s]!; q < level1.offsets[s + 1]!; q++) {
        const v = level1.sources[q]!
        const w = level1.weights[q]! * w2
        const t = ringOf[v]!
        if (t < 0) continue
        w1[t] = w1[t]! + w
        const centre = d === 0 ? targets[t]!.cx : targets[t]!.cz
        wc[t] = wc[t]! + w * (cage[v * 3 + d]! - centre)
      }
    }
  }
  for (let pass = 0; ; pass++) {
    subdivide(fitList)
    for (const o of trunkTargetRows) fromRaw(o)
    flattenTrunk(targetTrunkRows)
    for (const o of trunkTargetRows) relief(o)
    slide(0, [crotchRow], crotchRow, crotchRow + 2)
    thighRows[0]![J]!.forEach((o, k) => (pos[o * 3 + 2] = pos[o * 3 + 2]! + foldAt(0, k, o)))
    for (const o of thighRows[0]![outRow(finalRow(2))]!) fromRaw(o)
    slide(0, [distalRow], distalRow - 2, Math.min(lastRow, distalRow + 2))
    const ext = targets.map((t) => {
      let x0 = t.rows[0]!
      let x1 = x0
      let z0 = x0
      let z1 = x0
      for (const o of t.rows) {
        if (pos[o * 3]! < pos[x0 * 3]!) x0 = o
        if (pos[o * 3]! > pos[x1 * 3]!) x1 = o
        if (pos[o * 3 + 2]! < pos[z0 * 3 + 2]!) z0 = o
        if (pos[o * 3 + 2]! > pos[z1 * 3 + 2]!) z1 = o
      }
      const rawY = t.rows.reduce((s, o) => s + raw[order[o]! * 3 + 1]!, 0) / t.rows.length
      return { x0, x1, z0, z1, rawY }
    })
    const errors = targets.map((t, i) => {
      const { x0, x1, z0, z1, rawY } = ext[i]!
      return Math.max(Math.abs(pos[x1 * 3]! - pos[x0 * 3]! - t.breadth), t.breadthOnly ? 0 : Math.abs(pos[z1 * 3 + 2]! - pos[z0 * 3 + 2]! - t.depth), t.flatY ? Math.abs(rawY - t.y) : 0)
    })
    residuals.push(Math.max(...errors))
    if (residuals[pass]! < FIT_TOLERANCE || pass === FIT_PASSES) break
    // x: unknowns a_t (scale) for every ring, s_t (shift) for the thigh rings; equations breadth_t and, for the thighs, centre_t
    // z: scale and shift for every ring, equations depth_t and centre_t; y: a shift per flatY ring, equations each flatY row's mean height
    const w1 = new Float64Array(T)
    const wc = new Float64Array(T)
    const shiftX = targets.map((t, i) => (t.thigh ? T + targets.slice(0, i).filter((u) => u.thigh).length : -1))
    const nx = T + targets.filter((t) => t.thigh).length
    const Ax = new Float64Array(nx * nx)
    const bx = new Float64Array(nx)
    const Az = new Float64Array(4 * T * T)
    const bz = new Float64Array(2 * T)
    const ny = T
    const Ay = new Float64Array(ny * ny)
    const by = new Float64Array(ny)
    const rawOf = (o: number): number => order[o]!
    targets.forEach((t, i) => {
      const { x0, x1, z0, z1, rawY } = ext[i]!
      w1.fill(0)
      wc.fill(0)
      accumulate(rawOf(x1), 1, 0, w1, wc)
      accumulate(rawOf(x0), -1, 0, w1, wc)
      for (let u = 0; u < T; u++) {
        Ax[i * nx + u] = wc[u]!
        if (shiftX[u]! >= 0) Ax[i * nx + shiftX[u]!] = w1[u]!
      }
      bx[i] = t.breadth - (pos[x1 * 3]! - pos[x0 * 3]!)
      if (t.thigh) {
        const row = shiftX[i]!
        w1.fill(0)
        wc.fill(0)
        accumulate(rawOf(x1), 0.5, 0, w1, wc)
        accumulate(rawOf(x0), 0.5, 0, w1, wc)
        for (let u = 0; u < T; u++) {
          Ax[row * nx + u] = wc[u]!
          if (shiftX[u]! >= 0) Ax[row * nx + shiftX[u]!] = w1[u]!
        }
        bx[row] = t.cx - (pos[x1 * 3]! + pos[x0 * 3]!) / 2
      }
      w1.fill(0)
      wc.fill(0)
      accumulate(rawOf(z1), 1, 2, w1, wc)
      accumulate(rawOf(z0), -1, 2, w1, wc)
      for (let u = 0; u < T; u++) {
        Az[i * 2 * T + u] = wc[u]!
        Az[i * 2 * T + T + u] = w1[u]!
      }
      bz[i] = t.depth - (pos[z1 * 3 + 2]! - pos[z0 * 3 + 2]!)
      w1.fill(0)
      wc.fill(0)
      accumulate(rawOf(z1), 0.5, 2, w1, wc)
      accumulate(rawOf(z0), 0.5, 2, w1, wc)
      for (let u = 0; u < T; u++) {
        Az[(T + i) * 2 * T + u] = wc[u]!
        Az[(T + i) * 2 * T + T + u] = w1[u]!
      }
      bz[T + i] = t.cz - (pos[z1 * 3 + 2]! + pos[z0 * 3 + 2]!) / 2
      if (t.breadthOnly) {
        // no z equations: the ring's z scale and shift stay 0
        for (const row of [i, T + i]) {
          Az.fill(0, row * 2 * T, (row + 1) * 2 * T)
          bz[row] = 0
        }
        Az[i * 2 * T + i] = 1
        Az[(T + i) * 2 * T + T + i] = 1
      }
      if (t.flatY) {
        w1.fill(0)
        wc.fill(0)
        for (const o of t.rows) accumulate(rawOf(o), 1 / t.rows.length, 1, w1, wc)
        for (let u = 0; u < T; u++) if (targets[u]!.flatY) Ay[i * ny + u] = w1[u]!
        by[i] = t.y - rawY
      } else Ay[i * ny + i] = 1
    })
    const sx = solveDense(Ax, bx, nx)
    const sz = solveDense(Az, bz, 2 * T)
    const sy = solveDense(Ay, by, ny)
    targets.forEach((t, i) => {
      const dx = shiftX[i]! >= 0 ? sx[shiftX[i]!]! : 0
      for (const v of t.cage) {
        cage[v * 3] = cage[v * 3]! + sx[i]! * (cage[v * 3]! - t.cx) + dx
        cage[v * 3 + 1] = cage[v * 3 + 1]! + (t.flatY ? sy[i]! : 0)
        cage[v * 3 + 2] = cage[v * 3 + 2]! + sz[i]! * (cage[v * 3 + 2]! - t.cz) + sz[T + i]!
      }
    })
    mirror()
    placeSaddle()
  }

  // ---- the whole mesh, once: subdivide, flatten the trunk down to the hips, slide every thigh row at or under the crotch ring, the junction, then the reliefs
  applyStencil(level1, cage, l1)
  applyStencil(level2, l1, raw)
  for (let o = 0; o < count; o++) if (order[o]! >= 0) fromRaw(o)
  flattenTrunk(flatTrunkRows)
  // the rows' spacing, from the trunk's last span over the split down to the thigh's mid station, grows by one ratio over the junction and by another under the crotch ring: the
  // junction's 8 rows were evenly spaced (7 to 8 mm) and the thigh's under it 22 to 26 mm apart, a step of 3 to 1 that the subdivided surface and the light draw as a band across
  // the thigh at the crotch ring
  const splitMean = rowY(trunkRows[trunkRows.length - 1]!, pos)
  const junctionY = splitMean - crotchY
  const ratioJ = ratioOf(rowY(trunkRows[trunkRows.length - 2]!, pos) - splitMean, J, junctionY)
  const spansJ = Array.from({ length: J }, (_, i) => ratioJ ** i)
  const sumJ = spansJ.reduce((s, v) => s + v, 0)
  /** The share of the junction's length at each of its rows, from the split down. */
  const junctionAt = spansJ.slice(0, -1).map((_, i) => spansJ.slice(0, i + 1).reduce((s, v) => s + v, 0) / sumJ)
  const lastJ = (spansJ[J - 1]! / sumJ) * junctionY
  const thighSpans = finalRow(2) - crotchRow
  const ratioT = ratioOf(1, thighSpans, (crotchY - (hy + mid.y)) / lastJ, 1)
  graded.push(...Array.from({ length: thighSpans - 1 }, (_, m) => crotchY - lastJ * Array.from({ length: m + 1 }, (_, q) => ratioT ** (q + 1)).reduce((s, v) => s + v, 0)))
  const under = Array.from({ length: lastRow - crotchRow + 1 }, (_, i) => crotchRow + i)
  for (const h of [0, 1]) slide(h, under, crotchRow, lastRow)
  // the crotch ring is the front-most point of the thigh's front (the surface between it and the hips never goes beyond it: no ridge across the thigh), so the thigh arrives at it level:
  // the thigh's rows come up to it still rising (the thigh is deepest at the top), and the junction was cut flat there, a corner across the front of the thigh. The rise is taken out
  // of the rows between the crotch and mid rings, all of it at the crotch ring and none at the mid ring, its slope too: z + s d (1 - d / D)^2, d the depth under the crotch ring
  // (the junction then leaves the ring level: the thigh's tangent there is level by construction, the chord to the next row only nearly so)
  const level = [new Uint8Array(n), new Uint8Array(n)]
  thighRows.forEach((rows, h) => {
    const span = crotchY - (hy + mid.y)
    for (let k = 0; k < n; k++) {
      const [ring, next] = [rows[J]![k]!, rows[J + 1]![k]!]
      if (pos[ring * 3 + 2]! <= hz) continue
      const rise = (pos[ring * 3 + 2]! - pos[next * 3 + 2]!) / (pos[ring * 3 + 1]! - pos[next * 3 + 1]!)
      if (rise <= 0) continue
      level[h]![k] = 1
      for (let i = J + 1; i < outRow(finalRow(2)); i++) {
        const o = rows[i]![k]!
        const d = crotchY - pos[o * 3 + 1]!
        pos[o * 3 + 2] = pos[o * 3 + 2]! + rise * d * (1 - d / span) ** 2
      }
    }
  })
  // the gluteal fold is where the buttock turns into the back of the thigh, and it lies under the crotch (Hsiao 2003, `foldBelowCrotch`): behind the thigh the junction comes down the
  // buttock still going in, along its chord from the split, and the thigh's rows under the crotch ring take that slope over to the thigh's own, z + s d (1 - d / D)^2 with D three times
  // the fold's depth, so the column dips in deepest at the fold height and is the thigh's again by D. Arriving along the thigh's slope, the junction made the turn itself, a second fold
  // half way up the junction (it read deeper than the fold in the child)
  const foldReach = 3 * spec.foldBelowCrotch
  thighRows.forEach((rows) => {
    for (let k = 0; k < n; k++) {
      const behind = Math.max(0, -Math.cos((k / n) * TAU))
      if (behind === 0) continue
      const [top, ring, next] = [rows[0]![k]!, rows[J]![k]!, rows[J + 1]![k]!]
      const chord = (pos[ring * 3 + 2]! - pos[top * 3 + 2]!) / (pos[top * 3 + 1]! - pos[ring * 3 + 1]!)
      const thigh = (pos[next * 3 + 2]! - pos[ring * 3 + 2]!) / (pos[ring * 3 + 1]! - pos[next * 3 + 1]!)
      const s = Math.max(0, chord - thigh) * behind * behind
      for (let i = J + 1; i < rows.length; i++) {
        const o = rows[i]![k]!
        const d = crotchY - pos[o * 3 + 1]!
        if (d >= foldReach) break
        pos[o * 3 + 2] = pos[o * 3 + 2]! + s * d * (1 - d / foldReach) ** 2
      }
    }
  })
  // the junction: per thigh column a quintic from its first-ring vertex to its crotch-ring vertex. It leaves a split vertex along the trunk column above it, a saddle vertex across the
  // midline (the column under the crotch is one curve from thigh to thigh: by the mirror its tangent on the midplane is along x), and arrives along the thigh column under the crotch
  const splitRow = trunkRows[trunkRows.length - 1]!
  const aboveSplit = trunkRows[trunkRows.length - 2]!
  const curve = new Float64Array((J - 1) * 3)
  const P = (o: number): number[] => [pos[o * 3]!, pos[o * 3 + 1]!, pos[o * 3 + 2]!]
  const unit = (v: number[]): number[] => {
    const l = Math.hypot(v[0]!, v[1]!, v[2]!) || 1
    return [v[0]! / l, v[1]! / l, v[2]! / l]
  }
  const fbOf = (rows: readonly (readonly number[])[]): [number, number] => {
    const ks = rows[0]!.map((o, k) => [splitColumn[o]!, k] as const)
    return [ks.find(([j]) => j === 0)![1], ks.find(([j]) => j === MC * 2)![1]]
  }
  // the chain (the saddle's midline, row 0 of both thighs) is drawn: between the first and the last saddle vertex each chain vertex sits over its own crotch-ring
  // vertex (its z) at the thighs' gap there above the crotch (at least the web's lift), so each U under the crotch is a planar quarter turn; from F to the first saddle vertex
  // (and from B to the last) the chain is a biarc leaving F along the trunk column (the pubic front turns under into the crotch) and arriving along the chain's middle part
  {
    const rows = thighRows[0]!
    const [kF, kB] = fbOf(rows)
    const steps = 2 ** LEVELS
    const middle = (k: number): number[] => {
      const ring = rows[J]![k]!
      return [0, crotchY + Math.max(webLift, pos[ring * 3]!), pos[ring * 3 + 2]!]
    }
    const putChain = (k: number, p: readonly number[]): void => {
      const o = rows[0]![k]!
      pos[o * 3] = 0
      pos[o * 3 + 1] = p[1]!
      pos[o * 3 + 2] = p[2]!
    }
    // the saddle's k run from kF towards kB through the inner side: step -1 on the left (kF 44 .. kB 28)
    const dir = (kB - kF + n) % n < n / 2 ? 1 : -1
    const kAt = (from: number, by: number): number => (((from + by * dir) % n) + n) % n
    const sF = kAt(kF, steps)
    const sB = kAt(kB, -steps)
    for (let k = sF; k !== kAt(sB, 1); k = kAt(k, 1)) putChain(k, middle(k))
    for (const [kE, kS, sign] of [[kF, sF, 1], [kB, sB, -1]] as const) {
      const e = rows[0]![kE]!
      const j = splitColumn[e]!
      const pe = P(e)
      const t0 = unit([pe[0]! - pos[aboveSplit[j]! * 3]!, pe[1]! - pos[aboveSplit[j]! * 3 + 1]!, pe[2]! - pos[aboveSplit[j]! * 3 + 2]!])
      t0[0] = 0
      const ps = middle(kS)
      const next = middle(kAt(kS, sign))
      const t1 = unit([next[0]! - ps[0]!, next[1]! - ps[1]!, next[2]! - ps[2]!])
      const pts = new Float64Array((steps - 1) * 3)
      biarc(pe, unit(t0), ps, t1, steps - 1, pts)
      for (let i = 1; i < steps; i++) putChain(kAt(kE, sign * i), [0, pts[(i - 1) * 3 + 1]!, pts[(i - 1) * 3 + 2]!])
    }
  }
  const ease = 90 * (Math.PI / 180) - FB_TILT
  thighRows.forEach((rows, h) => {
    const side = h === 0 ? 1 : -1
    const [kF, kB] = fbOf(rows)
    const steps = 2 ** LEVELS
    for (let k = 0; k < n; k++) {
      const top = rows[0]![k]!
      const p0 = P(top)
      const j = splitColumn[top]!
      let t0: number[]
      const cyc = (a: number, b: number): number => Math.min((a - b + n) % n, (b - a + n) % n)
      if (j >= 0) {
        const down = unit([p0[0]! - pos[aboveSplit[j]! * 3]!, p0[1]! - pos[aboveSplit[j]! * 3 + 1]!, p0[2]! - pos[aboveSplit[j]! * 3 + 2]!])
        t0 = k === kF || k === kB ? unit([Math.cos(FB_TILT) * down[0]! + Math.sin(FB_TILT) * side, Math.cos(FB_TILT) * down[1]!, Math.cos(FB_TILT) * down[2]!]) : down
      } else {
        // a saddle vertex: across the midline, leaning towards the chain near F and B
        const dF = cyc(k, kF)
        const dB = cyc(k, kB)
        const nearF = dF <= dB
        const w = Math.max(0, 1 - (nearF ? dF : dB) / steps)
        // the chain's direction here, away from the nearer of F and B: from the first-ring neighbour on that side to the one on the other
        const toward = (k + (cyc(k + 1, nearF ? kF : kB) < cyc(k, nearF ? kF : kB) ? 1 : -1) + n) % n
        const away = (2 * k - toward + n) % n
        const a = P(rows[0]![toward]!)
        const b = P(rows[0]![away]!)
        const chain = unit([b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!])
        const beta = ease * smooth(w)
        t0 = unit([Math.cos(beta) * side + Math.sin(beta) * chain[0]!, Math.sin(beta) * chain[1]!, Math.sin(beta) * chain[2]!])
      }
      const p1 = P(rows[J]![k]!)
      const below = P(rows[J + 1]![k]!)
      const t1 = unit([below[0]! - p1[0]!, below[1]! - p1[1]!, level[h]![k] ? 0 : below[2]! - p1[2]!])
      // the curve meets the column above the first ring (the trunk's, or for a saddle vertex the circle it leaves on) and the thigh's under the crotch ring in position, tangent and
      // curvature: the biarc met them in tangent only, and its last arc's curvature against the straight thigh was a step the light drew across the thigh at the crotch ring
      const below2 = P(rows[J + 2]![k]!)
      const L = Math.hypot(p1[0]! - p0[0]!, p1[1]! - p0[1]!, p1[2]! - p0[2]!)
      const k1 = curvatureAt(p1, below, below2)
      let k0: number[]
      if (j >= 0) k0 = curvatureAt(P(trunkRows[trunkRows.length - 3]![j]!), P(aboveSplit[j]!), p0)
      else {
        const c = [p1[0]! - p0[0]!, p1[1]! - p0[1]!, p1[2]! - p0[2]!]
        const along = c[0]! * t0[0]! + c[1]! * t0[1]! + c[2]! * t0[2]!
        const nv = [c[0]! - along * t0[0]!, c[1]! - along * t0[1]!, c[2]! - along * t0[2]!]
        const across = Math.hypot(nv[0]!, nv[1]!, nv[2]!) || 1e-12
        const radius = (L * L) / (2 * across)
        k0 = nv.map((v) => v / across / radius)
      }
      quintic(p0, t0.map((v) => v * L), k0.map((v) => v * L * L), p1, t1.map((v) => v * L), k1.map((v) => v * L * L), junctionAt, curve)
      // the S can still swing past both its ends half way up, and on the front that is a ridge across the thigh (the hem of a pair of shorts): the front of a column never goes beyond the
      // front of either end. A column that does is cut at that front and its z rounded off by averaging (the average of values under the front is under it), the ends held
      if (p0[2]! > hz && p1[2]! > hz) {
        const limit = Math.max(p0[2]!, p1[2]!)
        if (Array.from({ length: J - 1 }, (_, i) => curve[i * 3 + 2]!).some((z) => z > limit)) {
          const zs = [p0[2]!, ...Array.from({ length: J - 1 }, (_, i) => Math.min(limit, curve[i * 3 + 2]!)), p1[2]!]
          for (let pass = 0; pass < ROUND_PASSES; pass++) for (let i = 1, before = zs[0]!; i < J; i++) [zs[i], before] = [(before + 2 * zs[i]! + zs[i + 1]!) / 4, zs[i]!]
          for (let i = 1; i < J; i++) curve[(i - 1) * 3 + 2] = zs[i]!
        }
      }
      for (let i = 1; i < J; i++) {
        const o = rows[i]![k]!
        pos[o * 3] = curve[(i - 1) * 3]!
        pos[o * 3 + 1] = curve[(i - 1) * 3 + 1]!
        pos[o * 3 + 2] = curve[(i - 1) * 3 + 2]!
      }
    }
  })
  // the reliefs, as one field over the whole skin after the junction (put on the subdivided vertices before the junction, the crease dented the
  // junction's first ring near F but not the junction under it: a 71.5 degree fold under F on thin_f)
  for (let o = 0; o < count; o++) relief(o)
  for (const h of [0, 1]) for (let i = 1; i < thighRows[h]!.length; i++) thighRows[h]![i]!.forEach((o, k) => (pos[o * 3 + 2] = pos[o * 3 + 2]! + foldAt(h, k, o)))

  // ---- triangles: consecutive rows of the trunk and of each thigh, the loft's winding and diagonal
  const indices: number[] = []
  const strip = (upper: readonly number[], lower: readonly number[]): void => {
    for (let k = 0; k < upper.length; k++) {
      const a = upper[k]!
      const b = upper[(k + 1) % upper.length]!
      const c = lower[k]!
      const d = lower[(k + 1) % lower.length]!
      indices.push(a, c, b, b, c, d)
    }
  }
  for (let r = 0; r < trunkRows.length - 1; r++) strip(trunkRows[r]!, trunkRows[r + 1]!)
  for (const rows of thighRows) for (let i = 0; i < rows.length - 1; i++) strip(rows[i]!, rows[i + 1]!)
  const positions: number[] = Array.from(pos)
  const Q = (v: number): [number, number, number] => [positions[v * 3]!, positions[v * 3 + 1]!, positions[v * 3 + 2]!]
  const sideOf: number[] = []
  thighRows.forEach((rows, h) => {
    for (const row of rows.slice(1)) for (const o of row) sideOf[o] = h === 0 ? 1 : -1
  })
  const copies: number[] = []
  const fan = (ring: readonly number[], up: boolean): void => {
    const own = ring.map((v) => {
      positions.push(...Q(v))
      return positions.length / 3 - 1
    })
    ring.forEach((v, k) => copies.push(own[k]!, v))
    const c = own.map(Q).reduce<[number, number, number]>((s, p) => [s[0] + p[0] / own.length, s[1] + p[1] / own.length, s[2] + p[2] / own.length], [0, 0, 0])
    positions.push(...c)
    const centre = positions.length / 3 - 1
    for (let k = 0; k < own.length; k++) {
      if (up) indices.push(centre, own[k]!, own[(k + 1) % own.length]!)
      else indices.push(centre, own[(k + 1) % own.length]!, own[k]!)
    }
  }
  thighRows.forEach((rows, h) => {
    const first = positions.length / 3
    fan(rows[rows.length - 1]!, false)
    for (let v = first; v < positions.length / 3; v++) sideOf[v] = h === 0 ? 1 : -1
  })
  // no cap on the top ring: it is the thoracic piece's bottom ring, one skin across it (a cap there, in the plane where the two skins meet, showed through as a dotted dark line)

  // ---- shares: the pelvis holds the midline (the band |x| < MIDLINE_BAND_OF_HIP hips), the crotch ring and the thigh below it turn rigidly with their hip (share 1), and the pelvis lets
  // go down the junction between them, by the junction's own length (`junctionAt`, 0 at the split, 1 at the crotch ring). The midline of the crotch is shared by both hips on top of
  // this (groin.ts, `shareGroin`). Until 2026-12-15 the pelvis let go only over RAMP 2.4 hips-to-crotch drops of radius from the hips' side axis, so the crotch ring and 20 cm of thigh
  // took 0.58 to 0.97 of the hip: the buttock hung under the bent thigh (8.9 to 11.4 cm, the gluteal guard) and the inner thigh sheared on the midplane (virilha-desenho.md)
  const total = positions.length / 3
  const thighSide = Int8Array.from({ length: total }, (_, v) => sideOf[v] ?? 0)
  const share = new Float32Array(total * 2)
  const down = new Float32Array(total).fill(1)
  for (const rows of thighRows) for (let i = 1; i < J; i++) for (const o of rows[i]!) down[o] = junctionAt[i - 1]!
  for (let v = 0; v < total; v++) {
    const x = positions[v * 3]!
    const held = midlineHeldAt(x, hx) * (thighSide[v] === 0 ? 1 : 1 - smooth(down[v]!))
    share[v * 2] = x > 0 ? 1 - held : 0
    share[v * 2 + 1] = x < 0 ? 1 - held : 0
  }

  // ---- what the checks read
  const rings: Ring[] = trunkRows.map((row, r) => {
    const outline = row.map((o): [number, number] => [positions[o * 3]!, positions[o * 3 + 2]!])
    const xs = outline.map((p) => p[0])
    const zs = outline.map((p) => p[1])
    const cageRow = r % 2 ** LEVELS === 0 ? r / 2 ** LEVELS : -1
    return { y: rowY(row, pos), breadth: Math.max(...xs) - Math.min(...xs), depth: Math.max(...zs) - Math.min(...zs), cz: (Math.max(...zs) + Math.min(...zs)) / 2, outline, station: cageRow >= 0 ? trunkIds[cageRow] : undefined }
  })
  const stations: { id: string; y: number; side?: 1 | -1 }[] = []
  trunkIds.forEach((id, r) => {
    if (id) stations.push({ id, y: trunkYs[r]! })
  })
  for (const side of [1, -1] as const) for (const ring of [crotchRing, mid, distal]) stations.push({ id: ring.station!, y: hy + ring.y, side })
  const columns = thighRows.flatMap((rows) =>
    rows[0]!.flatMap((top, k) => {
      const j = splitColumn[top]!
      if (j < 0) return []
      return [[...rows.slice(0, J + 1).map((row) => row[k]!).reverse(), ...trunkRows.slice(0, -1).map((row) => row[j]!).reverse()]]
    }),
  )
  const chains = thighRows.flatMap((rows) =>
    rows[0]!.flatMap((top, k) => {
      const j = splitColumn[top]!
      if (j >= 0) return [[...rows.map((row) => row[k]!).reverse(), ...trunkRows.slice(0, -1).map((row) => row[j]!).reverse()]]
      return [rows.map((row) => row[k]!).reverse()]
    }),
  )
  return {
    chains,
    cage: Float64Array.from(cage),
    cageRows: [rowsT, rowsL],
    positions: new Float32Array(positions),
    indices,
    share,
    copies,
    rings,
    splitY: positions[splitRow[0]! * 3 + 1]!,
    crotchY,
    crotchRings: { L: thighRows[0]![J]!, R: thighRows[1]![J]! },
    thighSide,
    stations,
    columns,
  }
}
