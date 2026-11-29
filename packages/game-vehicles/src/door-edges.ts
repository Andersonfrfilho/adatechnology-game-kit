/**
 * Where a car's side doors stand along its length, from its greenhouse and its rear wheel, and where the glass over a door must be divided so
 * that the door's window ends where the door does. The damage zones (zone-auto.ts) and the window builders read the same numbers: a window
 * drawn longer than its door swings out with the door and stands past it in the air.
 */

/** The greenhouse numbers the door edges come from (x is along the car, +x the front). */
export type DoorGreenhouse = {
  readonly belt: number
  readonly roof: number
  readonly rb: number
  readonly rt: number
  readonly fb: number
  readonly pillars: readonly number[]
}

export type CarDoorEdges = {
  /** The front edge of the front door (just behind the windshield's foot). */
  readonly doorF: number
  /** The rear edge of the front door (the B pillar), the front edge of the rear door when there is one. */
  readonly B: number
  /** The rear edge of the rear door; equal to `B` when the car has no rear door. */
  readonly C: number
  readonly rearDoor: boolean
}

/**
 * A division is a bar this wide either side of its line, metres: the window channel of a door, narrower than a pillar between two windows, so the bar
 * lies over the two panes' boxes and its collision goes with the glass, not with the roof (the roof's hull would reach down to the belt).
 */
export const DIVISION_HALF = 0.02
/** The door's window starts this far in front of the door's rear edge, metres: the skin the door takes starts 3 cm in. */
const GLASS_IN_FROM_EDGE = 0.03
/** Windows that only touch a bar's edge, metres, are not cut. */
const CUT_EPS = 1e-6
/** A window reaching less than this behind the door's edge stays whole, metres. */
const PAST_EDGE_MIN = 0.01
/** A piece of glass left behind a division smaller than this, square metres, is body instead (too small for a pane). */
const PANE_MIN_AREA = 0.008
/** Nor narrower than this, metres: a sliver of glass is body (the skin fills it), as on a real car, where a fixed pane is at least a hand wide. */
const PANE_MIN_WIDTH = 0.12

/** The door edges of a car; `xr` and `rr` are the x and radius of its rear wheel (the rear door ends over its arch). */
export function carDoorEdges(fb: number, rb: number, pillars: readonly number[], xr: number, rr: number): CarDoorEdges {
  const doorF = fb - 0.03
  const pil = pillars.slice().sort((a, b) => b - a)
  const first = pil[0]
  const B = first !== undefined && first < doorF - 0.45 && first > rb + 0.2 ? first : Math.max(rb + 0.1, doorF - 1.1)
  const rearDoor = first !== undefined && first < doorF - 0.45 && B - Math.max(rb, xr) > 0.5
  const second = pil[1]
  const C = rearDoor ? Math.max(second !== undefined && second < B - 0.4 ? second : rb, xr + rr * 0.2) : B
  return { doorF, B, C, rearDoor }
}

/**
 * The line where the side glass must be divided so that the window over the last door ends with the door: behind it, a fixed quarter glass
 * (or the body, when what is left is too small for glass). `wheels` is the car spec's list (`[x, radius, ...]`). The division only cuts a
 * window that crosses it (`splitSidePolys`): where a pillar already stands at the door's edge, nothing is cut.
 */
/** A division of the side glass: its line, and the front edge of the door it ends the window of. */
export type GlassSplit = { readonly at: number; readonly front: number }

/**
 * The door edges of a car from its greenhouse and its spec's wheels (`[x, radius, ...]`, the rear door ends over the rearmost one's arch); null when
 * they cannot be known yet (no wheel in the spec and a pillar between windows: the model adds the wheels later).
 */
export function doorEdgesOf(gh: DoorGreenhouse, wheels: ReadonlyArray<ArrayLike<unknown>>): CarDoorEdges | null {
  let xr = Infinity
  let rr = 0.3
  for (const w of wheels) {
    const x = w[0]
    const r = w[1]
    if (typeof x === 'number' && x < xr) {
      xr = x
      rr = typeof r === 'number' ? r : 0.3
    }
  }
  // with no wheel in the spec (added later by the model), the edges are known only for a car with no pillar between windows: one door a side, no rear door
  if (!Number.isFinite(xr)) {
    if (gh.pillars.length) return null
    xr = -Infinity
  }
  return carDoorEdges(gh.fb, gh.rb, gh.pillars, xr, rr)
}

/** A seam drawn this close to a door's edge, metres, is that edge's gap: it is drawn on the edge, where the door opens. */
const SEAM_SNAP = 0.1
/** How far inside its door a gap on the door's outer edge is drawn, metres. */
const SEAM_INSIDE = 0.004

/**
 * The x of a door gap the builder draws (`seams` of a spec), on the door's edge when it is within `SEAM_SNAP` of one: a gap drawn a few
 * centimetres off the edge is left on the body when the door opens, a dark line beside the opening.
 */
export function seamOnDoorEdge(x: number, edges: CarDoorEdges | null): number {
  if (!edges) return x
  let best = x
  let gap = SEAM_SNAP
  // just inside the door it is the edge of, so the door finds it as its own (the rear door's back and the front door's front); the edge between
  // two doors is both's
  const lines = [edges.doorF - SEAM_INSIDE, edges.B, edges.C === edges.B ? edges.C : edges.C + SEAM_INSIDE]
  for (let i = 0; i < lines.length; i++) {
    const d = Math.abs([edges.doorF, edges.B, edges.C][i]! - x)
    if (d <= gap) [best, gap] = [lines[i]!, d]
  }
  return best
}

export function doorGlassSplits(gh: DoorGreenhouse, wheels: ReadonlyArray<ArrayLike<unknown>>): GlassSplit[] {
  const edges = doorEdgesOf(gh, wheels)
  if (!edges) return []
  return [{ at: edges.C + GLASS_IN_FROM_EDGE - DIVISION_HALF, front: edges.rearDoor ? edges.B : edges.doorF }]
}

type Poly = number[][]

/** The part of a side window (points `[x, y]`, x along the car) on one side of a vertical line: `keep` +1 keeps x >= at, -1 keeps x <= at. */
function clipPoly(poly: Poly, at: number, keep: number): Poly {
  const out: Poly = []
  const inside = (p: number[]): boolean => keep * ((p[0] ?? 0) - at) >= 0
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!
    const b = poly[(i + 1) % poly.length]!
    const ina = inside(a)
    const inb = inside(b)
    if (ina) out.push([a[0]!, a[1]!])
    if (ina !== inb) {
      const t = (at - a[0]!) / (b[0]! - a[0]!)
      out.push([at, a[1]! + t * (b[1]! - a[1]!)])
    }
  }
  return out
}

function areaOf(poly: Poly): number {
  let a = 0
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]!
    const q = poly[(i + 1) % poly.length]!
    a += p[0]! * q[1]! - q[0]! * p[1]!
  }
  return Math.abs(a) / 2
}

function widthOf(poly: Poly): number {
  const xs = poly.map((p) => p[0]!)
  return Math.max(...xs) - Math.min(...xs)
}

/**
 * The side windows divided at each line of `splits` (a bar `DIVISION_HALF` either side of it): a window that crosses a line becomes the pane
 * in front of the bar and, when it is large enough, a fixed pane behind it. Only the window over the door is divided. Answers the windows, rear to front as given, and the lines that
 * divided one (where the builder draws the bar).
 */
export function splitSidePolys(polys: readonly Poly[], splits: readonly GlassSplit[]): { readonly polys: Poly[]; readonly used: number[] } {
  let out: Poly[] = polys.map((p) => p.map((q) => [...q]))
  const used: number[] = []
  for (const { at, front: doorFront } of splits) {
    const next: Poly[] = []
    let cut = false
    for (const poly of out) {
      const xs = poly.map((p) => p[0]!)
      // only a window that runs across the door's edge is cut: one that ends at a pillar before it, or starts after it, stays as it is
      const edge = at + DIVISION_HALF - GLASS_IN_FROM_EDGE
      // and only the window over the door, the one that swings with it (its middle is between the door's edges): a fixed window behind stays
      const middle = (Math.min(...xs) + Math.max(...xs)) / 2
      if (Math.min(...xs) >= edge - PAST_EDGE_MIN || Math.max(...xs) <= edge + CUT_EPS || middle <= edge || middle >= doorFront) {
        next.push(poly)
        continue
      }
      cut = true
      const rear = clipPoly(poly, at - DIVISION_HALF, -1)
      const front = clipPoly(poly, at + DIVISION_HALF, 1)
      if (rear.length >= 3 && areaOf(rear) >= PANE_MIN_AREA && widthOf(rear) >= PANE_MIN_WIDTH) next.push(rear)
      if (front.length >= 3) next.push(front)
    }
    if (cut) used.push(at)
    out = next
  }
  return { polys: out, used }
}

/** Height of the side windows (points `[x, y]`) where a vertical line at `x` crosses them: lowest and highest, or null where none does. */
function crossingAt(polys: readonly Poly[], x: number): [number, number] | null {
  let lo = Infinity
  let hi = -Infinity
  for (const poly of polys) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!
      const b = poly[(i + 1) % poly.length]!
      if ((a[0]! - x) * (b[0]! - x) > 0 || a[0] === b[0]) continue
      const y = a[1]! + ((x - a[0]!) / (b[0]! - a[0]!)) * (b[1]! - a[1]!)
      lo = Math.min(lo, y)
      hi = Math.max(hi, y)
    }
  }
  return hi >= lo ? [lo, hi] : null
}

/**
 * How high the bar at a division line `at` (from `splitSidePolys`) reaches: from the lowest to the highest edge of the two panes it divides,
 * so it runs along their edges, as the frames round them do, and never on past the glass to the roof. Null where neither pane reaches the line.
 */
export function divisionSpan(polys: readonly Poly[], at: number): [number, number] | null {
  const rear = crossingAt(polys, at - DIVISION_HALF)
  const front = crossingAt(polys, at + DIVISION_HALF)
  if (!rear) return front
  if (!front) return rear
  return [Math.min(rear[0], front[0]), Math.max(rear[1], front[1])]
}
