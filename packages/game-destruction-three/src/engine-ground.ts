import type { HeightPatch } from '@adatechnology/game-terrain'

import { NO_SOLID, buildSolidVolume } from './engine-ground-solid'
import type { SolidVolume } from './engine-ground-solid'
import { collisionFieldOf } from './engine-ground-collision'
import { holdsStep } from './engine-ground-step'

/**
 * The ground a physics engine stands the pieces on, one tile of `groundAt` at a time: a height field over the cell corners for what is smooth, and solid boxes
 * for the cells a hard step runs through (a crater's rim, a terraced slope) and the cells around them. A box's top is its cell's centre height and its
 * sides are vertical, so a step keeps its edge (within half a cell of where it is) instead of a ramp one cell wide; under the boxes the height field is lowered so
 * it does not ramp up through them. A level tile is one slab, solid below.
 *
 * Why not triangles: the step-keeping triangle mesh this replaces was one-sided (a thin piece pressed half through a triangle fell through for good) and had to be
 * made again, as a new body, for every change, which threw away the engine's contact cache. A height field of the same tile is made in about 0.3 ms and can be
 * swapped on the same body (`EnginePieces`), so the pieces on it keep their contacts.
 *
 * The tile is read at `GROUND_CELL`; the engine collides with every second corner of it, a 5 cm field (`engine-ground-collision`, owner decision 2026-11-17), and the solid
 * under it stays under both.
 */

/** Cells of a tile (m), as Rapier's spike measured good enough for a 4 cm plate. */
export const GROUND_CELL = 0.025
/** How far (m) under the lowest ground around them the step boxes go, and how far the height field drops under them. */
const BOX_DEPTH = 0.05
const UNDER_BOX = 0.01

export interface GroundTile {
  /** Corner heights, `(cells + 1)^2`, x fastest: `heights[iz * (cells + 1) + ix]`. Empty when the tile is level. */
  readonly heights: Float32Array
  readonly cells: number
  /** The height field the engine collides with (`engine-ground-collision`): every `cells / collisionCells`-th corner of `heights`, `(collisionCells + 1)^2`. Empty when level. */
  readonly collision: Float32Array
  readonly collisionCells: number
  /** The step boxes: centre x, y, z and half x, y, z, six numbers each (a typed array when the tile came from a worker, `engine-ground-job`). */
  readonly boxes: readonly number[] | Float64Array
  /** The solid under the height field (`engine-ground-solid`); none when the tile is level (a slab is solid already). */
  readonly solid: SolidVolume
  /** The height of a level tile (every sample equal), or null. */
  readonly level: number | null
  /** Every sample read, to tell whether the ground changed since; null for a tile proved level from the terrain's own bounds (`flatTile`), whose samples were never read. */
  readonly samples: Float64Array | null
  /** The terrain's vertices the tile was made from (`readGroundPatch`; its samples are then null): what tells whether the ground changed since. */
  readonly patch?: HeightPatch
}

const NO_HEIGHTS = new Float32Array(0)
/** One cell's nine samples, for `holdsStep`. */
const cellSamples = new Float64Array(9)
// the cells of the tile being shaped that hold a step, kept between tiles (one is shaped at a time)
let stepMask = new Uint8Array(0)

/** The tile of a level `size` at `level`, laid without a sample read: the caller has proved, from the ground's own data, that every sample there is `level` (to 1e-9, as `shapeGround` calls level). */
export const flatTile = (level: number, size: number): GroundTile => ({ heights: NO_HEIGHTS, cells: Math.round(size / GROUND_CELL), collision: NO_HEIGHTS, collisionCells: 0, boxes: [], solid: NO_SOLID, level, samples: null })

/** A rectangle of the ground, world x and z. */
export interface GroundRect {
  readonly minX: number
  readonly maxX: number
  readonly minZ: number
  readonly maxZ: number
}

/**
 * The four series of samples of a tile, one after the other in `samples`: the corners, the cells' centres, the middles of the edges along x and those along z.
 * `ox` and `oz` are where the series sits in a cell (0 or half), `width` and `rows` how many samples it has along x and along z.
 */
interface SampleSeries {
  readonly offset: number
  readonly width: number
  readonly rows: number
  readonly ox: number
  readonly oz: number
}
// a tile's series depend only on its cell count, and a world has one or two of those: made once each, not every tile read and shaped
const seriesByCells = new Map<number, readonly [SampleSeries, SampleSeries, SampleSeries, SampleSeries]>()
const seriesOf = (n: number): readonly [SampleSeries, SampleSeries, SampleSeries, SampleSeries] => {
  const known = seriesByCells.get(n)
  if (known) return known
  const m = n + 1
  const series = [
    { offset: 0, width: m, rows: m, ox: 0, oz: 0 },
    { offset: m * m, width: n, rows: n, ox: 0.5, oz: 0.5 },
    { offset: m * m + n * n, width: n, rows: m, ox: 0.5, oz: 0 },
    { offset: m * m + n * n + n * m, width: m, rows: n, ox: 0, oz: 0.5 },
  ] as const
  seriesByCells.set(n, series)
  return series
}

/** The `samples` array of a tile of `n` cells. */
export const sampleCount = (n: number): number => (n + 1) * (n + 1) + n * n + 2 * n * (n + 1)

/**
 * The ground over a lattice in one pass: the height at (`xs[i]`, `zs[j]`) into `out[j * xs.length + i]`, to the bit what the tile's `groundAt` answers at each point
 * (`Terrain.heightGrid` is one). A tile reads its 26 000 samples through it instead of a call each.
 */
export type GroundGrid = (xs: ArrayLike<number>, zs: ArrayLike<number>, out: Float64Array) => void

// the points a grid read asks for and what it answers, kept between reads (one at a time) so a read does not make them again
// (the points along x and along z by how many there are, at most one array per length up to a tile's width: a read takes the one of its length, never a new view)
const seriesX = new Map<number, Float64Array>()
const seriesZ = new Map<number, Float64Array>()
let seriesHeights = new Float64Array(0)
const seriesPoints = (byLength: Map<number, Float64Array>, length: number): Float64Array => {
  let points = byLength.get(length)
  if (!points) {
    points = new Float64Array(length)
    byLength.set(length, points)
  }
  return points
}

/**
 * Reads the ground of the tile at (x0, z0) into `samples`: every sample, or only those a rectangle reaches (a sample a cell outside it is read too, so what the
 * rectangle's edge touches is not left old). True when a sample read differs from the one held. A crater in a corner of a tile asks `groundAt` for the corner.
 * With a `grid` each series is read in one pass over its own points, each the one `groundAt` would be asked for (`x0 + (i + ox) * c`), so the same heights.
 * Not reentrant: the points are module scratch, so neither reader may read a tile in turn.
 */
export const readGround = (groundAt: (x: number, z: number) => number, samples: Float64Array, x0: number, z0: number, size: number, rect?: GroundRect, grid?: GroundGrid): boolean => {
  const n = Math.round(size / GROUND_CELL)
  const c = size / n
  let changed = false
  for (const { offset, width, rows, ox, oz } of seriesOf(n)) {
    const i0 = rect ? Math.max(0, Math.floor((rect.minX - x0) / c - ox)) : 0
    const i1 = rect ? Math.min(width - 1, Math.ceil((rect.maxX - x0) / c - ox)) : width - 1
    const j0 = rect ? Math.max(0, Math.floor((rect.minZ - z0) / c - oz)) : 0
    const j1 = rect ? Math.min(rows - 1, Math.ceil((rect.maxZ - z0) / c - oz)) : rows - 1
    if (i0 > i1 || j0 > j1) continue
    if (!grid) {
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const h = groundAt(x0 + (i + ox) * c, z0 + (j + oz) * c)
          if (samples[offset + j * width + i] !== h) changed = true
          samples[offset + j * width + i] = h
        }
      }
      continue
    }
    const across = i1 - i0 + 1
    const along = j1 - j0 + 1
    const xs = seriesPoints(seriesX, across)
    const zs = seriesPoints(seriesZ, along)
    if (seriesHeights.length < across * along) seriesHeights = new Float64Array(across * along)
    for (let i = 0; i < across; i++) xs[i] = x0 + (i0 + i + ox) * c
    for (let j = 0; j < along; j++) zs[j] = z0 + (j0 + j + oz) * c
    grid(xs, zs, seriesHeights)
    for (let j = 0; j < along; j++) {
      const from = j * across
      const to = offset + (j0 + j) * width + i0
      if (!changed) {
        for (let i = 0; i < across; i++) {
          if (samples[to + i] !== seriesHeights[from + i]) {
            changed = true
            break
          }
        }
      }
      for (let i = 0; i < across; i++) samples[to + i] = seriesHeights[from + i]!
    }
  }
  return changed
}

export const buildGroundTile = (groundAt: (x: number, z: number) => number, x0: number, z0: number, size: number, withSolid = true, grid?: GroundGrid): GroundTile => {
  const samples = new Float64Array(sampleCount(Math.round(size / GROUND_CELL)))
  readGround(groundAt, samples, x0, z0, size, undefined, grid)
  return shapeGround(samples, x0, z0, size, withSolid ? groundAt : null)
}

/**
 * The tile the samples make: level, or its height field, step boxes and (given the ground, which it reads past the tile's edges; else `NO_SOLID`, for a caller that may
 * not need it) the solid under it. Pure of the samples (and that ground), so a tile made from samples patched in place is the one made from all of them read again, but
 * for its collision field near the bound, which keeps the coarse one it had (`wasCoarse`, `collisionFieldOf`).
 */
export const shapeGround = (samples: Float64Array, x0: number, z0: number, size: number, solidGround: ((x: number, z: number) => number) | null, wasCoarse = false): GroundTile => {
  const n = Math.round(size / GROUND_CELL)
  const c = size / n
  const m = n + 1
  // the series are read where they lie in `samples` (corners first, at 0), not through views of it made for each tile
  const [, centreSeries, midXSeries, midZSeries] = seriesOf(n)
  const centres = centreSeries.offset
  const midX = midXSeries.offset
  const midZ = midZSeries.offset
  let low = Infinity
  let high = -Infinity
  for (let index = 0; index < samples.length; index++) {
    low = Math.min(low, samples[index]!)
    high = Math.max(high, samples[index]!)
  }
  if (high - low < 1e-9) return { heights: new Float32Array(0), cells: n, collision: NO_HEIGHTS, collisionCells: 0, boxes: [], solid: NO_SOLID, level: high, samples }
  const corner = (i: number, j: number): number => samples[j * m + i]!
  // a cell whose centre or an edge's middle leaves its corners holds a step; it and the cells around it become boxes
  if (stepMask.length < n * n) stepMask = new Uint8Array(n * n)
  const mask = stepMask
  mask.fill(0, 0, n * n)
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      cellSamples[0] = corner(i, j)
      cellSamples[1] = corner(i + 1, j)
      cellSamples[2] = corner(i, j + 1)
      cellSamples[3] = corner(i + 1, j + 1)
      cellSamples[4] = samples[centres + j * n + i]!
      cellSamples[5] = samples[midX + j * n + i]!
      cellSamples[6] = samples[midX + (j + 1) * n + i]!
      cellSamples[7] = samples[midZ + j * m + i]!
      cellSamples[8] = samples[midZ + j * m + i + 1]!
      if (!holdsStep(cellSamples)) continue
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) if (i + di >= 0 && j + dj >= 0 && i + di < n && j + dj < n) mask[(j + dj) * n + i + di] = 1
    }
  }
  const heights = new Float32Array(m * m)
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      // a corner whose four cells are all boxes goes under the lowest of them
      let inside = true
      let least = corner(i, j)
      for (let dj = -1; dj <= 0 && inside; dj++) for (let di = -1; di <= 0; di++) {
        const ii = i + di, jj = j + dj
        if (ii < 0 || jj < 0 || ii >= n || jj >= n || !mask[jj * n + ii]) {
          inside = false
          break
        }
        least = Math.min(least, samples[centres + jj * n + ii]!, corner(ii, jj), corner(ii + 1, jj), corner(ii, jj + 1), corner(ii + 1, jj + 1))
      }
      heights[j * m + i] = inside ? least - UNDER_BOX : corner(i, j)
    }
  }
  // the boxes: runs along x of masked cells at one height, down to under the lowest ground around them
  const boxes: number[] = []
  for (let j = 0; j < n; j++) {
    let i = 0
    while (i < n) {
      if (!mask[j * n + i]) {
        i++
        continue
      }
      const top = samples[centres + j * n + i]!
      let end = i + 1
      while (end < n && mask[j * n + end] && Math.abs(samples[centres + j * n + end]! - top) < 0.001) end++
      let bottom = top
      for (let k = Math.max(0, i - 1); k <= Math.min(n, end + 1); k++) for (let jj = Math.max(0, j - 1); jj <= Math.min(n, j + 2); jj++) bottom = Math.min(bottom, corner(k, jj))
      bottom -= BOX_DEPTH
      boxes.push(x0 + ((i + end) / 2) * c, (top + bottom) / 2, z0 + (j + 0.5) * c, ((end - i) * c) / 2, (top - bottom) / 2, c / 2)
      i = end
    }
  }
  const { step, field } = collisionFieldOf(heights, n, c, boxes.length > 0, wasCoarse)
  return { heights, cells: n, collision: field, collisionCells: n / step, boxes, solid: solidGround ? buildSolidVolume(heights, n, x0, z0, c, solidGround, step) : NO_SOLID, level: null, samples }
}
