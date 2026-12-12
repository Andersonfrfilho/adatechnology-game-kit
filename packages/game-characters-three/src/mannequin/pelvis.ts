import { ringPoint, samplesBetween, smooth } from './loft'
import type { Ring } from './loft'

const TAU = Math.PI * 2

/**
 * Ratios of the drawing, not anatomy:
 * - the gluteal cleft: its depth at the hips (a share of the hips' depth), its half width (a share of the hips' breadth) and how far above the hips it fades into the sacrum (a share
 *   of the way to the top of the piece);
 * - how round the hips section may be at the back and sides (the exponent cap; the front keeps the measured one) and how much the buttocks round in under the hips, down to the
 *   split (a share of the hips' back depth at the crotch);
 * - where the trunk ring splits into the two thighs (a share of the way from the crotch up to the hip joints), and how deep the gluteal fold tucks the back of the thigh in under
 *   the buttock (a share of the thigh's depth);
 * - how the vertices crowd at the back midline (the cleft) and the front midline (the pubic mound): their weight along the outline, inside a band of the cleft's half width;
 * - the skinning: how far above the hip joints the thigh starts to pull the surface (a share of the drop from the hip joints to the crotch).
 */
const CLEFT_OF_DEPTH = 0.1
const CLEFT_HALF_OF_BREADTH = 0.08
const CLEFT_FADE_OF_TOP = 0.7
const SHAPE_CAP = 2.6
const BUTTOCK_ROUND = 0.25
const SPLIT_OF_DROP = 0.4
const FOLD_OF_THIGH_DEPTH = 0.025
const MIDLINE_CROWD = 3
const BLEND_ABOVE_OF_DROP = 1
/** The hip's share runs from the ray this far below the joint's horizontal (all its) to this far above (none), radians: a span wider than the hip's widest turn. */
const BLEND_BOTTOM_ANGLE = -1.25
const BLEND_TOP_ANGLE = 1.25
/** How far across the midline a hip's crease reaches (a share of the hip joint's distance from it): beyond it the other hip's crease alone shapes the surface. */
const CREASE_ACROSS = 0.3
/** The thigh rings between the split and the crotch: how far along (0 split, 1 crotch) and how much of the gluteal fold each carries. */
const THIGH_STEPS = [
  { w: 0.35, fold: 0.6 },
  { w: 0.7, fold: 1 },
] as const

type Point = readonly [number, number]

export type LowerTrunkSpec = {
  /** The piece's top (pelvis-node y: the lumbosacral joint less its gap). */
  readonly top: number
  /** The hip joints in the pelvis node's frame: the left at (+x, y, z), the right mirrored. */
  readonly hip: readonly [number, number, number]
  /** The pelvis-node height of the hips' torso level (its ring carries the station); the section is held below it. */
  readonly hipsY: number
  /** The trunk's surface at pelvis-node height `y` (the torso levels' curves: breadth, depth in front of and behind the spine line, exponent). */
  readonly trunkAt: (y: number) => { readonly breadth: number; readonly front: number; readonly back: number; readonly shape: number }
  /** The pelvis-node heights of the torso levels inside the piece (each gets a ring). */
  readonly levels: readonly number[]
  /** The left thigh's section at the crotch (the thigh's `proximal` station), in the hip node's frame: its ring's `y` is minus the station's distance from the joint. */
  readonly crotchRing: Ring
  /** Vertices around a thigh ring: a multiple of 8 (the trunk ring has one and a half times as many). */
  readonly segments: number
}

export type LowerTrunk = {
  /** Vertex positions in the pelvis node's frame (x, y, z). */
  readonly positions: Float32Array
  readonly indices: readonly number[]
  /** Triangles before this index (x3) are the skin, the rest the top cap. */
  readonly capStart: number
  /** Per vertex, the weights of the pelvis, the left hip and the right hip (they sum to 1). */
  readonly weights: Float32Array
  /**
   * Per vertex, its side of each hip's crease (left, right): positive on the trunk's side (above the hip joint at rest), negative on the thigh's, the size how much the crease may
   * move it (none on the crotch rings, where the thigh piece starts; fading out towards the other hip across the midline).
   */
  readonly crease: Float32Array
  /** The trunk rings (top to the split), for the checks that read sections. */
  readonly rings: readonly Ring[]
  /** The pelvis-node heights of the split and of the crotch (the saddle's lowest point, the thighs' crotch station). */
  readonly splitY: number
  readonly crotchY: number
  /** Indices of the vertices of each thigh's crotch ring, in the loft's order (k = 0 straight ahead, turning towards +x): the thigh piece starts on them. */
  readonly crotchRings: { readonly L: readonly number[]; readonly R: readonly number[] }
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
 * The lower trunk, the pelvis and both upper thighs as ONE closed branching surface (spec 027, the skin's lower trunk):
 * - the trunk rings come down from the lumbosacral joint to the split, a little above the crotch: the torso levels' sections (the hips' own at the hip joints' level, the exponent
 *   capped so the hips are round), the buttocks rounding in under the hips, and behind the gluteal cleft between the two masses, deepest at the hips and fading into the sacrum;
 * - at the split the ring becomes two thigh rings: each thigh takes its half of the trunk ring (front midline, its side, back midline) and closes it with the saddle, a curve in the
 *   midplane from the pubic mound in front down to the crotch and up to the bottom of the cleft behind, whose vertices both thighs share; there is no overlapping shell and no
 *   crossing surface, every edge has exactly two triangles;
 * - below the split each thigh ring is carried onto the thigh's crotch section (the measures' `proximal` station, at the crotch), the back tucked in on the way (the gluteal fold),
 *   the front sloping from the mound into the groin on each side (the inguinal V); the thigh piece starts on that ring.
 * The skin follows three bones: the pelvis, and each hip from a little above the hip joints (none) down to the crotch ring (all of it, so the thigh piece meets it at every pose), its
 * side share going from half on the midline to all of it at the hip joint's x.
 */
export const lowerTrunk = (spec: LowerTrunkSpec): LowerTrunk => {
  const n = spec.segments
  if (n % 8 !== 0) throw new RangeError(`segments ${n} must be a multiple of 8`)
  const q = n / 8
  const half = (3 * n) / 4
  const m = 2 * half
  const [hx, hy, hz] = spec.hip
  const crotchY = hy + spec.crotchRing.y
  const drop = hy - crotchY
  const splitY = crotchY + SPLIT_OF_DROP * drop
  const hipsY = spec.hipsY
  const hips = spec.trunkAt(hipsY)
  const cleftDepth = CLEFT_OF_DEPTH * (hips.front + hips.back)
  const cleftHalf = CLEFT_HALF_OF_BREADTH * hips.breadth
  const cleftTop = hipsY + CLEFT_FADE_OF_TOP * (spec.top - hipsY)

  /** The trunk's outline at height `y`: `m` points, j = 0 the front midline, turning towards +x, j = m/2 the back midline; crowded at both midlines. */
  const trunkOutline = (y: number): Point[] => {
    const above = y >= hipsY
    const w = above ? smooth((y - hipsY) / (spec.top - hipsY)) : 0
    const here = spec.trunkAt(Math.max(y, hipsY))
    const lerp = (a: number, b: number): number => a + (b - a) * w
    const breadth = lerp(hips.breadth, here.breadth)
    const front = lerp(hips.front, here.front)
    const back = lerp(hips.back, here.back) * (above ? 1 : 1 - BUTTOCK_ROUND * ((hipsY - y) / (hipsY - crotchY)) ** 2)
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
  const ys = samplesBetween(splitY, spec.top, [...new Set([hipsY, ...spec.levels])], 2).reverse()
  const rings: Ring[] = []
  const trunk: number[][] = ys.map((y) => {
    const outline = trunkOutline(y)
    const xs = outline.map((p) => p[0])
    const zs = outline.map((p) => p[1])
    rings.push({ y, breadth: Math.max(...xs) - Math.min(...xs), depth: Math.max(...zs) - Math.min(...zs), cz: (Math.max(...zs) + Math.min(...zs)) / 2, outline, station: Math.abs(y - hipsY) < 1e-12 ? 'torso.hips' : undefined })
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
  // each thigh ring in the loft's order; the left takes F at k = n - q, B at k = n/2 + q, the right F at q, B at n/2 - q
  const thighSplit = (side: 1 | -1): number[] => {
    const ring = new Array<number>(n)
    if (side > 0) {
      for (let j = 0; j <= half; j++) ring[(n - q + j) % n] = split[j]!
      for (let s = 1; s <= saddleCount; s++) ring[n - q - s] = saddle[s - 1]!
    } else {
      for (let j = half; j <= m; j++) ring[(n / 2 - q + (j - half)) % n] = split[j % m]!
      for (let s = 1; s <= saddleCount; s++) ring[q + s] = saddle[s - 1]!
    }
    return ring
  }
  // the right thigh's ring is the left's mirrored: its vertex k is the left's at the mirrored angle
  const crotchPoint = (side: 1 | -1, k: number): [number, number, number] => {
    const [x, z] = ringPoint(spec.crotchRing, side * (k / n) * TAU)
    return [side * (hx + x), crotchY, hz + z]
  }
  const thighs = ([1, -1] as const).map((side) => {
    const first = thighSplit(side)
    const out: number[][] = [first]
    for (const step of THIGH_STEPS) {
      out.push(
        first.map((v, k) => {
          const a = P(v)
          const b = crotchPoint(side, k)
          const w = smooth(step.w)
          const point: [number, number, number] = [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w]
          // the gluteal fold: the back of the thigh's own side (not the saddle) tucks in under the buttock
          const lateral = side > 0 ? k <= n / 2 + q || k >= n - q : k >= n / 2 - q || k <= q
          const behind = Math.max(0, -Math.cos((k / n) * TAU))
          if (lateral) point[2] += step.fold * FOLD_OF_THIGH_DEPTH * spec.crotchRing.depth * behind * behind
          return add(...point)
        }),
      )
    }
    out.push(Array.from({ length: n }, (_, k) => add(...crotchPoint(side, k))))
    return out
  })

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
  const fan = (side: readonly number[], up: boolean): number => {
    const ring = side.map((v) => add(...P(v)))
    copies.push([side, ring])
    const centre = add(...ring.map(P).reduce<[number, number, number]>((sum, p) => [sum[0] + p[0] / ring.length, sum[1] + p[1] / ring.length, sum[2] + p[2] / ring.length], [0, 0, 0]))
    for (let k = 0; k < ring.length; k++) {
      const a = ring[k]!
      const b = ring[(k + 1) % ring.length]!
      if (up) indices.push(centre, a, b)
      else indices.push(centre, b, a)
    }
    return centre
  }
  const capCentres: number[] = []
  const copies: [readonly number[], readonly number[]][] = []
  for (let i = 0; i < trunk.length - 1; i++) strip(trunk[i]!, trunk[i + 1]!)
  for (const thigh of thighs) {
    for (let i = 0; i < thigh.length - 1; i++) strip(thigh[i]!, thigh[i + 1]!)
    capCentres.push(fan(thigh[thigh.length - 1]!, false))
  }
  const capStart = indices.length
  fan(trunk[0]!, true)

  // ---- weights: the hips pull from a little above their joints down to the crotch ring, each on its own side (half on the midline)
  const count = pos.length / 3
  const weights = new Float32Array(count * 3)
  const own = new Map<number, 1 | -1>()
  const ringOf = new Map<number, number>()
  const belongs = (v: number, side: 1 | -1, r: number): void => {
    own.set(v, side)
    ringOf.set(v, r)
  }
  thighs.forEach((thigh, t) => thigh.slice(1).forEach((ring, r) => ring.forEach((v) => belongs(v, t === 0 ? 1 : -1, (r + 1) / (thigh.length - 1)))))
  // the crotch rings' caps belong to their thigh
  capCentres.forEach((v, t) => {
    belongs(v, t === 0 ? 1 : -1, 1)
    copies[t]![1].forEach((c) => belongs(c, t === 0 ? 1 : -1, 1))
  })
  // the share of the hip follows the angle about the joint's axis (its elevation seen from the side), not the height: points on one ray from the joint turn together, so the
  // surface beside the joint (where rows of different heights lie close to the axis) does not shear over itself; the blend spans more than the widest turn (flexion 90 deg),
  // so a turned ray never passes the one above it. Above the joint it fades out with the height, the crotch ring is the thigh's.
  const top = hy + BLEND_ABOVE_OF_DROP * drop
  for (let v = 0; v < count; v++) {
    const [x, y, z] = P(v)
    const elevation = Math.atan2(y - hy, Math.abs(z - hz))
    const r0 = ringOf.get(v) ?? 0
    const t = Math.max(r0, smooth((BLEND_TOP_ANGLE - elevation) / (BLEND_TOP_ANGLE - BLEND_BOTTOM_ANGLE)) * smooth((top - y) / (top - hy)))
    const byX = smooth(0.5 + (0.5 * x) / hx)
    const side = own.get(v)
    const r = ringOf.get(v) ?? 0
    const left = side === undefined ? byX : side > 0 ? byX + (1 - byX) * r : byX * (1 - r)
    weights[v * 3] = 1 - t
    weights[v * 3 + 1] = t * left
    weights[v * 3 + 2] = t * (1 - left)
  }
  const crease = new Float32Array(count * 2)
  for (let v = 0; v < count; v++) {
    const [x, y] = P(v)
    const r = ringOf.get(v) ?? 0
    const side = own.get(v)
    ;([1, -1] as const).forEach((hip, h) => {
      if (side !== undefined && side !== hip) return
      const reach = smooth((hip * x) / (CREASE_ACROSS * hx) + 1)
      crease[v * 2 + h] = y > hy ? reach : r < 1 ? -reach : 0
    })
  }
  return {
    positions: new Float32Array(pos),
    crease,
    indices,
    capStart,
    weights,
    rings,
    splitY,
    crotchY,
    crotchRings: { L: thighs[0]![thighs[0]!.length - 1]!, R: thighs[1]![thighs[1]!.length - 1]! },
  }
}
