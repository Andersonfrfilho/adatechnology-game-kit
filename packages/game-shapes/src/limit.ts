/**
 * The limit surface of a Catmull-Clark quad mesh: where each vertex of the mesh ends up if it were subdivided without end, and the surface normal there. Pure geometry, typed arrays, the
 * same input gives the same bytes. The limit of a vertex does not change when the mesh is subdivided (its place after any number of steps has the same limit), which is what makes it the
 * surface a body's shape is a property of, and not of the resolution it was drawn at.
 *
 * Interior vertex of valence n, with the n edge neighbours E_k and the n face-opposite vertices F_k (F_k in the face between E_k and E_k+1, going round the way the faces wind):
 * - position: (n^2 V + 4 sum E_k + sum F_k) / (n (n + 5)) (Halstead, Kass and DeRose 1993);
 * - the two tangents (the left eigenvectors of the subdivision matrix of the first Fourier mode, Halstead et al.): T1 = sum cos(2 pi k / n) (w E_k + F_k + F_k-1) and T2 the same with the sine, with
 *   w = 1 + c + sqrt((c + 9)(c + 1)), c = cos(2 pi / n) (4 for the regular vertex); the normal is T1 x T2, on the side the faces' winding points to (the right hand rule).
 * Border vertex (a cubic B-spline along the border): (E_first + 4 V + E_last) / 6, its normal is not evaluated (NaN): the cross-border tangent depends on the number of faces and no caller
 * reads it.
 * A vertex in no face keeps its place with a NaN normal.
 */
export type CatmullClarkLimit = {
  /** x, y, z per vertex. */
  readonly positions: Float64Array
  /** The unit normal, x, y, z per vertex (NaN at a border vertex and at a vertex in no face). */
  readonly normals: Float64Array
}

const MAX_VALENCE = 64

export const catmullClarkLimit = (quads: ArrayLike<number>, count: number, positions: ArrayLike<number>): CatmullClarkLimit => {
  const faces = quads.length / 4
  const faceWithEdge = new Map<number, number>()
  const cornerStart = new Int32Array(count + 1)
  for (let h = 0; h < faces * 4; h++) {
    const f = (h / 4) | 0
    faceWithEdge.set(quads[h]! * count + quads[f * 4 + ((h % 4) + 1) % 4]!, f)
    cornerStart[quads[h]! + 1]!++
  }
  for (let v = 0; v < count; v++) cornerStart[v + 1] = cornerStart[v + 1]! + cornerStart[v]!
  const corners = new Int32Array(faces * 4)
  const fill = cornerStart.slice(0, count)
  for (let h = 0; h < faces * 4; h++) corners[fill[quads[h]!]!++] = h

  const limit = new Float64Array(count * 3)
  const normals = new Float64Array(count * 3).fill(NaN)
  const edges: number[] = []
  const opposite: number[] = []
  for (let v = 0; v < count; v++) {
    const first = cornerStart[v]!
    const last = cornerStart[v + 1]!
    for (let d = 0; d < 3; d++) limit[v * 3 + d] = positions[v * 3 + d]!
    if (first === last) continue
    // the corner to start the walk round the vertex at: the one whose face has no neighbour behind it on a border vertex, any on an interior one
    let start = corners[first]!
    for (let i = first; i < last; i++) {
      const h = corners[i]!
      const next = quads[((h / 4) | 0) * 4 + ((h % 4) + 1) % 4]!
      if (!faceWithEdge.has(next * count + v)) {
        start = h
        break
      }
    }
    edges.length = 0
    opposite.length = 0
    let h = start
    let closed = false
    for (let guard = 0; guard < MAX_VALENCE; guard++) {
      const f = (h / 4) | 0
      const i = h % 4
      edges.push(quads[f * 4 + ((i + 1) % 4)]!)
      opposite.push(quads[f * 4 + ((i + 2) % 4)]!)
      const behind = quads[f * 4 + ((i + 3) % 4)]!
      const g = faceWithEdge.get(v * count + behind)
      if (g === undefined) {
        edges.push(behind)
        break
      }
      let j = 0
      while (quads[g * 4 + j] !== v) j++
      h = g * 4 + j
      if (h === start) {
        closed = true
        break
      }
    }
    const n = opposite.length
    if (!closed) {
      for (let d = 0; d < 3; d++) limit[v * 3 + d] = (positions[edges[0]! * 3 + d]! + 4 * positions[v * 3 + d]! + positions[edges[edges.length - 1]! * 3 + d]!) / 6
      continue
    }
    const w = 1 + Math.cos((2 * Math.PI) / n) + Math.sqrt((Math.cos((2 * Math.PI) / n) + 9) * (Math.cos((2 * Math.PI) / n) + 1))
    const sum = [0, 0, 0]
    const t1 = [0, 0, 0]
    const t2 = [0, 0, 0]
    for (let k = 0; k < n; k++) {
      const e = edges[k]!
      const f = opposite[k]!
      const g = opposite[(k + n - 1) % n]!
      const cos = Math.cos((2 * Math.PI * k) / n)
      const sin = Math.sin((2 * Math.PI * k) / n)
      for (let d = 0; d < 3; d++) {
        const E = positions[e * 3 + d]!
        const F = positions[f * 3 + d]!
        const tangent = w * E + F + positions[g * 3 + d]!
        sum[d]! += 4 * E + F
        t1[d]! += cos * tangent
        t2[d]! += sin * tangent
      }
    }
    for (let d = 0; d < 3; d++) limit[v * 3 + d] = (n * n * positions[v * 3 + d]! + sum[d]!) / (n * (n + 5))
    const nx = t1[1]! * t2[2]! - t1[2]! * t2[1]!
    const ny = t1[2]! * t2[0]! - t1[0]! * t2[2]!
    const nz = t1[0]! * t2[1]! - t1[1]! * t2[0]!
    const length = Math.hypot(nx, ny, nz)
    if (length > 0) {
      normals[v * 3] = nx / length
      normals[v * 3 + 1] = ny / length
      normals[v * 3 + 2] = nz / length
    }
  }
  return { positions: limit, normals }
}
