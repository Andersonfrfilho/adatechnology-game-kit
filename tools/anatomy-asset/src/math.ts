/** Small vector helpers of the offline tool (plain tuples: nothing here runs per frame). */
export type V3 = readonly [number, number, number]

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const length = (a: V3): number => Math.sqrt(dot(a, a))
export const normalize = (a: V3): V3 => scale(a, 1 / length(a))
export const mid = (a: V3, b: V3): V3 => scale(add(a, b), 0.5)
/** `a` without its part along the unit `along`, normalised. */
export const orthogonal = (a: V3, along: V3): V3 => normalize(sub(a, scale(along, dot(a, along))))

export const pointAt = (positions: ArrayLike<number>, i: number): V3 => [positions[i * 3]!, positions[i * 3 + 1]!, positions[i * 3 + 2]!]

export const pointsOf = (positions: ArrayLike<number>): V3[] => Array.from({ length: positions.length / 3 }, (_, i) => pointAt(positions, i))

export const centroid = (points: readonly V3[]): V3 => {
  if (points.length === 0) throw new Error('centroid of no points')
  return scale(points.reduce<V3>((sum, p) => add(sum, p), [0, 0, 0]), 1 / points.length)
}

/** The point furthest along `direction`. */
export const extreme = (points: readonly V3[], direction: V3): V3 => points.reduce((best, p) => (dot(p, direction) > dot(best, direction) ? p : best))

/** Solves the 4 x 4 system `m x = b` by Gaussian elimination with partial pivoting. */
const solve4 = (m: number[][], b: number[]): number[] => {
  const a = m.map((row, i) => [...row, b[i]!])
  for (let c = 0; c < 4; c++) {
    let pivot = c
    for (let r = c + 1; r < 4; r++) if (Math.abs(a[r]![c]!) > Math.abs(a[pivot]![c]!)) pivot = r
    ;[a[c], a[pivot]] = [a[pivot]!, a[c]!]
    if (Math.abs(a[c]![c]!) < 1e-18) throw new Error('singular system')
    for (let r = 0; r < 4; r++) {
      if (r === c) continue
      const f = a[r]![c]! / a[c]![c]!
      for (let k = c; k < 5; k++) a[r]![k] = a[r]![k]! - f * a[c]![k]!
    }
  }
  return a.map((row, i) => row[4]! / row[i]!)
}

/** The sphere through a cloud of points, least squares (|p|^2 = 2 c.p + d): its centre and radius. */
export const sphereFit = (points: readonly V3[]): { readonly centre: V3; readonly radius: number } => {
  const m = [0, 1, 2, 3].map(() => [0, 0, 0, 0])
  const b = [0, 0, 0, 0]
  for (const p of points) {
    const row = [2 * p[0], 2 * p[1], 2 * p[2], 1]
    const rhs = dot(p, p)
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) m[i]![j] = m[i]![j]! + row[i]! * row[j]!
      b[i] = b[i]! + row[i]! * rhs
    }
  }
  const [cx, cy, cz, d] = solve4(m, b) as [number, number, number, number]
  const centre: V3 = [cx, cy, cz]
  return { centre, radius: Math.sqrt(d + dot(centre, centre)) }
}

/** The main axis of a cloud of points (power iteration on its covariance), pointing along `hint`. */
export const principalAxis = (points: readonly V3[], hint: V3): V3 => {
  const c = centroid(points)
  const cov = [0, 1, 2].map(() => [0, 0, 0])
  for (const p of points) {
    const d = sub(p, c)
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) cov[i]![j] = cov[i]![j]! + d[i]! * d[j]!
  }
  let v: V3 = normalize(hint)
  for (let k = 0; k < 64; k++) v = normalize([dot(cov[0] as unknown as V3, v), dot(cov[1] as unknown as V3, v), dot(cov[2] as unknown as V3, v)])
  return dot(v, hint) < 0 ? scale(v, -1) : v
}

/** The points whose position along `axis` (from the cloud's extremes) lies in the share [from, to] (0 the lowest, 1 the highest). */
export const band = (points: readonly V3[], axis: V3, from: number, to: number): V3[] => {
  const along = points.map((p) => dot(p, axis))
  const lo = Math.min(...along)
  const hi = Math.max(...along)
  return points.filter((_, i) => {
    const s = (along[i]! - lo) / (hi - lo)
    return s >= from && s <= to
  })
}

/** Rotates `p` about the line through `origin` along the unit `axis` by `angle` radians (Rodrigues). */
export const rotateAbout = (p: V3, origin: V3, axis: V3, angle: number): V3 => {
  const v = sub(p, origin)
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  return add(origin, add(add(scale(v, c), scale(cross(axis, v), s)), scale(axis, dot(axis, v) * (1 - c))))
}

/** The volume a closed surface encloses (the divergence theorem over its triangles, counter-clockwise from outside), in the cube of the positions' unit. */
export const volumeOf = (positions: ArrayLike<number>, indices: ArrayLike<number>): number => {
  let sum = 0
  for (let k = 0; k < indices.length; k += 3) {
    const a = indices[k]! * 3
    const b = indices[k + 1]! * 3
    const c = indices[k + 2]! * 3
    const [ax, ay, az] = [positions[a]!, positions[a + 1]!, positions[a + 2]!]
    const [bx, by, bz] = [positions[b]!, positions[b + 1]!, positions[b + 2]!]
    const [cx, cy, cz] = [positions[c]!, positions[c + 1]!, positions[c + 2]!]
    sum += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)
  }
  return sum / 6
}
