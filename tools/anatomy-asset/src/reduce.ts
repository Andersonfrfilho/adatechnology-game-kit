/**
 * The reduction of a piece to its triangle budget: the vertices the file repeats are welded (the same position to a tenth of a millimetre), then meshoptimizer's simplifier
 * (quadric edge collapse, MIT, Arseny Kapoulkine) takes it down to the budget, and the vertices no triangle uses are dropped.
 */
import { MeshoptSimplifier } from 'meshoptimizer'

/** Welding tolerance, metres. */
const WELD = 0.0001
/** The simplifier's error bound, as a share of the piece's size: loose, so the triangle budget is what stops it. */
const MAX_ERROR = 0.05

export type Reduced = { readonly positions: Float64Array; readonly indices: Uint32Array }

const weld = (positions: Float64Array, indices: Uint32Array): Reduced => {
  const key = (i: number): string => `${Math.round(positions[i * 3]! / WELD)},${Math.round(positions[i * 3 + 1]! / WELD)},${Math.round(positions[i * 3 + 2]! / WELD)}`
  const seen = new Map<string, number>()
  const remap = new Uint32Array(positions.length / 3)
  const kept: number[] = []
  for (let i = 0; i < remap.length; i++) {
    const k = key(i)
    let at = seen.get(k)
    if (at === undefined) {
      at = kept.length / 3
      seen.set(k, at)
      kept.push(positions[i * 3]!, positions[i * 3 + 1]!, positions[i * 3 + 2]!)
    }
    remap[i] = at
  }
  const out: number[] = []
  for (let t = 0; t < indices.length; t += 3) {
    const a = remap[indices[t]!]!
    const b = remap[indices[t + 1]!]!
    const c = remap[indices[t + 2]!]!
    if (a !== b && b !== c && a !== c) out.push(a, b, c)
  }
  return { positions: Float64Array.from(kept), indices: Uint32Array.from(out) }
}

export const compact = (positions: Float64Array, indices: Uint32Array): Reduced => {
  const remap = new Map<number, number>()
  const kept: number[] = []
  const out = new Uint32Array(indices.length)
  indices.forEach((v, k) => {
    let at = remap.get(v)
    if (at === undefined) {
      at = kept.length / 3
      remap.set(v, at)
      kept.push(positions[v * 3]!, positions[v * 3 + 1]!, positions[v * 3 + 2]!)
    }
    out[k] = at
  })
  return { positions: Float64Array.from(kept), indices: out }
}

export const reduce = async (positions: Float64Array, indices: Uint32Array, triangles: number): Promise<Reduced> => {
  await MeshoptSimplifier.ready
  const welded = weld(positions, indices)
  if (welded.indices.length / 3 <= triangles) return compact(welded.positions, welded.indices)
  const [simplified] = MeshoptSimplifier.simplify(welded.indices, Float32Array.from(welded.positions), 3, triangles * 3, MAX_ERROR)
  return compact(welded.positions, simplified)
}
