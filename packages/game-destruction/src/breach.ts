import { quat, rotateVec } from './math'
import type { FragmentMark, PartUnits, Quat, Vec3 } from './types'

/** One masonry unit (or panel) cut out of a wall, in the part's own axes. */
export interface UnitCell {
  center: Vec3
  size: Vec3
}

/** The two axes a wall spreads along: height is local y unless the part is thin along y (a slab), then x and z. */
export const planeAxes = (thin: number): [number, number] => (thin === 1 ? [0, 2] : [thin === 0 ? 2 : 0, 1])

/** Most units a breach picks from in one part (`unitGrid`'s `cap`): a larger part is laid in merged units, so a whole floor slab stays a drawable number of them. */
export const BREACH_GRID_CAP = 4096

/**
 * Every unit of the wall laid in `bond`: rows along the plane's second axis, running bond shifts odd rows by half a unit, edge units are cut to
 * the wall. More than `cap` units are merged into bigger ones (the same bond) so a whole wall stays a drawable number of fragments.
 * With `depth` shallower than the part, each unit is also cut across its thickness in layers about that deep (the thickness shared out evenly): a block of a
 * thick member broken off by a round is its cover, not a tunnel through it. Without it a unit spans the whole thickness, as a brick does a wall. `even` shares the
 * width and height out evenly among the units as well, with no cut unit at one edge.
 */
export const unitGrid = (dims: Vec3, thin: number, units: Pick<PartUnits, 'size' | 'bond'>, cap: number, depth?: number, even = false): UnitCell[] => {
  const [u, v] = planeAxes(thin)
  let unitU = Math.min(units.size[0], dims[u]), unitV = Math.min(units.size[1], dims[v])
  const rowsFor = (h: number): number => Math.ceil(dims[v] / h - 1e-9)
  const colsFor = (w: number): number => Math.ceil(dims[u] / w - 1e-9) + (units.bond === 'running' ? 1 : 0)
  const merge = Math.ceil(Math.sqrt((rowsFor(unitV) * colsFor(unitU)) / cap))
  if (merge > 1) {
    unitU = Math.min(unitU * merge, dims[u])
    unitV = Math.min(unitV * merge, dims[v])
  }
  // `even`: the width and height shared out evenly too, as the thickness is (a solid member): no cut edge unit on one side only, so its section is cut alike from every face
  if (even) {
    const even = (span: number, unit: number): number => {
      // half a unit over rounds up: a 15 cm member of 10 cm blocks is two of 7.5 cm (in floating point 0.15 / 0.1 is a hair under 1.5)
      const n = Math.max(1, Math.round(span / unit + 1e-6))
      return Math.abs(n * unit - span) > 1e-9 ? span / n : unit
    }
    unitU = even(dims[u], unitU)
    unitV = even(dims[v], unitV)
  }
  // as many layers as blocks that deep fit, the thickness shared out evenly among them: no sliver of a layer left at the back
  const layers = depth !== undefined && depth > 0 && depth < dims[thin] - 0.01 ? Math.max(1, Math.round(dims[thin] / depth + 1e-6)) : 1
  const cells: UnitCell[] = []
  for (let row = 0; row < rowsFor(unitV); row++) {
    const v0 = -dims[v] / 2 + row * unitV, v1 = Math.min(v0 + unitV, dims[v] / 2)
    const shift = units.bond === 'running' && row % 2 === 1 ? unitU / 2 : 0
    for (let col = 0; col < colsFor(unitU); col++) {
      const u0 = Math.max(-dims[u] / 2 + col * unitU - shift, -dims[u] / 2), u1 = Math.min(-dims[u] / 2 + (col + 1) * unitU - shift, dims[u] / 2)
      if (u1 - u0 < 0.01) continue
      for (let layer = 0; layer < layers; layer++) {
        const t0 = -dims[thin] / 2 + (layer * dims[thin]) / layers, t1 = layer === layers - 1 ? dims[thin] / 2 : -dims[thin] / 2 + ((layer + 1) * dims[thin]) / layers
        const center: Vec3 = [0, 0, 0], size: Vec3 = [0, 0, 0]
        center[u] = (u0 + u1) / 2
        center[v] = (v0 + v1) / 2
        center[thin] = (t0 + t1) / 2
        size[u] = u1 - u0
        size[v] = v1 - v0
        size[thin] = t1 - t0
        cells.push({ center, size })
      }
    }
  }
  return cells
}

const rowsOfGrid = new WeakMap<readonly UnitCell[], ReadonlyArray<{ readonly from: number; readonly to: number; readonly center: number; readonly size: number }>>()

/**
 * The stretches of cell indices of `cells` (a `unitGrid`: row after row, the cells of a row sharing their extent along the plane's second axis) that can hold
 * a cell within `radius` of `point` (part-local) in the wall plane, in ascending order: a row whose gap along it is over `radius` has no cell within `radius` in the plane.
 * Whole grid when the point's coordinates in the plane or `radius` are not finite numbers (the gap of every cell is then compared as it is).
 */
export const unitRowsWithin = (cells: readonly UnitCell[], thin: number, point: Vec3, radius: number): Array<[number, number]> => {
  const [u, v] = planeAxes(thin)
  if (!Number.isFinite(point[u]) || !Number.isFinite(point[v]) || !Number.isFinite(radius)) return [[0, cells.length]]
  let rows = rowsOfGrid.get(cells)
  if (!rows) {
    const found: Array<{ from: number; to: number; center: number; size: number }> = []
    cells.forEach((cell, i) => {
      const last = found[found.length - 1]
      if (last && last.center === cell.center[v] && last.size === cell.size[v]) last.to = i + 1
      else found.push({ from: i, to: i + 1, center: cell.center[v], size: cell.size[v] })
    })
    rowsOfGrid.set(cells, (rows = found))
  }
  const ranges: Array<[number, number]> = []
  for (const row of rows) {
    if (Math.max(0, Math.abs(point[v] - row.center) - row.size / 2) > radius) continue
    const last = ranges[ranges.length - 1]
    if (last && last[1] === row.from) last[1] = row.to
    else ranges.push([row.from, row.to])
  }
  return ranges
}

const planeDistance = (cell: UnitCell, thin: number, point: Vec3): number => {
  const [u, v] = planeAxes(thin)
  const du = cell.center[u] - point[u], dv = cell.center[v] - point[v]
  return Math.sqrt(du * du + dv * dv)
}

/** Units whose centre is within `radius` of `point` (part-local) in the wall plane; at least the nearest one. */
export const cellsWithin = (cells: readonly UnitCell[], thin: number, point: Vec3, radius: number): UnitCell[] => {
  const inside = cells.filter((c) => planeDistance(c, thin, point) <= radius)
  if (inside.length > 0 || cells.length === 0) return inside
  return [cells.reduce((best, c) => (planeDistance(c, thin, point) < planeDistance(best, thin, point) ? c : best))]
}

export const cellsOutside = (cells: readonly UnitCell[], thin: number, point: Vec3, radius: number): UnitCell[] => cells.filter((c) => planeDistance(c, thin, point) > radius)

/** A hole in the part's own axes. */
export interface LocalHole {
  point: Vec3
  normal: Vec3
  diameter: number
}

export const MAX_MARKS_PER_FRAGMENT = 12

/** The holes that fall inside a fragment box (`rotation` is the fragment's orientation in the part), in the fragment's own axes. */
export const marksInBox = (center: Vec3, size: Vec3, rotation: Quat | undefined, holes: readonly LocalHole[]): FragmentMark[] => {
  const inverse = rotation ? quat.conjugate(rotation) : undefined
  const marks: FragmentMark[] = []
  for (const hole of holes) {
    const offset: Vec3 = [hole.point[0] - center[0], hole.point[1] - center[1], hole.point[2] - center[2]]
    const point = inverse ? rotateVec(inverse, offset) : offset
    const inside = point.every((value, k) => Math.abs(value) <= size[k]! / 2 + hole.diameter / 2)
    if (!inside) continue
    marks.push({ point, normal: inverse ? rotateVec(inverse, hole.normal) : hole.normal, diameter: hole.diameter })
    if (marks.length >= MAX_MARKS_PER_FRAGMENT) break
  }
  return marks
}

type RowLayout = { readonly thin: number; readonly bottom: number; readonly count: number; readonly keys: readonly number[]; readonly alongOrder: readonly number[] }
const rowLayouts = new WeakMap<readonly UnitCell[], RowLayout>()

/** The course each unit is laid in and the units in order along the wall, which depend only on the grid: kept for the grid. */
const rowLayoutOf = (cells: readonly UnitCell[], thin: number, bottom: number): RowLayout => {
  const known = rowLayouts.get(cells)
  if (known && known.thin === thin && known.bottom === bottom && known.count === cells.length) return known
  const [u, v] = planeAxes(thin)
  const keys = cells.map((cell) => Math.round((cell.center[v] - cell.size[v] / 2 - bottom) * 1e4))
  const alongOrder = cells.map((_, i) => i).sort((a, b) => cells[a]!.center[u] - cells[b]!.center[u])
  const layout = { thin, bottom, count: cells.length, keys, alongOrder }
  rowLayouts.set(cells, layout)
  return layout
}

/** Whether `hole` falls inside the box of a fragment: `marksInBox` for one hole, with no rotation and no allocation. */
export const holeInBox = (center: Vec3, size: Vec3, hole: LocalHole): boolean => {
  for (let k = 0; k < 3; k++) if (!(Math.abs(hole.point[k]! - center[k]!) <= size[k]! / 2 + hole.diameter / 2)) return false
  return true
}

const JOINT_GAP = 1e-4
/** Share of the shorter of two units their bed has to overlap for one to bear on the other: a unit held by a corner does not stand. */
const MIN_BEARING_SHARE = 0.25

/**
 * The units of a wall still standing (`standing(i)`) that no longer bear on its bottom through the units under them: a unit stands while its bed
 * overlaps a standing unit of the row below (the bottom row stands on what holds the wall). Masonry carries by bearing, and the mortar of a head
 * joint holds next to nothing in tension, so over a hole the courses step in by the bond (half a unit a course in running bond) and the triangle
 * above it comes down, as it does over an opening without a lintel; at the free end of a wall, all that hangs over the hole. A unit that keeps only a
 * corner of its bed (less than `MIN_BEARING_SHARE` of a unit) does not bear (nor does a unit of the bottom course `bears` says lost its bed): the mortar of a joint does not hold its moment. A unit between two standing
 * units of its course is wedged by its head joints, so a gap of two units does not drop the one over it. A slab (thin along y)
 * has no bottom row: it is held at its edges, and its blocks hang from them by the steel through them (`unheldSlabCells`).
 */
export const unsupportedCells = (cells: readonly UnitCell[], thin: number, dims: Vec3, standing: (index: number) => boolean, bears?: (index: number) => boolean): number[] => {
  if (thin === 1) return unheldSlabCells(cells, dims, standing)
  const [u, v] = planeAxes(thin)
  const bottom = -dims[v] / 2
  const layout = rowLayoutOf(cells, thin, bottom)
  const rows = new Map<number, number[]>()
  const isStanding = new Uint8Array(cells.length)
  for (let i = 0; i < cells.length; i++) {
    if (!standing(i)) continue
    isStanding[i] = 1
    const key = layout.keys[i]!
    if (!rows.has(key)) rows.set(key, [])
  }
  // the units of each course in order along the wall, walked in the order the layout keeps them
  for (const i of layout.alongOrder) if (isStanding[i] === 1) rows.get(layout.keys[i]!)!.push(i)
  const rowOf = (y: number): number => Math.round((y - bottom) * 1e4)
  const held = new Set<number>()
  const queue: number[] = []
  // the bottom course stands on what holds the wall, where that is still there (`bears`: not over a hole of the slab under it)
  for (const i of rows.get(0) ?? []) {
    if (bears && !bears(i)) continue
    held.add(i)
    queue.push(i)
  }
  const overlap = (a: UnitCell, b: UnitCell): number =>
    Math.min(a.center[u] + a.size[u] / 2, b.center[u] + b.size[u] / 2) - Math.max(a.center[u] - a.size[u] / 2, b.center[u] - b.size[u] / 2)
  const climb = () => {
    while (queue.length > 0) {
      const cell = cells[queue.pop()!]!
      for (const j of rows.get(rowOf(cell.center[v] + cell.size[v] / 2)) ?? []) {
        const other = cells[j]!
        if (held.has(j) || overlap(cell, other) <= Math.max(JOINT_GAP, MIN_BEARING_SHARE * Math.min(cell.size[u], other.size[u]))) continue
        held.add(j)
        queue.push(j)
      }
    }
  }
  // a unit between two that stand in its course is wedged between them by its head joints (it bridges a gap of two units under it); one held on one side
  // only would hang from its mortar, which does not hold the moment
  const touching = (a: UnitCell, b: UnitCell): boolean => Math.abs(a.center[u] + a.size[u] / 2 - (b.center[u] - b.size[u] / 2)) <= 1e-3
  for (let wedged = true; wedged;) {
    climb()
    wedged = false
    for (const row of rows.values()) {
      for (let k = 1; k < row.length - 1; k++) {
        const i = row[k]!
        if (held.has(i) || !held.has(row[k - 1]!) || !held.has(row[k + 1]!)) continue
        if (!touching(cells[row[k - 1]!]!, cells[i]!) || !touching(cells[i]!, cells[row[k + 1]!]!)) continue
        held.add(i)
        queue.push(i)
        wedged = true
      }
    }
  }
  const loose: number[] = []
  for (const row of rows.values()) for (const i of row) if (!held.has(i)) loose.push(i)
  return loose
}

const slabGrids = new WeakMap<readonly UnitCell[], { readonly columns: number; readonly rows: number; readonly place: Int32Array }>()
/** The column and row of each block of a slab's grid (`place[2i]`, `place[2i + 1]`), kept for the grid: numbered by their centres rounded to 0.1 mm. */
function slabGridOf(cells: readonly UnitCell[]): { readonly columns: number; readonly rows: number; readonly place: Int32Array } {
  const known = slabGrids.get(cells)
  if (known && known.place.length === cells.length * 2) return known
  const [u, v] = planeAxes(1)
  const round = (x: number): number => Math.round(x * 1e4)
  const columns = [...new Set(cells.map((cell) => round(cell.center[u])))].sort((a, b) => a - b)
  const rows = [...new Set(cells.map((cell) => round(cell.center[v])))].sort((a, b) => a - b)
  const columnOf = new Map(columns.map((c, k) => [c, k])), rowOf = new Map(rows.map((r, k) => [r, k]))
  const place = new Int32Array(cells.length * 2)
  cells.forEach((cell, i) => { place[i * 2] = columnOf.get(round(cell.center[u]))!; place[i * 2 + 1] = rowOf.get(round(cell.center[v]))! })
  const grid = { columns: columns.length, rows: rows.length, place }
  slabGrids.set(cells, grid)
  return grid
}

/**
 * The blocks of a slab (thin along y) still standing that no longer hang from its edges: a slab rests on the beams or walls round it, and a block stays while
 * a path of standing blocks, each beside the next across a face (the mesh of steel runs through them both ways), reaches one at its edge. A ring of
 * blocks knocked out round an island drops the island; a hole at a corner or by an edge drops nothing that still has a way round it.
 */
export const unheldSlabCells = (cells: readonly UnitCell[], dims: Vec3, standing: (index: number) => boolean): number[] => {
  const [u, v] = planeAxes(1)
  const edge = (cell: UnitCell): boolean =>
    cell.center[u] - cell.size[u] / 2 <= -dims[u] / 2 + JOINT_GAP || cell.center[u] + cell.size[u] / 2 >= dims[u] / 2 - JOINT_GAP
    || cell.center[v] - cell.size[v] / 2 <= -dims[v] / 2 + JOINT_GAP || cell.center[v] + cell.size[v] / 2 >= dims[v] / 2 - JOINT_GAP
  // the grid is stack bond on the slab: a block's neighbours across a face are the next column or row of its own (the edge ones are cut narrower)
  const { columns, rows, place } = slabGridOf(cells)
  const at = new Map<number, number>()
  for (let i = 0; i < cells.length; i++) if (standing(i)) at.set(place[i * 2 + 1]! * columns + place[i * 2]!, i)
  const held = new Uint8Array(cells.length)
  const queue: number[] = []
  for (const i of at.values()) if (edge(cells[i]!)) { held[i] = 1; queue.push(i) }
  while (queue.length > 0) {
    const i = queue.pop()!
    const c = place[i * 2]!, r = place[i * 2 + 1]!
    for (const [nc, nr] of [[c - 1, r], [c + 1, r], [c, r - 1], [c, r + 1]] as const) {
      if (nc < 0 || nr < 0 || nc >= columns || nr >= rows) continue
      const j = at.get(nr * columns + nc)
      if (j === undefined || held[j] === 1) continue
      held[j] = 1
      queue.push(j)
    }
  }
  const loose: number[] = []
  for (const i of at.values()) if (held[i] !== 1) loose.push(i)
  return loose.sort((a, b) => a - b)
}

/**
 * At most `cap` clumps of `cells` (part-local units of a wall laid in courses of `unit` [along, up] metres), each the box around the units whose middle
 * falls in one bin of whole units: a clump is a few bricks still held by their mortar, a course or two high and a brick or two long, never a slab. The
 * bins start one unit across and grow a course and then a unit at a time until there are no more than `cap`.
 */
export const clumpUnits = (cells: readonly UnitCell[], thin: number, unit: readonly [number, number], cap: number): UnitCell[] => {
  if (cells.length <= cap) return [...cells]
  const [u, v] = planeAxes(thin)
  let lo0 = Infinity, lo1 = Infinity
  for (const cell of cells) {
    lo0 = Math.min(lo0, cell.center[u] - cell.size[u] / 2)
    lo1 = Math.min(lo1, cell.center[v] - cell.size[v] / 2)
  }
  let along = 1, up = 1
  for (let grow = 0; ; grow++) {
    const bins = new Map<string, { lo: Vec3; hi: Vec3 }>()
    for (const cell of cells) {
      const key = `${Math.floor((cell.center[u] - lo0) / (along * unit[0]))}:${Math.floor((cell.center[v] - lo1) / (up * unit[1]))}`
      const bin = bins.get(key) ?? { lo: [Infinity, Infinity, Infinity] as Vec3, hi: [-Infinity, -Infinity, -Infinity] as Vec3 }
      for (let k = 0; k < 3; k++) {
        bin.lo[k] = Math.min(bin.lo[k]!, cell.center[k]! - cell.size[k]! / 2)
        bin.hi[k] = Math.max(bin.hi[k]!, cell.center[k]! + cell.size[k]! / 2)
      }
      bins.set(key, bin)
    }
    if (bins.size <= cap) {
      return [...bins.values()].map(({ lo, hi }) => ({ center: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2] as Vec3, size: [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]] as Vec3 }))
    }
    if (grow % 2 === 0) up++
    else along++
  }
}

/**
 * What is left of the box `a` once the box `b` is taken out of it (both axis-aligned, same frame): `a` itself when they do not overlap, nothing when `b` covers it,
 * else up to six boxes, cut off `a` across x first, then y, then z, so a corner taken out leaves three.
 */
export const boxMinus = (a: UnitCell, b: UnitCell): UnitCell[] => {
  const lo = [0, 1, 2].map((k) => a.center[k]! - a.size[k]! / 2)
  const hi = [0, 1, 2].map((k) => a.center[k]! + a.size[k]! / 2)
  const blo = [0, 1, 2].map((k) => Math.max(lo[k]!, b.center[k]! - b.size[k]! / 2))
  const bhi = [0, 1, 2].map((k) => Math.min(hi[k]!, b.center[k]! + b.size[k]! / 2))
  if ([0, 1, 2].some((k) => bhi[k]! - blo[k]! <= 1e-9)) return [a]
  const out: UnitCell[] = []
  const box = (l: number[], h: number[]) => {
    if ([0, 1, 2].every((k) => h[k]! - l[k]! > 1e-9)) out.push({ center: [(l[0]! + h[0]!) / 2, (l[1]! + h[1]!) / 2, (l[2]! + h[2]!) / 2], size: [h[0]! - l[0]!, h[1]! - l[1]!, h[2]! - l[2]!] })
  }
  const l = [...lo], h = [...hi]
  for (const k of [0, 1, 2]) {
    box(l.map((v, j) => (j === k ? lo[k]! : v)), h.map((v, j) => (j === k ? blo[k]! : v)))
    box(l.map((v, j) => (j === k ? bhi[k]! : v)), h.map((v, j) => (j === k ? hi[k]! : v)))
    ;[l[k], h[k]] = [blo[k]!, bhi[k]!]
  }
  return out
}

/**
 * At most `cap` pieces of `pieces` (part-local boxes of concrete, each with the middle `of` of the block it broke from) where they can be joined without taking in
 * anything that is not theirs: two pieces in one bin of whole units (as `clumpUnits` bins them, growing a course and a unit at a time) that touch face to face across
 * the whole face are one piece, the box round both, flying as the blocks it came from (`of` their middle, by volume). As many as cannot be joined so when the bins
 * hold the whole lot: a clump never takes in the concrete a bar kept between them.
 */
export const clumpPieces = <T extends UnitCell & { of: Vec3 }>(pieces: readonly T[], thin: number, unit: readonly [number, number], cap: number): Array<UnitCell & { of: Vec3 }> => {
  if (pieces.length <= cap) return [...pieces]
  const [u, v] = planeAxes(thin)
  let lo0 = Infinity, lo1 = Infinity, hi0 = -Infinity, hi1 = -Infinity
  for (const piece of pieces) {
    lo0 = Math.min(lo0, piece.center[u] - piece.size[u] / 2)
    lo1 = Math.min(lo1, piece.center[v] - piece.size[v] / 2)
    hi0 = Math.max(hi0, piece.center[u] + piece.size[u] / 2)
    hi1 = Math.max(hi1, piece.center[v] + piece.size[v] / 2)
  }
  const volume = (b: UnitCell) => b.size[0] * b.size[1] * b.size[2]
  // the box round two boxes that touch over the whole of a face, or null
  const joined = (a: UnitCell & { of: Vec3 }, b: UnitCell & { of: Vec3 }): (UnitCell & { of: Vec3 }) | null => {
    const across = [0, 1, 2].filter((k) => Math.abs(a.center[k]! - b.center[k]!) > 1e-9 || Math.abs(a.size[k]! - b.size[k]!) > 1e-9)
    if (across.length !== 1) return null
    const k = across[0]!
    if (Math.abs(Math.abs(a.center[k]! - b.center[k]!) - (a.size[k]! + b.size[k]!) / 2) > 1e-9) return null
    const lo = Math.min(a.center[k]! - a.size[k]! / 2, b.center[k]! - b.size[k]! / 2), hi = Math.max(a.center[k]! + a.size[k]! / 2, b.center[k]! + b.size[k]! / 2)
    const center: Vec3 = [a.center[0], a.center[1], a.center[2]]
    const size: Vec3 = [a.size[0], a.size[1], a.size[2]]
    center[k] = (lo + hi) / 2
    size[k] = hi - lo
    const [va, vb] = [volume(a), volume(b)]
    const of = [0, 1, 2].map((j) => (a.of[j]! * va + b.of[j]! * vb) / (va + vb)) as Vec3
    return { center, size, of }
  }
  let along = 1, up = 1
  let out: Array<UnitCell & { of: Vec3 }> = [...pieces]
  for (let grow = 0; ; grow++) {
    const bins = new Map<string, Array<UnitCell & { of: Vec3 }>>()
    for (const piece of pieces) {
      const key = `${Math.floor((piece.center[u] - lo0) / (along * unit[0]))}:${Math.floor((piece.center[v] - lo1) / (up * unit[1]))}`
      bins.set(key, [...(bins.get(key) ?? []), piece])
    }
    out = [...bins.values()].flatMap((bin) => {
      const left = [...bin]
      for (let merged = true; merged; ) {
        merged = false
        for (let a = 0; a < left.length && !merged; a++) {
          for (let b = a + 1; b < left.length && !merged; b++) {
            const both = joined(left[a]!, left[b]!)
            if (!both) continue
            left[a] = both
            left.splice(b, 1)
            merged = true
          }
        }
      }
      return left
    })
    if (out.length <= cap || (along * unit[0] >= hi0 - lo0 && up * unit[1] >= hi1 - lo1)) return out
    if (grow % 2 === 0) up++
    else along++
  }
}
