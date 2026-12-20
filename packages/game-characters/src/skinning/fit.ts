import { transformByBone } from './bones'

/**
 * The weights of a mannequin skinned on the GPU, read off the mannequin itself (spec of the hordes, 2026-12-20). The rich mannequin deforms some pieces on the CPU each frame (the lower
 * trunk's fold, the neck under the head, the face under the jaw, the hair); the GPU draws linear blend skinning: per vertex four bones and four weights. So the bake shows the rich mannequin
 * a set of poses, records where each vertex went, and fits per vertex the weights (non-negative, summing to 1, at most four bones) that put it nearest there over all the poses. A vertex
 * that went exactly where its own joint took it (the rigid pieces: limbs, hands, head) is that joint's alone. Pure: no three.js; the kernel of `characters.skin-weights` (`kind.ts`).
 */

/** Bones a vertex may blend (the shader reads four). */
export const SKIN_INFLUENCES = 4

export type SkinFitInput = {
  /** Bones (the joints). */
  readonly bones: number
  /** Rest position of each bone (3 per bone): candidates are the bones near a vertex. */
  readonly boneRest: Float64Array
  /** Parent of each bone (-1 for the root): the joint above and below a vertex's own are always candidates. */
  readonly parent: Int32Array
  /** Rest position of each vertex (3 per vertex), in the space the bones take it from. */
  readonly rest: Float32Array
  /** Each vertex's own joint (the node its piece hangs under). */
  readonly home: Int32Array
  /** Per training pose: the packed bones (`packBones` at the origin) and where the rich mannequin put each vertex (3 per vertex). */
  readonly poses: readonly { readonly bones: Float32Array; readonly observed: Float32Array; readonly weight?: number }[]
  /** Under this distance (metres) in every pose a vertex is rigid with its own joint (default 0.1 mm). */
  readonly rigidTolerance?: number
  /** Bones farther than this from a vertex at rest are not candidates (default 0.3 m), the joints next to its own aside. */
  readonly radius?: number
  /** Candidates at most (default 8). */
  readonly maxCandidates?: number
  /** Vertices kept with their own joint whatever they did (a strand of hair the gravity swings: not a function of the bones). */
  readonly keepRigid?: Uint8Array
}

export type SkinFitStats = {
  readonly vertices: number
  readonly rigid: number
  readonly fitted: number
  /** Vertices whose system was singular, left with their own joint (counted apart from the rigid ones). */
  readonly failed: number
  /** Over the fitted vertices and the training poses: the largest and the root mean square distance (metres) from where the rich mannequin put a vertex. */
  readonly maxError: number
  readonly rmsError: number
}

export type SkinFit = {
  /** Four bones per vertex. */
  readonly index: Uint16Array
  /** Four weights per vertex (summing to 1). */
  readonly weight: Float32Array
  readonly stats: SkinFitStats
}

/** Solves the (n x n) system `a x = b` in place by Gaussian elimination with partial pivoting; false if singular. */
const solve = (a: Float64Array, b: Float64Array, n: number): boolean => {
  for (let c = 0; c < n; c++) {
    let pivot = c
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r * n + c]!) > Math.abs(a[pivot * n + c]!)) pivot = r
    if (Math.abs(a[pivot * n + c]!) < 1e-14) return false
    if (pivot !== c) {
      for (let k = 0; k < n; k++) {
        const t = a[c * n + k]!
        a[c * n + k] = a[pivot * n + k]!
        a[pivot * n + k] = t
      }
      const t = b[c]!
      b[c] = b[pivot]!
      b[pivot] = t
    }
    for (let r = c + 1; r < n; r++) {
      const f = a[r * n + c]! / a[c * n + c]!
      if (f === 0) continue
      for (let k = c; k < n; k++) a[r * n + k] = a[r * n + k]! - f * a[c * n + k]!
      b[r] = b[r]! - f * b[c]!
    }
  }
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r]!
    for (let k = r + 1; k < n; k++) s -= a[r * n + k]! * b[k]!
    b[r] = s / a[r * n + r]!
  }
  return true
}

/**
 * The weights over `active` (indices into the candidates) minimising sum |Y w - o|^2 + ridge |w - home|^2 with sum w = 1 (`g` and `h` the normal equations over all the candidates),
 * into `out` (by active position); false if the system is singular.
 */
const constrained = (g: Float64Array, h: Float64Array, c: number, active: readonly number[], homeAt: number, ridge: number, out: Float64Array, a: Float64Array, b: Float64Array): boolean => {
  const n = active.length + 1
  a.fill(0, 0, n * n)
  for (let i = 0; i < active.length; i++) {
    const p = active[i]!
    for (let j = 0; j < active.length; j++) a[i * n + j] = g[p * c + active[j]!]!
    a[i * n + i] = a[i * n + i]! + ridge
    a[i * n + n - 1] = 1
    a[(n - 1) * n + i] = 1
    b[i] = h[p]! + (p === homeAt ? ridge : 0)
  }
  b[n - 1] = 1
  if (!solve(a, b, n)) return false
  for (let i = 0; i < active.length; i++) out[i] = b[i]!
  return true
}

/** Fits the four bones and weights of every vertex (see the file's note). */
export const fitSkinWeights = (input: SkinFitInput): SkinFit => {
  const { bones, boneRest, parent, rest, home, poses } = input
  const vertices = rest.length / 3
  const tolerance = input.rigidTolerance ?? 1e-4
  const radius = input.radius ?? 0.3
  const maxCandidates = input.maxCandidates ?? 8
  const index = new Uint16Array(vertices * 4)
  const weight = new Float32Array(vertices * 4)
  const neighbours: number[][] = Array.from({ length: bones }, () => [])
  for (let b = 0; b < bones; b++) {
    const p = parent[b]!
    if (p < 0) continue
    neighbours[b]!.push(p)
    neighbours[p]!.push(b)
  }
  const at = new Float64Array(3)
  const ys = new Float64Array(maxCandidates * 3)
  const solved = new Float64Array(maxCandidates)
  const g = new Float64Array(maxCandidates * maxCandidates)
  const h = new Float64Array(maxCandidates)
  const system = new Float64Array((maxCandidates + 1) * (maxCandidates + 1))
  const right = new Float64Array(maxCandidates + 1)
  let rigid = 0
  let fitted = 0
  let failed = 0
  let maxError = 0
  let squared = 0
  let samples = 0
  for (let v = 0; v < vertices; v++) {
    const own = home[v]!
    const x = rest[v * 3]!, y = rest[v * 3 + 1]!, z = rest[v * 3 + 2]!
    let isRigid = input.keepRigid?.[v] === 1
    if (!isRigid) {
      isRigid = true
      for (const pose of poses) {
        transformByBone(pose.bones, own, x, y, z, at)
        const o = pose.observed
        if (Math.abs(at[0]! - o[v * 3]!) > tolerance || Math.abs(at[1]! - o[v * 3 + 1]!) > tolerance || Math.abs(at[2]! - o[v * 3 + 2]!) > tolerance) {
          isRigid = false
          break
        }
      }
    }
    index[v * 4] = own
    if (isRigid) {
      weight[v * 4] = 1
      rigid++
      continue
    }
    // the candidates: its own joint and the joints up to two steps from it in the skeleton (nearest first), never a joint across the body that only happens to be near at rest
    const chosen = new Set<number>([own, ...neighbours[own]!])
    const second: { b: number; d: number }[] = []
    for (const first of neighbours[own]!)
      for (const b of neighbours[first]!) if (!chosen.has(b)) second.push({ b, d: Math.hypot(boneRest[b * 3]! - x, boneRest[b * 3 + 1]! - y, boneRest[b * 3 + 2]! - z) })
    second.sort((p, q) => p.d - q.d)
    for (const { b, d } of second) {
      if (chosen.size >= maxCandidates) break
      if (d < radius) chosen.add(b)
    }
    const candidates = [...chosen].slice(0, maxCandidates)
    const c = candidates.length
    // the normal equations over every pose (weighted)
    g.fill(0, 0, c * c)
    h.fill(0, 0, c)
    let total = 0
    for (const pose of poses) {
      const pw = pose.weight ?? 1
      total += pw
      for (let i = 0; i < c; i++) transformByBone(pose.bones, candidates[i]!, x, y, z, ys, i * 3)
      const ox = pose.observed[v * 3]!, oy = pose.observed[v * 3 + 1]!, oz = pose.observed[v * 3 + 2]!
      for (let i = 0; i < c; i++) {
        const ix = ys[i * 3]!, iy = ys[i * 3 + 1]!, iz = ys[i * 3 + 2]!
        h[i] = h[i]! + pw * (ix * ox + iy * oy + iz * oz)
        for (let j = i; j < c; j++) {
          const d = pw * (ix * ys[j * 3]! + iy * ys[j * 3 + 1]! + iz * ys[j * 3 + 2]!)
          g[i * c + j] = g[i * c + j]! + d
          if (j !== i) g[j * c + i] = g[j * c + i]! + d
        }
      }
    }
    // a small pull toward its own joint keeps bones that moved together in every pose from splitting the weight at random
    const ridge = 1e-6 * total
    let active = candidates.map((_, i) => i)
    let ok = false
    for (let guard = 0; guard < c * 2 && active.length > 0; guard++) {
      if (!constrained(g, h, c, active, 0, ridge, solved, system, right)) break
      let worst = -1
      for (let i = 0; i < active.length; i++) if (solved[i]! < 0 && (worst < 0 || solved[i]! < solved[worst]!)) worst = i
      if (worst >= 0) {
        active = active.filter((_, i) => i !== worst)
        continue
      }
      if (active.length > SKIN_INFLUENCES) {
        let least = 0
        for (let i = 1; i < active.length; i++) if (solved[i]! < solved[least]!) least = i
        active = active.filter((_, i) => i !== least)
        continue
      }
      ok = true
      break
    }
    if (!ok) {
      weight[v * 4] = 1
      failed++
      continue
    }
    fitted++
    for (let k = 0; k < active.length; k++) {
      index[v * 4 + k] = candidates[active[k]!]!
      weight[v * 4 + k] = solved[k]!
    }
    // the error of the fit over the training poses
    for (const pose of poses) {
      let ex = -pose.observed[v * 3]!, ey = -pose.observed[v * 3 + 1]!, ez = -pose.observed[v * 3 + 2]!
      for (let k = 0; k < active.length; k++) {
        transformByBone(pose.bones, candidates[active[k]!]!, x, y, z, at)
        ex += solved[k]! * at[0]!
        ey += solved[k]! * at[1]!
        ez += solved[k]! * at[2]!
      }
      const e2 = ex * ex + ey * ey + ez * ez
      squared += e2
      samples++
      if (e2 > maxError * maxError) maxError = Math.sqrt(e2)
    }
  }
  return { index, weight, stats: { vertices, rigid, fitted, failed, maxError, rmsError: samples > 0 ? Math.sqrt(squared / samples) : 0 } }
}
