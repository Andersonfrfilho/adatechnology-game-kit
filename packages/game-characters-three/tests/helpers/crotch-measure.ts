import { ANTHROPOMETRY_REFERENCE, skeleton as pure } from '@adatechnology/game-characters'
import { applyStencil, catmullClarkLimit, catmullClarkStep } from '@adatechnology/game-shapes'
import type * as THREE from 'three'

import { namedMesh, posedAt } from './lower-trunk-profile'
import type { RowBody, Station } from './lower-trunk-profile'

/**
 * What the crotch guards (g1 to g3, tests/crotch) and the baseline of the skin:pelvis mesh (tests/crotch/baseline.crotch.ts) read: the built lower trunk of a body at rest, in the pelvis node's
 * frame, measured against the rest of the same skin (spec 027, plano-virilha.md section 6). Nothing here is a number taken from a print: every limit is another part of the same mesh.
 */
export const STEP = 0.005
const H = 0.01
const CM = 0.01
/** A hair below a ring: a horizontal cut exactly through ring vertices is degenerate. */
const NUDGE = 1e-6

export type Loop = { readonly segments: readonly (readonly [number, number, number, number])[]; readonly minX: number; readonly maxX: number; readonly minZ: number; readonly maxZ: number }
export type Placed = { readonly value: number; readonly x: number; readonly y: number }

export type CrotchBody = {
  readonly id: string
  readonly mesh: THREE.Mesh
  readonly positions: Float32Array
  readonly triangles: readonly (readonly [number, number, number])[]
  readonly stations: readonly Station[]
  readonly rings: readonly { readonly y: number }[]
  readonly splitY: number
  readonly crotchY: number
  /** The margin (metres) round the saddle region over the split and under the crotch: a share of the body's own hips-to-crotch drop (REGION_MARGIN_OF_DROP). */
  readonly margin: number
  readonly topY: number
  readonly bottomY: number
  readonly waistY: number
  readonly crestY: number | undefined
  /** x of the left thigh's centre at the crotch ring, and its half breadth there. */
  readonly thighX: number
  readonly thighHalf: number
  /** The thigh's inner edge at the crotch ring (the contact plane's side), the z of its centre and its sex and adult-equivalent BMI (the sourced tables are read at the BMI). */
  readonly innerX: number
  readonly zCentre: number
  readonly sex: 'male' | 'female'
  readonly bmi: number
  readonly columns: readonly (readonly number[])[]
  /** Poses the body (a pose of the skeleton; `restPose` gives the reference one): the mesh, its `positions` included, then holds that pose. */
  readonly show: (pose: Float64Array) => void
  readonly restPose: () => Float64Array
  readonly skeleton: ReturnType<typeof posedAt>['skeleton']
  readonly mannequin: ReturnType<typeof posedAt>['mannequin']
  readonly dispose: () => void
}

/**
 * The saddle region and the turn zone reach this share of the hips-to-crotch drop over the split and under the crotch. It was a fixed 3 cm: 30 to 33 % of an adult's drop (9.0 to 9.9 cm) but
 * 58 % of the child's (5.14 cm), whose region then reached 1.0 cm ABOVE the hips, where the gluteal cleft is deepest, so the guard counted the cleft (a 58.5 degree fold at y +3.8 mm, z -54.9 mm,
 * on the midline) as a fold of the crotch. A share of the body's own drop keeps the region where the crotch is (0.3: 2.7 to 3.0 cm for the adults, 1.5 cm for the child, whose region then ends
 * 0.45 cm under the hips, as the adults' do, 0.5 to 0.9 cm under).
 */
export const REGION_MARGIN_OF_DROP = 0.3

export const crotchBody = (body: RowBody): CrotchBody => {
  const { skeleton, mannequin, show, rest } = posedAt(body)
  show(rest())
  const mesh = namedMesh(mannequin, 'skin:pelvis')
  const info = mesh.userData.lowerTrunk as { splitY: number; crotchY: number; crotchRings: { L: number[] }; columns: number[][] }
  const stations = mesh.userData.stations as Station[]
  const rings = mesh.userData.rings as { y: number }[]
  const positions = mesh.geometry.getAttribute('position').array as Float32Array
  const index = mesh.geometry.index!
  const skinCount = mesh.geometry.groups[0]!.count
  let bottomY = Infinity
  for (let v = 0; v < positions.length / 3; v++) bottomY = Math.min(bottomY, positions[v * 3 + 1]!)
  const triangles: [number, number, number][] = []
  for (let t = 0; t < skinCount; t += 3) {
    const tri: [number, number, number] = [index.getX(t), index.getX(t + 1), index.getX(t + 2)]
    // the thighs' knee-side caps are flat, in one horizontal plane: they are the piece's ends, not its skin
    if (tri.every((v) => Math.abs(positions[v * 3 + 1]! - bottomY) < 1e-9)) continue
    triangles.push(tri)
  }
  const xs = info.crotchRings.L.map((v) => positions[v * 3]!)
  const waist = stations.find((s) => s.id === 'torso.waist')!
  const zs = info.crotchRings.L.map((v) => positions[v * 3 + 2]!)
  const normalBmi = ANTHROPOMETRY_REFERENCE.body.bmi.classCentres[body.sex][1]!
  return {
    id: body.id,
    mesh,
    positions,
    triangles,
    stations,
    rings,
    splitY: info.splitY,
    crotchY: info.crotchY,
    margin: REGION_MARGIN_OF_DROP * (stations.find((st) => st.id === 'torso.hips')!.y - info.crotchY),
    topY: rings[0]!.y,
    bottomY,
    waistY: waist.y,
    crestY: stations.find((s) => s.id === 'torso.iliacCrest')?.y,
    thighX: (Math.min(...xs) + Math.max(...xs)) / 2,
    thighHalf: (Math.max(...xs) - Math.min(...xs)) / 2,
    innerX: Math.min(...xs),
    zCentre: (Math.min(...zs) + Math.max(...zs)) / 2,
    sex: body.sex,
    // the adult-equivalent BMI, as the measures read their class curves (the BMI itself for an adult)
    bmi: (normalBmi * pure.bmiOfBody(body.sex, body.age, body.build)) / pure.bmiRangeOf(body.sex, body.age).p50,
    columns: info.columns,
    show,
    restPose: rest,
    skeleton,
    mannequin,
    dispose: () => mannequin.dispose(),
  }
}

const levels = (from: number, to: number): number[] => {
  const out: number[] = []
  for (let y = from; y <= to + 1e-12; y += STEP) out.push(y)
  return out
}

/**
 * The front columns of the surface (the lower trunk's own vertex columns that start on the front half of a thigh's crotch ring), each from the thigh's end up to the top ring: the columns
 * the build exposes (crotch ring up) with the thigh's rings below the crotch ring added (one ring after the other, in the order the build made them: a ring is n consecutive vertices at one height).
 */
export const frontColumns = (b: CrotchBody): number[][] => {
  const p = b.positions
  const n = b.mesh.userData.lowerTrunk.crotchRings.L.length as number
  const sides = [b.mesh.userData.lowerTrunk.crotchRings.L as number[], b.mesh.userData.lowerTrunk.crotchRings.R as number[]]
  const out: number[][] = []
  for (const ring of sides) {
    const zs = ring.map((v) => p[v * 3 + 2]!)
    const centre = (Math.min(...zs) + Math.max(...zs)) / 2
    // the rings below the crotch's: consecutive blocks of n vertices at one height, each lower than the one above, as far as the build made them
    let below = 0
    for (;;) {
      const first = ring[0]! + (below + 1) * n
      if (first + n > p.length / 3) break
      const y = p[first * 3 + 1]!
      const flat = Array.from({ length: n }, (_, k) => p[(first + k) * 3 + 1]!).every((h) => Math.abs(h - y) < 1e-9)
      if (!flat || y >= p[(first - n) * 3 + 1]! - 1e-9) break
      below++
    }
    for (const column of b.columns) {
      const start = column[0]!
      const k = start - ring[0]!
      if (k < 0 || k >= n || ring[k] !== start || p[start * 3 + 2]! < centre) continue
      out.push([...Array.from({ length: below }, (_, j) => start + (below - j) * n), ...column])
    }
  }
  return out
}

/** The angle between two vertex normals of the mesh as the renderer sees them, degrees. */
const normalAngle = (normals: ArrayLike<number>, a: number, c: number): number => {
  const dot = normals[a * 3]! * normals[c * 3]! + normals[a * 3 + 1]! * normals[c * 3 + 1]! + normals[a * 3 + 2]! * normals[c * 3 + 2]!
  return (Math.acos(Math.max(-1, Math.min(1, dot))) * 180) / Math.PI
}

/** How fast the normal turns along a column (degrees per centimetre) between each two neighbouring vertices of it, at the height of their middle (the column runs from the thigh's end up). */
export const columnTurning = (b: CrotchBody, column: readonly number[]): Placed[] => {
  const p = b.positions
  const normals = b.mesh.geometry.getAttribute('normal').array as Float32Array
  return column.slice(1).map((v, i) => {
    const u = column[i]!
    const length = Math.hypot(p[v * 3]! - p[u * 3]!, p[v * 3 + 1]! - p[u * 3 + 1]!, p[v * 3 + 2]! - p[u * 3 + 2]!)
    return { value: normalAngle(normals, u, v) / (length / CM), x: (p[u * 3]! + p[v * 3]!) / 2, y: (p[u * 3 + 1]! + p[v * 3 + 1]!) / 2 }
  })
}

const worst = (list: readonly Placed[]): Placed => list.reduce<Placed>((a, p) => (p.value > a.value ? p : a), { value: -Infinity, x: NaN, y: NaN })

/** The turn zone: the saddle region (closer to the midline than a thigh's half breadth, from `margin` under the crotch to `margin` over the split), where the front of the trunk turns under into the crotch. */
export const inTurnZone = (b: CrotchBody, x: number, y: number): boolean => Math.abs(x) < b.thighHalf && y >= b.crotchY - b.margin && y <= b.splitY + b.margin

/** The skin's turning in the junction (the waist down to 5 cm under the crotch) and in the rest of the same skin (the trunk above the waist, the thigh from 6 cm under the crotch down, away from the stations), over every front column. */
export const junctionTurning = (b: CrotchBody) => {
  const bandFrom = b.crotchY - 0.05
  const all = frontColumns(b).flatMap((column) => columnTurning(b, column))
  const near = (y: number): boolean => b.stations.some((s) => s.side !== undefined && Math.abs(s.y - y) < 0.015)
  const inBand = all.filter((q) => q.y >= bandFrom && q.y <= b.waistY)
  const rest = all.filter((q) => q.y > b.waistY || (q.y < bandFrom - H && !near(q.y)))
  const outside = inBand.filter((q) => !inTurnZone(b, q.x, q.y))
  const at = (y: number) => worst(all.filter((q) => Math.abs(q.y - y) <= 0.003))
  return { band: worst(inBand), outside: worst(outside), rest: worst(rest), atCrotch: at(b.crotchY), atSplit: at(b.splitY), atCrest: b.crestY === undefined ? undefined : at(b.crestY) }
}

/** The outline of the skin at height y: the segments the horizontal plane cuts out of the triangles (the trunk's one loop above the split, the left thigh's below it). */
export const loopAt = (b: CrotchBody, y: number): Loop => {
  const left = y < b.splitY
  const segments: [number, number, number, number][] = []
  let minX = Infinity
  let maxX = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  const p = b.positions
  for (const tri of b.triangles) {
    const cuts: [number, number][] = []
    for (let k = 0; k < 3; k++) {
      const a = tri[k]!
      const c = tri[(k + 1) % 3]!
      const ya = p[a * 3 + 1]!
      const yc = p[c * 3 + 1]!
      if ((ya - y) * (yc - y) < 0) {
        const u = (y - ya) / (yc - ya)
        cuts.push([p[a * 3]! + (p[c * 3]! - p[a * 3]!) * u, p[a * 3 + 2]! + (p[c * 3 + 2]! - p[a * 3 + 2]!) * u])
      }
    }
    if (cuts.length !== 2) continue
    const [[x0, z0], [x1, z1]] = cuts as [[number, number], [number, number]]
    if (left && x0 + x1 <= 0) continue
    segments.push([x0, z0, x1, z1])
    minX = Math.min(minX, x0, x1)
    maxX = Math.max(maxX, x0, x1)
    minZ = Math.min(minZ, z0, z1)
    maxZ = Math.max(maxZ, z0, z1)
  }
  return { segments, minX, maxX, minZ, maxZ }
}

/** The azimuth of the outline's front (degrees off straight ahead) where it is a share `f` of the half breadth out from the loop's centre, on the +x side: 0 is a flat front. */
export const azimuthAt = (b: CrotchBody, y: number, f: number): number => {
  const loop = loopAt(b, y)
  const cx = (loop.minX + loop.maxX) / 2
  const target = cx + (f * (loop.maxX - loop.minX)) / 2
  const midZ = (loop.minZ + loop.maxZ) / 2
  let best = NaN
  let bestZ = -Infinity
  for (const [x0, z0, x1, z1] of loop.segments) {
    if ((x0 - target) * (x1 - target) >= 0 || (z0 + z1) / 2 < midZ) continue
    if ((z0 + z1) / 2 > bestZ) {
      bestZ = (z0 + z1) / 2
      best = (Math.atan(Math.abs((z1 - z0) / (x1 - x0))) * 180) / Math.PI
    }
  }
  return best
}

/** The heights from the waist down to the crotch the azimuth is read at: every 5 mm, a hair under each. */
export const azimuthLevels = (b: CrotchBody): number[] => levels(b.crotchY, b.waistY).map((y) => y - NUDGE)

/** The dihedral angle (degrees) of every interior edge of the skin: the angle between the normals of its two triangles; with the edge's end vertices. */
export const dihedrals = (b: CrotchBody): { readonly angle: number; readonly a: number; readonly b: number; readonly nx: readonly [number, number] }[] => {
  const p = b.positions
  const normals = b.triangles.map(([i, j, k]) => {
    const u = [p[j * 3]! - p[i * 3]!, p[j * 3 + 1]! - p[i * 3 + 1]!, p[j * 3 + 2]! - p[i * 3 + 2]!]
    const w = [p[k * 3]! - p[i * 3]!, p[k * 3 + 1]! - p[i * 3 + 1]!, p[k * 3 + 2]! - p[i * 3 + 2]!]
    const n = [u[1]! * w[2]! - u[2]! * w[1]!, u[2]! * w[0]! - u[0]! * w[2]!, u[0]! * w[1]! - u[1]! * w[0]!]
    const l = Math.hypot(n[0]!, n[1]!, n[2]!) || 1
    return [n[0]! / l, n[1]! / l, n[2]! / l] as const
  })
  const owner = new Map<number, number>()
  const out: { angle: number; a: number; b: number; nx: [number, number] }[] = []
  const count = p.length / 3
  b.triangles.forEach((tri, t) => {
    for (let k = 0; k < 3; k++) {
      const a = Math.min(tri[k]!, tri[(k + 1) % 3]!)
      const c = Math.max(tri[k]!, tri[(k + 1) % 3]!)
      const key = a * count + c
      const other = owner.get(key)
      if (other === undefined) owner.set(key, t)
      else {
        const [n0, n1] = [normals[other]!, normals[t]!]
        const dot = Math.max(-1, Math.min(1, n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2]))
        out.push({ angle: (Math.acos(dot) * 180) / Math.PI, a, b: c, nx: [n0[0], n1[0]] })
      }
    }
  })
  return out
}

/** The saddle region: the vertices closer to the midline than a thigh's half breadth, from `margin` under the crotch to `margin` over the split (the ring the two thighs part at: its front midline is the junction's own sharpest point). */
export const inSaddle = (b: CrotchBody, v: number): boolean => Math.abs(b.positions[v * 3]!) < b.thighHalf && b.positions[v * 3 + 1]! >= b.crotchY - b.margin && b.positions[v * 3 + 1]! <= b.splitY + b.margin

export const dihedralSplit = (b: CrotchBody) => {
  const saddle = { angle: -Infinity, at: [NaN, NaN] as [number, number] }
  const rest = { angle: -Infinity, at: [NaN, NaN] as [number, number] }
  for (const e of dihedrals(b)) {
    const target = inSaddle(b, e.a) && inSaddle(b, e.b) ? saddle : inSaddle(b, e.a) || inSaddle(b, e.b) ? null : rest
    if (target && e.angle > target.angle) {
      target.angle = e.angle
      target.at = [(b.positions[e.a * 3]! + b.positions[e.b * 3]!) / 2, (b.positions[e.a * 3 + 1]! + b.positions[e.b * 3 + 1]!) / 2]
    }
  }
  return { saddle, rest }
}

/** The spans between the rings along each column (3D distances, from the crotch ring up to the top), and the largest ratio between two neighbouring spans of a column. */
export const spacing = (b: CrotchBody) => {
  const p = b.positions
  let ratio = 1
  let where = -1
  let sample: number[] = []
  b.columns.forEach((column, c) => {
    const spans = column.slice(1).map((v, i) => Math.hypot(p[v * 3]! - p[column[i]! * 3]!, p[v * 3 + 1]! - p[column[i]! * 3 + 1]!, p[v * 3 + 2]! - p[column[i]! * 3 + 2]!))
    for (let i = 1; i < spans.length; i++) {
      const r = Math.max(spans[i]! / spans[i - 1]!, spans[i - 1]! / spans[i]!)
      if (r > ratio) {
        ratio = r
        where = c
        sample = spans
      }
    }
  })
  return { ratio, column: where, spans: sample.map((s) => s / CM) }
}

/** The gap between the two thighs (metres) at height y: twice the nearest x of the left thigh's outline. */
export const gapAt = (b: CrotchBody, y: number): number => 2 * loopAt(b, y).minX

const SMALL = 1e-9

/**
 * The radius of curvature (metres) of a column's polyline at arc length `at` from its start: the circumradius of the points `s` of arc length either side of it (a circle gives its own radius,
 * a kink gives about s over twice the sine of half its turning angle). Resampled by arc length, so the mesh's edge lengths do not matter.
 */
export const radiusOnColumn = (b: CrotchBody, column: readonly number[], s: number): Placed[] => {
  const p = b.positions
  return radiiAlong(column.map((v) => [p[v * 3]!, p[v * 3 + 1]!, p[v * 3 + 2]!] as const), s, false).map((q) => ({ value: q.value, x: q.at[0], y: q.at[1] }))
}

export type Point = readonly [number, number, number]
export type Radius = { readonly value: number; readonly at: Point; /** The smallest |x| of the curve in the window of `s` of arc either side of `at`. */ readonly reach: number }

/**
 * The radius of curvature (metres) of a polyline at every `s / 4` of arc length: the circumradius of the points `s` of arc either side of the point (a circle gives its own radius, a kink gives
 * about s over twice the sine of half its turning angle), resampled by arc length so the spacing of the points does not matter. A closed polyline wraps; an open one is read only where both
 * points exist.
 */
export const radiiAlong = (pts: readonly Point[], s: number, closed: boolean): Radius[] => {
  const m = pts.length
  const arc = [0]
  for (let i = 1; i < m + (closed ? 1 : 0); i++) {
    const a = pts[i - 1]!
    const c = pts[i % m]!
    arc.push(arc[i - 1]! + Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]))
  }
  const length = arc[arc.length - 1]!
  const at = (t0: number): Point => {
    const t = closed ? ((t0 % length) + length) % length : t0
    let i = 1
    while (i < arc.length - 1 && arc[i]! < t) i++
    const a = pts[i - 1]!
    const c = pts[i % m]!
    const u = (t - arc[i - 1]!) / Math.max(arc[i]! - arc[i - 1]!, SMALL)
    return [a[0] + (c[0] - a[0]) * u, a[1] + (c[1] - a[1]) * u, a[2] + (c[2] - a[2]) * u]
  }
  const out: Radius[] = []
  const [from, to] = closed ? [0, length - s / 8] : [s, length - s + 1e-12]
  for (let t = from; t <= to; t += s / 4) {
    const [a, c, d] = [at(t - s), at(t), at(t + s)]
    const ac = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2])
    const cd = Math.hypot(d[0] - c[0], d[1] - c[1], d[2] - c[2])
    const ad = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2])
    const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]
    const area2 = Math.hypot(u[1]! * w[2]! - u[2]! * w[1]!, u[2]! * w[0]! - u[0]! * w[2]!, u[0]! * w[1]! - u[1]! * w[0]!)
    let reach = Math.min(Math.abs(a[0]), Math.abs(c[0]), Math.abs(d[0]))
    for (let k = -3; k <= 3; k++) reach = Math.min(reach, Math.abs(at(t + (k * s) / 4)[0]))
    out.push({ value: area2 < SMALL ? Infinity : (ac * cd * ad) / (2 * area2), at: c, reach })
  }
  return out
}

/**
 * The smallest radius of curvature (metres) of the front-to-crotch turn: over every front column, inside the turn zone. Read with `s` = 7.5 mm of arc either side (half the sourced radius), so a
 * kink one mesh edge wide reads as the sharp turn it is and a true arc reads as its own radius.
 */
export const turnRadius = (b: CrotchBody): Placed => {
  let least: Placed = { value: Infinity, x: NaN, y: NaN }
  for (const column of frontColumns(b)) for (const q of radiusOnColumn(b, column, 0.0075)) if (inTurnZone(b, q.x, q.y) && q.value < least.value) least = q
  return least
}

/**
 * The lower bound of the radius of the front-to-crotch turn (metres), by sex. Research anatomia/fonte-largura-virilha.md section 3 and recommendation 4 (2026-12-13): the pubic front turns under
 * into the crotch in a short real turn of radius 1.5 to 3 cm. Male: the hanging penis has a radius of 1.5 cm (circumference 9.31 cm, SD 0.90, n = 9407, Veale et al. 2015, BJU Int
 * 115(6):978-986), the contour passes from the lower abdomen to its root with about that radius: 1.5 cm. Female: no measured datum (the mons pubis dimensions of BMC Pregnancy Childbirth
 * 2024, 10.1186/s12884-024-06667-w, could not be opened), the derivation from the pelvis (subpubic angle 132 degrees against 94 in men, PMC5768563 Table 1) gives a gentler turn: 2 cm, an
 * estimate. CONFIDENCE: low, in both sexes (not measured on a living body, no CAESAR or Size Korea sagittal slice opened).
 */
export const TURN_RADIUS_MIN = { male: 0.015, female: 0.02 } as const

const { classCentres: CLASS_CENTRES } = ANTHROPOMETRY_REFERENCE.body.bmi
/** A value given at the four class centres of the BMI table, linear between them and held at the ends (outside the sourced range there is no extrapolation). */
const atBmi = (values: readonly number[], sex: 'male' | 'female', bmi: number): number => {
  const centres = CLASS_CENTRES[sex]
  if (bmi <= centres[0]!) return values[0]!
  for (let i = 1; i < centres.length; i++) {
    if (bmi <= centres[i]!) return values[i - 1]! + ((values[i]! - values[i - 1]!) * (bmi - centres[i - 1]!)) / (centres[i]! - centres[i - 1]!)
  }
  return values[values.length - 1]!
}

/**
 * The front-to-back length (metres) over which the inner thighs are in skin contact at the crotch, by sex and class of BMI (thin, normal, full, obese). Research
 * anatomia/fonte-largura-virilha.md section 1c (2026-12-13): thighs of circumference C with a joint girth G (ANSUR II `buttockcircumference`, n = 4082 men, 1986 women) share a stretch (2C - G) / 2
 * of contact, the class means of ANSUR II `thighcircumference` over `buttockcircumference` giving the values below; no class has a stretch of zero. DERIVED (no open source measures it).
 * CONFIDENCE: medium (it rests on the thigh and buttock girths being the means of the class, with the thighs not tapering over the stretch).
 */
const CONTACT_LENGTH = { male: [0.076, 0.098, 0.116, 0.136], female: [0.081, 0.098, 0.114, 0.134] } as const
export const contactLengthOf = (b: CrotchBody): number => atBmi(CONTACT_LENGTH[b.sex], b.sex, b.bmi)

/** Half a millimetre over the thigh's inner edge: the width of the contact plane. */
const PLANE = 0.0005
/** The two faces of a contact fold lie along the contact plane: their normals are within 45 degrees of the x axis. */
const FOLD_FACE = Math.cos(Math.PI / 4)

/**
 * The folds of the saddle region sharper than the rest of the skin, and which of them are no contact folds. A contact fold is two surfaces meeting at the contact plane: both end vertices
 * within the plane (the thigh's inner edge at the crotch ring and half a millimetre), both inside the contact zone (the stretch of contact, centred on the thigh's centre), both faces along
 * the plane. Every other fold sharper than the rest of the skin is a notch.
 */
export const saddleFolds = (b: CrotchBody) => {
  const { saddle, rest } = dihedralSplit(b)
  const half = contactLengthOf(b) / 2
  const p = b.positions
  let notch = { angle: -Infinity, at: [NaN, NaN, NaN] as [number, number, number], why: '' }
  for (const e of dihedrals(b)) {
    if (!(inSaddle(b, e.a) && inSaddle(b, e.b)) || e.angle <= rest.angle) continue
    const inPlane = [e.a, e.b].every((v) => Math.abs(p[v * 3]!) <= b.innerX + PLANE)
    const inZone = [e.a, e.b].every((v) => Math.abs(p[v * 3 + 2]! - b.zCentre) <= half)
    const alongPlane = e.nx.every((n) => Math.abs(n) >= FOLD_FACE)
    if (inPlane && inZone && alongPlane) continue
    if (e.angle > notch.angle) notch = { angle: e.angle, at: [(p[e.a * 3]! + p[e.b * 3]!) / 2, (p[e.a * 3 + 1]! + p[e.b * 3 + 1]!) / 2, (p[e.a * 3 + 2]! + p[e.b * 3 + 2]!) / 2], why: [inPlane ? '' : 'off the plane', inZone ? '' : 'outside the contact zone', alongPlane ? '' : 'faces across the plane'].filter(Boolean).join(', ') }
  }
  return { notch, rest: rest.angle, saddle: saddle.angle, half }
}

/**
 * The exponent of the superellipse the whole hip section of ANSUR II has (breadth, depth and circumference at the buttock level, mean of each BMI class: thin, normal, full, obese). Research
 * anatomia/fonte-largura-virilha.md section 2a (2026-12-13): men 3.49, 3.57, 3.49, 3.31; women 3.84, 3.77, 3.61, 3.35 (n = 4082 men, 1986 women). It is read over the whole section (it does not
 * separate front from back): the target for the front is to be no flatter than it, the surplus of circumference going into the radius of the corners, not into a flat stretch (section 2b,
 * recommendation 3). CONFIDENCE: high for the exponent of the whole section, low for it as the front's own.
 */
const HIP_EXPONENT = { male: [3.49, 3.57, 3.49, 3.31], female: [3.84, 3.77, 3.61, 3.35] } as const
export const hipExponentOf = (b: CrotchBody): number => atBmi(HIP_EXPONENT[b.sex], b.sex, b.bmi)

/** The front quarter of the outline at height y: its half breadth `a` and its own depth `front` (from the widest point of the outline to its front-most), metres. */
export const frontQuarterAt = (b: CrotchBody, y: number): { readonly a: number; readonly front: number } => {
  const loop = loopAt(b, y)
  let widest = -Infinity
  let widestZ = NaN
  for (const [x0, z0, x1, z1] of loop.segments) {
    for (const [x, z] of [[x0, z0], [x1, z1]] as const) if (x > widest) [widest, widestZ] = [x, z]
  }
  return { a: (loop.maxX - loop.minX) / 2, front: loop.maxZ - widestZ }
}

/** The azimuth (degrees off straight ahead) of the front quarter of a superellipse of exponent `n`, half breadth `a` and front depth `front`, where it is a share `f` of the half breadth out from the centre. */
export const superellipseAzimuth = (n: number, a: number, front: number, f: number): number => (Math.atan(((front / a) * f ** (n - 1)) * (1 - f ** n) ** (1 / n - 1)) * 180) / Math.PI

/** The heights the front is read at: from the hips level down to the ring the two thighs part at (the pelvis section the sourced exponent is of), every 5 mm, a hair under each. */
export const hipLevels = (b: CrotchBody): number[] => levels(b.splitY, b.stations.find((st) => st.id === 'torso.hips')!.y).map((y) => y - NUDGE)

/**
 * The surface the body IS, as opposed to the mesh it is drawn with: the limit of Catmull-Clark of the skin's quads (the cells of the lower trunk's strips, 3456 of them), subdivided twice
 * (edge about 2.5 mm) with every vertex moved to its limit position and given its limit normal. A guard that reads a grid line of the mesh, or the dihedral angle of one edge, reads the
 * resolution: the same shape gives 2.25 cm along the grid and 1.17 cm along the same column of the limit (thin_f), the dihedral of an edge halves with each subdivision (64, 28, 13, 8 degrees),
 * and a column through a vertex of valence 6 turns 35 to 67 degrees in any window because it leaves along the 120 degree edge, which is the topology, not the body (boneco/medida-guardas.md).
 * It is the limit of the skin as a cage, not of the lower trunk's own cage (the build moves rows after it subdivides).
 */
export type LimitSurface = {
  readonly positions: Float64Array
  readonly normals: Float64Array
  /** Three vertex indices per triangle (each quad as two). */
  readonly triangles: Uint32Array
  /** The quad edges: neighbours of vertex v are `around[start[v]..start[v + 1]]`. */
  readonly start: Uint32Array
  readonly around: Uint32Array
}

const LIMIT_LEVELS = 2
const limitCache = new Map<string, LimitSurface>()

/** The quads of the skin of the lower trunk: its strips write each cell as the triangles (a, c, b) and (b, c, d), the cell being a, c, d, b; the caps' fans come after and do not fit. */
const skinQuads = (b: CrotchBody): number[] => skinQuadsOf(b.mesh)
const skinQuadsOf = (mesh: THREE.Mesh): number[] => {
  const index = mesh.geometry.index!
  const quads: number[] = []
  for (let t = 0; t + 5 < mesh.geometry.groups[0]!.count; t += 6) {
    const [a, c, e] = [index.getX(t), index.getX(t + 1), index.getX(t + 2)]
    if (index.getX(t + 3) !== e || index.getX(t + 4) !== c) break
    quads.push(a, c, index.getX(t + 5), e)
  }
  return quads
}

/** The limit surface of a quad cage, after `levels` of subdivision. */
export const limitSurfaceOfCage = (cage: ArrayLike<number>, vertices: ArrayLike<number>, levels: number): LimitSurface => {
  let quads = cage
  let positions = vertices
  let count = vertices.length / 3
  for (let level = 0; level < levels; level++) {
    const step = catmullClarkStep(quads, count)
    positions = applyStencil(step.stencil, positions)
    quads = step.quads
    count = step.count
  }
  const limit = catmullClarkLimit(quads, count, positions)
  const triangles = new Uint32Array((quads.length / 4) * 6)
  const degree = new Uint32Array(count + 1)
  for (let f = 0; f < quads.length / 4; f++) {
    const [a, c, d, e] = [quads[f * 4]!, quads[f * 4 + 1]!, quads[f * 4 + 2]!, quads[f * 4 + 3]!]
    triangles.set([a, c, d, a, d, e], f * 6)
    for (const v of [a, c, d, e]) degree[v + 1]! += 2
  }
  for (let v = 0; v < count; v++) degree[v + 1] = degree[v + 1]! + degree[v]!
  const around = new Uint32Array(degree[count]!)
  const fill = degree.slice(0, count)
  for (let f = 0; f < quads.length / 4; f++) {
    for (let i = 0; i < 4; i++) {
      const v = quads[f * 4 + i]!
      around[fill[v]!++] = quads[f * 4 + ((i + 1) % 4)]!
      around[fill[v]!++] = quads[f * 4 + ((i + 3) % 4)]!
    }
  }
  return { positions: limit.positions, normals: limit.normals, triangles, start: degree, around }
}

/** The limit surface of a lower trunk's skin at the pose its mesh holds now (the rest pose's, cached, is `limitSurfaceOf`). */
export const posedLimitSurfaceOf = (mesh: THREE.Mesh): LimitSurface => limitSurfaceOfCage(skinQuadsOf(mesh), mesh.geometry.getAttribute('position').array, LIMIT_LEVELS)

export const limitSurfaceOf = (b: CrotchBody): LimitSurface => {
  const cached = limitCache.get(b.id)
  if (cached) return cached
  const surface = limitSurfaceOfCage(skinQuads(b), b.positions, LIMIT_LEVELS)
  limitCache.set(b.id, surface)
  return surface
}

/** The polylines in which the plane `coordinate = value` (0 x, 1 y, 2 z) cuts the limit surface, each with whether it closes on itself. */
export const sectionOf = (s: LimitSurface, coordinate: 0 | 1 | 2, value: number): { points: Point[]; closed: boolean }[] => {
  const p = s.positions
  const count = p.length / 3
  const place = new Map<number, Point>()
  const next = new Map<number, number[]>()
  const cut = (a: number, c: number): number => {
    const key = Math.min(a, c) * count + Math.max(a, c)
    if (!place.has(key)) {
      const u = (value - p[a * 3 + coordinate]!) / (p[c * 3 + coordinate]! - p[a * 3 + coordinate]!)
      place.set(key, [p[a * 3]! + (p[c * 3]! - p[a * 3]!) * u, p[a * 3 + 1]! + (p[c * 3 + 1]! - p[a * 3 + 1]!) * u, p[a * 3 + 2]! + (p[c * 3 + 2]! - p[a * 3 + 2]!) * u])
    }
    return key
  }
  for (let t = 0; t < s.triangles.length; t += 3) {
    const v = [s.triangles[t]!, s.triangles[t + 1]!, s.triangles[t + 2]!]
    const side = v.map((i) => p[i * 3 + coordinate]! < value)
    if (side[0] === side[1] && side[1] === side[2]) continue
    // the one vertex alone on its side, and the two edges that leave it
    const lone = side[0] !== side[1] ? (side[0] !== side[2] ? 0 : 1) : 2
    const [a, c] = [cut(v[lone]!, v[(lone + 1) % 3]!), cut(v[lone]!, v[(lone + 2) % 3]!)]
    next.set(a, [...(next.get(a) ?? []), c])
    next.set(c, [...(next.get(c) ?? []), a])
  }
  const seen = new Set<number>()
  const out: { points: Point[]; closed: boolean }[] = []
  const walk = (first: number): { points: Point[]; closed: boolean } => {
    const points: Point[] = []
    let before = -1
    let key = first
    let closed = false
    for (;;) {
      seen.add(key)
      points.push(place.get(key)!)
      const to = next.get(key)!.find((k) => k !== before && !seen.has(k))
      if (to === undefined) {
        closed = next.get(key)!.includes(first) && key !== first && points.length > 2
        break
      }
      before = key
      key = to
    }
    return { points, closed }
  }
  for (const [key, links] of next) if (links.length === 1 && !seen.has(key)) out.push(walk(key))
  for (const key of next.keys()) if (!seen.has(key)) out.push(walk(key))
  return out
}

/**
 * g1(a) on the surface: the smallest radius of curvature (metres) of the front-to-crotch turn, read on the true sections of the limit surface (the sagittal plane and the planes through the
 * thigh at 0.25, 0.5, 0.75 and 0.95 of its half breadth), inside the turn zone, on the front half. The circle is of the points `TURN_WINDOW` of arc either side.
 * The window is 7.5 mm, half of the sourced radius (1.5 cm men): where the surface's own spacing is 2.5 mm that reads a kink as the sharp turn it is and a true arc of the sourced radius
 * as 1.5 cm over 2 (the window of a circle of radius R only gives R back if it spans a useful part of it, and 15 mm, the scale of the source, spans 1 rad of it). Stricter than the source
 * on purpose: 15 mm alone separates the construction before the new lower trunk (3be2c34b4, the slit and the bar) from this one in only 5 bodies of 9 (the men's 1.5 cm floor passes
 * 1.55 to 1.68 cm), 7.5 mm in 9 of 9 (1.01 to 1.17 cm there, 2.07 to 3.18 here).
 */
export const TURN_WINDOW = 0.0075
export const turnRadiusOnSurface = (b: CrotchBody): Placed => {
  const surface = limitSurfaceOf(b)
  let least: Placed = { value: Infinity, x: NaN, y: NaN }
  for (const share of [0, 0.25, 0.5, 0.75, 0.95]) {
    for (const { points, closed } of sectionOf(surface, 0, share * b.thighHalf)) {
      for (const q of radiiAlong(points, TURN_WINDOW, closed)) {
        if (q.at[2] >= b.zCentre && inTurnZone(b, q.at[0], q.at[1]) && q.value < least.value) least = { value: q.value, x: q.at[0], y: q.at[1] }
      }
    }
  }
  return least
}

/**
 * g3a on the surface: the smallest radius of curvature (metres) of a fold of the saddle that is no contact fold, read on horizontal sections of the limit surface every 2.5 mm from `margin`
 * under the crotch to `margin` over the split, on the points closer to the midline than a thigh's half breadth. A contact fold is one whose apex (the point of the window nearest the
 * midline) is in the plane of contact (at most half a millimetre from the thigh's inner edge): the two inner thighs touching bend there by 127 to 166 degrees, as the anatomy does. Any
 * other bend must keep the sourced radius. Window 7.5 mm (TURN_WINDOW), and not 15, which reads the groove at the front between the thighs (anatomical, 1.04 to 3.8 cm).
 * The old reading, the dihedral of an edge, halved with each subdivision of the same shape.
 */
export const foldRadiusOnSurface = (b: CrotchBody): Placed => {
  const surface = limitSurfaceOf(b)
  let least: Placed = { value: Infinity, x: NaN, y: NaN }
  for (let y = b.crotchY - b.margin; y <= b.splitY + b.margin; y += 0.0025) {
    for (const { points, closed } of sectionOf(surface, 1, y)) {
      for (const q of radiiAlong(points, TURN_WINDOW, closed)) {
        if (Math.abs(q.at[0]) < b.thighHalf && q.reach > b.innerX + PLANE && q.value < least.value) least = { value: q.value, x: q.at[0], y }
      }
    }
  }
  return least
}

/**
 * Degrees of normal turning per centimetre of the surface along the vertical (the steepest line up) at each vertex of the limit surface, over the neighbours within `TURN_REACH` (1 cm, the spacing the old columns had): the border's own vertices have no normal and are not counted; left out where the rest do not span the surface in both directions.
 * With it, from the same least-squares map (the shape operator), the larger principal curvature in magnitude, signed (`ridge`, deg/cm, positive where the skin is convex, the outside of a thigh), the
 * vertical normal curvature (`vertical`, signed alike) and the angle of the line it draws (`crease`, degrees from the horizontal: the line runs across the direction of that curvature).
 */
const TURN_REACH = 0.01
export type Turning = Placed & { readonly ridge: number; readonly vertical: number; readonly crease: number }
export const turningField = (b: CrotchBody, accept: (x: number, y: number, z: number) => boolean): Turning[] => turningOf(limitSurfaceOf(b), accept)

export const turningOf = (surface: LimitSurface, accept: (x: number, y: number, z: number) => boolean): Turning[] => {
  const { positions: p, normals: n, start, around } = surface
  const out: Turning[] = []
  const mark = new Int32Array(p.length / 3).fill(-1)
  for (let v = 0; v < p.length / 3; v++) {
    if (!accept(p[v * 3]!, p[v * 3 + 1]!, p[v * 3 + 2]!) || Number.isNaN(n[v * 3]!)) continue
    // the neighbours within reach, walking the quads' edges
    const near = [v]
    mark[v] = v
    for (let i = 0; i < near.length; i++) {
      for (let k = start[near[i]!]!; k < start[near[i]! + 1]!; k++) {
        const w = around[k]!
        if (mark[w] === v) continue
        mark[w] = v
        if (Math.hypot(p[w * 3]! - p[v * 3]!, p[w * 3 + 1]! - p[v * 3 + 1]!, p[w * 3 + 2]! - p[v * 3 + 2]!) <= TURN_REACH) near.push(w)
      }
    }
    // the tangent frame: u up the surface, w across it
    const nv = [n[v * 3]!, n[v * 3 + 1]!, n[v * 3 + 2]!]
    const up = [-nv[1]! * nv[0]!, 1 - nv[1]! * nv[1]!, -nv[1]! * nv[2]!]
    const ul = Math.hypot(up[0]!, up[1]!, up[2]!)
    if (ul < 0.2) continue
    const u = up.map((c) => c / ul)
    const w = [nv[1]! * u[2]! - nv[2]! * u[1]!, nv[2]! * u[0]! - nv[0]! * u[2]!, nv[0]! * u[1]! - nv[1]! * u[0]!]
    let aa = 0
    let ab = 0
    let bb = 0
    let ac = 0
    let bc = 0
    let ad = 0
    let bd = 0
    for (const j of near.slice(1)) {
      if (Number.isNaN(n[j * 3]!)) continue
      const d = [p[j * 3]! - p[v * 3]!, p[j * 3 + 1]! - p[v * 3 + 1]!, p[j * 3 + 2]! - p[v * 3 + 2]!]
      const dn = [n[j * 3]! - nv[0]!, n[j * 3 + 1]! - nv[1]!, n[j * 3 + 2]! - nv[2]!]
      const [x, y] = [d[0]! * u[0]! + d[1]! * u[1]! + d[2]! * u[2]!, d[0]! * w[0]! + d[1]! * w[1]! + d[2]! * w[2]!]
      const [c, e] = [dn[0]! * u[0]! + dn[1]! * u[1]! + dn[2]! * u[2]!, dn[0]! * w[0]! + dn[1]! * w[1]! + dn[2]! * w[2]!]
      aa += x * x
      ab += x * y
      bb += y * y
      ac += x * c
      bc += y * c
      ad += x * e
      bd += y * e
    }
    const det = aa * bb - ab * ab
    // the neighbours must spread over the surface in both directions: the smaller spread of the two at least a tenth of the larger
    const spread = (aa + bb) / 2
    if (near.length < 4 || det < (spread * spread) / 4 * 0.04) continue
    // dn/ds along u by least squares: the first column of the map from a step on the surface to the turn of the normal
    const along = (ax: number, ay: number): number => (bb * ax - ab * ay) / det
    const across = (ax: number, ay: number): number => (aa * ay - ab * ax) / det
    const [s11, s21, s12, s22] = [along(ac, bc), along(ad, bd), across(ac, bc), across(ad, bd)]
    const turn = Math.hypot(s11, s21)
    // the principal curvatures of the symmetric part, the larger in magnitude and its direction (e1, e2) in (u, w); the line it draws runs across it
    const sym = (s12 + s21) / 2
    const mean = (s11 + s22) / 2
    const half = Math.hypot((s11 - s22) / 2, sym)
    const ridge = Math.abs(mean + half) >= Math.abs(mean - half) ? mean + half : mean - half
    let [e1, e2] = [sym, ridge - s11]
    if (Math.hypot(e1, e2) < 1e-12) [e1, e2] = [ridge - s22, sym]
    const line = [0, 1, 2].map((i) => -e2 * u[i]! + e1 * w[i]!)
    const deg = (k: number): number => ((k * 180) / Math.PI) * CM
    out.push({ value: deg(turn), x: p[v * 3]!, y: p[v * 3 + 1]!, ridge: deg(ridge), vertical: deg(s11), crease: (Math.atan2(Math.abs(line[1]!), Math.hypot(line[0]!, line[2]!)) * 180) / Math.PI })
  }
  return out
}

/** True where a station of a thigh (the rings the measures fit) is within 15 mm of the height: the surface turns there because the stations are held, not at a junction. */
const nearThighStation = (b: CrotchBody, y: number): boolean => b.stations.some((s) => s.side !== undefined && Math.abs(s.y - y) < 0.015)

/**
 * The thigh's own roundness: ANSUR II `thighcircumference` (at the gluteal furrow, the thigh's juncture with the buttock), class means of the individual records by sex and class of BMI
 * (thin, normal, full, obese; n = 4082 men, 1986 women; anatomia/fonte-vao-coxas.md section 2 [C]), metres, read at the body's adult-equivalent BMI and scaled by its stature over the
 * survey's reference stature (a length). Its section's radius C / 2 pi (8.4 to 11.2 cm for the adults) is the curvature the skin already has across the thigh where it meets the trunk:
 * a line of the skin there is no sharper than the thigh it lies on (boneco/auditoria/auditoria-guardas.md, notes 1 and 4, 2026-12-14). DERIVED, confidence low to medium: no source
 * measures the curvature of the skin at the hip or the root of the thigh; this is a floor, not the shape the skin must have.
 */
const THIGH_GIRTH = { male: [0.527, 0.574, 0.625, 0.688], female: [0.545, 0.592, 0.642, 0.705] } as const
export const thighRadiusOf = (b: CrotchBody, stature: number): number =>
  (atBmi(THIGH_GIRTH[b.sex], b.sex, b.bmi) / (2 * Math.PI)) * ((stature * 1000) / ANTHROPOMETRY_REFERENCE.body.referenceStatureMm[b.sex])
/**
 * The floor of the hip side's radius: the thigh's own section radius (`thighRadiusOf`). It replaces the S of two arcs over the sourced buttock-to-crotch height with a declared 0.5 cm taper
 * (2026-12-13): that S is the gentlest outline with that height and taper, so it is the most a body can reach, not a floor, and it grew with 1 / taper, a number with no source.
 */
export const hipSideRadiusMin = (b: CrotchBody, stature: number): number => thighRadiusOf(b, stature)
/** The window of the hip side's radius: 15 mm of arc either side, the scale of the source's S (4 to 6 cm tall), not 7.5 mm, which would read the limit surface's own 2.5 mm cells on a near-straight outline. */
const HIP_WINDOW = 0.015

/**
 * The side of the hip seen from the front: the frontal outline of the limit surface (the point of each horizontal section furthest from the midline, +x side, every 2 mm of height)
 * from 5 cm under the crotch (the foot of the old junction band) up to the hips level, and its least radius of curvature, with where it is.
 */
export const hipSideRadius = (b: CrotchBody): Placed => {
  const surface = limitSurfaceOf(b)
  const hipsY = b.stations.find((st) => st.id === 'torso.hips')!.y
  const pts: Point[] = []
  for (let y = b.crotchY - 0.05; y <= hipsY; y += 0.002) {
    let x = -Infinity
    for (const { points } of sectionOf(surface, 1, y)) for (const q of points) x = Math.max(x, q[0])
    if (Number.isFinite(x)) pts.push([x, y, 0])
  }
  let least: Placed = { value: Infinity, x: NaN, y: NaN }
  for (const q of radiiAlong(pts, HIP_WINDOW, false)) if (q.value < least.value) least = { value: q.value, x: q.at[0], y: q.at[1] }
  return least
}

/**
 * The iliac crest is no crease, on the surface: how fast the normal turns per centimetre along the vertical normal section of the limit surface (`turningField`) on the front half, within
 * 1 cm of the crest ring, against the most it turns 2 to 7 cm under it and 2 to 6 cm over it (the reach of the mesh guard it replaces, mannequin-lower-trunk-shading, which read two vertical
 * planes of the mesh: the crest's turn of a full body is at its side, 14 to 15 cm out). The worst place of each.
 */
export const crestTurning = (b: CrotchBody) => {
  const crest = b.crestY!
  const all = turningField(b, (_x, y, z) => z >= b.zCentre && y >= crest - 0.07 && y <= crest + 0.06)
  const across = all.filter((q) => Math.abs(q.y - crest) <= 0.01)
  const elsewhere = all.filter((q) => Math.abs(q.y - crest) >= 0.02)
  return { across: worst(across), elsewhere: worst(elsewhere) }
}

/**
 * g1(b) where no specific guard reads: the front half of the skin (as far out as the front columns reach) between the junction band at the crotch ring (12 mm over the crotch, read by
 * `crotchBandTurning` and `glutealFold`) and the crest guard's window (7 cm under the crest, read by `crestTurning`), outside the turn zone: the side of the hip at the split and the
 * inguinal region. Only convex horizontal ridges count there (the larger principal curvature positive, its line within RIDGE_LEVEL of the horizontal): a bar or a hem across the hip. The
 * inguinal groove is anatomy and is left out: a concave crease along the line from the anterior superior iliac spine to the pubic tubercle, "its lateral half runs obliquely, while the
 * medial half is almost horizontal" (StatPearls, Inguinal Ligament, NCBI NBK542321; boneco/auditoria/auditoria-guardas.md, note 2). The ridge is held against how fast the normal turns in
 * the rest of the same skin (the trunk above the waist, the thigh from 6 cm under the crotch down away from the stations), the worst place of each.
 */
const RIDGE_LEVEL = 25
export const junctionTurningOnSurface = (b: CrotchBody) => {
  const p = b.positions
  let reach = 0
  for (const column of frontColumns(b)) for (const v of column) reach = Math.max(reach, Math.abs(p[v * 3]!))
  const from = b.crotchY + 0.012
  const to = b.crestY === undefined ? b.waistY : b.crestY - 0.07
  const all = turningField(b, (x, _y, z) => z >= b.zCentre && Math.abs(x) <= reach)
  const outside = all.filter((q) => q.y > from && q.y < to && !inTurnZone(b, q.x, q.y) && q.ridge > 0 && q.crease < RIDGE_LEVEL)
  const rest = all.filter((q) => q.y > b.waistY || (q.y < b.crotchY - 0.05 - H && !nearThighStation(b, q.y)))
  return { outside: worst(outside.map((q) => ({ value: q.ridge, x: q.x, y: q.y }))), rest: worst(rest) }
}

/**
 * The junction band: the height of the thigh's crotch ring (12 mm either side) outside the turn zone, on the front half of the thigh (in front of the crotch ring's centre). Where the skin
 * draws a horizontal line there (the line of its larger principal curvature within BAND_LEVEL of the horizontal), the vertical curvature, either sign, against the curvature of the thigh's
 * own section (1 / `thighRadiusOf`, ANSUR II `thighcircumference`): a horizontal line sharper than the roundness of the thigh it lies on is a band. It replaces "no faster than the most of
 * the rest of the thigh", which held the root of the thigh, where it widens into the trunk, to its straightest stretch (boneco/auditoria/auditoria-guardas.md, note 1). The back half is the
 * gluteal fold's (a crease by the anatomy: see `glutealFold`).
 */
const BAND_LEVEL = 30
export const crotchBandTurning = (b: CrotchBody, stature: number) => {
  const band = turningField(b, (x, y, z) => x > 0 && Math.abs(y - b.crotchY) <= 0.012 && z >= b.zCentre).filter((q) => !inTurnZone(b, q.x, q.y) && q.crease < BAND_LEVEL)
  return { across: worst(band.map((q) => ({ value: Math.abs(q.vertical), x: q.x, y: q.y }))), bound: (180 / Math.PI / thighRadiusOf(b, stature)) * CM }
}

/**
 * The gluteal fold's height under the crotch, at its lowest behind the middle of the thigh: Hsiao, Bradtmiller and Whitestone 2003 (Ergonomics 46(12):1233; anatomia/fonte-vao-coxas.md
 * section 1, read): 1.3 cm in men (crotch 80.7 cm), 2.1 cm in women (75.9 cm), scaled by the stature against the reference adult of the sex. FOLD_TOLERANCE: the dent is read against a
 * 1.5 cm chord on a 2 mm grid and the source is a small sample, so the fold is where the source puts it within 1 cm. Its depth has no source and is not checked.
 */
export const FOLD_BELOW_CROTCH = { male: 0.013, female: 0.021 } as const
export const FOLD_TOLERANCE = 0.01

/**
 * The gluteal fold on the limit surface: the back outline of the thigh's middle (the back-most point of each horizontal section within a sixth of the thigh's breadth of its centre, every
 * 2 mm of height, from 4 cm above the crotch to 6 cm under it), and the height where it dents in the most against the chord over `FOLD_SPAN` either side (the dent's depth, metres).
 */
const FOLD_SPAN = 0.015
export const glutealFold = (b: CrotchBody): { readonly y: number; readonly depth: number } => {
  const surface = limitSurfaceOf(b)
  const ys: number[] = []
  const zs: number[] = []
  for (let y = b.crotchY - 0.06; y <= b.crotchY + 0.04; y += 0.002) {
    let z = Infinity
    for (const { points } of sectionOf(surface, 1, y)) for (const q of points) if (Math.abs(q[0] - b.thighX) < b.thighHalf / 3) z = Math.min(z, q[2])
    if (Number.isFinite(z)) {
      ys.push(y)
      zs.push(z)
    }
  }
  const reach = Math.round(FOLD_SPAN / 0.002)
  let best = { y: NaN, depth: -Infinity }
  for (let i = reach; i < ys.length - reach; i++) {
    const dent = zs[i]! - (zs[i - reach]! + zs[i + reach]!) / 2
    if (dent > best.depth) best = { y: ys[i]!, depth: dent }
  }
  return best
}
