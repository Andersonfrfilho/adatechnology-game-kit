import type { THREE_NS, Three } from '../three'

/**
 * Lofted skin of the anatomical mannequin: a stack of elliptical rings along the joint's local y, each with the breadth (x) and depth (z) of a body section, joined by
 * quads and closed by flat caps. Drawing helpers only: every size comes from the body's measures.
 */
export type Ring = {
  readonly y: number
  /** Extent along x. */
  readonly breadth: number
  /** Extent along z. */
  readonly depth: number
  /** Centre of the ring (default 0). */
  readonly cx?: number
  readonly cz?: number
  /** The measure this ring is (a section id such as `thigh.proximal`), kept so a check can find it again. */
  readonly station?: string
}

/** Vertices around a ring: a multiple of 4, so the extreme vertices sit on the axes and the ring's bounding box is exactly breadth x depth. */
export const RING_SEGMENTS = 24
const TAU = Math.PI * 2

export const smooth = (t: number): number => {
  const c = Math.min(1, Math.max(0, t))
  return c * c * (3 - 2 * c)
}

/** Monotone cubic (Fritsch-Butland) through the points: it never overshoots them, and holds the end values outside. `xs` ascending. */
export const monotone = (xs: readonly number[], ys: readonly number[]): ((x: number) => number) => {
  const n = xs.length
  if (n === 1) return () => ys[0]!
  const h: number[] = []
  const d: number[] = []
  for (let k = 0; k < n - 1; k++) {
    h.push(xs[k + 1]! - xs[k]!)
    d.push((ys[k + 1]! - ys[k]!) / h[k]!)
  }
  const m: number[] = new Array<number>(n).fill(0)
  m[0] = d[0]!
  m[n - 1] = d[n - 2]!
  for (let k = 1; k < n - 1; k++) {
    m[k] = d[k - 1]! * d[k]! <= 0 ? 0 : (3 * (h[k - 1]! + h[k]!)) / ((2 * h[k]! + h[k - 1]!) / d[k - 1]! + (h[k]! + 2 * h[k - 1]!) / d[k]!)
  }
  return (x) => {
    if (x <= xs[0]!) return ys[0]!
    if (x >= xs[n - 1]!) return ys[n - 1]!
    let k = 0
    while (x > xs[k + 1]!) k++
    const t = (x - xs[k]!) / h[k]!
    const t2 = t * t
    const t3 = t2 * t
    return (2 * t3 - 3 * t2 + 1) * ys[k]! + (t3 - 2 * t2 + t) * h[k]! * m[k]! + (-2 * t3 + 3 * t2) * ys[k + 1]! + (t3 - t2) * h[k]! * m[k + 1]!
  }
}

/** The distances to sample between `from` and `to`: both ends, every key in between, and `sub` evenly spaced rings in each span. */
export const samplesBetween = (from: number, to: number, keys: readonly number[], sub: number): number[] => {
  const marks = [from, ...keys.filter((k) => k > from + 1e-9 && k < to - 1e-9), to].sort((a, b) => a - b)
  const out: number[] = []
  for (let i = 0; i < marks.length - 1; i++) {
    for (let s = 0; s <= sub; s++) out.push(marks[i]! + ((marks[i + 1]! - marks[i]!) * s) / (sub + 1))
  }
  out.push(marks[marks.length - 1]!)
  return out
}

export type LoftCaps = { readonly start: boolean; readonly end: boolean }

/** Group 0 is the side, 1 the cap at the first ring, 2 the cap at the last. */
export const loftGeometry = (THREE: Three, rings: readonly Ring[], caps: LoftCaps = { start: true, end: true }): THREE_NS.BufferGeometry => {
  const n = RING_SEGMENTS
  const positions: number[] = []
  const indices: number[] = []
  for (const r of rings) {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU
      positions.push((r.cx ?? 0) + (r.breadth / 2) * Math.sin(a), r.y, (r.cz ?? 0) + (r.depth / 2) * Math.cos(a))
    }
  }
  const up = rings[rings.length - 1]!.y >= rings[0]!.y
  for (let i = 0; i < rings.length - 1; i++) {
    for (let k = 0; k < n; k++) {
      const a = i * n + k
      const b = i * n + ((k + 1) % n)
      const c = (i + 1) * n + k
      const d = (i + 1) * n + ((k + 1) % n)
      if (up) indices.push(a, b, c, b, d, c)
      else indices.push(a, c, b, b, c, d)
    }
  }
  const sideCount = indices.length
  const cap = (ring: Ring, facesUp: boolean): void => {
    const centre = positions.length / 3
    positions.push(ring.cx ?? 0, ring.y, ring.cz ?? 0)
    const first = positions.length / 3
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU
      positions.push((ring.cx ?? 0) + (ring.breadth / 2) * Math.sin(a), ring.y, (ring.cz ?? 0) + (ring.depth / 2) * Math.cos(a))
    }
    for (let k = 0; k < n; k++) {
      const a = first + k
      const b = first + ((k + 1) % n)
      if (facesUp) indices.push(centre, a, b)
      else indices.push(centre, b, a)
    }
  }
  const geometry = new THREE.BufferGeometry()
  let cursor = sideCount
  geometry.addGroup(0, sideCount, 0)
  const startAt = cursor
  if (caps.start) cap(rings[0]!, !up)
  geometry.addGroup(startAt, indices.length - startAt, 1)
  cursor = indices.length
  if (caps.end) cap(rings[rings.length - 1]!, up)
  geometry.addGroup(cursor, indices.length - cursor, 2)
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}
