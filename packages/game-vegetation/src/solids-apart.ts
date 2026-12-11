import type { PieceSolid, PlantPiece, Vec3 } from './types'

/**
 * No piece of a plant is held inside another: a piece that comes off (a branch sawn off, a crown that breaks off its branch) is born where it was drawn, and a solid of it
 * inside the solid of a piece that stays is pushed out by the engine into what it was in (a yellow ipe whose branch was sawn off broke its own trunk). The tubes of a plant
 * start at their parent's axis and a crown's core takes the wood of the branches through it: each such pair is parted here, the yielding piece giving up what of its solid
 * lies in the other. A crown's core shrinks about its middle; a stretch of wood is cut back from the end that goes in (its foot), and left out when no cut clears it.
 * Pieces drawn into each other side by side (a clump of stems from one foot, a bunch of fruit) are not parted: no cut of a drawn tube or fruit clears them.
 */

/** How far (m) two solids may still overlap: under the engine's contact sink (5 mm). */
const TOUCH = 0.002
/** Halvings of the binary search for the cut or the shrink. */
const SEARCH_STEPS = 14
/** A core shrunk under this share of its size holds nothing: it is left out. */
const MIN_SHARE = 0.05

/** How far apart (a share of the larger) the two halves across a cylinder may be for the engine to hold it as a round cylinder (game-destruction-three `isRoundSolid`). */
const ROUND_SIDES = 0.05

type Box = { readonly center: Vec3; readonly half: Vec3; readonly axes: readonly Vec3[]; readonly reach: number; readonly round: boolean }

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

const boxOf = (solid: PieceSolid): Box => {
  const [x, y, z, w] = solid.rotation
  const axes: Vec3[] = [
    [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)],
    [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
    [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)],
  ]
  const round = solid.kind === 'cylinder' && Math.abs(solid.half[0] - solid.half[2]) <= ROUND_SIDES * Math.max(solid.half[0], solid.half[2])
  return { center: solid.center, half: solid.half, axes, reach: Math.hypot(solid.half[0], solid.half[1], solid.half[2]), round }
}

/** The least distance between the axes of two boxes (their y stretches): segment to segment, clamped to both ends. */
function axisGap(a: Box, b: Box): number {
  const [u, v] = [a.axes[1]!, b.axes[1]!]
  const w: Vec3 = [a.center[0] - b.center[0], a.center[1] - b.center[1], a.center[2] - b.center[2]]
  const [uv, uw, vw] = [dot(u, v), dot(u, w), dot(v, w)]
  const denominator = 1 - uv * uv
  const clamp = (x: number, h: number): number => Math.max(-h, Math.min(h, x))
  let s = denominator > 1e-9 ? clamp((uv * vw - uw) / denominator, a.half[1]) : 0
  const t = clamp(vw + uv * s, b.half[1])
  s = clamp(uv * t - uw, a.half[1])
  return Math.hypot(w[0] + u[0] * s - v[0] * t, w[1] + u[1] * s - v[1] * t, w[2] + u[2] * s - v[2] * t)
}

/**
 * How deep two solids go into each other (0 when apart): by the boxes round them, and for two round cylinders (held as cylinders by the engine, the corners of their boxes
 * air) no deeper than the capsules round them, each a bound of the cylinder.
 */
function overlapOf(a: Box, b: Box): number {
  const boxes = boxOverlap(a, b)
  if (boxes === 0 || !a.round || !b.round) return boxes
  return Math.min(boxes, Math.max(0, a.half[0] + b.half[0] - axisGap(a, b)))
}

/** How deep two boxes go into each other along their least separating axis (0 when apart). */
function boxOverlap(a: Box, b: Box): number {
  const d: Vec3 = [b.center[0] - a.center[0], b.center[1] - a.center[1], b.center[2] - a.center[2]]
  if (Math.hypot(d[0], d[1], d[2]) >= a.reach + b.reach) return 0
  let least = Infinity
  const along = (n: Vec3): boolean => {
    const reachA = Math.abs(dot(a.axes[0]!, n)) * a.half[0] + Math.abs(dot(a.axes[1]!, n)) * a.half[1] + Math.abs(dot(a.axes[2]!, n)) * a.half[2]
    const reachB = Math.abs(dot(b.axes[0]!, n)) * b.half[0] + Math.abs(dot(b.axes[1]!, n)) * b.half[1] + Math.abs(dot(b.axes[2]!, n)) * b.half[2]
    const overlap = reachA + reachB - Math.abs(dot(d, n))
    least = Math.min(least, overlap)
    return overlap > 0
  }
  for (const n of [...a.axes, ...b.axes]) if (!along(n)) return 0
  for (const p of a.axes) {
    for (const q of b.axes) {
      const c: Vec3 = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]
      const l = Math.hypot(c[0], c[1], c[2])
      if (l > 1e-6 && !along([c[0] / l, c[1] / l, c[2] / l])) return 0
    }
  }
  return least
}

const clear = (solid: PieceSolid, blockers: readonly Box[]): boolean => {
  const box = boxOf(solid)
  return blockers.every((blocker) => overlapOf(box, blocker) <= TOUCH)
}

/** The solid kept of `solid` with `share` of its length, from its first end (`fromStart`) or its last. */
function cutTo(solid: PieceSolid, share: number, fromStart: boolean): PieceSolid {
  const axis = boxOf(solid).axes[1]!
  const h = solid.half[1]
  const shift = (fromStart ? 1 : -1) * h * (1 - share)
  return { ...solid, center: [solid.center[0] + axis[0] * shift, solid.center[1] + axis[1] * shift, solid.center[2] + axis[2] * shift], half: [solid.half[0], h * share, solid.half[2]] }
}

const shrunk = (solid: PieceSolid, share: number): PieceSolid => ({ ...solid, half: [solid.half[0] * share, solid.half[1] * share, solid.half[2] * share] })

/** The largest share in (0, 1] that `make` keeps clear of the blockers, or 0 when none does. */
function largestClear(make: (share: number) => PieceSolid, blockers: readonly Box[]): number {
  if (clear(make(1), blockers)) return 1
  let [low, high] = [0, 1]
  for (let i = 0; i < SEARCH_STEPS; i++) {
    const mid = (low + high) / 2
    if (clear(make(mid), blockers)) low = mid
    else high = mid
  }
  return low
}

/** What is left of one solid of a yielding piece clear of the blockers: shrunk (a core) or cut back from the end that goes in (wood); undefined when nothing is. */
function yieldSolid(solid: PieceSolid, core: boolean, blockers: readonly Box[]): PieceSolid | undefined {
  const near = blockers.filter((blocker) => overlapOf(boxOf(solid), blocker) > TOUCH)
  if (near.length === 0) return solid
  if (core) {
    const share = largestClear((s) => shrunk(solid, s), near)
    return share >= MIN_SHARE ? shrunk(solid, share) : undefined
  }
  const fromStart = largestClear((s) => cutTo(solid, s, true), near)
  const fromEnd = largestClear((s) => cutTo(solid, s, false), near)
  const best = Math.max(fromStart, fromEnd)
  return best >= MIN_SHARE ? cutTo(solid, best, fromStart >= fromEnd) : undefined
}

/** Whether `a` is held by `b` through its parents. */
function descends(a: PlantPiece, b: PlantPiece, byId: ReadonlyMap<string, PlantPiece>): boolean {
  for (let up = a.parent ? byId.get(a.parent) : undefined; up; up = up.parent ? byId.get(up.parent) : undefined) if (up === b) return true
  return false
}

/** Whether `a` gives way to `b`: a crown to any other piece (its core is leaves round the wood; the later of two crowns), the wood of a piece to the wood it hangs on. */
function yieldsTo(a: PlantPiece, b: PlantPiece, byId: ReadonlyMap<string, PlantPiece>, order: ReadonlyMap<PlantPiece, number>): boolean {
  if (a.kind === 'crown' || b.kind === 'crown') return a.kind === 'crown' && (b.kind !== 'crown' || order.get(a)! > order.get(b)!)
  return a.kind !== 'fruit' && b.kind !== 'fruit' && descends(a, b, byId)
}

/** Parts the solids of a plant's pieces (`PlantPiece.solids`, changed in place): no two pieces overlap deeper than `TOUCH`. */
export function keepSolidsApart(pieces: readonly PlantPiece[]): void {
  const held = pieces.filter((piece) => (piece.solids?.length ?? 0) > 0)
  const byId = new Map(pieces.map((piece) => [piece.id, piece]))
  const order = new Map(pieces.map((piece, i) => [piece, i]))
  for (const piece of held) {
    const blockers = held.filter((other) => other !== piece && yieldsTo(piece, other, byId, order)).flatMap((other) => (other.solids ?? []).map(boxOf))
    if (blockers.length === 0) continue
    const core = piece.kind === 'crown'
    const kept = piece.solids!.flatMap((solid) => yieldSolid(solid, core, blockers) ?? [])
    if (kept.length > 0) piece.solids = kept
    else delete piece.solids
  }
}
