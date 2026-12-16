import type { skeleton as pure } from '@adatechnology/game-characters'

import { CHEST_PROFILES } from './chest-profiles'
import type { ChestProfile } from './chest-profiles'
import { ringPoint, smooth } from './loft'
import type { Ring } from './loft'

/**
 * The front of the chest (spec 027): two breasts on an adult woman, two pectorals on an adult man, drawn on the thoracic piece's rings from `measures.sections.chestFront`.
 * Each ring of the piece is the trunk's section (the envelope: at the nipple line its depth reaches the mound's apex, as the calliper does) with its front taken back to the
 * chest wall by `recess`, and a mound per side added in front of the wall, along z only, so the breadth of every ring stays the section's. A mound is centred on the nipple
 * (along the skin from the midline, at the nipple line) and falls to the wall at its edge: smoothly across the body and up (a C1 edge, the upper pole rising from the
 * clavicle), and under the nipple as a parabola (the lower pole whose arc the measures solve the projection from) that meets the wall at an angle, rounded over
 * `front.softness` either side: the inframammary fold is a soft crease, the pectoral's lower border a rounded edge, neither a cut nor a shelf.
 */

/** The exponent of the mound's falloff `(1 - rho^2)^e`: 2 meets the wall with no turn (across the body and up). */
const SMOOTH_EDGE = 2
/** Under the nipple: the lower pole is a parabola down to the fold (the breast's, the one `bodyMeasuresOf` solves the projection on) and to the pectoral's lower border. */
const LOWER_EDGE = 1
/** Steps of the bisection that solves the apex (the drawn depth at the nipple line equals the section's to well under a tenth of a millimetre). */
const SOLVE_STEPS = 40
/** Passes of the fixed point between the apex height and the medial reach a sternal groove asks for. */
const GROOVE_PASSES = 4
/** Samples per quarter of a ring for its arc length. */
const FINE = 96

/** The ring as `n` points, each quarter at equal steps of length (the extremes front, side and back are vertices), k = 0 the front midline, turning towards +x. */
export const quarterOutline = (ring: Ring, n: number): [number, number][] => {
  const quarter = n / 4
  const out: [number, number][] = []
  for (let q = 0; q < 4; q++) {
    const outline = ring.outline
    const pts = outline
      ? outline.slice(q * outline.length / 4, (q + 1) * outline.length / 4).concat([outline[((q + 1) * outline.length / 4) % outline.length]!])
      : Array.from({ length: FINE + 1 }, (_, i) => ringPoint(ring, ((q + i / FINE) * Math.PI) / 2))
    const last = pts.length - 1
    const cum = [0]
    for (let i = 1; i <= last; i++) cum.push(cum[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]))
    for (let s = 0; s < quarter; s++) {
      const target = (s / quarter) * cum[last]!
      let i = 0
      while (i < last - 1 && cum[i + 1]! < target) i++
      const t = (target - cum[i]!) / (cum[i + 1]! - cum[i]! || 1)
      out.push([pts[i]![0] + (pts[i + 1]![0] - pts[i]![0]) * t, pts[i]![1] + (pts[i + 1]![1] - pts[i]![1]) * t])
    }
  }
  return out
}

/**
 * How far past its ends an edge still takes the ray (a share of the edge): a ray through a vertex meets the two edges that share it at their ends, and rounding put both just
 * outside them. The ray missed the outline and the trunk's top drew in to the neck's axis there, a hole as the head turned (tests/mannequin-neck-seat.test.ts, the full man).
 */
const AT_VERTEX = 1e-9

/** The farthest point along the ray from (cx, cz) at angle `a` (sin to x, cos to z, as `ringPoint`) where it leaves the closed outline, or 0 when it misses it. */
export const reach = (outline: readonly (readonly [number, number])[], cx: number, cz: number, a: number): number => {
  const dx = Math.sin(a)
  const dz = Math.cos(a)
  let far = 0
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [x1, z1] = outline[j]!
    const [x2, z2] = outline[i]!
    const ex = x2 - x1
    const ez = z2 - z1
    const det = dx * -ez - dz * -ex
    if (Math.abs(det) < 1e-12) continue
    const ox = x1 - cx
    const oz = z1 - cz
    const t = (ox * -ez - oz * -ex) / det
    const u = (dx * oz - dz * ox) / det
    if (t > far && u >= -AT_VERTEX && u <= 1 + AT_VERTEX) far = t
  }
  return far
}

/**
 * The outline of `outer` grown smoothly over `inner` (both closed, about `outer`'s centre): along each direction from the centre the farther of the two, by a smooth maximum of
 * width `soft` (metres), so where `inner` comes out of `outer` the two run into each other by a fillet, not a crease. Resampled like `quarterOutline` (each quarter at equal
 * steps of length, from the front), so it lofts against the rings above and below it vertex for vertex.
 */
export const unionOutline = (outer: Ring, inner: readonly (readonly [number, number])[], n: number, soft: number): [number, number][] => {
  const own = quarterOutline(outer, n)
  const cx = outer.cx ?? 0
  const cz = outer.cz ?? 0
  const quarter = n / 4
  const out: [number, number][] = []
  for (let q = 0; q < 4; q++) {
    const pts = Array.from({ length: FINE + 1 }, (_, i): [number, number] => {
      const a = ((q + i / FINE) * Math.PI) / 2
      const r1 = reach(own, cx, cz, a)
      const r2 = reach(inner, cx, cz, a)
      // The throat carries its own relief at the front; the fillet blends in towards the sides.
      const width = soft * smooth(Math.abs(Math.sin(a)) * 2)
      const blend = Math.max(0, width - Math.abs(r1 - r2))
      const r = Math.max(r1, r2) + (width > 0 ? (blend * blend) / (4 * width) : 0)
      return [cx + r * Math.sin(a), cz + r * Math.cos(a)]
    })
    const cum = [0]
    for (let i = 1; i <= FINE; i++) cum.push(cum[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]))
    for (let s = 0; s < quarter; s++) {
      const target = (s / quarter) * cum[FINE]!
      let i = 0
      while (i < FINE - 1 && cum[i + 1]! < target) i++
      const t = (target - cum[i]!) / (cum[i + 1]! - cum[i]! || 1)
      out.push([pts[i]![0] + (pts[i + 1]![0] - pts[i]![0]) * t, pts[i]![1] + (pts[i + 1]![1] - pts[i]![1]) * t])
    }
  }
  return out
}

export type ChestShaping = {
  readonly profile?: ChestProfile
  readonly volume?: number
  readonly spacing?: number
  readonly roundUpper?: boolean
  readonly front: pure.ChestFront
  /** The nipple line, in the frame of the rings. */
  readonly nippleY: number
  /** How far the chest wall's front lies behind the trunk section's front at `y` (frame of the rings), never negative. */
  readonly recess: (y: number) => number
}

/**
 * The heights (absolute, ascending) of the rings across the mound: the rounded lower edge (the fold's crease, the pectoral's border, `softness` either side of it) at steps of
 * at most a third of the softness, so its turn spreads over six rings or more; the rest of the lower pole and the upper pole at about `step`.
 */
export const chestZone = (front: pure.ChestFront, nippleHeight: number, step: number): number[] => {
  const fold = nippleHeight - front.below
  const edge = Math.max(6, Math.ceil((2 * front.softness) / Math.min(step, front.softness / 3)))
  const lower = Math.max(1, Math.ceil((front.below - front.softness) / step))
  const upper = Math.max(2, Math.ceil(front.above / step))
  const ys: number[] = []
  for (let i = 0; i <= edge; i++) ys.push(fold - front.softness + (2 * front.softness * i) / edge)
  for (let i = 1; i <= lower; i++) ys.push(fold + front.softness + ((front.below - front.softness) * i) / lower)
  for (let i = 1; i <= upper; i++) ys.push(nippleHeight + (front.above * i) / upper)
  return ys
}

/**
 * A side's mound at `u` along the skin from its nipple (positive away from the midline) and `v` above the nipple line, 1 at the apex, 0 on the wall. Downward the edge is an
 * angle, rounded by a smooth maximum with the wall over `front.softness` of height either side of it (a quadratic blend: C1, its turn spread over the blend).
 */
const moundOf = (front: pure.ChestFront, medial: number, lateral: number) => (u: number, v: number): number => {
  const a = (u / (u > 0 ? lateral : medial)) ** 2
  const b = (v / (v < 0 ? front.below : front.above)) ** 2
  const rho2 = a + b
  // the share of the distance that is downward: the lower edge's turn and its rounding there, none across the body and above
  const down = v < 0 && rho2 > 0 ? b / rho2 : 0
  // 1 - rho^2 falls by 2 softness / below over `softness` of height at the lower edge
  const blend = (down * 2 * front.softness) / front.below
  const q = 1 - rho2
  if (q <= -blend || (blend === 0 && q <= 0)) return 0
  const rounded = q >= blend ? q : (q + blend) ** 2 / (4 * blend)
  return rounded ** (front.form === 'pectorals' ? SMOOTH_EDGE : SMOOTH_EDGE + (LOWER_EDGE - SMOOTH_EDGE) * down)
}

/**
 * The thoracic rings with the chest front drawn on them: every ring but the first (the seam shared with the lower trunk) becomes an outline of `n` points. The apex height is
 * solved on the ring at the nipple line so its front stays the section's (the measured depth reaches the apex); with a sternal groove shallower than the projection, the reach
 * of the mound towards the midline is the one that leaves the midline that far behind the apex.
 */
export const shapeChest = (rings: readonly Ring[], n: number, shaping: ChestShaping): Ring[] => {
  const { front, nippleY, recess } = shaping
  if (front.form === 'flat') return [...rings]
  /** The ring's wall: its section with the front half taken back by the recess (the sides and the back stay), and the arc along it from the front midline (signed: + towards +x). */
  const wallOf = (ring: Ring): { points: [number, number][]; arc: number[]; side: number } => {
    const cz = ring.cz ?? 0
    const half = ring.depth / 2
    const keep = 1 - Math.min(half, recess(ring.y)) / half
    // a ring already drawn as an outline (the trunk grown over the neck, mannequin.ts) keeps it
    const points = (ring.outline ?? quarterOutline(ring, n)).map(([x, z]): [number, number] => [x, z > cz ? cz + (z - cz) * keep : z])
    const arc = new Array<number>(n).fill(0)
    for (let k = 1; k <= n / 4; k++) arc[k] = arc[k - 1]! + Math.hypot(points[k]![0] - points[k - 1]![0], points[k]![1] - points[k - 1]![1])
    for (let k = n - 1; k >= (3 * n) / 4; k--) {
      const next = (k + 1) % n
      arc[k] = arc[next]! - Math.hypot(points[k]![0] - points[next]![0], points[k]![1] - points[next]![1])
    }
    return { points, arc, side: arc[n / 4]! }
  }
  const drawn = (ring: Ring, apex: number, medial: number, styled = false): [number, number][] => {
    const { points, arc, side } = wallOf(ring)
    const mound = moundOf(front, medial, Math.min(front.halfBase, side - front.nippleToMidline))
    const height = ring.y - nippleY
    // Keep the apex and the attachment fixed while filling out the upper curve.
    const v = shaping.roundUpper && height > 0 ? height * (1 - 0.28 * (1 - smooth(height / front.above))) : height
    const style = CHEST_PROFILES[styled ? shaping.profile ?? 'measured' : 'measured']
    const centre = front.nippleToMidline + (style.offset + (styled ? shaping.spacing ?? 0 : 0)) * front.halfBase
    const h = v + style.drop * front.below * (1 - smooth(Math.abs(height) / (height < 0 ? front.below : front.above)))
    return points.map(([x, z], k): [number, number] => {
      const frontHalf = k <= n / 4 || k >= (3 * n) / 4
      if (!frontHalf) return [x, z]
      const s = arc[k]!
      const lift = mound(Math.abs(s) - centre, h)
      const bias = styled && shaping.profile === 'asymmetric' ? 1 + Math.sign(s) * 0.15 : 1
      const projection = styled ? style.projection * (shaping.volume ?? 1) * bias : 1
      if (styled && front.form === 'pectorals' && shaping.profile && shaping.profile !== 'measured') {
        // Spread the pectoral over the rib cage and turn it gradually into the abdomen.
        // The lower edge rises toward the axilla. Keep the shared ring at the waist fixed.
        const across = Math.abs(s) / side
        const top = front.above
        const peak = top * (0.17 - style.drop * 0.55 + 0.13 * across ** 2)
        const bottom = -Math.min(nippleY, front.below * (2.3 + style.drop)) * (1 - 0.48 * across ** 2)
        const vertical = height > peak ? (height - peak) / (top - peak) : (peak - height) / (peak - bottom)
        const span = 1 - smooth((across - 0.31) / 0.47)
        const groove = 1 - 0.53 * (1 - smooth(Math.abs(s) / (0.49 * centre)))
        const bell = Math.max(0, 1 - vertical ** 2) ** (1 + style.fullness)
        return [x, z + front.projection * projection * span * groove * bell]
      }
      // Soften the outer edge of the lower pole as it joins the rib cage.
      const fall = shaping.roundUpper ? smooth(-height / front.below) * smooth(Math.abs(Math.abs(s) - centre) / front.halfBase) : 0
      return [x, z + apex * projection * lift ** (style.fullness + fall)]
    })
  }
  const chest = rings.reduce((best, ring) => (Math.abs(ring.y - nippleY) < Math.abs(best.y - nippleY) ? ring : best))
  const target = (chest.cz ?? 0) + chest.depth / 2
  const solveApex = (medial: number): number => {
    let lo = 0
    let hi = 4 * front.projection
    for (let i = 0; i < SOLVE_STEPS; i++) {
      const mid = (lo + hi) / 2
      if (Math.max(...drawn(chest, mid, medial).map((p) => p[1])) > target) hi = mid
      else lo = mid
    }
    return (lo + hi) / 2
  }
  // the reach towards the midline: the breast's half base (its cleft is bare wall), or the one that leaves the sternal groove between two pectorals
  let medial = front.halfBase
  let apex = solveApex(medial)
  if (front.midlineDepth < front.projection) {
    for (let pass = 0; pass < GROOVE_PASSES; pass++) {
      const atMidline = Math.min(1, (front.projection - front.midlineDepth) / apex)
      medial = front.nippleToMidline / Math.sqrt(1 - Math.sqrt(atMidline))
      apex = solveApex(medial)
    }
  }
  return rings.map((ring, i) => (i === 0 ? ring : { ...ring, outline: drawn(ring, apex, medial, true) }))
}
