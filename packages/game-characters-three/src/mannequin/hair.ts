import type { THREE_NS, Three } from '../three'
import { hairCutOf } from './hair-cuts'
import type { HairGather, HairShape, HairStyle } from './hair-cuts'
import { BEND_LENGTH } from './hair-gravity'
import type { HairHang } from './hair-gravity'
import type { V3 } from './kit'
import { monotone, ringPoint, smooth } from './loft'
import type { Ring } from './loft'

export { HAIR_STYLES } from './hair-cuts'
export type { HairStyle } from './hair-cuts'

/** An ellipsoid the hair keeps clear of (an ear), in the head joint's frame. */
export type HairObstacle = { readonly center: V3; readonly semi: V3 }

/**
 * What the hair is shaped from, all in the head joint's frame (metres) and all read from the head as drawn: the rings of the head surface (crown first), the skull's
 * ellipsoid, the brow and face plane, the ears, and how far down the shoulders are. Nothing here is a size of its own: every length below is a share of the head's height.
 */
export type HairInput = {
  readonly rings: readonly Ring[]
  readonly top: number
  readonly cy: number
  readonly semi: V3
  readonly height: number
  readonly brow: number
  readonly mouth: number
  readonly ears: readonly HairObstacle[]
  /** The height of the top of the shoulders under the head at rest (the neck's base), head frame. */
  readonly shoulders: number
  /** The z of the eyes: no hair comes forward of their plane below the brows. */
  readonly eyeZ: number
}

/**
 * Ratios of the drawing: where the hairline sits (the front a share of the forehead above the brow, as the face's thirds put it; at the side the sideburn down to the middle of
 * the ear and then over the ear; at the back the nape a share of the head height under the head joint), the gap between the scalp and the inside of the shell (2 mm, CLAUDE.md
 * section 13), the columns and rows of the shell, the azimuth from which the hair may fall (never in front of the face), how tight the tie packs the gathered hair.
 *
 * The hairline after Farkas, "Anthropometry of the Head and Face" (2nd ed., 1994): its front is trichion, the top of the forehead, which the face's thirds put a third of the way
 * of the face above the brow line (`HAIRLINE_OF_FOREHEAD` of the forehead as drawn), and the temporal hairline comes down in front of the ear as the sideburn to the level of the
 * middle of the ear (the level of the tragion); the rest of the line passes over the ear and down to the nape. The ear's middle is read from the ear as drawn, not set here.
 */
const HAIRLINE_OF_FOREHEAD = 0.38
const TEMPLE_FROM = 0.1
const NAPE_FROM = 0.86
const OVER_EAR = 0.03
const NAPE_BELOW_JOINT = 0.12
const SCALP_GAP = 0.002
const COLUMNS = 72
const ROWS = 22
const FALL_FROM = 0.32 * Math.PI
const FALL_FULL = 0.5 * Math.PI
/** The steepest the hairline may climb from the sideburn up over the ear (radians), which sets how far in front of the ear the sideburn comes down: a steeper rise is a notch (the check reads the same smoothness). */
const STEEPEST_RISE = (30 * Math.PI) / 180
/** The sideburn never comes down closer to the temple's start than this (radians of azimuth). */
const SIDEBURN_AFTER_TEMPLE = 0.15
/**
 * The hairline climbs from the sideburn to over the ear's top as the square of the share of the way (a drawing ratio): it leaves the sideburn's level slowly and takes the climb at
 * the ear. The face's plane lets the sideburn down no further forward than where the skull falls behind the eyes (`reach`), which on a face set back from the skull is close to the
 * ear; a straight climb from there left the temple bare a little behind the sideburn.
 */
const CLIMB_EASE = 2
const CLIMB_KNOTS = [0.25, 0.5, 0.75] as const
const AZIMUTH_STEP = 0.01
/** Heights between the middle of the ear and the brows at which the side of the head is checked against the eyes' plane. */
const SIDE_HEIGHTS = 6
/** The forehead's centre recedes this share of what the temples do (the M of the receding line). */
const RECEDE_CENTRE_SHARE = 0.5
/** The thinnest band of hair a bare crown leaves at the hairline (share of the way from the crown to the hairline). */
const BAND_MIN = 0.03
/** A band of hair that leaves this share of the way from the crown to the hairline is full thickness; a narrower one thins to a film. */
const BAND_FULL = 0.25
/** Over this share of the band the shell grows from the edge's thickness to its full one at the bare crown's border. */
const BORDER_SHARE = 0.5
const LOCKS = 9
/** The grid of the shell: its columns round the head and its rows from the crown to the end of the hair (the checks read the vertices by it: per column and row, the outer shell's vertex and then the inner's; the extra columns a strip needs where the hairline steps come after all of these). */
export const HAIR_GRID = { columns: COLUMNS, rows: ROWS } as const
/** The streaks of the hair over the scalp: coarse and fine clumps round the head, which twist along the way from the crown to the hairline (the whorl). */
const CLUMPS_COARSE = 7
const CLUMPS_FINE = 17
const CLUMPS_WEIGHT = 0.6
const WHORL = 1.4
/** The clumps fade out over the last part of the way to the hairline (from this share of it), so the line itself stays clean. */
const CLUMPS_FADE = 0.6
/** The clumps grow from nothing over this share of the way out from the crown: at the crown every column meets, so a streak there would pinch the shell to a point. */
const POLE_FREE = 0.25
/** The width of a parting, in columns of the shell (the sigma of its dip). */
const PART_COLUMNS = 1.5
const TAIL_PACK = 0.6
const TAIL_RINGS = 12
const TAIL_SEGMENTS = 16
const TAIL_END_RINGS = 4
/** The tie presses the first ring of the tail to this share of its girth; the strands then spread to it and by `TAIL_BULGE` more before the taper. */
const TAIL_PRESSED = 0.55
/** The strands spread from the tie to the full girth over this share of the tail. */
const TAIL_SPREAD = 0.25
const TAIL_BULGE = 0.12
/** The root of the tail leaves the tie this share of its depth clear of the hair under it. */
const TIE_CLEAR = 0.1
/** The clumps of a tail twist this much (radians) from its root to its end. */
const STRAND_TWIST = 1.2
const BUN_RINGS = 10
/** The ball of a bun sits this many radii off the hair under it along the head's normal: the tie holds it a little clear of the hair, and its lowest point stays out of the head. */
const BUN_SEAT = 1.0
const TAU = Math.PI * 2
/** The most columns a strip between two neighbours may be given. */
const STRIP_MAX = 8
/** How far every point of an edge of the shell stands off the skull at least (half a millimetre): the vertices stand at the 2 mm gap, the middle of an edge may sag under the arc to this. */
const MIN_CLEAR = 5e-4
/** What an edge that sags is raised beyond `MIN_CLEAR` (0.9 mm): the skull is read at a few points of the edge only, and it bends between them. */
const SAG_MARGIN = 9e-4
/** An edge that sags under the arc by no more than this stands clear without being read: what the gap allows over `MIN_CLEAR` and the margin. */
const SAG_IGNORED = SCALP_GAP - MIN_CLEAR - SAG_MARGIN
/** A vertex pair of the shell's grid before it is drawn: the azimuth and height of the skull under it, the normal there, the thickness, the points of the outer and the inner shell, whether each still follows the skull (the hanging part does not) and how far it is raised off it. */
type Cell = { readonly y: number; readonly n: V3; readonly thick: number; readonly o: [number, number, number]; readonly i: [number, number, number]; onOuter: boolean; onInner: boolean; raise: number }

/**
 * The ring of the head surface at height y (interpolated between the drawn rings; over the top ring, the crown closes as an ellipse to the top of the head), with the drawn
 * outline when the rings carry one: the head draws its skin through outlines (the cheeks, the temples and the brow faired over its sections, head.ts `drawnRings`), up to 3 mm
 * outside the section's superellipse at the temple, and a shell laid on the superellipse went under the skin there (tests/mannequin-hair-skull.test.ts).
 */
const ringAtOf = (rings: readonly Ring[], top: number) => {
  const first = rings[0]!
  return (y: number): Ring => {
    if (y >= first.y) {
      const t = Math.min(1, (y - first.y) / Math.max(1e-6, top - first.y))
      const k = Math.sqrt(Math.max(0, 1 - t * t))
      const cx = first.cx ?? 0
      const cz = first.cz ?? 0
      return { ...first, y, breadth: first.breadth * k, depth: first.depth * k, outline: first.outline?.map(([x, z]): [number, number] => [cx + (x - cx) * k, cz + (z - cz) * k]) }
    }
    let i = 0
    while (i < rings.length - 2 && rings[i + 1]!.y > y) i++
    const a = rings[i]!
    const b = rings[i + 1]!
    const u = Math.min(1, Math.max(0, (a.y - y) / (a.y - b.y)))
    const mix = (p: number, q: number): number => p + (q - p) * u
    return {
      y,
      breadth: mix(a.breadth, b.breadth),
      depth: mix(a.depth, b.depth),
      cz: mix(a.cz ?? 0, b.cz ?? 0),
      frontPower: mix(a.frontPower ?? 2, b.frontPower ?? 2),
      outline: a.outline && b.outline ? a.outline.map(([x, z], k): [number, number] => [mix(x, b.outline![k]![0]), mix(z, b.outline![k]![1])]) : undefined,
    }
  }
}

/**
 * The point of the head surface at the section's angle `a` (`ringPoint`): along the line from the ring's centre through the section's point, out to the drawn outline when there
 * is one (its outermost crossing) and never inside the section itself, which the hanging hair's skull and the head's own checks keep the hair out of (hair-gravity.ts, `insideHead`).
 */
const surfacePoint = (r: Ring, a: number): [number, number] => {
  const [px, pz] = ringPoint(r, a)
  const outline = r.outline
  if (!outline) return [px, pz]
  const cx = r.cx ?? 0
  const cz = r.cz ?? 0
  const length = Math.hypot(px - cx, pz - cz)
  if (length < 1e-9) return [px, pz]
  const ux = (px - cx) / length
  const uz = (pz - cz) / length
  let far = -Infinity
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [xi, zi] = outline[i]!
    const [xj, zj] = outline[j]!
    const ex = xj - xi
    const ez = zj - zi
    const det = ux * -ez + uz * ex
    if (Math.abs(det) < 1e-12) continue
    // centre + t u = p_i + s e
    const t = ((xi - cx) * -ez + (zi - cz) * ex) / det
    const s = (ux * (zi - cz) - uz * (xi - cx)) / det
    if (s >= 0 && s <= 1 && t > far) far = t
  }
  return far > length ? [cx + ux * far, cz + uz * far] : [px, pz]
}

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a))

/**
 * The hairline: its height at the azimuth `a` (0 the middle of the forehead, pi the nape). Across the forehead a share of the way from the brow to the top, then the temple
 * (TEMPLE_FROM of a half turn) and the sideburn, which comes down to the middle of the ear (so the temple is covered), the rise over the top of the ear and one smooth descent to the
 * nape under the head joint, level across the back of the neck (from NAPE_FROM). `recede` (male pattern baldness) lifts the temples to that share of the way up to the top and the
 * forehead's centre by half of it. The knots make a monotone curve with no step: it meets its mirror at the forehead and at the nape with no corner.
 */
const hairlineOf = (input: HairInput, recede: number, edge: number, ringAt: (y: number) => Ring): ((a: number) => number) => {
  const h = input.height
  const front = input.brow + HAIRLINE_OF_FOREHEAD * (input.top - input.brow)
  const ear = input.ears[0] ?? { center: [input.semi[0], input.cy - input.semi[1] / 2, 0] as V3, semi: [0, 0.1 * h, 0.06 * h] as V3 }
  // the ear's azimuth on the skull's ellipse
  const earAt = Math.atan2(Math.abs(ear.center[0]) / input.semi[0], ear.center[2] / input.semi[2])
  // behind the ear the line comes down as it came up in front of it: to the middle of the ear's height at the ear's rear edge
  const earRear = Math.min(NAPE_FROM * Math.PI - 0.05, Math.max(earAt + 0.05, Math.atan2(Math.abs(ear.center[0]) / input.semi[0], (ear.center[2] - ear.semi[2]) / input.semi[2])))
  const midEar = ear.center[1]
  const overEar = ear.center[1] + ear.semi[1] + OVER_EAR * h
  const nape = -NAPE_BELOW_JOINT * h
  const raised = front + recede * (input.top - front)
  const temple = midEar + recede * (raised - midEar)
  const centre = front + RECEDE_CENTRE_SHARE * recede * (input.top - front)
  // the line comes down from the forehead to the sideburn only where the skull is behind the eyes' plane at every height between the brows and the middle of the ear (hair never
  // comes forward of the face): `reach` is the foremost azimuth of that part of the side of the head
  const forward = (y: number, a: number): number => surfacePoint(ringAt(y), a)[1] + SCALP_GAP + edge * h
  const behind = (a: number): boolean => Array.from({ length: SIDE_HEIGHTS + 1 }, (_, k) => midEar + ((input.brow - midEar) * k) / SIDE_HEIGHTS).every((y) => forward(y, a) <= input.eyeZ)
  let reach = earAt
  while (reach - AZIMUTH_STEP > TEMPLE_FROM * Math.PI + SIDEBURN_AFTER_TEMPLE && behind(reach - AZIMUTH_STEP)) reach -= AZIMUTH_STEP
  // and the sideburn is as far in front of the ear as the climb over it can be gentle
  const sideburn = Math.min(earAt - 0.02, Math.max(reach + 0.02, earAt - Math.max(0, overEar - midEar) / (Math.tan(STEEPEST_RISE) * input.semi[0])))
  const peak = Math.max(overEar, temple)
  const climb = CLIMB_KNOTS.map((share): [number, number] => [sideburn + share * (earAt - sideburn), temple + (peak - temple) * share ** CLIMB_EASE])
  const curve = monotone([0, TEMPLE_FROM * Math.PI, reach, sideburn, ...climb.map(([a]) => a), earAt, earRear, NAPE_FROM * Math.PI, Math.PI], [centre, centre, raised, temple, ...climb.map(([, y]) => y), peak, temple, nape, nape])
  return (a: number): number => curve(Math.abs(wrap(a)))
}

/** What a gathered lock of hair leaves for the checks: where its rings start in the vertices and how wide and deep each is. */
export type HairLockReport = { readonly kind: 'tail' | 'bun'; readonly first: number; readonly segments: number; readonly gathered: number; readonly width: readonly number[]; readonly depth: readonly number[] }

/**
 * The hair of a cut as one closed, lit surface in the head joint's frame: an outer shell offset from the scalp (thick on the crown, thinning to the hairline, streaked in clumps and
 * parted when the cut says so), an inner shell 2 mm over the scalp, the rim that joins them along the hairline and, for the cuts that fall, a curtain that leaves the skull at its
 * widest and hangs down (gravity) at the back and the sides, never in front of the face, clear of the ears; a gathered cut adds its tails or its bun. One geometry, so one draw
 * call. What hangs is also described as chains (`userData.hang`), so the hair falls with gravity when the head turns (`hair-gravity.ts`).
 */
export const hairGeometry = (THREE: Three, input: HairInput, style: Exclude<HairStyle, 'none'>): THREE_NS.BufferGeometry => {
  const cut: HairShape = hairCutOf(style).shape!
  const h = input.height
  const ringAt = ringAtOf(input.rings, input.top)
  const hairline = hairlineOf(input, cut.recede, cut.edge, ringAt)
  const [semiB, semiH] = input.semi
  const quarter = (semiH * Math.PI) / 2
  const yOf = (d: number): number => (d <= quarter ? input.cy + semiH * Math.cos(d / semiH) : input.cy - (d - quarter))
  const dOf = (y: number): number => (y >= input.cy ? semiH * Math.acos(Math.min(1, (y - input.cy) / semiH)) : quarter + (input.cy - y))
  const surface = (a: number, y: number): V3 => {
    const [x, z] = surfacePoint(ringAt(y), a)
    return [x, y, z]
  }
  /** The outward normal of the head surface at (a, y), from the surface's own tangents. */
  const normal = (a: number, d: number): V3 => {
    const e = 1e-3
    const pa = surface(a + e, yOf(d))
    const ma = surface(a - e, yOf(d))
    const pd = surface(a, yOf(d + e * semiH))
    const md = surface(a, yOf(Math.max(0, d - e * semiH)))
    const ta: V3 = [pa[0] - ma[0], pa[1] - ma[1], pa[2] - ma[2]]
    const td: V3 = [pd[0] - md[0], pd[1] - md[1], pd[2] - md[2]]
    let n: V3 = [ta[1] * td[2] - ta[2] * td[1], ta[2] * td[0] - ta[0] * td[2], ta[0] * td[1] - ta[1] * td[0]]
    const at = surface(a, yOf(d))
    const out: V3 = [at[0] / semiB, (at[1] - input.cy) / semiH, at[2] / input.semi[2]]
    if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) n = [-n[0], -n[1], -n[2]]
    const length = Math.hypot(...n)
    if (length < 1e-9) return [out[0], out[1], out[2]]
    return [n[0] / length, n[1] / length, n[2] / length]
  }
  /** How far the hair falls below the hairline at the azimuth a: nothing over the face, the full length from the side back. */
  const fall = (a: number): number => smooth((Math.abs(wrap(a)) - FALL_FROM) / (FALL_FULL - FALL_FROM))
  const endOf = (a: number): number => {
    const line = hairline(a)
    if (cut.hang === 0) return line
    const w = Math.abs(wrap(a))
    // the length falls from the hairline; resting on the shoulders it stops just over them at the side and lower down the back
    const end = cut.hang === 'shoulders' ? input.shoulders + (0.08 - 0.5 * smooth((w - FALL_FULL) / (Math.PI - FALL_FULL))) * h : Math.min(line, input.mouth) - cut.hang * h * (0.6 + 0.4 * smooth((w - FALL_FULL) / (Math.PI - FALL_FULL)))
    // the locks: the lower edge is a little uneven, as hair cut and fallen in clumps
    const ragged = cut.locks * 0.12 * h * Math.cos(LOCKS * a)
    return line + (Math.min(line, end + ragged) - line) * fall(a)
  }
  /** Keeps a point out of the ears (pushed out along the line from the ear's centre). */
  const clearOfEars = (p: [number, number, number], gap: number): void => {
    for (const ear of input.ears) {
      const q = [(p[0] - ear.center[0]) / (ear.semi[0] + gap), (p[1] - ear.center[1]) / (ear.semi[1] + gap), (p[2] - ear.center[2]) / (ear.semi[2] + gap)] as const
      const r = Math.hypot(...q)
      if (r >= 1 || r < 1e-9) continue
      p[0] = ear.center[0] + (q[0] / r) * (ear.semi[0] + gap)
      p[1] = ear.center[1] + (q[1] / r) * (ear.semi[1] + gap)
      p[2] = ear.center[2] + (q[2] / r) * (ear.semi[2] + gap)
    }
  }
  /** How much of the clumps' streak the shell has at (a, s): the coarse and fine clumps round the head, twisting from the crown (s 0) to the hairline (s 1). */
  const streaks = (a: number, s: number): number =>
    1 + smooth(s / POLE_FREE) * (1 - smooth((s - CLUMPS_FADE) / (1 - CLUMPS_FADE))) * cut.tuft * (CLUMPS_WEIGHT * Math.cos(CLUMPS_COARSE * a + WHORL * s) + (1 - CLUMPS_WEIGHT) * Math.cos(CLUMPS_FINE * a - WHORL * 1.7 * s + 1.1))
  /** The share of the shell a parting takes out at the azimuth a: a dip along the line from the crown to the front. */
  const partOf = (a: number): number => {
    if (!cut.part || Math.abs(cut.part.at) > Math.PI / 2) return 0
    const away = wrap(a - cut.part.at) / ((PART_COLUMNS * TAU) / COLUMNS)
    return cut.part.depth * Math.exp(-away * away)
  }
  /** Where the bare crown ends at the azimuth a, as a share of the way from the crown to the hairline (front, side, back through a monotone curve over the half turn). */
  const bareOf = ((): ((a: number) => number) => {
    if (!cut.bare) return () => 0
    const curve = monotone([0, Math.PI / 2, Math.PI], [...cut.bare])
    return (a: number): number => Math.min(1 - BAND_MIN, curve(Math.abs(wrap(a))))
  })()
  const open = cut.bare !== null
  const firstRow = open ? 0 : 1
  const rowsN = open ? ROWS + 1 : ROWS

  /** Where a column starts (the bare crown's border), where the hairline is and where the hair ends, as lengths down the head from the crown. */
  const extentsOf = (a: number): readonly [number, number, number] => {
    const dLine = dOf(hairline(a))
    return [bareOf(a) * dLine, dLine, dOf(endOf(a))]
  }
  const positions: number[] = []
  const indices: number[] = []
  const push = (p: readonly number[]): number => {
    positions.push(p[0]!, p[1]!, p[2]!)
    return positions.length / 3 - 1
  }
  // what hangs: nodes of the chains, and the vertices attached to them
  const nodes: number[] = []
  const chains: { first: number; count: number }[] = []
  const attached: { vertex: number; node: number }[] = []

  // the two shells, column by column from the crown (or the bare crown's border) down to the end of the hair: first where each vertex stands over the skull, then the faces raised clear of it, then drawn
  const cells: Cell[][] = []
  const hangRows: number[] = []
  const azimuths: number[] = []
  let thicknessSum = 0
  const columnAt = (a: number, extents: readonly [number, number, number] = extentsOf(a)): void => {
    azimuths.push(a)
    const [dStart, dLine, dEnd] = extents
    const column: Cell[] = []
    const widest = { outer: 0, inner: 0, ox: 0, oz: 0, ix: 0, iz: 0 }
    const lock = 1 + cut.locks * Math.cos(LOCKS * a + 0.7)
    let hangRow = -1
    for (let k = 0; k < rowsN; k++) {
      const d = dStart + ((dEnd - dStart) * (firstRow + k)) / ROWS
      const y = yOf(d)
      const s = surface(a, y)
      const n = normal(a, d)
      // thick over the crown, thinning to the hairline; the hanging part keeps the edge's thickness, in clumps
      const onScalp = Math.min(1, d / Math.max(1e-6, dLine))
      const below = d > dLine ? Math.min(1, (d - dLine) / Math.max(1e-6, dEnd - dLine)) : 0
      const [plateau, atEdge] = cut.taper
      const body = cut.edge + (cut.thickness - cut.edge) * (1 - smooth((onScalp - plateau) / (atEdge - plateau)))
      // a bare crown: the hair thins to the edge's thickness at its border
      const border = open ? smooth((d - dStart) / Math.max(1e-6, BORDER_SHARE * (dLine - dStart))) : 1
      const shell = cut.edge + (body - cut.edge) * border
      const parted = shell - partOf(a) * (shell - cut.edge) * (below > 0 ? 0 : 1)
      // a band of hair too narrow to be a lock thins to a film over the scalp
      const band = open ? smooth((1 - dStart / Math.max(1e-6, dLine)) / BAND_FULL) : 1
      const thick = SCALP_GAP + (Math.max(SCALP_GAP / h, parted * (below > 0 ? lock : streaks(a, onScalp))) * h - SCALP_GAP) * band
      thicknessSum += thick
      const o: [number, number, number] = [s[0] + n[0] * (SCALP_GAP + thick), s[1] + n[1] * (SCALP_GAP + thick), s[2] + n[2] * (SCALP_GAP + thick)]
      const i: [number, number, number] = [s[0] + n[0] * SCALP_GAP, s[1] + n[1] * SCALP_GAP, s[2] + n[2] * SCALP_GAP]
      // out of the ears before the shell is read against the skull: the push along the line from the ear's centre can take a point under the head
      clearOfEars(o, SCALP_GAP + thick)
      clearOfEars(i, SCALP_GAP)
      const cell: Cell = { y, n, thick, o, i, onOuter: true, onInner: true, raise: 0 }
      if (cut.hang !== 0) {
        // gravity: once the column has passed the widest point of the skull it no longer follows the head in, it falls straight down
        const ro = Math.hypot(o[0], o[2])
        const flare = 1 + 0.15 * below * (lock - 1)
        if (ro < widest.outer) {
          if (hangRow < 0) hangRow = k
          ;[o[0], o[1], o[2]] = [widest.ox * flare, y, widest.oz * flare]
          cell.onOuter = false
        } else Object.assign(widest, { outer: ro, ox: o[0], oz: o[2] })
        const ri = Math.hypot(i[0], i[2])
        if (ri < widest.inner) {
          ;[i[0], i[1], i[2]] = [widest.ix, y, widest.iz]
          cell.onInner = false
        } else Object.assign(widest, { inner: ri, ix: i[0], iz: i[2] })
      }
      column.push(cell)
    }
    cells.push(column)
    hangRows.push(hangRow)
  }
  for (let c = 0; c < COLUMNS; c++) columnAt((c / COLUMNS) * TAU)
  // The shell is flat between its vertices and the skull is not. The rows of a column are a share of its own length to the end of the hair, and the hairline steps down at the temple, so
  // two neighbouring columns there have their rows tens of millimetres apart and a face across them is a chord that dips under the round skull (sag L^2 / 8R) and shows the skin. So
  // where the lines of two neighbouring columns are further apart than a chord may be (what the gap allows), the strip between them gets columns of its own, built like the rest and
  // spaced so that each of its edges is as long as that: the faces stay short wherever the hairline steps. The columns of the grid keep their places (the checks read them); the ones
  // the strips add come after them, and `pairs` lists the neighbours in order round the head.
  const pairs: [number, number][] = []
  const chordMax = Math.sqrt(8 * Math.min(semiB, input.semi[2]) * SAG_IGNORED)
  for (let c = 0; c < COLUMNS; c++) {
    const next = (c + 1) % COLUMNS
    const [a0, a1] = [azimuths[c]!, azimuths[next]! + (next === 0 ? TAU : 0)]
    // how far apart the two columns' lines are, the greatest change of the start, the line or the end, and the columns the strip is given between: the extents of each go from
    // one neighbour's to the other's in a straight line (as the faces between the two did), so the drawn hairline and the coverage of the temple are the same as without them
    const [from, to] = [extentsOf(a0), extentsOf(a1)]
    const extra = Math.min(STRIP_MAX, Math.ceil(Math.max(...to.map((d, j) => Math.abs(d - from[j]!))) / chordMax) - 1)
    let last = c
    for (let e = 1; e <= extra; e++) {
      const t = e / (extra + 1)
      columnAt(a0 + (a1 - a0) * t, [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t])
      pairs.push([last, cells.length - 1])
      last = cells.length - 1
    }
    pairs.push([last, next])
  }
  // The shell is flat between its vertices and the skull is not, so each edge of the grid (along the column, along the row and across the quad) is read against the skull under it: how
  // far the edge stands off the skull's point at the same azimuth and height, against the gap, and the ends go out along their normals by what is lacking, over how much of that the
  // edge gains there (the length of the mean of the normals, the cosine of half the turn between them); where an end does not follow the skull, the hanging part, the other goes out by
  // twice as much. The skull between two rings is straight in height, so where it bends is at the heights of the rings: an edge is read at its middle and at each ring it crosses. A
  // corner is raised by the most any edge round it asks for. The strips above keep the edges short, so what is lacking is the skull's own bends and one reading of each edge is enough.
  const ringsUp = [...input.rings].sort((x, y) => x.y - y.y)
  const ringHeights = ringsUp.map((ring) => ring.y)
  // how much the skull turns at each ring, where its profile is a straight line from the ring below to the ring above (the greater of its breadth's and its depth's: the radius is half of
  // them), and the running sum of it by ring from the bottom
  const turnTo = ringsUp.map((ring, k) => {
    const [below, above] = [ringsUp[k - 1], ringsUp[k + 1]]
    if (!below || !above) return 0
    const slope = (x: Ring, y: Ring, side: 'breadth' | 'depth'): number => (y[side] - x[side]) / 2 / Math.max(1e-9, y.y - x.y)
    return Math.max(...(['breadth', 'depth'] as const).map((side) => Math.abs(Math.atan(slope(ring, above, side)) - Math.atan(slope(below, ring, side)))))
  })
  const turnBefore = [0]
  turnTo.forEach((turn, k) => turnBefore.push(turnBefore[k]! + turn))
  /** What the edge from `p` to `q` (azimuths `ap`, `aq`) lacks at the share `t` of its way to stand clear of the skull, as how far its ends go out. */
  const lackAt = (p: Cell, q: Cell, ap: number, aq: number, t: number): number => {
    const free = (1 - t) * (p.onInner ? 1 : 0) + t * (q.onInner ? 1 : 0)
    const [nx, ny, nz] = [p.n[0] + (q.n[0] - p.n[0]) * t, p.n[1] + (q.n[1] - p.n[1]) * t, p.n[2] + (q.n[2] - p.n[2]) * t]
    const length = Math.sqrt(nx * nx + ny * ny + nz * nz)
    if (free === 0 || length < 1e-6) return 0
    const mid = surface(ap + (aq - ap) * t, p.y + (q.y - p.y) * t)
    const clear = ((p.i[0] + (q.i[0] - p.i[0]) * t - mid[0]) * nx + (p.i[1] + (q.i[1] - p.i[1]) * t - mid[1]) * ny + (p.i[2] + (q.i[2] - p.i[2]) * t - mid[2]) * nz) / length
    return Math.max(0, (MIN_CLEAR + SAG_MARGIN - clear) / (free * length))
  }
  const edgeRaise = (p: Cell, q: Cell, ap: number, aq: number): void => {
    if (!p.onInner && !q.onInner) return
    const low = (p.y < q.y ? p.y : q.y) + 1e-6
    const high = (p.y < q.y ? q.y : p.y) - 1e-6
    // the first ring over `low`, by bisection, and on up to `high`
    let first = 0
    let hi = ringHeights.length
    while (first < hi) {
      const mid = (first + hi) >> 1
      if (ringHeights[mid]! <= low) first = mid + 1
      else hi = mid
    }
    let end = first
    while (end < ringHeights.length && ringHeights[end]! < high) end++
    // an edge that follows the skull at both ends is under it by at most L t / 4, t the turning of the skull along it: the turn between the ends' normals (L t / 8 when there is no
    // ring to bend at: an arc) and, at each ring it crosses, the bend of the profile there. An edge that sags less than the gap allows needs no reading.
    if (p.onInner && q.onInner) {
      // (the turn is read as the distance between the unit normals, the same to the third order over the few degrees an edge turns)
      const turn = Math.sqrt((p.n[0] - q.n[0]) ** 2 + (p.n[1] - q.n[1]) ** 2 + (p.n[2] - q.n[2]) ** 2)
      const length = Math.sqrt((p.i[0] - q.i[0]) ** 2 + (p.i[1] - q.i[1]) ** 2 + (p.i[2] - q.i[2]) ** 2)
      if (length * (end === first ? turn / 2 : turn + turnBefore[end]! - turnBefore[first]!) <= 4 * SAG_IGNORED) return
    }
    let lack = lackAt(p, q, ap, aq, 0.5)
    for (let k = first; k < end; k++) lack = Math.max(lack, lackAt(p, q, ap, aq, (ringHeights[k]! - p.y) / (q.y - p.y)))
    if (lack > p.raise) p.raise = lack
    if (lack > q.raise) q.raise = lack
  }
  for (const [c, next] of pairs) {
    const [a0, a1] = [azimuths[c]!, azimuths[next]! + (azimuths[next]! < azimuths[c]! ? TAU : 0)]
    for (let r = 0; r < rowsN; r++) {
      const [p, u] = [cells[c]![r]!, cells[next]![r]!]
      edgeRaise(p, u, a0, a1)
      if (r === rowsN - 1) continue
      const q = cells[c]![r + 1]!
      edgeRaise(p, q, a0, a0)
      edgeRaise(u, q, a1, a0)
    }
  }
  for (const column of cells) {
    for (const cell of column) {
      if (cell.raise === 0) continue
      // below the brows the hair stays behind the eyes' plane (as the hairline's reach is read): a corner does not go out further forward than that
      if (cell.o[1] < input.brow && cell.n[2] > 0) cell.raise = Math.max(0, Math.min(cell.raise, (input.eyeZ - cell.o[2]) / cell.n[2]))
      for (let m = 0; m < 3; m++) {
        if (cell.onOuter) cell.o[m] = cell.o[m]! + cell.n[m]! * cell.raise
        if (cell.onInner) cell.i[m] = cell.i[m]! + cell.n[m]! * cell.raise
      }
    }
  }
  const outer: number[][] = []
  const inner: number[][] = []
  for (let c = 0; c < cells.length; c++) {
    const outs: number[] = []
    const ins: number[] = []
    for (const cell of cells[c]!) {
      // a point the shell raised may have gone into an ear
      if (cell.raise > 0) {
        clearOfEars(cell.o, SCALP_GAP + cell.thick)
        clearOfEars(cell.i, SCALP_GAP)
      }
      outs.push(push(cell.o))
      ins.push(push(cell.i))
    }
    // the hanging part of the column is a chain from the last row still on the head to its end; the inner shell hangs from the same nodes
    const hangRow = hangRows[c]!
    if (hangRow > 0) {
      const first = nodes.length / 3
      for (let k = hangRow - 1; k < rowsN; k++) {
        const v = outs[k]!
        nodes.push(positions[v * 3]!, positions[v * 3 + 1]!, positions[v * 3 + 2]!)
        attached.push({ vertex: v, node: nodes.length / 3 - 1 }, { vertex: ins[k]!, node: nodes.length / 3 - 1 })
      }
      chains.push({ first, count: rowsN - hangRow + 1 })
    }
    outer.push(outs)
    inner.push(ins)
  }
  if (!open) {
    // the crown: one point of each shell over the top of the head
    const crownOuter = push([0, input.top + SCALP_GAP + cut.thickness * h, ringAt(input.top).cz ?? 0])
    const crownInner = push([0, input.top + SCALP_GAP, ringAt(input.top).cz ?? 0])
    for (const [c, next] of pairs) {
      // columns turn towards +x (a = 0 ahead): the outer faces outward with (crown, c, next) seen from outside
      indices.push(crownOuter, outer[c]![0]!, outer[next]![0]!)
      indices.push(crownInner, inner[next]![0]!, inner[c]![0]!)
    }
  }
  for (const [c, next] of pairs) {
    for (let r = 0; r < rowsN - 1; r++) {
      const [a, b, d, e] = [outer[c]![r]!, outer[next]![r]!, outer[c]![r + 1]!, outer[next]![r + 1]!]
      indices.push(a, d, b, b, d, e)
      const [ia, ib, id, ie] = [inner[c]![r]!, inner[next]![r]!, inner[c]![r + 1]!, inner[next]![r + 1]!]
      indices.push(ia, ib, id, ib, ie, id)
    }
    // the rim along the end of the hair, from the outer shell in to the inner one
    const [oa, ob, ia, ib] = [outer[c]![rowsN - 1]!, outer[next]![rowsN - 1]!, inner[c]![rowsN - 1]!, inner[next]![rowsN - 1]!]
    indices.push(oa, ia, ob, ob, ia, ib)
    // and along the border of a bare crown, facing up
    if (open) {
      const [ta, tb, tia, tib] = [outer[c]![0]!, outer[next]![0]!, inner[c]![0]!, inner[next]![0]!]
      indices.push(ta, tb, tia, tb, tib, tia)
    }
  }
  // the hairline as drawn: the outer shell's last row, in order round the head (the checks read it)
  const at = (k: number): V3 => [positions[k * 3]!, positions[k * 3 + 1]!, positions[k * 3 + 2]!]
  const drawnLine = outer.slice(0, COLUMNS).map((column) => at(column[rowsN - 1]!))

  const locks: HairLockReport[] = []
  /**
   * One gathered lock: rings of `segments` vertices, each ring a section of width `rw` across (the clumps round it, `strands` of them, `lumps` deep, twisting along the lock) and
   * depth `rd` along the direction the lock leaves the head by `out` (an azimuth, so the section turns with the tie). The first and the last ring close at the poles.
   */
  const lockOf = (rings: readonly { c: V3; rw: number; rd: number }[], out: number, g: { lumps: number; strands: number }, poles: { start: V3; end: V3 }, hangs: boolean, segments: number, gathered: number, kind: 'tail' | 'bun'): void => {
    // the section's depth axis points to the head (the opposite of out) and its width axis is the turn of that, so the winding is the same at every azimuth
    const u: [number, number] = [-Math.sin(out), -Math.cos(out)]
    const t: [number, number] = [u[1], -u[0]]
    const start = positions.length / 3
    const first = hangs ? nodes.length / 3 : -1
    rings.forEach((ring, k) => {
      const node = hangs ? nodes.length / 3 : -1
      if (hangs) nodes.push(...ring.c)
      for (let s = 0; s < segments; s++) {
        const phi = (s / segments) * TAU
        const lump = 1 + g.lumps * Math.cos(g.strands * phi + (STRAND_TWIST * k) / rings.length)
        const [across, along] = [ring.rw * lump * Math.sin(phi), ring.rd * lump * Math.cos(phi)]
        const v = push([ring.c[0] + t[0] * across + u[0] * along, ring.c[1], ring.c[2] + t[1] * across + u[1] * along])
        if (hangs) attached.push({ vertex: v, node })
      }
    })
    for (let k = 0; k < rings.length - 1; k++) {
      for (let s = 0; s < segments; s++) {
        const a = start + k * segments + s
        const b = start + k * segments + ((s + 1) % segments)
        indices.push(a, a + segments, b, b, a + segments, b + segments)
      }
    }
    const top = push(poles.start)
    const tip = push(poles.end)
    const lastRing = start + (rings.length - 1) * segments
    for (let s = 0; s < segments; s++) {
      indices.push(top, start + s, start + ((s + 1) % segments))
      indices.push(lastRing + s, tip, lastRing + ((s + 1) % segments))
    }
    if (hangs) {
      attached.push({ vertex: top, node: first }, { vertex: tip, node: nodes.length / 3 - 1 })
      chains.push({ first, count: rings.length })
    }
    locks.push({ kind, first: start, segments, gathered, width: rings.map((ring) => ring.rw), depth: rings.map((ring) => ring.rd) })
  }

  /** The volume of the hair of the shell: for each quad of the grid the area of the inner shell times the mean distance to the outer one. */
  const shellVolume = (): number => {
    const p = (k: number): V3 => at(k)
    let volume = 0
    for (const [c, next] of pairs) {
      for (let r = 0; r < rowsN - 1; r++) {
        const [ia, ib, id, ie] = [inner[c]![r]!, inner[next]![r]!, inner[c]![r + 1]!, inner[next]![r + 1]!]
        const area = (u: V3, v: V3, w: V3): number => {
          const [x, y, z] = [v[0] - u[0], v[1] - u[1], v[2] - u[2]]
          const [x2, y2, z2] = [w[0] - u[0], w[1] - u[1], w[2] - u[2]]
          return 0.5 * Math.hypot(y * z2 - z * y2, z * x2 - x * z2, x * y2 - y * x2)
        }
        const quad = area(p(ia), p(ib), p(id)) + area(p(ib), p(ie), p(id))
        const mean = [[outer[c]![r]!, ia], [outer[next]![r]!, ib], [outer[c]![r + 1]!, id], [outer[next]![r + 1]!, ie]].reduce((sum, [o, i]) => sum + Math.hypot(...([0, 1, 2].map((k) => p(o!)[k]! - p(i!)[k]!) as [number, number, number])), 0) / 4
        volume += quad * mean
      }
    }
    return volume
  }
  const gather: HairGather | null = cut.gather
  if (gather) {
    // all the hair of the shell gathered at the tie. Its section is the hair it gathers: the shell's mean thickness times the length of the hairline it comes from (TAIL_PACK for
    // the strands pressed by the tie), so its girth comes from the cut, not from a size of its own
    const perimeter = drawnLine.reduce((sum, p, k) => sum + Math.hypot(...([0, 1, 2].map((i) => p[i]! - drawnLine[(k + 1) % drawnLine.length]![i]!) as [number, number, number])), 0)
    const section = (thicknessSum / (cells.length * rowsN)) * perimeter
    const ties = gather.pair ? [gather.at * Math.PI, -gather.at * Math.PI] : [gather.at * Math.PI]
    for (const a of ties) {
      const ky = input.cy + gather.rise * semiH
      const ks = surface(a, ky)
      const kn = normal(a, dOf(ky))
      const lift = SCALP_GAP + cut.thickness * h
      if (gather.kind === 'tail') {
        const gathered = (section * TAIL_PACK) / ties.length
        const r0 = Math.sqrt(gathered / Math.PI)
        // the section keeps its area flattened: wider across than deep
        const [rw0, rd0] = [r0 / Math.sqrt(gather.flat), r0 * Math.sqrt(gather.flat)]
        const base: V3 = [ks[0] + kn[0] * lift, ks[1] + kn[1] * lift, ks[2] + kn[2] * lift]
        const length = gather.length * h
        const [ox, oz] = [Math.sin(a), Math.cos(a)]
        // the centre line: out from the head over the first part, then down under its own weight
        const centre = (k: number): V3 => {
          const t = k / TAIL_RINGS
          const out = rd0 * (TAIL_PRESSED + TIE_CLEAR + 0.7 * smooth(t / 0.3)) + SCALP_GAP
          return [base[0] + ox * out, base[1] - length * t ** 1.3, base[2] + oz * out]
        }
        // the girth: pressed at the tie, the strands spread, then it thins to `taper` of its root girth at the end
        const girth = (k: number): number => {
          const t = k / TAIL_RINGS
          // pressed at the tie, spreading to the full girth over the first part, then thinning
          const spread = TAIL_PRESSED + (1 - TAIL_PRESSED) * smooth(t / TAIL_SPREAD)
          return spread * (1 + TAIL_BULGE * Math.sin(Math.PI * Math.min(1, t * 1.6))) * (1 - (1 - gather.taper) * t)
        }
        const rings: { c: V3; rw: number; rd: number }[] = []
        for (let k = 0; k <= TAIL_RINGS; k++) rings.push({ c: centre(k), rw: rw0 * girth(k), rd: rd0 * girth(k) })
        const last = rings[rings.length - 1]!
        const before = rings[rings.length - 2]!
        const along: V3 = [last.c[0] - before.c[0], last.c[1] - before.c[1], last.c[2] - before.c[2]]
        const reach = Math.hypot(...along)
        const direction: V3 = [along[0] / reach, along[1] / reach, along[2] / reach]
        // the round end: rings that close the lock, each shorter and narrower, along the way it was going
        for (let k = 1; k < TAIL_END_RINGS; k++) {
          const theta = (k / TAIL_END_RINGS) * (Math.PI / 2)
          const stride = Math.max(last.rw, last.rd) * Math.sin(theta)
          rings.push({ c: [last.c[0] + direction[0] * stride, last.c[1] + direction[1] * stride, last.c[2] + direction[2] * stride], rw: last.rw * Math.cos(theta), rd: last.rd * Math.cos(theta) })
        }
        const end = rings[rings.length - 1]!
        const finish = Math.max(last.rw, last.rd)
        lockOf(rings, a, gather, { start: rings[0]!.c, end: [end.c[0] + direction[0] * finish * 0.3, end.c[1] + direction[1] * finish * 0.3, end.c[2] + direction[2] * finish * 0.3] }, true, TAIL_SEGMENTS, gathered, 'tail')
      } else {
        // the bun: the volume of the hair of the shell (its area times its thickness, measured on the drawn shells) coiled into a ball that fills TAIL_PACK of it
        const radius = Math.cbrt((3 * shellVolume()) / (4 * Math.PI * TAIL_PACK))
        const centre: V3 = [ks[0] + kn[0] * (lift + BUN_SEAT * radius), ks[1] + kn[1] * (lift + BUN_SEAT * radius), ks[2] + kn[2] * (lift + BUN_SEAT * radius)]
        const rings: { c: V3; rw: number; rd: number }[] = []
        for (let k = 0; k < BUN_RINGS; k++) {
          const theta = (Math.PI * (k + 1)) / (BUN_RINGS + 1)
          rings.push({ c: [centre[0], centre[1] + radius * Math.cos(theta), centre[2]], rw: radius * Math.sin(theta), rd: radius * Math.sin(theta) })
        }
        lockOf(rings, a, gather, { start: [centre[0], centre[1] + radius, centre[2]], end: [centre[0], centre[1] - radius, centre[2]] }, false, TAIL_SEGMENTS, section, 'bun')
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  geometry.userData.hairline = drawnLine
  if (locks.length) geometry.userData.locks = locks
  if (chains.length) geometry.userData.hang = hangOf(nodes, chains, attached, positions, BEND_LENGTH * h, SCALP_GAP + cut.thickness * h)
  return geometry
}

/** The chains as the typed buffers `createHairGravity` runs on: each node's rest position, its segment and the offsets of what hangs from it. */
const hangOf = (nodes: readonly number[], chains: readonly { first: number; count: number }[], attached: readonly { vertex: number; node: number }[], positions: readonly number[], bendLength: number, clearance: number): HairHang => {
  const count = nodes.length / 3
  const segment = new Float32Array(count)
  const direction = new Float32Array(count * 3)
  for (const chain of chains) {
    for (let k = chain.first; k < chain.first + chain.count; k++) {
      // a node's direction is the one its segment arrives by; the root takes its next one's, only to have a unit vector
      const [from, to] = k === chain.first ? [k, k + 1] : [k - 1, k]
      const d = [0, 1, 2].map((i) => nodes[to * 3 + i]! - nodes[from * 3 + i]!)
      const length = Math.hypot(d[0]!, d[1]!, d[2]!)
      segment[k] = k === chain.first ? 0 : length
      for (let i = 0; i < 3; i++) direction[k * 3 + i] = length > 1e-9 ? d[i]! / length : i === 1 ? -1 : 0
    }
  }
  const offset = new Float32Array(attached.length * 3)
  attached.forEach((entry, i) => {
    for (let k = 0; k < 3; k++) offset[i * 3 + k] = positions[entry.vertex * 3 + k]! - nodes[entry.node * 3 + k]!
  })
  return {
    nodeRest: Float32Array.from(nodes),
    nodeSegment: segment,
    nodeDirection: direction,
    chainFirst: Int32Array.from(chains.map((chain) => chain.first)),
    chainCount: Int32Array.from(chains.map((chain) => chain.count)),
    vertex: Int32Array.from(attached.map((entry) => entry.vertex)),
    vertexNode: Int32Array.from(attached.map((entry) => entry.node)),
    vertexOffset: offset,
    bendLength,
    clearance,
  }
}
