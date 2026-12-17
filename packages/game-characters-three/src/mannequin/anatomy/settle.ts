import type { RestSkin } from './rest-skin'

/**
 * The muscle layer settles under the skin that exists (once per body, at rest). The registration places the layer by the bones' and the sections' ratios; where the body's skin is
 * shallower than the anatomy measured (the nape and the upper back, under a thoracic skin with no relief of the neck's base) the layer stands out of it. Each vertex outside every
 * piece of the skin is taken inward, along the way to the nearest skin point, by its distance to the skin and `SKIN_CLEARANCE`; the move is spread to the vertices about it (the
 * deeper ones too, so the layers keep their order, those that move with a joint of its own) with a falloff over `SPREAD`, so the layer meets the skin's shape without a step. Everything is derived from the distance to the skin.
 */
export const SKIN_CLEARANCE = 0.002
export const SPREAD = 0.04
/** The move holds in full this far from a vertex that has to move (a thin sheet moves whole), then falls off to nothing at SPREAD. */
export const WHOLE = 0.012
/** How far from a vertex the skin is looked for: past it the vertex is taken to be deep inside (or far outside, which the registration does not do). */
const REACH = 0.03

type Hit = { blocked: boolean; distance: number; px: number; py: number; pz: number; nx: number; ny: number; nz: number }

/** The closest point of triangle abc to p (Ericson, Real-Time Collision Detection 5.1.5) as [x, y, z]. */
const closestOnTriangle = (p: readonly number[], a: readonly number[], b: readonly number[], c: readonly number[], out: number[]): void => {
  const abx = b[0]! - a[0]!, aby = b[1]! - a[1]!, abz = b[2]! - a[2]!
  const acx = c[0]! - a[0]!, acy = c[1]! - a[1]!, acz = c[2]! - a[2]!
  const apx = p[0]! - a[0]!, apy = p[1]! - a[1]!, apz = p[2]! - a[2]!
  const d1 = abx * apx + aby * apy + abz * apz
  const d2 = acx * apx + acy * apy + acz * apz
  if (d1 <= 0 && d2 <= 0) return void (out[0] = a[0]!, out[1] = a[1]!, out[2] = a[2]!)
  const bpx = p[0]! - b[0]!, bpy = p[1]! - b[1]!, bpz = p[2]! - b[2]!
  const d3 = abx * bpx + aby * bpy + abz * bpz
  const d4 = acx * bpx + acy * bpy + acz * bpz
  if (d3 >= 0 && d4 <= d3) return void (out[0] = b[0]!, out[1] = b[1]!, out[2] = b[2]!)
  const vc = d1 * d4 - d3 * d2
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3)
    return void (out[0] = a[0]! + abx * v, out[1] = a[1]! + aby * v, out[2] = a[2]! + abz * v)
  }
  const cpx = p[0]! - c[0]!, cpy = p[1]! - c[1]!, cpz = p[2]! - c[2]!
  const d5 = abx * cpx + aby * cpy + abz * cpz
  const d6 = acx * cpx + acy * cpy + acz * cpz
  if (d6 >= 0 && d5 <= d6) return void (out[0] = c[0]!, out[1] = c[1]!, out[2] = c[2]!)
  const vb = d5 * d2 - d1 * d6
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6)
    return void (out[0] = a[0]! + acx * w, out[1] = a[1]! + acy * w, out[2] = a[2]! + acz * w)
  }
  const va = d3 * d6 - d5 * d4
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6))
    return void (out[0] = b[0]! + (c[0]! - b[0]!) * w, out[1] = b[1]! + (c[1]! - b[1]!) * w, out[2] = b[2]! + (c[2]! - b[2]!) * w)
  }
  const denom = 1 / (va + vb + vc)
  const v = vb * denom
  const w = vc * denom
  out[0] = a[0]! + abx * v + acx * w
  out[1] = a[1]! + aby * v + acy * w
  out[2] = a[2]! + abz * v + acz * w
}

const cellKey = (x: number, y: number, z: number, size: number): number => (Math.floor(x / size) + 2048) * 16777216 + (Math.floor(y / size) + 2048) * 4096 + (Math.floor(z / size) + 2048)

/** Moves, in place, the vertices of `positions` (x, y, z each) that stand outside the skin inward, and the ones about them with them. Returns how many moved. */
/** The directions the parity test casts, none along an axis or a diagonal (they would run along the edges of the lofted rings); inside by one is inside. */
const RAYS: readonly (readonly [number, number, number])[] = [[0.6, 0.05, 0.8], [-0.8, 0.07, 0.6], [0.31, 0.77, 0.55]].map(([x, y, z]) => {
  const n = Math.hypot(x!, y!, z!)
  return [x! / n, y! / n, z! / n] as const
})
/** Whether p is inside the closed piece `s` by the parity of a ray's crossings (Moeller-Trumbore, both faces). */
const insidePiece = (skin: RestSkin, s: number, px: number, py: number, pz: number): boolean => {
  const at = skin.positions[s]!
  const index = skin.indices[s]!
  return RAYS.some(([rx, ry, rz]) => {
    let crossings = 0
    for (let k = 0; k + 2 < index.length; k += 3) {
      const a = index[k]! * 3
      const b = index[k + 1]! * 3
      const c = index[k + 2]! * 3
      const e1x = at[b]! - at[a]!, e1y = at[b + 1]! - at[a + 1]!, e1z = at[b + 2]! - at[a + 2]!
      const e2x = at[c]! - at[a]!, e2y = at[c + 1]! - at[a + 1]!, e2z = at[c + 2]! - at[a + 2]!
      const hx = ry * e2z - rz * e2y
      const hy = rz * e2x - rx * e2z
      const hz = rx * e2y - ry * e2x
      const det = e1x * hx + e1y * hy + e1z * hz
      if (det > -1e-14 && det < 1e-14) continue
      const inv = 1 / det
      const sx = px - at[a]!, sy = py - at[a + 1]!, sz = pz - at[a + 2]!
      const u = (sx * hx + sy * hy + sz * hz) * inv
      if (u < 0 || u > 1) continue
      const qx = sy * e1z - sz * e1y
      const qy = sz * e1x - sx * e1z
      const qz = sx * e1y - sy * e1x
      const w = (rx * qx + ry * qy + rz * qz) * inv
      if (w < 0 || u + w > 1) continue
      if ((e2x * qx + e2y * qy + e2z * qz) * inv > 0) crossings++
    }
    return crossings % 2 === 1
  })
}

/**
 * `relation(v, piece)`: 1 if the skin piece is one the vertex's own joints carry, 0 if it is not (the skin of a hand hanging by the thigh is not the thigh's), 2 if it is the skin of the same
 * limb but on the far side of a twist, which turns it about the limb while the vertex stays: the vertex is not settled under it, and not under any other skin while it is near it.
 */
export const settleUnderSkin = (positions: Float32Array, skin: RestSkin, relation: (vertex: number, piece: number) => 0 | 1 | 2 = () => 1, together: (u: number, v: number) => boolean = () => true): number => {
  const pieces = skin.positions.length
  // the skin's triangles in a grid of REACH cells, each with its piece
  const grid = new Map<number, number[]>()
  const triPiece: number[] = []
  const triVertices: number[] = []
  /** Per skin triangle, its box (x0, y0, z0, x1, y1, z1): a triangle whose box is farther than the nearest point found on its piece cannot be nearer. */
  const triBox: number[] = []
  const lo = skin.positions.map(() => [Infinity, Infinity, Infinity])
  const hi = skin.positions.map(() => [-Infinity, -Infinity, -Infinity])
  for (let s = 0; s < pieces; s++) {
    const at = skin.positions[s]!
    for (let k = 0; k < at.length; k++) {
      lo[s]![k % 3] = Math.min(lo[s]![k % 3]!, at[k]!)
      hi[s]![k % 3] = Math.max(hi[s]![k % 3]!, at[k]!)
    }
    const index = skin.indices[s]!
    for (let k = 0; k + 2 < index.length; k += 3) {
      const t = triPiece.length
      triPiece.push(s)
      triVertices.push(index[k]!, index[k + 1]!, index[k + 2]!)
      let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity
      for (let c = 0; c < 3; c++) {
        const v = index[k + c]! * 3
        x0 = Math.min(x0, at[v]!); x1 = Math.max(x1, at[v]!)
        y0 = Math.min(y0, at[v + 1]!); y1 = Math.max(y1, at[v + 1]!)
        z0 = Math.min(z0, at[v + 2]!); z1 = Math.max(z1, at[v + 2]!)
      }
      triBox.push(x0, y0, z0, x1, y1, z1)
      for (let ix = Math.floor(x0 / REACH); ix <= Math.floor(x1 / REACH); ix++)
        for (let iy = Math.floor(y0 / REACH); iy <= Math.floor(y1 / REACH); iy++)
          for (let iz = Math.floor(z0 / REACH); iz <= Math.floor(z1 / REACH); iz++) {
            const key = cellKey(ix * REACH + REACH / 2, iy * REACH + REACH / 2, iz * REACH + REACH / 2, REACH)
            const list = grid.get(key)
            if (list) list.push(t)
            else grid.set(key, [t])
          }
    }
  }
  const count = positions.length / 3
  const need = new Float64Array(count)
  const toward = new Float32Array(count * 3)
  /** How far each vertex is from the nearest skin piece (REACH where none is near): a vertex that is only carried along does not leave the skin it is under. */
  const room = new Float64Array(count).fill(REACH)
  const best: Hit[] = Array.from({ length: pieces }, () => ({ blocked: false, distance: Infinity, px: 0, py: 0, pz: 0, nx: 0, ny: 0, nz: 0 }))
  const seen = new Int32Array(triPiece.length).fill(-1)
  /**
   * Per cell of a vertex, the skin triangles of the 27 cells about it, each once, in the order the cells and their lists give them (the order decides between two triangles as near):
   * the vertices of one cell share it, so it is gathered once for them instead of once per vertex.
   */
  const near = new Map<number, Int32Array>()
  let gathered = 0
  const nearOf = (cx: number, cy: number, cz: number): Int32Array => {
    const key = cellKey(cx * REACH + REACH / 2, cy * REACH + REACH / 2, cz * REACH + REACH / 2, REACH)
    const known = near.get(key)
    if (known) return known
    const list: number[] = []
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dz = -1; dz <= 1; dz++)
          for (const t of grid.get(cellKey((cx + dx) * REACH + REACH / 2, (cy + dy) * REACH + REACH / 2, (cz + dz) * REACH + REACH / 2, REACH)) ?? []) {
            if (seen[t] === gathered) continue
            seen[t] = gathered
            list.push(t)
          }
    gathered++
    const made = Int32Array.from(list)
    near.set(key, made)
    return made
  }
  /** The vertex's relation to each skin piece, asked once per vertex and piece (-1: not asked yet). */
  const related = new Int8Array(pieces)
  const p: number[] = [0, 0, 0]
  const q: number[] = [0, 0, 0]
  const A: number[] = [0, 0, 0]
  const B: number[] = [0, 0, 0]
  const C: number[] = [0, 0, 0]
  for (let v = 0; v < count; v++) {
    p[0] = positions[v * 3]!
    p[1] = positions[v * 3 + 1]!
    p[2] = positions[v * 3 + 2]!
    for (const hit of best) hit.distance = Infinity
    related.fill(-1)
    const list = nearOf(Math.floor(p[0]! / REACH), Math.floor(p[1]! / REACH), Math.floor(p[2]! / REACH))
    for (let k = 0; k < list.length; k++) {
      const t = list[k]!
      const s = triPiece[t]!
      // a triangle whose box is past the nearest point already found on its piece is not nearer (the margin keeps rounding out of it): it would change nothing
      const far = best[s]!.distance
      if (far !== Infinity) {
        const o = t * 6
        const ex = Math.max(triBox[o]! - p[0]!, 0, p[0]! - triBox[o + 3]!)
        const ey = Math.max(triBox[o + 1]! - p[1]!, 0, p[1]! - triBox[o + 4]!)
        const ez = Math.max(triBox[o + 2]! - p[2]!, 0, p[2]! - triBox[o + 5]!)
        if (ex * ex + ey * ey + ez * ez > (far + 1e-9) * (far + 1e-9)) continue
      }
      let rel = related[s]!
      if (rel < 0) rel = related[s] = relation(v, s)
      if (rel === 0) continue
      const at = skin.positions[s]!
      const a = triVertices[t * 3]! * 3
      const b = triVertices[t * 3 + 1]! * 3
      const c = triVertices[t * 3 + 2]! * 3
      A[0] = at[a]!; A[1] = at[a + 1]!; A[2] = at[a + 2]!
      B[0] = at[b]!; B[1] = at[b + 1]!; B[2] = at[b + 2]!
      C[0] = at[c]!; C[1] = at[c + 1]!; C[2] = at[c + 2]!
      closestOnTriangle(p, A, B, C, q)
      const d = Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!)
      const hit = best[s]!
      if (d >= hit.distance) continue
      hit.blocked = rel === 2
      hit.distance = d
      hit.px = q[0]!; hit.py = q[1]!; hit.pz = q[2]!
      const ux = B[0]! - A[0]!, uy = B[1]! - A[1]!, uz = B[2]! - A[2]!
      const wx = C[0]! - A[0]!, wy = C[1]! - A[1]!, wz = C[2]! - A[2]!
      hit.nx = uy * wz - uz * wy; hit.ny = uz * wx - ux * wz; hit.nz = ux * wy - uy * wx
    }
    for (let s = 0; s < pieces; s++) if (!best[s]!.blocked) room[v] = Math.min(room[v]!, best[s]!.distance)
    // inside the union if inside any piece: by its side of the nearest triangle where one is in reach (a quick way out for the vertices that are inside), and for a vertex that looks outside, by
    // the parity of a ray against every piece whose box holds it (a piece open at its rim has no side there)
    let inside = false
    let nearest = -1
    let blocked = Infinity
    let blockedPiece = -1
    let halved = false
    for (let s = 0; s < pieces && !inside; s++) {
      const hit = best[s]!
      if (!Number.isFinite(hit.distance)) continue
      if (hit.blocked) {
        blocked = Math.min(blocked, hit.distance)
        if (blockedPiece < 0 || hit.distance < best[blockedPiece]!.distance) blockedPiece = s
        continue
      }
      const side = (p[0]! - hit.px) * hit.nx + (p[1]! - hit.py) * hit.ny + (p[2]! - hit.pz) * hit.nz
      if (side < 0) inside = true
      else if (nearest < 0 || hit.distance < best[nearest]!.distance) nearest = s
    }
    // a vertex with no skin of its own joints in reach but one that a twist turns (the tendons at the wrist) settles under that one by its side of the nearest triangle
    if (!inside && nearest < 0 && blockedPiece >= 0) {
      const hit = best[blockedPiece]!
      if ((p[0]! - hit.px) * hit.nx + (p[1]! - hit.py) * hit.ny + (p[2]! - hit.pz) * hit.nz >= 0) {
        nearest = blockedPiece
        blocked = Infinity
        halved = true
      }
    }
    if (inside || nearest < 0 || Number.isFinite(blocked)) continue
    for (let s = 0; s < pieces && !inside; s++) {
      if (relation(v, s) !== 1) continue
      const boxed = p[0]! >= lo[s]![0]! && p[0]! <= hi[s]![0]! && p[1]! >= lo[s]![1]! && p[1]! <= hi[s]![1]! && p[2]! >= lo[s]![2]! && p[2]! <= hi[s]![2]!
      if (boxed && insidePiece(skin, s, p[0]!, p[1]!, p[2]!)) inside = true
    }
    if (inside) continue
    const hit = best[nearest]!
    const d = hit.distance
    if (d < 1e-9) continue
    // under the skin that a twist turns the vertex settles half way: that skin is about the limb's line in the pose and the muscle is not
    need[v] = halved ? (d + SKIN_CLEARANCE) / 2 : d + SKIN_CLEARANCE
    toward[v * 3] = (hit.px - p[0]!) / d
    toward[v * 3 + 1] = (hit.py - p[1]!) / d
    toward[v * 3 + 2] = (hit.pz - p[2]!) / d
  }
  // the move spread to the vertices about each one that moves: a cone of height `need` over SPREAD, the largest wins
  const active: number[] = []
  const around = new Map<number, number[]>()
  for (let v = 0; v < count; v++) {
    if (need[v]! <= 0) continue
    active.push(v)
    const key = cellKey(positions[v * 3]!, positions[v * 3 + 1]!, positions[v * 3 + 2]!, SPREAD)
    const list = around.get(key)
    if (list) list.push(v)
    else around.set(key, [v])
  }
  if (active.length === 0) return 0
  const moved = new Float32Array(positions.length)
  let changed = 0
  for (let v = 0; v < count; v++) {
    const x = positions[v * 3]!
    const y = positions[v * 3 + 1]!
    const z = positions[v * 3 + 2]!
    let bestMove = 0
    let from = -1
    const cx = Math.floor(x / SPREAD)
    const cy = Math.floor(y / SPREAD)
    const cz = Math.floor(z / SPREAD)
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dz = -1; dz <= 1; dz++)
          for (const u of around.get(cellKey((cx + dx) * SPREAD + SPREAD / 2, (cy + dy) * SPREAD + SPREAD / 2, (cz + dz) * SPREAD + SPREAD / 2, SPREAD)) ?? []) {
            const d = Math.hypot(x - positions[u * 3]!, y - positions[u * 3 + 1]!, z - positions[u * 3 + 2]!)
            if (d >= SPREAD || (u !== v && !together(u, v))) continue
            const move = need[u]! * (d <= WHOLE ? 1 : 1 - (d - WHOLE) / (SPREAD - WHOLE))
            if (move > bestMove) {
              bestMove = move
              from = u
            }
          }
    if (from < 0) continue
    if (need[v]! <= 0) bestMove = Math.min(bestMove, Math.max(0, room[v]! - SKIN_CLEARANCE))
    let mx = toward[from * 3]! * bestMove
    let my = toward[from * 3 + 1]! * bestMove
    let mz = toward[from * 3 + 2]! * bestMove
    // a vertex that is itself outside gets at least its own distance along its own way in, whatever the neighbours' way is
    if (need[v]! > 0) {
      const short = need[v]! - (mx * toward[v * 3]! + my * toward[v * 3 + 1]! + mz * toward[v * 3 + 2]!)
      if (short > 0) {
        mx += toward[v * 3]! * short
        my += toward[v * 3 + 1]! * short
        mz += toward[v * 3 + 2]! * short
      }
    }
    moved[v * 3] = mx
    moved[v * 3 + 1] = my
    moved[v * 3 + 2] = mz
    changed++
  }
  for (let k = 0; k < positions.length; k++) positions[k] = positions[k]! + moved[k]!
  return changed
}
