import type * as THREE_NS from 'three'

import type { Three } from './geometry'

/** A tapered tube round y: its outer radius at the top and the bottom, its height, the sides it is drawn with, and its wall. Centred on its middle. */
export interface TubeShape {
  readonly radiusTop: number
  readonly radiusBottom: number
  readonly height: number
  readonly segments: number
  readonly wall: number
}

/**
 * Cells of the wall knocked out of a tube: the wall cut in rows `cell` high from the bottom and in its sides, cell `row * segments + side` gone through the wall
 * (`side` 0 from the angle 0, round towards +x).
 */
export interface TubeGaps {
  readonly cell: number
  readonly cells: readonly number[]
  /**
   * Cells whose cover spalled off the outer face without the wall going through (the crater round a hole, the scab where a round came out): `[cell, depth]`, the outer
   * face of that cell sunk `depth` metres into the wall (never through it), the edge it leaves to the cells round it drawn as broken wall.
   */
  readonly spalls?: ReadonlyArray<readonly [number, number]>
}

/** What a tube's geometry carries in `userData.tube`: what it was built from, so what breaks it can build it again with its gaps (`tubeGeometry`). */
export interface TubeData extends TubeShape {
  readonly gaps?: TubeGaps
}

/** The tube a geometry was built from (`userData.tube`), or null when it was not built as a tube. */
export const tubeOf = (geometry: THREE_NS.BufferGeometry): TubeData | null => {
  const tube = geometry.userData.tube as Partial<TubeData> | undefined
  if (!tube || typeof tube !== 'object') return null
  const numbers = [tube.radiusTop, tube.radiusBottom, tube.height, tube.segments, tube.wall]
  return numbers.every((n) => typeof n === 'number' && Number.isFinite(n)) ? (tube as TubeData) : null
}

/** The deepest a spall sinks a cell's outer face, as a share of the wall: the inner half of a spun pole's wall holds the bars and its own cover, and goes only through. */
const SPALL_MAX = 0.5

/** How many rows of `cell` the wall of a tube is cut in (the top one may be shorter). */
export const tubeRows = (tube: TubeShape, cell: number): number => Math.max(1, Math.ceil(tube.height / cell - 1e-9))

/**
 * The geometry of a tube: its outer face, the face of its bore, and its two ends rings of its wall with the bore open. Each face has its own normals, so the edges
 * stay sharp. With `gaps`, the cells knocked out of the wall are open through it, the bore showing, and the broken wall closes each side of a gap that still has wall
 * next to it, facing into the gap. `userData.tube` keeps what it was built from.
 */
export function tubeGeometry(THREE: Three, tube: TubeShape, gaps?: TubeGaps): THREE_NS.BufferGeometry {
  const { radiusTop: rt, radiusBottom: rb, height: h, wall } = tube
  const n = Math.max(3, Math.floor(tube.segments))
  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const index: number[] = []
  const vertex = (x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number): number => {
    positions.push(x, y, z)
    normals.push(nx, ny, nz)
    uvs.push(u, v)
    return positions.length / 3 - 1
  }
  const outerAt = (y: number): number => rb + ((rt - rb) * (y + h / 2)) / h
  const innerAt = (y: number): number => Math.max(0, outerAt(y) - wall)
  const angle = (k: number): number => (k / n) * Math.PI * 2
  const rows = gaps ? tubeRows(tube, gaps.cell) : 1
  const cell = gaps ? gaps.cell : h
  const bottomOf = (row: number): number => -h / 2 + row * cell
  const topOf = (row: number): number => Math.min(h / 2, bottomOf(row) + cell)
  const gone = new Set(gaps?.cells ?? [])
  const isGone = (side: number, row: number): boolean => row >= 0 && row < rows && gone.has(row * n + (((side % n) + n) % n))
  const sunk = new Map<number, number>()
  for (const [id, depth] of gaps?.spalls ?? []) if (!gone.has(id) && depth > 0) sunk.set(id, Math.min(depth, wall * SPALL_MAX))
  // how deep the outer face of a cell is sunk (0 where its cover is whole)
  const depthOf = (k: number, row: number): number => sunk.get(row * n + (((k % n) + n) % n)) ?? 0
  const sunkBy = (depth: number) => (y: number): number => outerAt(y) - depth
  // a band of a side of the tube between two heights, along sides `from` to `to`, outward (`out` 1, the outer face, `radius` of it) or into the bore (-1): its normal
  // leans by the taper
  const side = (out: 1 | -1, from: number, to: number, y0: number, y1: number, radius: (y: number) => number = out === 1 ? outerAt : innerAt): void => {
    const slope = (radius(-h / 2) - radius(h / 2)) / h
    const len = Math.hypot(1, slope)
    const first = positions.length / 3
    for (let k = from; k <= to; k++) {
      const s = Math.sin(angle(k)), c = Math.cos(angle(k))
      const nx = (out * s) / len, ny = (out * slope) / len, nz = (out * c) / len
      vertex(radius(y1) * s, y1, radius(y1) * c, nx, ny, nz, k / n, (y1 + h / 2) / h)
      vertex(radius(y0) * s, y0, radius(y0) * c, nx, ny, nz, k / n, (y0 + h / 2) / h)
    }
    for (let k = 0; k < to - from; k++) {
      const a = first + 2 * k, b = a + 1, c = a + 2, d = a + 3
      if (out === 1) index.push(a, b, c, b, d, c)
      else index.push(a, c, b, b, c, d)
    }
  }
  // a ring of the wall at height `y`, along sides `from` to `to`, facing up (`up` 1) or down, between the radii `inner` and `outer` there: an end, a side of a gap,
  // or the step of a sunk cell's edge
  const ring = (y: number, up: 1 | -1, from: number, to: number, outer = outerAt(y), inner = innerAt(y)): void => {
    const first = positions.length / 3
    const rim = outerAt(y)
    for (let k = from; k <= to; k++) {
      const s = Math.sin(angle(k)), c = Math.cos(angle(k))
      vertex(outer * s, y, outer * c, 0, up, 0, 0.5 + (0.5 * s * outer) / rim, 0.5 + (0.5 * c * outer) / rim)
      vertex(inner * s, y, inner * c, 0, up, 0, 0.5 + (0.5 * s * inner) / rim, 0.5 + (0.5 * c * inner) / rim)
    }
    for (let k = 0; k < to - from; k++) {
      const a = first + 2 * k, b = a + 1, c = a + 2, d = a + 3
      if (up === 1) index.push(a, c, b, b, c, d)
      else index.push(a, b, c, b, d, c)
    }
  }
  // the broken wall on the line of side `k` between two heights and the radii `inner` and `outer`, facing round the tube towards greater angles (`turn` 1) or smaller
  const radial = (k: number, y0: number, y1: number, turn: 1 | -1, outer: (y: number) => number = outerAt, inner: (y: number) => number = innerAt): void => {
    const s = Math.sin(angle(k)), c = Math.cos(angle(k))
    const nx = turn * c, nz = -turn * s
    const a = vertex(outer(y1) * s, y1, outer(y1) * c, nx, 0, nz, 0, 1)
    const b = vertex(outer(y0) * s, y0, outer(y0) * c, nx, 0, nz, 0, 0)
    const d = vertex(inner(y1) * s, y1, inner(y1) * c, nx, 0, nz, 1, 1)
    const e = vertex(inner(y0) * s, y0, inner(y0) * c, nx, 0, nz, 1, 0)
    if (turn === 1) index.push(a, b, d, b, e, d)
    else index.push(a, d, b, b, d, e)
  }
  if (gone.size === 0 && sunk.size === 0) {
    side(1, 0, n, -h / 2, h / 2)
    side(-1, 0, n, -h / 2, h / 2)
    ring(h / 2, 1, 0, n)
    ring(-h / 2, -1, 0, n)
  } else {
    for (let k = 0; k < n; k++) {
      // each run of rows still standing on this side, one band of the bore; of the outer face, one band per run of rows sunk alike
      for (let row = 0; row < rows; row++) {
        if (isGone(k, row)) continue
        let last = row
        while (last + 1 < rows && !isGone(k, last + 1)) last++
        side(-1, k, k + 1, bottomOf(row), topOf(last))
        for (let from = row; from <= last; ) {
          let to = from
          while (to + 1 <= last && depthOf(k, to + 1) === depthOf(k, from)) to++
          side(1, k, k + 1, bottomOf(from), topOf(to), sunkBy(depthOf(k, from)))
          from = to + 1
        }
        row = last
      }
    }
    for (let k = 0; k < n; k++) {
      if (!isGone(k, rows - 1)) ring(h / 2, 1, k, k + 1, outerAt(h / 2) - depthOf(k, rows - 1))
      if (!isGone(k, 0)) ring(-h / 2, -1, k, k + 1, outerAt(-h / 2) - depthOf(k, 0))
    }
    for (const id of gone) {
      const row = Math.floor(id / n), k = id % n
      if (row < 0 || row >= rows) continue
      if (row > 0 && !isGone(k, row - 1)) ring(bottomOf(row), 1, k, k + 1, outerAt(bottomOf(row)) - depthOf(k, row - 1))
      if (row < rows - 1 && !isGone(k, row + 1)) ring(topOf(row), -1, k, k + 1, outerAt(topOf(row)) - depthOf(k, row + 1))
      if (!isGone(k - 1, row)) radial(k, bottomOf(row), topOf(row), 1, sunkBy(depthOf(k - 1, row)))
      if (!isGone(k + 1, row)) radial(k + 1, bottomOf(row), topOf(row), -1, sunkBy(depthOf(k + 1, row)))
    }
    // the edge a sunk cell leaves to a standing cell less sunk: the broken cover between the two faces, facing the sunk one
    for (let row = 0; row < rows; row++) {
      for (let k = 0; k < n; k++) {
        if (isGone(k, row)) continue
        const here = depthOf(k, row)
        // with the cell round the tube from it (side k + 1), on the line of side k + 1
        if (!isGone(k + 1, row)) {
          const next = depthOf(k + 1, row)
          if (next !== here) radial(k + 1, bottomOf(row), topOf(row), next > here ? 1 : -1, sunkBy(Math.min(here, next)), sunkBy(Math.max(here, next)))
        }
        // with the cell over it, at the top of this row
        if (row + 1 < rows && !isGone(k, row + 1)) {
          const above = depthOf(k, row + 1)
          const y = topOf(row)
          if (above !== here) ring(y, above > here ? 1 : -1, k, k + 1, outerAt(y) - Math.min(here, above), outerAt(y) - Math.max(here, above))
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(index)
  const data: TubeData = { radiusTop: rt, radiusBottom: rb, height: h, segments: n, wall, ...(gaps && (gone.size > 0 || sunk.size > 0) ? { gaps: { cell, cells: [...gone].sort((a, b) => a - b), ...(sunk.size > 0 ? { spalls: [...sunk].sort((a, b) => a[0] - b[0]) } : {}) } } : {}) }
  geometry.userData.tube = data
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}
