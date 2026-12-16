/**
 * The look of the bones that costs nothing per frame: smooth normals and a baked cavity colour per vertex, both computed once from the piece's mesh when a body's bones are built.
 *
 * - Normals: the BodyParts3D pieces come reduced (meshoptimizer) with triangles of every size, and a piece's seams repeat positions, so the engine's area-weighted normals over the
 *   indexed vertices crease along them. Here the vertices at one position are welded for the normal and each face counts by the angle it makes at the vertex, which does not depend
 *   on how the reduction cut the triangles: a smooth shaft stays smooth, and the real edges (the crests, the processes) stay sharp where the mesh itself turns.
 * - Cavity: the umbrella operator (the mean of a vertex's neighbours less the vertex, along the normal, over the mean edge length) is positive in a hollow (a fossa, the notch between
 *   two processes, the inside of a foramen) and negative on a crest. Smoothed over two rounds so it reads at the scale of a hollow and not of a triangle, it darkens the hollows toward
 *   the warm brown that handled bone stains in the folds, like ambient occlusion a renderer would add, without a pass of the room: the material multiplies it as a vertex colour.
 */

/** How dark and how brown the deepest hollow goes (the colour factor at a cavity of 1, red, green, blue). */
const HOLLOW: readonly [number, number, number] = [0.58, 0.5, 0.4]
/** The cavity (edge length ratio) read as a full hollow, and the rounds of smoothing it goes through. */
const FULL_HOLLOW = 0.25
const ROUNDS = 2

export type BoneShading = { readonly normals: Float32Array; readonly colors: Float32Array }

/** Smooth normals and cavity colours of one piece: `positions` (3 numbers a vertex) and its triangles `indices`. */
export const shadeBone = (positions: ArrayLike<number>, indices: ArrayLike<number>): BoneShading => {
  const count = positions.length / 3
  // weld: the vertices at one position share their normal and their neighbours
  const welded = new Int32Array(count)
  const at = new Map<string, number>()
  for (let v = 0; v < count; v++) {
    const key = `${positions[v * 3]},${positions[v * 3 + 1]},${positions[v * 3 + 2]}`
    const first = at.get(key)
    if (first === undefined) {
      at.set(key, v)
      welded[v] = v
    } else welded[v] = first
  }
  const normal = new Float64Array(count * 3)
  const around = new Float64Array(count * 3)
  const degree = new Uint32Array(count)
  const edgeSum = new Float64Array(count)
  const corner = (v: number, axis: number): number => positions[v * 3 + axis]!
  for (let k = 0; k < indices.length; k += 3) {
    const tri = [welded[indices[k]!]!, welded[indices[k + 1]!]!, welded[indices[k + 2]!]!] as const
    const edge = (from: number, to: number): [number, number, number] => [corner(tri[to], 0) - corner(tri[from], 0), corner(tri[to], 1) - corner(tri[from], 1), corner(tri[to], 2) - corner(tri[from], 2)]
    const [ux, uy, uz] = edge(0, 1)
    const [vx, vy, vz] = edge(0, 2)
    const fx = uy * vz - uz * vy
    const fy = uz * vx - ux * vz
    const fz = ux * vy - uy * vx
    const area = Math.sqrt(fx * fx + fy * fy + fz * fz)
    if (area < 1e-14) continue
    for (let i = 0; i < 3; i++) {
      const v = tri[i]
      const next = tri[(i + 1) % 3]
      const previous = tri[(i + 2) % 3]
      const [ax, ay, az] = edge(i, (i + 1) % 3)
      const [bx, by, bz] = edge(i, (i + 2) % 3)
      const la = Math.sqrt(ax * ax + ay * ay + az * az)
      const lb = Math.sqrt(bx * bx + by * by + bz * bz)
      const angle = Math.acos(Math.max(-1, Math.min(1, (ax * bx + ay * by + az * bz) / (la * lb || 1))))
      normal[v * 3] = normal[v * 3]! + (fx / area) * angle
      normal[v * 3 + 1] = normal[v * 3 + 1]! + (fy / area) * angle
      normal[v * 3 + 2] = normal[v * 3 + 2]! + (fz / area) * angle
      // each edge reaches a vertex from both its faces: counted twice, the same for every vertex
      for (const [other, length] of [[next, la], [previous, lb]] as const) {
        around[v * 3] = around[v * 3]! + corner(other, 0)
        around[v * 3 + 1] = around[v * 3 + 1]! + corner(other, 1)
        around[v * 3 + 2] = around[v * 3 + 2]! + corner(other, 2)
        degree[v]!++
        edgeSum[v] = edgeSum[v]! + length
      }
    }
  }
  const cavity = new Float64Array(count)
  for (let v = 0; v < count; v++) {
    if (welded[v] !== v) continue
    const length = Math.sqrt(normal[v * 3]! ** 2 + normal[v * 3 + 1]! ** 2 + normal[v * 3 + 2]! ** 2) || 1
    normal[v * 3] = normal[v * 3]! / length
    normal[v * 3 + 1] = normal[v * 3 + 1]! / length
    normal[v * 3 + 2] = normal[v * 3 + 2]! / length
    const n = degree[v]!
    if (n === 0) continue
    const mean = edgeSum[v]! / n
    const along = (around[v * 3]! / n - corner(v, 0)) * normal[v * 3]! + (around[v * 3 + 1]! / n - corner(v, 1)) * normal[v * 3 + 1]! + (around[v * 3 + 2]! / n - corner(v, 2)) * normal[v * 3 + 2]!
    cavity[v] = along / mean
  }
  // smoothed over the neighbours, a few rounds: a hollow reads at its own scale, not at the triangles'
  const links: number[][] = Array.from({ length: count }, () => [])
  for (let k = 0; k < indices.length; k += 3) {
    for (let i = 0; i < 3; i++) {
      const a = welded[indices[k + i]!]!
      const b = welded[indices[k + ((i + 1) % 3)]!]!
      if (a !== b) {
        links[a]!.push(b)
        links[b]!.push(a)
      }
    }
  }
  let smooth = cavity
  for (let round = 0; round < ROUNDS; round++) {
    const next = new Float64Array(count)
    for (let v = 0; v < count; v++) {
      const list = links[v]!
      if (welded[v] !== v || list.length === 0) continue
      let sum = smooth[v]!
      for (const w of list) sum += smooth[w]!
      next[v] = sum / (list.length + 1)
    }
    smooth = next
  }
  const normals = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)
  for (let v = 0; v < count; v++) {
    const w = welded[v]!
    normals[v * 3] = normal[w * 3]!
    normals[v * 3 + 1] = normal[w * 3 + 1]!
    normals[v * 3 + 2] = normal[w * 3 + 2]!
    // a crest (negative) keeps the albedo, a hollow darkens and browns it
    const hollow = Math.max(0, Math.min(1, smooth[w]! / FULL_HOLLOW))
    for (let c = 0; c < 3; c++) colors[v * 3 + c] = 1 - hollow * (1 - HOLLOW[c]!)
  }
  return { normals, colors }
}
