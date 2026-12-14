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
