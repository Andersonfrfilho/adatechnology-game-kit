import { ANTHROPOMETRY_REFERENCE, skeleton as pure } from '@adatechnology/game-characters'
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
  const { mannequin, show, rest } = posedAt(body)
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
  const pts = column.map((v) => [p[v * 3]!, p[v * 3 + 1]!, p[v * 3 + 2]!] as const)
  const arc = [0]
  for (let i = 1; i < pts.length; i++) arc.push(arc[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1], pts[i]![2] - pts[i - 1]![2]))
  const at = (t: number): [number, number, number] => {
    let i = 1
    while (i < arc.length - 1 && arc[i]! < t) i++
    const u = (t - arc[i - 1]!) / Math.max(arc[i]! - arc[i - 1]!, SMALL)
    return [pts[i - 1]![0] + (pts[i]![0] - pts[i - 1]![0]) * u, pts[i - 1]![1] + (pts[i]![1] - pts[i - 1]![1]) * u, pts[i - 1]![2] + (pts[i]![2] - pts[i - 1]![2]) * u]
  }
  const out: Placed[] = []
  for (let t = s; t <= arc[arc.length - 1]! - s + 1e-12; t += s / 4) {
    const [a, c, d] = [at(t - s), at(t), at(t + s)]
    const ac = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2])
    const cd = Math.hypot(d[0] - c[0], d[1] - c[1], d[2] - c[2])
    const ad = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2])
    const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]
    const area2 = Math.hypot(u[1]! * w[2]! - u[2]! * w[1]!, u[2]! * w[0]! - u[0]! * w[2]!, u[0]! * w[1]! - u[1]! * w[0]!)
    out.push({ value: area2 < SMALL ? Infinity : (ac * cd * ad) / (2 * area2), x: c[0], y: c[1] })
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
