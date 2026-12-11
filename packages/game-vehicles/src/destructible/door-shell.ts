/**
 * A door, lid or tailgate is sheet metal folded round a frame: an outer skin, an inner panel a hand's depth behind it, and the fold that joins
 * them all round the edge. The skin a door takes off the body is one surface with no thickness; this closes it into that volume, in the
 * vehicle's coordinates and in plain numbers (the core package does not import three.js).
 */

/** How far behind its skin a door's inner panel stands, metres: the depth of a car door's frame. */
export const DOOR_SHELL_DEPTH = 0.09

/** A whole door, skin to inner panel, is no deeper than this, metres: a door whose skin curves far in (a beetle's) keeps its inner panel inside it. */
export const DOOR_SHELL_MAX_DEPTH = 0.25

/** A flat inner panel stands at least this far behind every point of the skin, metres: a door's frame has depth at its thinnest. */
export const DOOR_SHELL_MIN_DEPTH = 0.02

/** Two corners closer than this, metres, are the same corner of the skin (the cut writes each triangle's corners on its own; float32 rounding of a car's coordinates is a few micrometres). */
const WELD = 1e-5

export type DoorShellParams = {
  /** The skin's triangles in the vehicle's coordinates, three corners of three numbers each, wound towards the outside. */
  readonly positions: ArrayLike<number>
  /** Which side of the car the door is on (the sign of its outward direction across the car). */
  readonly side: number
  /** Distance from the skin to the inner panel, metres (default `DOOR_SHELL_DEPTH`). */
  readonly depth?: number
  /** The outward direction of the skin, a unit vector (default across the car, `[0, 0, side]`); a tailgate faces backwards. */
  readonly outward?: readonly [number, number, number]
  /**
   * Where a flat inner panel stands, along the outward direction (the door card the cabin draws stands there): the inner panel is that plane, or
   * `DOOR_SHELL_MIN_DEPTH` behind the skin where the skin comes closer, instead of the skin moved in, whose curve would cross the card.
   */
  readonly flat?: number
}

export type DoorShellResult = {
  /** The fold round the edge: a band from every free edge of the skin back to the inner panel. */
  readonly flange: Float32Array
  /** The inner panel: the skin moved in by the depth, wound to face into the car. */
  readonly inner: Float32Array
  /** Free edges the skin had (the edges the fold now covers). */
  readonly freeEdges: number
}

const cellOf = (v: number): number => Math.round(v / WELD)

/** The hash of a weld cell: cells that share it are told apart by their own coordinates. */
const cellHash = (cx: number, cy: number, cz: number): number => Math.imul(cx, 73856093) ^ Math.imul(cy, 19349663) ^ Math.imul(cz, 83492791)

/**
 * The welded corner of every triangle corner, so that edges shared by two triangles are found as such (corners a hair apart across a cell are one).
 * Cells are found by a number hash, with the cell's coordinates checked, in the same order of neighbours and of corners within a cell as a lookup by
 * the cell's name: the same ids, without building a string per neighbour (the weld was a third of a torn-off door's cost in the frame of a car blast).
 */
function weld(positions: ArrayLike<number>): { readonly ids: Int32Array; readonly points: number[]; readonly first: number[] } {
  const ids = new Int32Array(positions.length / 3)
  const points: number[] = []
  const first: number[] = []
  const cellOfPoint: number[] = []
  const cells = new Map<number, number[]>()
  const near = (x: number, y: number, z: number, cx: number, cy: number, cz: number): number | undefined => {
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (let k = -1; k <= 1; k++) {
          const bucket = cells.get(cellHash(cx + i, cy + j, cz + k))
          if (!bucket) continue
          for (const id of bucket) {
            if (cellOfPoint[id * 3] !== cx + i || cellOfPoint[id * 3 + 1] !== cy + j || cellOfPoint[id * 3 + 2] !== cz + k) continue
            if (Math.abs(points[id * 3]! - x) <= WELD && Math.abs(points[id * 3 + 1]! - y) <= WELD && Math.abs(points[id * 3 + 2]! - z) <= WELD) return id
          }
        }
    return undefined
  }
  for (let i = 0; i < ids.length; i++) {
    const x = positions[i * 3]!
    const y = positions[i * 3 + 1]!
    const z = positions[i * 3 + 2]!
    const cx = cellOf(x)
    const cy = cellOf(y)
    const cz = cellOf(z)
    let id = near(x, y, z, cx, cy, cz)
    if (id === undefined) {
      id = points.length / 3
      first.push(i)
      points.push(x, y, z)
      cellOfPoint.push(cx, cy, cz)
      const key = cellHash(cx, cy, cz)
      const cell = cells.get(key)
      if (cell) cell.push(id)
      else cells.set(key, [id])
    }
    ids[i] = id
  }
  return { ids, points, first }
}

/** The edges used by one triangle only, in the direction that triangle runs them (`count`: how many welded corners there are). */
function freeEdgesOf(ids: Int32Array, count: number): Array<[number, number]> {
  const uses = new Map<number, { count: number; from: number; to: number }>()
  for (let t = 0; t < ids.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = ids[t + k]!
      const b = ids[t + ((k + 1) % 3)]!
      if (a === b) continue
      const key = a < b ? a * count + b : b * count + a
      const use = uses.get(key)
      if (use) use.count++
      else uses.set(key, { count: 1, from: a, to: b })
    }
  }
  const free: Array<[number, number]> = []
  uses.forEach((use) => {
    if (use.count === 1) free.push([use.from, use.to])
  })
  return free
}

/** The welded corners of a skin and its free edges (two welded corners each, in the direction the skin runs them): the part of `doorShell` that does not depend on where the inner panel stands. */
export type DoorShellEdges = {
  /** The welded corners, three numbers each. */
  readonly points: ArrayLike<number>
  /** The free edges, two corner numbers each. */
  readonly free: ArrayLike<number>
  /** The corner of the skin each welded corner is (the first one welded to it): the same skin, a hair moved, has its welded corners where these corners are. */
  readonly first?: ArrayLike<number>
}

/** The welded corners and free edges of a skin's triangles (`DoorShellParams.positions`): what `doorShell` closes, worked out apart (a worker does it before the door comes off). */
export function doorShellEdges(positions: ArrayLike<number>): DoorShellEdges {
  const { ids, points, first } = weld(positions)
  const pairs = freeEdgesOf(ids, points.length / 3)
  const free = new Int32Array(pairs.length * 2)
  pairs.forEach(([a, b], i) => {
    free[i * 2] = a
    free[i * 2 + 1] = b
  })
  return { points: Float64Array.from(points), free, first: Int32Array.from(first) }
}

/**
 * Closes a skin into a shell: the inner panel behind it and the fold along every free edge, so no edge of the door is left open. `edges`, the
 * skin's own (`doorShellEdges(params.positions)`), when they were worked out before.
 */
export function doorShell(params: DoorShellParams, edges: DoorShellEdges = doorShellEdges(params.positions)): DoorShellResult {
  const depth = params.depth ?? DOOR_SHELL_DEPTH
  const [ox, oy, oz] = params.outward ?? [0, 0, params.side < 0 ? -1 : 1]
  const { positions } = params
  const along = (i: number): number => positions[i]! * ox + positions[i + 1]! * oy + positions[i + 2]! * oz
  let outermost = -Infinity
  for (let i = 0; i < positions.length; i += 3) outermost = Math.max(outermost, along(i))
  const floor = outermost - DOOR_SHELL_MAX_DEPTH
  // a corner moved in by the depth, but never deeper than the whole door may be
  const { flat } = params
  // each corner is written straight into its array: a tuple per corner made this the longest step of a torn-off leaf (4-6 ms for a lid's 14000 corners)
  const sinkInto = (out: Float32Array, at: number, x: number, y: number, z: number): void => {
    const along = x * ox + y * oy + z * oz
    const want = flat === undefined ? depth : along - Math.min(flat, along - DOOR_SHELL_MIN_DEPTH)
    const move = Math.max(0, Math.min(want, along - floor))
    out[at] = x - ox * move
    out[at + 1] = y - oy * move
    out[at + 2] = z - oz * move
  }
  const inner = new Float32Array(positions.length)
  for (let t = 0; t < positions.length; t += 9) {
    // the same triangle moved in, its winding reversed so it faces into the car
    sinkInto(inner, t, positions[t]!, positions[t + 1]!, positions[t + 2]!)
    sinkInto(inner, t + 3, positions[t + 6]!, positions[t + 7]!, positions[t + 8]!)
    sinkInto(inner, t + 6, positions[t + 3]!, positions[t + 4]!, positions[t + 5]!)
  }
  const { points, free } = edges
  const edgeCount = free.length / 2
  const flange = new Float32Array(edgeCount * 18)
  const plain = (out: Float32Array, at: number, id: number): void => {
    out[at] = points[id * 3]!
    out[at + 1] = points[id * 3 + 1]!
    out[at + 2] = points[id * 3 + 2]!
  }
  const sunk = (out: Float32Array, at: number, id: number): void => sinkInto(out, at, points[id * 3]!, points[id * 3 + 1]!, points[id * 3 + 2]!)
  for (let i = 0; i < edgeCount; i++) {
    const a = free[i * 2]!
    const b = free[i * 2 + 1]!
    const o = i * 18
    // the skin runs a -> b along this edge: the fold runs it back, b -> a, down to the inner panel
    plain(flange, o, b)
    plain(flange, o + 3, a)
    sunk(flange, o + 6, a)
    plain(flange, o + 9, b)
    sunk(flange, o + 12, a)
    sunk(flange, o + 15, b)
  }
  return { flange, inner, freeEdges: edgeCount }
}

/** Free edges of a set of triangles taken together, longer than `minLength` metres (default any): zero when they close a volume. */
export function openEdgeCount(positions: ArrayLike<number>, minLength = 0): number {
  const { ids, points } = weld(positions)
  return freeEdgesOf(ids, points.length / 3).filter(([a, b]) => Math.hypot(points[a * 3]! - points[b * 3]!, points[a * 3 + 1]! - points[b * 3 + 1]!, points[a * 3 + 2]! - points[b * 3 + 2]!) > minLength).length
}
