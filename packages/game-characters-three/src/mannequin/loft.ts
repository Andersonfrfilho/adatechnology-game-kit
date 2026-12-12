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
  /** The superellipse exponent of the whole ring (the section's `shape`: 2 is the ellipse, more is a rounder box; default 2). */
  readonly shape?: number
  /** The squareness of the front half (z > 0) of the ring: 2 is the ellipse, more is a flatter face with the same breadth and depth (default the ring's `shape`). */
  readonly frontPower?: number
  /** The ring as explicit points (x, z), one per vertex of the loft, in the order of the angle (k = 0 straight ahead, turning towards +x); it replaces the superellipse (breadth and depth are then only what the ring is declared to measure). */
  readonly outline?: readonly (readonly [number, number])[]
  /** The measure this ring is (a section id such as `thigh.proximal`), kept so a check can find it again. */
  readonly station?: string
}

/** Vertices around a ring: a multiple of 4, so the extreme vertices sit on the axes and the ring's bounding box is exactly breadth x depth. */
export const RING_SEGMENTS = 24
const TAU = Math.PI * 2

/** A point of the ring at angle `a` (0 straight ahead, +z): the superellipse of the ring's `shape` (its front half of `frontPower` when the ring asks for it). */
export const ringPoint = (r: Ring, a: number): [number, number] => {
  const s = Math.sin(a)
  const c = Math.cos(a)
  const n = r.shape ?? 2
  const p = c > 0 ? r.frontPower ?? n : n
  if (p === 2) return [(r.cx ?? 0) + (r.breadth / 2) * s, (r.cz ?? 0) + (r.depth / 2) * c]
  return [(r.cx ?? 0) + (r.breadth / 2) * Math.sign(s) * Math.abs(s) ** (2 / p), (r.cz ?? 0) + (r.depth / 2) * Math.sign(c) * Math.abs(c) ** (2 / p)]
}

export const smooth = (t: number): number => {
  const c = Math.min(1, Math.max(0, t))
  return c * c * (3 - 2 * c)
}

/** The quintic ease: `smooth` with its second derivative 0 at both ends too, so a blend that ends in it does not start or stop turning the surface at once. */
export const smoother = (t: number): number => {
  const c = Math.min(1, Math.max(0, t))
  return c * c * c * (c * (c * 6 - 15) + 10)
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

/**
 * Natural cubic spline through the points: C2, so the profile it draws turns at a rate that itself changes smoothly, and it holds the end values outside. Unlike `monotone` it may pass
 * a little beyond the points between two of them, and a peak of the data is rounded off rather than held flat. `xs` ascending, at least two.
 */
export const naturalSpline = (xs: readonly number[], ys: readonly number[]): ((x: number) => number) => {
  const n = xs.length
  const h = xs.slice(1).map((x, k) => x - xs[k]!)
  const c = new Array<number>(n).fill(0)
  // the second derivatives at the points: a tridiagonal system, zero at both ends
  const diagonal = new Array<number>(n).fill(1)
  const rhs = new Array<number>(n).fill(0)
  const upper = new Array<number>(n).fill(0)
  for (let k = 1; k < n - 1; k++) {
    diagonal[k] = 2 * (h[k - 1]! + h[k]!)
    upper[k] = h[k]!
    rhs[k] = 6 * ((ys[k + 1]! - ys[k]!) / h[k]! - (ys[k]! - ys[k - 1]!) / h[k - 1]!)
  }
  for (let k = 1; k < n - 1; k++) {
    const below = h[k - 1]! / diagonal[k - 1]!
    diagonal[k] = diagonal[k]! - below * upper[k - 1]!
    rhs[k] = rhs[k]! - below * rhs[k - 1]!
  }
  for (let k = n - 2; k >= 1; k--) c[k] = (rhs[k]! - upper[k]! * c[k + 1]!) / diagonal[k]!
  return (x) => {
    if (x <= xs[0]!) return ys[0]!
    if (x >= xs[n - 1]!) return ys[n - 1]!
    let k = 0
    while (x > xs[k + 1]!) k++
    const a = xs[k + 1]! - x
    const b = x - xs[k]!
    return (c[k]! * a ** 3 + c[k + 1]! * b ** 3) / (6 * h[k]!) + (ys[k]! / h[k]! - (c[k]! * h[k]!) / 6) * a + (ys[k + 1]! / h[k]! - (c[k + 1]! * h[k]!) / 6) * b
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

/** Group 0 is the side, 1 the cap at the first ring, 2 the cap at the last. `segments` is the vertices around a ring (a multiple of 4). */
export const loftGeometry = (THREE: Three, rings: readonly Ring[], caps: LoftCaps = { start: true, end: true }, segments = RING_SEGMENTS): THREE_NS.BufferGeometry => {
  const n = segments
  const positions: number[] = []
  const indices: number[] = []
  for (const r of rings) {
    for (let k = 0; k < n; k++) {
      const [x, z] = r.outline?.[k] ?? ringPoint(r, (k / n) * TAU)
      positions.push(x, r.y, z)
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
      const [x, z] = ring.outline?.[k] ?? ringPoint(ring, (k / n) * TAU)
      positions.push(x, ring.y, z)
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
