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
  // a band of a side of the tube between two heights, along sides `from` to `to`, outward (`out` 1, the outer face) or into the bore (-1): its normal leans by the taper
  const side = (out: 1 | -1, from: number, to: number, y0: number, y1: number): void => {
    const radius = out === 1 ? outerAt : innerAt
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
  // a ring of the wall between the bore and the outer face at height `y`, along sides `from` to `to`, facing up (`up` 1) or down: an end, or a side of a gap
  const ring = (y: number, up: 1 | -1, from: number, to: number): void => {
    const outer = outerAt(y), inner = innerAt(y)
    const first = positions.length / 3
    for (let k = from; k <= to; k++) {
      const s = Math.sin(angle(k)), c = Math.cos(angle(k))
      vertex(outer * s, y, outer * c, 0, up, 0, 0.5 + 0.5 * s, 0.5 + 0.5 * c)
      vertex(inner * s, y, inner * c, 0, up, 0, 0.5 + (0.5 * s * inner) / outer, 0.5 + (0.5 * c * inner) / outer)
    }
    for (let k = 0; k < to - from; k++) {
      const a = first + 2 * k, b = a + 1, c = a + 2, d = a + 3
      if (up === 1) index.push(a, c, b, b, c, d)
      else index.push(a, b, c, b, d, c)
    }
  }
  // the broken wall on the line of side `k` between two heights, facing round the tube towards greater angles (`turn` 1) or smaller
  const radial = (k: number, y0: number, y1: number, turn: 1 | -1): void => {
    const s = Math.sin(angle(k)), c = Math.cos(angle(k))
    const nx = turn * c, nz = -turn * s
    const a = vertex(outerAt(y1) * s, y1, outerAt(y1) * c, nx, 0, nz, 0, 1)
    const b = vertex(outerAt(y0) * s, y0, outerAt(y0) * c, nx, 0, nz, 0, 0)
    const d = vertex(innerAt(y1) * s, y1, innerAt(y1) * c, nx, 0, nz, 1, 1)
    const e = vertex(innerAt(y0) * s, y0, innerAt(y0) * c, nx, 0, nz, 1, 0)
    if (turn === 1) index.push(a, b, d, b, e, d)
    else index.push(a, d, b, b, d, e)
  }
  if (gone.size === 0) {
    side(1, 0, n, -h / 2, h / 2)
    side(-1, 0, n, -h / 2, h / 2)
    ring(h / 2, 1, 0, n)
    ring(-h / 2, -1, 0, n)
  } else {
    for (const out of [1, -1] as const) {
      for (let k = 0; k < n; k++) {
        // each run of rows still standing on this side, one band
        for (let row = 0; row < rows; row++) {
          if (isGone(k, row)) continue
          let last = row
          while (last + 1 < rows && !isGone(k, last + 1)) last++
          side(out, k, k + 1, bottomOf(row), topOf(last))
          row = last
        }
      }
    }
    for (let k = 0; k < n; k++) {
      if (!isGone(k, rows - 1)) ring(h / 2, 1, k, k + 1)
      if (!isGone(k, 0)) ring(-h / 2, -1, k, k + 1)
    }
    for (const id of gone) {
      const row = Math.floor(id / n), k = id % n
      if (row < 0 || row >= rows) continue
      if (row > 0 && !isGone(k, row - 1)) ring(bottomOf(row), 1, k, k + 1)
      if (row < rows - 1 && !isGone(k, row + 1)) ring(topOf(row), -1, k, k + 1)
      if (!isGone(k - 1, row)) radial(k, bottomOf(row), topOf(row), 1)
      if (!isGone(k + 1, row)) radial(k + 1, bottomOf(row), topOf(row), -1)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(index)
  const data: TubeData = { radiusTop: rt, radiusBottom: rb, height: h, segments: n, wall, ...(gaps && gone.size > 0 ? { gaps: { cell, cells: [...gone].sort((a, b) => a - b) } } : {}) }
  geometry.userData.tube = data
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}
