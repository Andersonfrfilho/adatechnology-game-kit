import type { AssemblyFlex, FlexLinear } from '../../src'

/**
 * The frame's matrix kept whole (its lower half, every entry, zeros and all) and factored by the textbook Cholesky: what `assemblyFlex` solved with before its matrix became
 * sparse, kept here as the oracle the sparse one is compared with (`assembly-flex-dense.test.ts` and the catalogue's in `game-floorplan-three`). The nodes are numbered as
 * they were made, the ones with a foot after the others so that only their rows are factored again each round (or a sofa would take a minute here); nothing else is clever.
 */
export const denseLinear: FlexLinear = (count, _pairs, last) => {
  const n = count * 6
  const order = new Int32Array(count)
  let rank = 0
  for (let i = 0; i < count; i++) if (!last.has(i)) order[i] = rank++
  const head = rank * 6
  for (let i = 0; i < count; i++) if (last.has(i)) order[i] = rank++
  /** Where the row `i` starts, less nothing: the entry (i, j), j before i, is at `row(i) + j`. */
  const row = (i: number): number => n + (i * (i - 1)) / 2
  return {
    order,
    size: n + (n * (n - 1)) / 2,
    head,
    placeOf: (i, j) => (i === j ? i : row(i) + j),
    factor(k, from, to) {
      for (let i = from; i < to; i++) {
        const ri = row(i)
        let diagonal = k[i]!
        for (let j = 0; j < i; j++) {
          const rj = row(j)
          let sum = k[ri + j]!
          for (let m = 0; m < j; m++) sum -= k[ri + m]! * k[rj + m]!
          const value = sum / k[j]!
          k[ri + j] = value
          diagonal -= value * value
        }
        if (!(diagonal > 0)) return false
        k[i] = Math.sqrt(diagonal)
      }
      return true
    },
    substitute(k, f) {
      for (let i = 0; i < n; i++) {
        const ri = row(i)
        let sum = f[i]!
        for (let m = 0; m < i; m++) sum -= k[ri + m]! * f[m]!
        f[i] = sum / k[i]!
      }
      for (let i = n - 1; i >= 0; i--) {
        const ri = row(i)
        const x = f[i]! / k[i]!
        f[i] = x
        for (let m = 0; m < i; m++) f[m] = f[m]! - k[ri + m]! * x
      }
    },
    multiply(k, x, out) {
      for (let i = 0; i < n; i++) out[i] = k[i]! * x[i]!
      for (let i = 0; i < n; i++) {
        const ri = row(i)
        for (let j = 0; j < i; j++) {
          const value = k[ri + j]!
          out[i] = out[i]! + value * x[j]!
          out[j] = out[j]! + value * x[i]!
        }
      }
    },
  }
}

/**
 * How far apart (`flexApart`) the sparse and the dense answers may be and still be the same answer. The two sum the same products in another order, and the frame's
 * matrix holds stiffnesses twelve orders apart (a foot on the floor against a turn nothing takes), so of the sixteen digits of a double the last eight are the
 * order's: measured, the two agree to 1e-7 on the tables here and across the catalogue. A different foot holding, or a wrong entry, is not a matter of digits.
 */
export const FLEX_SAME = 1e-6
/** m/s², as the kernel has it. */
const GRAVITY = 9.81

/** How far apart the two lists of numbers are, against the largest of them (or `floor`, for what is all near nothing): an error of a solve goes with the size of what it solves. */
const apart = (a: readonly number[], b: readonly number[], floor: number): number => {
  let most = floor
  let off = 0
  for (let i = 0; i < a.length; i++) {
    most = Math.max(most, Math.abs(a[i]!), Math.abs(b[i]!))
    off = Math.max(off, Math.abs(a[i]! - b[i]!))
  }
  return off / most
}

/** The largest difference between what the two say of the frame, each kind of number against its own scale; Infinity when they disagree on what holds. */
export function flexApart(sparse: AssemblyFlex | null, dense: AssemblyFlex | null, parts: readonly string[]): number {
  if (!sparse || !dense) return sparse === dense ? 0 : Infinity
  // the feet that hold are a discrete answer: the same ones, or the two frames are not the same frame
  if (sparse.feet.length !== dense.feet.length || sparse.feet.some((p, i) => p.some((v, k) => v !== dense.feet[i]![k]))) return Infinity
  if ((sparse.spin === null) !== (dense.spin === null)) return Infinity
  // every degree of freedom, as far as the result tells it: how far down each part hangs at five places along it, all the parts as one field
  const a: number[] = []
  const b: number[] = []
  for (const id of parts) {
    const one = sparse.settlement(id)
    const other = dense.settlement(id)
    if (!one || !other) {
      if (one !== other) return Infinity
      continue
    }
    a.push(...one.drop)
    b.push(...other.drop)
  }
  // what the frame lets go is a difference: the work of its weight going down less what its parts and joints store, each of the order of its weight times how far
  // it went down. An error of the solve goes with those two, not with what is left of them (a wardrobe of 80 kg lets go 3 mJ out of 0.3 J: the two solves, the same
  // to 1e-9 in every displacement, are 5 nJ apart in it), so an energy is told against that work, and never against less than a microjoule
  const work = Math.max(1e-6, sparse.mass * GRAVITY * a.reduce((most, drop) => Math.max(most, Math.abs(drop)), 0))
  // a displacement is told against a micrometre: below that the two are the same nothing
  let worst = Math.max(apart([sparse.mass], [dense.mass], 1e-9), apart(sparse.shift, dense.shift, 1e-6), apart(sparse.centre, dense.centre, 1e-6), apart([sparse.released], [dense.released], work))
  if (sparse.spin && dense.spin) worst = Math.max(worst, apart([sparse.spin.rate], [dense.spin.rate], 1e-6), apart([sparse.spin.energy], [dense.spin.energy], work), apart([sparse.spin.barrier], [dense.spin.barrier], 1e-6))
  return Math.max(worst, apart(a, b, 1e-6))
}
