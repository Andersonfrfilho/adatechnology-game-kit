import { vec } from './math'
import type { PartShape, StructureRole, Vec3 } from './types'

/** A bar as two end points. */
export type Bar = [Vec3, Vec3]

/** Concrete between the face of a reinforced part and its bars (m). */
export const REBAR_COVER = 0.03
const COVER = REBAR_COVER
const MAX_BARS_PER_DIRECTION = 24
const MAX_MEMBER_BARS_PER_SIDE = 6
export const STEEL_DENSITY = 7850

/** Positions centred on 0 with exact `spacing`, as many as fit inside `length - 2 * cover` (at least two, at most `cap`). */
const spread = (length: number, cover: number, spacing: number, cap: number): number[] => {
  const room = Math.max(0, length - 2 * cover)
  const count = Math.min(cap, Math.max(2, Math.floor(room / spacing) + 1))
  const step = count > 1 && room / (count - 1) < spacing ? room / (count - 1) : spacing
  return Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * step)
}

const bar = (axis: number, along: number, fixed: Array<[number, number]>): Bar => {
  const a: Vec3 = [0, 0, 0], b: Vec3 = [0, 0, 0]
  for (const [index, value] of fixed) {
    a[index] = value
    b[index] = value
  }
  a[axis] = -along
  b[axis] = along
  return [a, b]
}

/**
 * Long members (columns, beams). A part declared a beam or a column is one at any section from a length of twice its larger side (NBR 6118 22.4: under
 * that a beam is a wall-beam): a 22 x 80 cm beam, a lintel 80 cm deep over 2.2 m. Without a role a member is three times as long as the larger side of a
 * compact section (its two sides within 3:1), or it is a plate.
 */
export const isMember = (dims: Vec3, role?: StructureRole): boolean => {
  const [a = 0, b = 0, c = 0] = [...dims].sort((x, y) => x - y)
  if (role === 'beam' || role === 'column') return c / b >= 2
  return c / b >= 3 && b / a < 3
}

/** Bars of a long member's perimeter that lie on one face of width `width` (the face's row of the cage). */
export const memberBarCount = (width: number, spacing: number): number => spread(width, COVER, spacing, MAX_MEMBER_BARS_PER_SIDE).length

/**
 * The wall of a member cast hollow round its axis (a spun concrete pole: the concrete flung against the mould leaves a tube, its bore open at the base; DIS-ETE-011 rev. 06
 * 4.2.2.3 of Neoenergia, after ABNT NBR 8451-1): a cylinder of `radius` with a `thickness` under it is that tube, `inner` to `outer` metres from its axis (its local y).
 */
export interface RingSection {
  readonly inner: number
  readonly outer: number
}

/** The ring of a part cast as a tube (`RingSection`): a cylinder whose `thickness` leaves a bore. Undefined for anything else (a solid cylinder, a box). */
export const ringSectionOf = (shape: PartShape, thickness: number | undefined): RingSection | undefined => {
  if (shape.kind !== 'cylinder' || thickness === undefined || thickness >= shape.radius - 1e-6 || thickness <= 0) return undefined
  return { inner: shape.radius - thickness, outer: shape.radius }
}

/** Area of a ring's section (m²). */
export const ringArea = (ring: RingSection): number => Math.PI * (ring.outer * ring.outer - ring.inner * ring.inner)

/** Radius the bars of a tube stand on: the middle of its wall, the cover the same both sides (a spun pole's cage is centred in the wall it is cast in). */
export const ringBarRadius = (ring: RingSection): number => (ring.inner + ring.outer) / 2

/** Sides of the polygon a hoop of a tube's spiral is drawn with. */
const HOOP_SIDES = 12

/** Bars of a tube: along its axis (y), on the middle of its wall, `spacing` apart round it (at least six), and as long as the member less 2 cm at each end. */
const ringBars = (dims: Vec3, ring: RingSection, spacing: number): Bar[] => {
  const radius = ringBarRadius(ring)
  const count = Math.max(6, Math.round((2 * Math.PI * radius) / spacing))
  const half = dims[1] / 2 - 0.02
  return Array.from({ length: count }, (_, i) => {
    const turn = ((i + 0.5) * 2 * Math.PI) / count
    const x = radius * Math.sin(turn), z = radius * Math.cos(turn)
    return [[x, -half, z], [x, half, z]] as Bar
  })
}

/** The spiral of a tube as hoops `spacing` apart, each a polygon of `HOOP_SIDES` straight legs round the bars (on the middle of the wall, as the bars). */
const ringHoops = (dims: Vec3, ring: RingSection, spacing: number): Bar[] => {
  const radius = ringBarRadius(ring)
  const out: Bar[] = []
  for (const y of spread(dims[1], 0.05, spacing, 200)) {
    for (let k = 0; k < HOOP_SIDES; k++) {
      const a = (k * 2 * Math.PI) / HOOP_SIDES, b = ((k + 1) * 2 * Math.PI) / HOOP_SIDES
      out.push([[radius * Math.sin(a), y, radius * Math.cos(a)], [radius * Math.sin(b), y, radius * Math.cos(b)]])
    }
  }
  return out
}

/**
 * Rebar of a box in the part's own axes. Plates (walls, slabs) get a grid along each of the two large axes at mid thickness; long members get
 * bars along their length at the perimeter of the section; a member cast as a tube (`ring`) gets them round the middle of its wall. `thin` is the axis the part is
 * thinnest along.
 */
export const rebarBars = (dims: Vec3, thin: number, spacing: number, role?: StructureRole, ring?: RingSection): Bar[] => {
  const out: Bar[] = []
  if (ring && isMember(dims, role)) return ringBars(dims, ring, spacing)
  if (isMember(dims, role)) {
    const long = dims.indexOf(Math.max(...dims))
    const [u = 0, v = 0] = [0, 1, 2].filter((i) => i !== long)
    const us = spread(dims[u], COVER, spacing, MAX_MEMBER_BARS_PER_SIDE)
    const vs = spread(dims[v], COVER, spacing, MAX_MEMBER_BARS_PER_SIDE)
    us.forEach((x, i) => vs.forEach((y, j) => {
      if (i === 0 || j === 0 || i === us.length - 1 || j === vs.length - 1) out.push(bar(long, dims[long] / 2 - 0.02, [[u, x], [v, y]]))
    }))
    return out
  }
  const [u = 0, v = 0] = [0, 1, 2].filter((i) => i !== thin)
  for (const y of spread(dims[v], COVER, spacing, MAX_BARS_PER_DIRECTION)) out.push(bar(u, dims[u] / 2 - 0.02, [[v, y], [thin, 0]]))
  for (const x of spread(dims[u], COVER, spacing, MAX_BARS_PER_DIRECTION)) out.push(bar(v, dims[v] / 2 - 0.02, [[u, x], [thin, 0]]))
  return out
}

/** Metres between the stirrups of a long member (NBR 6118 18.4.3: at most 20 cm, 12 bar diameters or the smaller side; 15 cm is the common one). */
export const STIRRUP_SPACING = 0.15

/**
 * The stirrups of a long member (a column, a beam): a closed rectangle around its perimeter bars every `spacing` metres along its length, each as four
 * straight legs. They hold the bars in place and confine the core; a wall or slab has none.
 */
export const memberStirrups = (dims: Vec3, spacing = STIRRUP_SPACING, role?: StructureRole, ring?: RingSection): Bar[] => {
  if (!isMember(dims, role)) return []
  if (ring) return ringHoops(dims, ring, spacing)
  const long = dims.indexOf(Math.max(...dims))
  const [u = 0, v = 0] = [0, 1, 2].filter((i) => i !== long)
  // the stirrup wraps the bars: its legs run at the cover, a bar's width outside their centres
  const hu = dims[u] / 2 - COVER, hv = dims[v] / 2 - COVER
  const out: Bar[] = []
  for (const s of spread(dims[long], 0.05, spacing, 200)) {
    const corner = (x: number, y: number): Vec3 => {
      const c: Vec3 = [0, 0, 0]
      c[long] = s
      c[u] = x
      c[v] = y
      return c
    }
    out.push([corner(-hu, -hv), corner(hu, -hv)], [corner(hu, -hv), corner(hu, hv)], [corner(hu, hv), corner(-hu, hv)], [corner(-hu, hv), corner(-hu, -hv)])
  }
  return out
}

/** The part of each straight bar (along any one axis) that lies inside a box of `size` centred on `center`, in all three axes; bars that miss it are dropped. */
export const clipBarsToVolume = (bars: readonly Bar[], center: Vec3, size: Vec3): Bar[] => {
  const out: Bar[] = []
  for (const [a, b] of bars) {
    const axis = [0, 1, 2].find((k) => a[k] !== b[k]) ?? 0
    if ([0, 1, 2].some((k) => k !== axis && Math.abs(a[k]! - center[k]!) > size[k]! / 2 + 1e-6)) continue
    const lo = Math.max(Math.min(a[axis], b[axis]), center[axis] - size[axis] / 2), hi = Math.min(Math.max(a[axis], b[axis]), center[axis] + size[axis] / 2)
    if (hi - lo < 1e-6) continue
    const p: Vec3 = [a[0], a[1], a[2]], q: Vec3 = [b[0], b[1], b[2]]
    p[axis] = lo
    q[axis] = hi
    out.push([p, q])
  }
  return out
}

/** The axis a bar runs most along (0, 1 or 2). */
export const barAxis = ([a, b]: readonly [Vec3, Vec3]): number => [0, 1, 2].reduce((best, k) => (Math.abs(b[k]! - a[k]!) > Math.abs(b[best]! - a[best]!) ? k : best), 0)

/**
 * The pieces `bars` with every stretch of steel in them once: pieces of one bar that overlap (the same bar clipped to a knocked-out block and to the opening round it,
 * or to two boxes that share it) are one piece from the lowest end to the highest. Two cylinders drawn over the same stretch of bar are faces in the same place
 * (CLAUDE.md §13). A piece that runs along no one axis (a tube's hoop chord) is kept once. Pieces keep the order of the first of them.
 */
export const mergeBars = (bars: readonly Bar[]): Bar[] => {
  const lines = new Map<string, { axis: number; lo: number; hi: number; from: Vec3; bar: Bar; alone: boolean }[]>()
  const order: Array<{ key: string } | { bar: Bar }> = []
  const seen = new Set<string>()
  const r = (x: number) => Math.round(x * 1e6)
  for (const [a, b] of bars) {
    const moving = [0, 1, 2].filter((k) => Math.abs(a[k]! - b[k]!) > 1e-9)
    if (moving.length !== 1) {
      const key = [...a, ...b].map(r).join(',')
      const back = [...b, ...a].map(r).join(',')
      if (seen.has(key) || seen.has(back)) continue
      seen.add(key)
      order.push({ bar: [a, b] })
      continue
    }
    const axis = moving[0]!
    const key = `${axis}|${[0, 1, 2].filter((k) => k !== axis).map((k) => r(a[k]!)).join(',')}`
    const lo = Math.min(a[axis]!, b[axis]!), hi = Math.max(a[axis]!, b[axis]!)
    let line = lines.get(key)
    if (!line) {
      line = []
      lines.set(key, line)
      order.push({ key })
    }
    line.push({ axis, lo, hi, from: a, bar: [a, b], alone: true })
  }
  const out: Bar[] = []
  for (const entry of order) {
    if ('bar' in entry) {
      out.push(entry.bar)
      continue
    }
    const pieces = lines.get(entry.key)!.sort((p, q) => p.lo - q.lo)
    let run = { ...pieces[0]! }
    // a piece that overlaps none is given back as it came (its ends in its own order: a torn bar's stub starts where the bar was torn)
    const flush = () => {
      if (run.alone) {
        out.push(run.bar)
        return
      }
      const p: Vec3 = [run.from[0], run.from[1], run.from[2]], q: Vec3 = [run.from[0], run.from[1], run.from[2]]
      p[run.axis] = run.lo
      q[run.axis] = run.hi
      out.push([p, q])
    }
    for (const piece of pieces.slice(1)) {
      // overlapping: one stretch of steel; only touching end to end, two pieces (their caps face each other)
      if (piece.lo < run.hi - 1e-6) {
        run.hi = Math.max(run.hi, piece.hi)
        run.alone = false
      }
      else {
        flush()
        run = { ...piece }
      }
    }
    flush()
  }
  return out
}

/** The part of each bar that lies inside a box of `size` centred on `center` (part axes), in the plane of axes `u` and `v`; bars that miss it are dropped. */
export const clipBarsToBox = (bars: readonly Bar[], u: number, v: number, center: Vec3, size: Vec3): Bar[] => {
  const out: Bar[] = []
  for (const [a, b] of bars) {
    const axis = a[u] !== b[u] ? u : v
    const other = axis === u ? v : u
    if (Math.abs(a[other] - center[other]) > size[other] / 2) continue
    const lo = Math.max(Math.min(a[axis], b[axis]), center[axis] - size[axis] / 2), hi = Math.min(Math.max(a[axis], b[axis]), center[axis] + size[axis] / 2)
    if (hi - lo < 1e-6) continue
    const p: Vec3 = [a[0], a[1], a[2]], q: Vec3 = [b[0], b[1], b[2]]
    p[axis] = lo
    q[axis] = hi
    out.push([p, q])
  }
  return out
}

/** A bar bowed by `bow` metres per metre of its length out of the plane (along `thin`), as two segments meeting at the bowed middle; `i` alternates the side. */
export const bendBar = ([a, b]: Bar, thin: number, bow: number, i: number): Bar[] => {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  const m: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
  m[thin] += (i % 2 === 0 ? 1 : -1) * bow * length
  return [[a, m], [m, b]]
}

/** The part of each bar that lies within `radius` of `center` in the plane of axes `u` and `v` (bars that miss the disc are dropped). */
export const clipBarsToDisc = (bars: readonly Bar[], u: number, v: number, center: [number, number], radius: number): Bar[] => {
  const out: Bar[] = []
  for (const [a, b] of bars) {
    const axis = a[u] !== b[u] ? u : v
    const other = axis === u ? v : u
    const off = a[other] - center[other === u ? 0 : 1]
    if (Math.abs(off) >= radius) continue
    const half = Math.sqrt(radius * radius - off * off)
    const mid = center[axis === u ? 0 : 1]
    const lo = Math.max(Math.min(a[axis], b[axis]), mid - half), hi = Math.min(Math.max(a[axis], b[axis]), mid + half)
    if (hi - lo < 1e-6) continue
    const p: Vec3 = [a[0], a[1], a[2]], q: Vec3 = [b[0], b[1], b[2]]
    p[axis] = lo
    q[axis] = hi
    out.push([p, q])
  }
  return out
}

/** How far (m) the end of a bar torn by a blast curls away from the plane of its mesh: the steel is bent out by the wave, not cut clean. */
export const TORN_BAR_CURL = 0.06

/**
 * The bars (axis-aligned, part space) with what lies inside the disc torn out of them taken away (`PartState.torn`): each end where a bar was torn off is
 * curled `curl` metres along the part's thin axis (`thin`, the way the wave pushed it), a short stub that shows it was ripped, not sawn.
 */
export const tearBarsByDisc = (bars: readonly Bar[], plane: { u: number; v: number; thin: number }, center: [number, number], radius: number, curl: number): Bar[] => {
  const { u, v, thin } = plane
  const out: Bar[] = []
  const stub = (end: Vec3): Bar => {
    const tip: Vec3 = [end[0], end[1], end[2]]
    tip[thin] += curl
    return [end, tip]
  }
  for (const [a, b] of bars) {
    const axis = a[u] !== b[u] ? u : v
    const other = axis === u ? v : u
    const off = a[other] - center[other === u ? 0 : 1]
    if (Math.abs(off) >= radius) {
      out.push([a, b])
      continue
    }
    const half = Math.sqrt(radius * radius - off * off), mid = center[axis === u ? 0 : 1]
    const lo = Math.min(a[axis], b[axis]), hi = Math.max(a[axis], b[axis])
    const cut0 = mid - half, cut1 = mid + half
    if (cut0 - lo > 1e-6) {
      const p: Vec3 = [a[0], a[1], a[2]], q: Vec3 = [a[0], a[1], a[2]]
      p[axis] = lo
      q[axis] = Math.min(hi, cut0)
      out.push([p, q])
      if (cut0 < hi) out.push(stub(q))
    }
    if (hi - cut1 > 1e-6) {
      const p: Vec3 = [a[0], a[1], a[2]], q: Vec3 = [a[0], a[1], a[2]]
      p[axis] = Math.max(lo, cut1)
      q[axis] = hi
      out.push([p, q])
      if (cut1 > lo) out.push(stub(p))
    }
  }
  return out
}

/**
 * How many bars of `rebarBars` run up the part (along its vertical axis), counted without the cap that keeps the drawn cage light: the steel that holds a
 * wall or a column in tension is all the bars its spacing puts in, not the 24 that are drawn. A long member lying on its side has none.
 */
export const verticalBarCount = (dims: Vec3, thin: number, spacing: number): number => {
  if (isMember(dims)) {
    if (dims.indexOf(Math.max(...dims)) !== 1) return 0
    const us = spread(dims[0], COVER, spacing, Infinity).length, vs = spread(dims[2], COVER, spacing, Infinity).length
    return 2 * us + 2 * Math.max(0, vs - 2)
  }
  const [u = 0, v = 0] = [0, 1, 2].filter((i) => i !== thin)
  if (u === 1) return spread(dims[v], COVER, spacing, Infinity).length
  if (v === 1) return spread(dims[u], COVER, spacing, Infinity).length
  return 0
}

/** Steel mass in kg of bars of `diameter` metres. */
export const rebarMass = (bars: readonly Bar[], diameter: number, density = STEEL_DENSITY): number => {
  let length = 0
  for (const [a, b] of bars) length += Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2])
  return Math.PI * (diameter / 2) * (diameter / 2) * length * density
}

/** A stretch of bar a charge left bowed (`PartRuntime.barBow`): the point of the bar nearest the charge, the bar's way, the way it was pushed, the bare span and the bow at its middle. */
export interface BowedStretch {
  readonly base: Vec3
  readonly axis: Vec3
  readonly push: Vec3
  readonly span: number
  readonly bow: number
}

/**
 * Metres the bowed stretch `b` moves the point `x` of a bar of `diameter` off straight: the clamped bar's lasting shape W·(1 + cos 2πs/L)/2, `s` along the bar from the
 * stretch's middle; nothing past the stretch's span, nor on a bar of another line (more than a diameter off the bowed one).
 */
export const stretchBow = (b: BowedStretch, x: Vec3, diameter: number): number => {
  const off = vec.sub(x, b.base)
  const s = vec.dot(off, b.axis)
  if (Math.abs(s) >= b.span / 2 || vec.length(vec.madd(off, b.axis, -s)) > diameter) return 0
  return (b.bow * (1 + Math.cos((2 * Math.PI * s) / b.span))) / 2
}
