import { ringPoint, samplesBetween, smooth, smoother } from './loft'
import type { Ring } from './loft'

const TAU = Math.PI * 2

/**
 * Ratios of the drawing, not anatomy:
 * - the gluteal cleft: its depth at the hips (a share of the hips' depth), its half width (a share of the hips' breadth) and how far above the hips it fades into the sacrum (a share
 *   of the way to the top of the piece);
 * - how round the hips section may be at the back and sides (the exponent cap; the front keeps the measured one) and the most the buttocks round in under the hips, down to the
 *   split (a share of the hips' back depth; they round in until the trunk's back there is the thigh's own at the crotch);
 * - where the trunk ring splits into the two thighs (a share of the way from the crotch up to the hip joints), and how deep the gluteal fold tucks the back of the thigh in under
 *   the buttock (a share of the thigh's depth);
 * - how the vertices crowd at the back midline (the cleft) and the front midline (the pubic mound): their weight along the outline, inside a band of the cleft's half width.
 */
const CLEFT_OF_DEPTH = 0.1
const CLEFT_HALF_OF_BREADTH = 0.08
const CLEFT_FADE_OF_TOP = 0.7
const SHAPE_CAP = 2.6
const BUTTOCK_ROUND_MAX = 0.7
const SPLIT_OF_DROP = 0.4
const FOLD_OF_THIGH_DEPTH = 0.012
const MIDLINE_CROWD = 3
/**
 * The gluteal fold is a curve, not a ring: along each column of the thigh between the split (0) and the crotch (1) the tuck is a bump this wide, centred lowest under the middle of
 * the buttock and rising towards both its ends (the fold's arc seen from behind).
 */
const FOLD_LOW = 0.78
const FOLD_HIGH = 0.5
const FOLD_HALF_WIDTH = 0.5
/** Rings of each thigh between the split and the crotch (a column through them is one curve, tangent to the trunk above and to the thigh below). */
const THIGH_STEPS = 8
/** The most a span of the trunk may be between two rings, metres: the skin is flat between rings, so the surface goes round no faster than this. */
const MAX_RING_SPACING = 0.02
/** The inguinal crease: a shallow groove in the front from each anterior hip bone (at the first torso level above the hips, this share of its half breadth out) down to the crotch, this deep and this wide (shares of the hips' depth). */
const ASIS_OF_HALF_BREADTH = 0.72
const CREASE_OF_DEPTH = 0.05
const CREASE_WIDTH_OF_DEPTH = 0.12
/** The pelvis holds the midline: a hip's share rises from 0 on the midplane to its own over this band (a share of the hip joint's distance from the midline), and the hold lets go over this ramp below the crotch (a share of the hip joints' drop to the crotch). */
const MIDLINE_BAND_OF_HIP = 1.6
const RAMP_OF_DROP = 2.4

type Point = readonly [number, number]

export type LowerTrunkSpec = {
  /** The piece's top (pelvis-node y: the thoracic joint, at the lowest ribs, less its gap). */
  readonly top: number
  /** The lumbosacral joint's pelvis-node height (the gluteal cleft fades into the sacrum below it). */
  readonly lumbarY: number
  /** The hip joints in the pelvis node's frame: the left at (+x, y, z), the right mirrored. */
  readonly hip: readonly [number, number, number]
  /** The pelvis-node height of the hips' torso level (its ring carries the station); the section is held below it. */
  readonly hipsY: number
  /** The trunk's surface at pelvis-node height `y` (the torso levels' curves: breadth, depth in front of and behind the spine line, exponent). */
  readonly trunkAt: (y: number) => { readonly breadth: number; readonly front: number; readonly back: number; readonly shape: number }
  /** The torso levels inside the piece above the hips, pelvis-node heights (each gets a ring that is its section). */
  readonly levels: readonly { readonly y: number; readonly id: string }[]
  /** The left thigh's rings in the hip node's frame, from its section at the crotch (the `proximal` station) to its knee-side end: a ring's `y` is minus its distance from the joint. */
  readonly thighRings: readonly Ring[]
  /** Vertices around a thigh ring: a multiple of 8 (the trunk ring has one and a half times as many). */
  readonly segments: number
}

export type LowerTrunk = {
  /** Vertex positions in the pelvis node's frame (x, y, z). */
  readonly positions: Float32Array
  readonly indices: readonly number[]
  /** Triangles before this index (x3) are the skin, the rest the top cap. */
  readonly capStart: number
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
}

/** Moves and stretches the points so that their extents are exactly the declared ones. */
const fitted = (points: readonly Point[], breadth: number, depth: number, cz: number): Point[] => {
  const xs = points.map((p) => p[0])
  const zs = points.map((p) => p[1])
  const x0 = Math.min(...xs)
  const x1 = Math.max(...xs)
  const z0 = Math.min(...zs)
  const z1 = Math.max(...zs)
  return points.map(([x, z]) => [-breadth / 2 + ((x - x0) * breadth) / (x1 - x0), cz - depth / 2 + ((z - z0) * depth) / (z1 - z0)] as const)
}

/**
 * The trunk from the lowest ribs down, the pelvis and both thighs down to the knees as ONE closed branching surface (spec 027, the skin's lower trunk):
 * - the trunk rings come down from the thoracic joint (the lowest ribs) through the waist and the iliac crest, each measured level its own section, to the hips (their section at the
 *   hip joints' level, the exponent capped so the hips are round) and on to the split, a little above the crotch: the buttocks round in under the hips, and behind the gluteal cleft
 *   between the two masses, deepest at the hips and fading into the sacrum; in front a shallow inguinal crease runs from each anterior hip bone down to the crotch;
 * - at the split the ring becomes two thigh rings: each thigh takes its half of the trunk ring (front midline, its side, back midline) and closes it with the saddle, a curve in the
 *   midplane from the pubic mound in front down to the crotch and up to the bottom of the cleft behind, whose vertices both thighs share; there is no overlapping shell and no
 *   crossing surface, every edge has exactly two triangles;
 * - below the split each column of a thigh ring is one curve to the thigh's crotch section (the measures' `proximal` station), tangent to the trunk above and to the thigh below, the
 *   back tucked in on the way along a curved line (the gluteal fold); from the crotch section the thigh's own rings go on to its knee-side end, closed by a cap.
 * The skin follows four bones (the fold is the skinning's, in mannequin.ts): each vertex takes a share of each hip's turn, all of its hip's on a thigh ring (so the thigh turns rigidly
 * with it), half and half on the midline going to all of its side's at the hip joint's x; the vertices above the lumbosacral joint go over to the lumbar joint (mannequin.ts).
 */
export const lowerTrunk = (spec: LowerTrunkSpec): LowerTrunk => {
  const n = spec.segments
  if (n % 8 !== 0) throw new RangeError(`segments ${n} must be a multiple of 8`)
  const q = n / 8
  const half = (3 * n) / 4
  const m = 2 * half
  const [hx, hy, hz] = spec.hip
  const crotchRing = spec.thighRings[0]!
  const crotchY = hy + crotchRing.y
  const drop = hy - crotchY
  const splitY = crotchY + SPLIT_OF_DROP * drop
  const hipsY = spec.hipsY
  const hips = spec.trunkAt(hipsY)
  const cleftDepth = CLEFT_OF_DEPTH * (hips.front + hips.back)
  const cleftHalf = CLEFT_HALF_OF_BREADTH * hips.breadth
  const cleftTop = hipsY + CLEFT_FADE_OF_TOP * (spec.lumbarY - hipsY)
  // the buttocks round in under the hips down to the split, where the trunk's back is the thigh's own back at the crotch (the surface goes on down into the thigh, no ledge under the buttock)
  const thighBack = crotchRing.depth / 2 - hz - (crotchRing.cz ?? 0)
  const buttockRound = Math.min(BUTTOCK_ROUND_MAX, Math.max(0, 1 - thighBack / hips.back) / ((hipsY - splitY) / (hipsY - crotchY)) ** 2)
  // and in front the trunk goes over to the thigh's own front at the crotch by the split, the same way: the hips' front held down to the split and the thigh's front at the crotch ring being
  // forward of it by a few millimetres, the surface rose to a ridge across both thighs at crotch height (the hem of a pair of shorts)
  const thighFront = hz + (crotchRing.cz ?? 0) + crotchRing.depth / 2
  // the hips' round section goes over to the trunk's own sections by the first measured level above it, which is its own section exactly
  const above = spec.levels.filter((l) => l.y > hipsY + 1e-9 && l.y < spec.top - 1e-9)
  const blendTop = Math.min(spec.top, ...above.map((l) => l.y))

  /** The trunk's outline at height `y`: `m` points, j = 0 the front midline, turning towards +x, j = m/2 the back midline; crowded at both midlines. */
  const trunkOutline = (y: number): Point[] => {
    const over = y >= hipsY
    const w = over ? smoother((y - hipsY) / (blendTop - hipsY)) : 0
    const here = spec.trunkAt(Math.max(y, hipsY))
    const lerp = (a: number, b: number): number => a + (b - a) * w
    const breadth = lerp(hips.breadth, here.breadth)
    const front = lerp(hips.front, here.front) + (over ? 0 : (thighFront - hips.front) * smooth((hipsY - y) / (hipsY - splitY)))
    const back = lerp(hips.back, here.back) * (over ? 1 : 1 - buttockRound * ((hipsY - y) / (hipsY - crotchY)) ** 2)
    const shape = lerp(Math.min(hips.shape, SHAPE_CAP), here.shape)
    const frontPower = lerp(hips.shape, here.shape)
    const depth = front + back
    const cz = (front - back) / 2
    const cleft = cleftDepth * (y >= cleftTop ? 0 : 1 - smooth((y - hipsY) / (cleftTop - hipsY)))
    const at = (a: number): Point => {
      const [x, z] = ringPoint({ y: 0, breadth, depth, shape, frontPower, cz }, a)
      const behind = smooth(-2 * Math.cos(a))
      return [x, z + cleft * behind * Math.max(0, 1 - (x / cleftHalf) ** 2) ** 2]
    }
    // the half outline, front to back, sampled finely and then picked at equal steps of a length that counts the midline bands MIDLINE_CROWD times
    const fine = 720
    const pts = Array.from({ length: fine + 1 }, (_, i) => at((i / fine) * Math.PI))
    const cum = [0]
    for (let i = 1; i <= fine; i++) {
      const [x0, z0] = pts[i - 1]!
      const [x1, z1] = pts[i]!
      const crowd = Math.abs((x0 + x1) / 2) < cleftHalf ? MIDLINE_CROWD : 1
      cum.push(cum[i - 1]! + Math.hypot(x1 - x0, z1 - z0) * crowd)
    }
    const total = cum[fine]!
    const left: Point[] = []
    let i = 0
    for (let j = 0; j <= half; j++) {
      const s = (j / half) * total
      while (i < fine - 1 && cum[i + 1]! < s) i++
      const t = cum[i + 1]! > cum[i]! ? (s - cum[i]!) / (cum[i + 1]! - cum[i]!) : 0
      left.push([pts[i]![0] + (pts[i + 1]![0] - pts[i]![0]) * t, pts[i]![1] + (pts[i + 1]![1] - pts[i]![1]) * t])
    }
    left[0] = [0, left[0]![1]]
    left[half] = [0, left[half]![1]]
    const ring: Point[] = [...left, ...left.slice(1, half).reverse().map(([x, z]): Point => [-x, z])]
    return fitted(ring, breadth, depth, cz)
  }

  // ---- vertices
  const pos: number[] = []
  const add = (x: number, y: number, z: number): number => {
    pos.push(x, y, z)
    return pos.length / 3 - 1
  }
  const stations: { id: string; y: number; side?: 1 | -1 }[] = []
  // rings between the marks: two, and as many more as keep every span within MAX_RING_SPACING (the surface between two rings is flat, so a rounding that takes longer than a ring to turn is a corner)
  const marks = [splitY, hipsY, ...above.map((l) => l.y), spec.top].sort((a, b) => a - b)
  const ys = marks
    .slice(0, -1)
    .flatMap((from, i) => samplesBetween(from, marks[i + 1]!, [], Math.max(2, Math.ceil((marks[i + 1]! - from) / MAX_RING_SPACING) - 1)).slice(0, -1))
    .concat(spec.top)
    .reverse()
  const rings: Ring[] = []
  const trunk: number[][] = ys.map((y) => {
    const outline = trunkOutline(y)
    const xs = outline.map((p) => p[0])
    const zs = outline.map((p) => p[1])
    const station = Math.abs(y - hipsY) < 1e-12 ? 'torso.hips' : above.find((l) => Math.abs(l.y - y) < 1e-12)?.id
    if (station) stations.push({ id: station, y })
    rings.push({ y, breadth: Math.max(...xs) - Math.min(...xs), depth: Math.max(...zs) - Math.min(...zs), cz: (Math.max(...zs) + Math.min(...zs)) / 2, outline, station })
    return outline.map(([x, z]) => add(x, y, z))
  })
  const split = trunk[trunk.length - 1]!
  const F = split[0]!
  const B = split[half]!
  const P = (v: number): [number, number, number] => [pos[v * 3]!, pos[v * 3 + 1]!, pos[v * 3 + 2]!]
  // the saddle: from the front midline down to the crotch (centred between the hip joints, front to back) and up to the bottom of the cleft, in the midplane
  const saddleCount = n / 4 - 1
  const [, , zF] = P(F)
  const [, , zB] = P(B)
  const saddle: number[] = []
  for (let s = 1; s <= saddleCount; s++) {
    const u = s / (saddleCount + 1)
    const z = u < 0.5 ? zF + (hz - zF) * smooth(2 * u) : hz + (zB - hz) * smooth(2 * u - 1)
    saddle.push(add(0, crotchY + (splitY - crotchY) * (2 * u - 1) ** 2, z))
  }
  // each thigh ring in the loft's order; the left takes F at k = n - q, B at k = n/2 + q, the right F at q, B at n/2 - q. `up` is the trunk vertex above a split vertex (none on the saddle)
  const above1 = trunk[trunk.length - 2]!
  const thighSplit = (side: 1 | -1): { ring: number[]; up: (number | undefined)[]; column: (number | undefined)[] } => {
    const ring = new Array<number>(n)
    const up = new Array<number | undefined>(n).fill(undefined)
    const column = new Array<number | undefined>(n).fill(undefined)
    if (side > 0) {
      for (let j = 0; j <= half; j++) [ring[(n - q + j) % n], up[(n - q + j) % n], column[(n - q + j) % n]] = [split[j]!, above1[j]!, j]
      for (let s = 1; s <= saddleCount; s++) ring[n - q - s] = saddle[s - 1]!
    } else {
      for (let j = half; j <= m; j++) [ring[(n / 2 - q + (j - half)) % n], up[(n / 2 - q + (j - half)) % n], column[(n / 2 - q + (j - half)) % n]] = [split[j % m]!, above1[j % m]!, j % m]
      for (let s = 1; s <= saddleCount; s++) ring[q + s] = saddle[s - 1]!
    }
    return { ring, up, column }
  }
  // the right thigh's ring is the left's mirrored: its vertex k is the left's at the mirrored angle
  const thighPoint = (side: 1 | -1, k: number, ring: Ring): [number, number, number] => {
    const [x, z] = ringPoint(ring, side * (k / n) * TAU)
    return [side * (hx + x), hy + ring.y, hz + z]
  }
  const unit = (a: readonly number[], b: readonly number[]): [number, number, number] => {
    const d = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!]
    const l = Math.hypot(d[0]!, d[1]!, d[2]!) || 1
    return [d[0]! / l, d[1]! / l, d[2]! / l]
  }
  // a ring with the section of the ring above and of the one below (the limb's straight end, its centre going on in a line) adds nothing but faces in one plane, which a turn about the hip
  // leaves a hair off that plane: it is left out
  const sameSection = (a: Ring, b: Ring): boolean => a.breadth === b.breadth && a.depth === b.depth && a.shape === b.shape
  const lengthRings = spec.thighRings.filter((ring, i, all) => ring.station !== undefined || i === 0 || i === all.length - 1 || !(sameSection(ring, all[i - 1]!) && sameSection(ring, all[i + 1]!)))
  const thighCentreX = hx + (crotchRing.cx ?? 0)
  const thighs = ([1, -1] as const).map((side) => {
    const { ring: first, up } = thighSplit(side)
    const out: number[][] = [first]
    const next = spec.thighRings[1] ?? crotchRing
    for (let step = 1; step <= THIGH_STEPS; step++) {
      const t = step / (THIGH_STEPS + 1)
      out.push(
        first.map((v, k) => {
          const a = P(v)
          const b = thighPoint(side, k, crotchRing)
          const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
          const ta = up[k] === undefined ? unit(a, b) : unit(P(up[k]!), a)
          const tb = unit(b, thighPoint(side, k, next))
          const h00 = 2 * t ** 3 - 3 * t ** 2 + 1
          const h10 = t ** 3 - 2 * t ** 2 + t
          const h01 = -2 * t ** 3 + 3 * t ** 2
          const h11 = t ** 3 - t ** 2
          // across and front to back the column runs from the split to the crotch ring without going beyond either end (a monotone Hermite: end slopes that point against the way it goes
          // are zero and the two together at most three times the secant): the tangents of the trunk above and of the thigh below, which lean different ways, bowed the column out past
          // the thigh's own front at the crotch, a ridge across both thighs. Down it (y) the tangents stay as they are, so the rings keep their spacing
          const point = [0, 1, 2].map((c) => {
            const secant = b[c]! - a[c]!
            let m0 = length * ta[c]!
            let m1 = length * tb[c]!
            if (c !== 1) {
              if (m0 * secant <= 0) m0 = 0
              if (m1 * secant <= 0) m1 = 0
              const reach = Math.hypot(m0, m1) / (3 * Math.abs(secant) || 1)
              if (reach > 1) [m0, m1] = [m0 / reach, m1 / reach]
            }
            return h00 * a[c]! + h10 * m0 + h01 * b[c]! + h11 * m1
          }) as [number, number, number]
          // the gluteal fold: the back of the thigh's own side (not the saddle) tucks in under the buttock, along an arc lowest under the middle of the buttock
          if (up[k] !== undefined) {
            const behind = Math.max(0, -Math.cos((k / n) * TAU))
            const lateral = Math.max(-1, Math.min(1, (side * b[0] - thighCentreX) / (crotchRing.breadth / 2)))
            const at = FOLD_LOW + (FOLD_HIGH - FOLD_LOW) * lateral * lateral
            const bump = Math.max(0, 1 - ((t - at) / FOLD_HALF_WIDTH) ** 2) ** 2
            point[2] += FOLD_OF_THIGH_DEPTH * crotchRing.depth * behind * behind * bump
          }
          return add(...point)
        }),
      )
    }
    for (const ring of lengthRings) out.push(Array.from({ length: n }, (_, k) => add(...thighPoint(side, k, ring))))
    for (const ring of spec.thighRings) if (ring.station) stations.push({ id: ring.station, y: hy + ring.y, side })
    return out
  })
  const crotchIndex = THIGH_STEPS + 1
  // each column off the saddle climbs from the crotch ring: the thigh's step rings, then the trunk column above its split vertex
  const columns = thighs.flatMap((rings, t) => {
    const { column } = thighSplit(t === 0 ? 1 : -1)
    return column.flatMap((j, k) => (j === undefined ? [] : [[...rings.slice(0, crotchIndex + 1).map((ring) => ring[k]!).reverse(), ...trunk.slice(0, -1).map((ring) => ring[j]!).reverse()]]))
  })

  // ---- the inguinal crease: from each anterior hip bone (front of the first level above the hips) down to the crotch, a shallow groove on the front of the skin
  const asis = { x: ASIS_OF_HALF_BREADTH * (spec.trunkAt(blendTop).breadth / 2), y: blendTop }
  const creaseDepth = CREASE_OF_DEPTH * (hips.front + hips.back)
  const creaseWidth = CREASE_WIDTH_OF_DEPTH * (hips.front + hips.back)
  const lastCrease = pos.length / 3
  for (let v = 0; v < lastCrease; v++) {
    const y = pos[v * 3 + 1]!
    if (y <= crotchY || y >= asis.y) continue
    const u = (y - crotchY) / (asis.y - crotchY)
    const lineX = u * asis.x
    const d = (Math.abs(pos[v * 3]!) - lineX) / creaseWidth
    // only the front half of the body, fading out at both ends of the line and at the front midline (the pubic mound, the most forward point of a measured section, is never pressed in)
    const front = smooth((pos[v * 3 + 2]! - hz) / (0.25 * (hips.front + hips.back)))
    pos[v * 3 + 2] = pos[v * 3 + 2]! - creaseDepth * Math.exp(-d * d) * smooth(Math.abs(pos[v * 3]!) / creaseWidth) * front * smooth(u / 0.25) * (1 - smooth((u - 0.75) / 0.25))
  }

  // ---- triangles: descending rings, the loft's winding
  const indices: number[] = []
  const strip = (upper: readonly number[], lower: readonly number[]): void => {
    const count = upper.length
    for (let k = 0; k < count; k++) {
      const a = upper[k]!
      const b = upper[(k + 1) % count]!
      const c = lower[k]!
      const d = lower[(k + 1) % count]!
      indices.push(a, c, b, b, c, d)
    }
  }
  // a cap has its own copies of the ring's vertices (its normals are flat, not smoothed into the side)
  const copies: number[] = []
  const fan = (side: readonly number[], up: boolean): void => {
    const ring = side.map((v) => add(...P(v)))
    side.forEach((v, k) => copies.push(ring[k]!, v))
    const centre = add(...ring.map(P).reduce<[number, number, number]>((sum, p) => [sum[0] + p[0] / ring.length, sum[1] + p[1] / ring.length, sum[2] + p[2] / ring.length], [0, 0, 0]))
    for (let k = 0; k < ring.length; k++) {
      const a = ring[k]!
      const b = ring[(k + 1) % ring.length]!
      if (up) indices.push(centre, a, b)
      else indices.push(centre, b, a)
    }
  }
  for (let i = 0; i < trunk.length - 1; i++) strip(trunk[i]!, trunk[i + 1]!)
  const sideOf: number[] = []
  thighs.forEach((thigh, h) => {
    for (let i = 0; i < thigh.length - 1; i++) strip(thigh[i]!, thigh[i + 1]!)
    for (const ring of thigh.slice(1)) for (const v of ring) sideOf[v] = h === 0 ? 1 : -1
  })
  // the thighs' knee-side ends are closed in the skin's own colour (the knee joint sits on them), the trunk's top in the seam's dark
  thighs.forEach((thigh, h) => {
    const first = pos.length / 3
    fan(thigh[thigh.length - 1]!, false)
    for (let v = first; v < pos.length / 3; v++) sideOf[v] = h === 0 ? 1 : -1
  })
  const capStart = indices.length
  fan(trunk[0]!, true)

  // ---- shares: how much of each hip's turn a vertex takes; the pelvis, which does not turn, takes the rest (the fold itself is the skinning's, mannequin.ts). A vertex on the left of the
  // midline takes the left hip's share only and one on the right the right's, so the hips' different angles (the stride) never shear the surface across the midline. A hip's share is 1
  // less the pelvis's hold, the product of two smooth factors:
  // - across the body the pelvis keeps the midline: the hold is 1 on the midplane (the saddle, the pubic mound, the cleft) and falls with the distance from it to 0 at the band's width;
  // - down the thigh the hold lets go: on a thigh vertex it falls to 0 over the ramp beyond the saddle's reach from the side axis, so the thigh turns rigidly with its hip below the groin.
  // Neither depends on the angle about the side axis, so on a slice across the body (and at one distance from the axis) the turn is the same all round: nothing can pass through anything.
  const count = pos.length / 3
  const thighSide = Int8Array.from({ length: count }, (_, v) => sideOf[v] ?? 0)
  const share = new Float32Array(count * 2)
  const band = MIDLINE_BAND_OF_HIP * hx
  const ramp = RAMP_OF_DROP * drop
  const radiusOf = (v: number): number => Math.hypot(pos[v * 3 + 1]! - hy, pos[v * 3 + 2]! - hz)
  const apex = Math.max(...saddle.map(radiusOf))
  for (let v = 0; v < count; v++) {
    const x = pos[v * 3]!
    const held = (1 - smooth(Math.abs(x) / band)) * (thighSide[v] === 0 ? 1 : 1 - smooth((radiusOf(v) - apex) / ramp))
    share[v * 2] = x > 0 ? 1 - held : 0
    share[v * 2 + 1] = x < 0 ? 1 - held : 0
  }
  return {
    positions: new Float32Array(pos),
    indices,
    capStart,
    share,
    copies,
    rings,
    splitY,
    crotchY,
    crotchRings: { L: thighs[0]![crotchIndex]!, R: thighs[1]![crotchIndex]! },
    thighSide,
    stations,
    columns,
  }
}
