/**
 * Makes one solid of a piece BodyParts3D models as several closed shells lying on each other (release 3.0's latissimus dorsi: three sheets, each with an outer and an inner face, a
 * millimetre or two apart or a little into each other). Drawn as they are, the inner faces of the stack lie flush on one another (CLAUDE.md §13), and the muscle weighs the overlaps twice.
 *
 * The shells' union is closed by `GAP_CLOSED`: grown by half of it, so shells nearer than that meet, and taken back in by as much, which leaves the outer surface where it was. Both steps
 * read a signed distance on a grid of `STEP` and draw its level as a surface (surface nets: Gibson 1998, Constrained Elastic Surface Nets, MICCAI, LNCS 1496, 888-898).
 */
import type { Reduced } from './reduce.ts'

/**
 * Shells nearer than this are one muscle (metres). Measured on the latissimus, whose sheets lie 0 to 5 mm apart: at 3 mm clefts stay between them that the reduction folds over (183 triangles
 * of 1654 on their neighbours, against 39 at 5 mm and 34 in the shells as they come), and the muscle's volume is within 2 % of its shells' either way.
 */
const GAP_CLOSED = 0.005
/** The grid's step (metres): a third of the thinnest of the sheets. */
const STEP = 0.001
/** How far from the surface the distance is measured (metres): the growth, and the cell the level is drawn in. */
const BAND = GAP_CLOSED / 2 + 3 * STEP

type Grid = { readonly min: readonly [number, number, number]; readonly size: readonly [number, number, number]; readonly values: Float32Array }

/** The squared distance from a point to a triangle (Ericson 2005, Real-Time Collision Detection, 5.1.5), the corners at the offsets `a`, `b`, `c` of `p`. */
export const distanceSquared = (p: Float64Array, a: number, b: number, c: number, x: number, y: number, z: number): number => {
  const [ux, uy, uz] = [p[b]! - p[a]!, p[b + 1]! - p[a + 1]!, p[b + 2]! - p[a + 2]!]
  const [vx, vy, vz] = [p[c]! - p[a]!, p[c + 1]! - p[a + 1]!, p[c + 2]! - p[a + 2]!]
  const [wx, wy, wz] = [x - p[a]!, y - p[a + 1]!, z - p[a + 2]!]
  const at = (s: number, t: number): number => (wx - s * ux - t * vx) ** 2 + (wy - s * uy - t * vy) ** 2 + (wz - s * uz - t * vz) ** 2
  const d1 = ux * wx + uy * wy + uz * wz
  const d2 = vx * wx + vy * wy + vz * wz
  if (d1 <= 0 && d2 <= 0) return at(0, 0)
  const uu = ux * ux + uy * uy + uz * uz
  const uv = ux * vx + uy * vy + uz * vz
  const vv = vx * vx + vy * vy + vz * vz
  const d3 = d1 - uu
  const d4 = d2 - uv
  if (d3 >= 0 && d4 <= d3) return at(1, 0)
  const vc = d1 * d4 - d3 * d2
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return at(d1 / (d1 - d3), 0)
  const d5 = d1 - uv
  const d6 = d2 - vv
  if (d6 >= 0 && d5 <= d6) return at(0, 1)
  const vb = d5 * d2 - d1 * d6
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return at(0, d2 / (d2 - d6))
  const va = d3 * d6 - d5 * d4
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const t = (d4 - d3) / (d4 - d3 + (d5 - d6))
    return at(1 - t, t)
  }
  const sum = va + vb + vc
  return sum > 0 ? at(vb / sum, vc / sum) : at(0, 0)
}

/** Per vertex, the shell it belongs to (the vertices an unbroken run of triangles joins), named by one of its vertices. */
export const shellOfVertices = (count: number, indices: ArrayLike<number>): Uint32Array => {
  const parent = Uint32Array.from({ length: count }, (_, v) => v)
  const find = (v: number): number => {
    while (parent[v] !== v) v = parent[v] = parent[parent[v]!]!
    return v
  }
  for (let k = 0; k < indices.length; k += 3) {
    parent[find(indices[k]!)] = find(indices[k + 1]!)
    parent[find(indices[k + 1]!)] = find(indices[k + 2]!)
  }
  return parent.map((_, v) => find(v))
}

/** The shells of a mesh: per shell, the offsets of its triangles in `indices`. */
const shellsOf = ({ positions, indices }: Reduced): number[][] => {
  const shell = shellOfVertices(positions.length / 3, indices)
  const shells = new Map<number, number[]>()
  for (let k = 0; k < indices.length; k += 3) {
    const own = shells.get(shell[indices[k]!]!)
    if (own) own.push(k)
    else shells.set(shell[indices[k]!]!, [k])
  }
  return [...shells.values()]
}

/** The signed distance to the union of the mesh's shells (negative inside), within `BAND` of them. */
const distanceTo = (mesh: Reduced): Grid => {
  const { positions: p, indices } = mesh
  const min: [number, number, number] = [Infinity, Infinity, Infinity]
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < p.length; i++) {
    min[i % 3] = Math.min(min[i % 3]!, p[i]!)
    max[i % 3] = Math.max(max[i % 3]!, p[i]!)
  }
  for (let c = 0; c < 3; c++) min[c] = min[c]! - BAND - 2 * STEP
  const size = [0, 1, 2].map((c) => Math.ceil((max[c]! + BAND + 2 * STEP - min[c]!) / STEP) + 1) as [number, number, number]
  const [nx, ny, nz] = size
  const values = new Float32Array(nx * ny * nz).fill(BAND * BAND)
  for (let k = 0; k < indices.length; k += 3) {
    const corners = [indices[k]! * 3, indices[k + 1]! * 3, indices[k + 2]! * 3] as const
    const from = [0, 1, 2].map((c) => Math.max(0, Math.ceil((Math.min(...corners.map((v) => p[v + c]!)) - BAND - min[c]!) / STEP)))
    const to = [0, 1, 2].map((c) => Math.min(size[c]! - 1, Math.floor((Math.max(...corners.map((v) => p[v + c]!)) + BAND - min[c]!) / STEP)))
    for (let x = from[0]!; x <= to[0]!; x++)
      for (let y = from[1]!; y <= to[1]!; y++)
        for (let z = from[2]!; z <= to[2]!; z++) {
          const at = (x * ny + y) * nz + z
          const d = distanceSquared(p, corners[0], corners[1], corners[2], min[0] + x * STEP, min[1] + y * STEP, min[2] + z * STEP)
          if (d < values[at]!) values[at] = d
        }
  }
  // inside any shell: the parity of the shell's faces crossed along z, per column (the column a hair off the grid, so it meets no edge of a mesh whose points lie on it)
  const inside = new Uint8Array(values.length)
  for (const shell of shellsOf(mesh)) {
    const crossings = new Map<number, number[]>()
    for (const k of shell) {
      const [a, b, c] = [indices[k]! * 3, indices[k + 1]! * 3, indices[k + 2]! * 3]
      const [ax, ay, bx, by, cx, cy] = [p[a]!, p[a + 1]!, p[b]!, p[b + 1]!, p[c]!, p[c + 1]!]
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
      if (area === 0) continue
      for (let x = Math.max(0, Math.floor((Math.min(ax, bx, cx) - min[0]) / STEP)); x <= Math.ceil((Math.max(ax, bx, cx) - min[0]) / STEP); x++)
        for (let y = Math.max(0, Math.floor((Math.min(ay, by, cy) - min[1]) / STEP)); y <= Math.ceil((Math.max(ay, by, cy) - min[1]) / STEP); y++) {
          const [px, py] = [min[0] + x * STEP + 1.7e-7, min[1] + y * STEP + 2.3e-7]
          const u = ((px - ax) * (cy - ay) - (py - ay) * (cx - ax)) / area
          const v = ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) / area
          if (u < 0 || v < 0 || u + v > 1) continue
          const column = x * ny + y
          const z = p[a + 2]! + u * (p[b + 2]! - p[a + 2]!) + v * (p[c + 2]! - p[a + 2]!)
          const list = crossings.get(column)
          if (list) list.push(z)
          else crossings.set(column, [z])
        }
    }
    for (const [column, zs] of crossings) {
      zs.sort((m, n) => m - n)
      for (let i = 0; i + 1 < zs.length; i += 2)
        for (let z = Math.max(0, Math.ceil((zs[i]! - min[2]) / STEP)); z <= Math.min(nz - 1, Math.floor((zs[i + 1]! - min[2]) / STEP)); z++) inside[column * nz + z] = 1
    }
  }
  for (let i = 0; i < values.length; i++) values[i] = Math.sqrt(values[i]!) * (inside[i] ? -1 : 1)
  return { min, size, values }
}

/** The surface where the grid's distance is `level`, facing outward: a point in each cell the level crosses (the mean of its crossings on the cell's edges), a square about each edge it crosses. */
const surfaceAt = ({ min, size, values }: Grid, level: number): Reduced => {
  const [nx, ny, nz] = size
  const stride = [ny * nz, nz, 1] as const
  const cornerOf = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => (k & 1 ? stride[0] : 0) + (k & 2 ? stride[1] : 0) + (k & 4 ? stride[2] : 0))
  const points: number[] = []
  const pointOf = new Int32Array(values.length).fill(-1)
  for (let x = 0; x < nx - 1; x++)
    for (let y = 0; y < ny - 1; y++)
      for (let z = 0; z < nz - 1; z++) {
        const at = (x * ny + y) * nz + z
        let count = 0
        const sum = [0, 0, 0]
        for (let k = 0; k < 8; k++)
          for (let axis = 0; axis < 3; axis++) {
            if (k & (1 << axis)) continue
            const v0 = values[at + cornerOf[k]!]! - level
            const v1 = values[at + cornerOf[k | (1 << axis)]!]! - level
            if (v0 < 0 === v1 < 0) continue
            for (let c = 0; c < 3; c++) sum[c] = sum[c]! + (c === axis ? v0 / (v0 - v1) : (k >> c) & 1)
            count++
          }
        if (count === 0) continue
        pointOf[at] = points.length / 3
        points.push(min[0] + (x + sum[0]! / count) * STEP, min[1] + (y + sum[1]! / count) * STEP, min[2] + (z + sum[2]! / count) * STEP)
      }
  const triangles: number[] = []
  for (let x = 1; x < nx - 1; x++)
    for (let y = 1; y < ny - 1; y++)
      for (let z = 1; z < nz - 1; z++) {
        const at = (x * ny + y) * nz + z
        for (let axis = 0; axis < 3; axis++) {
          const here = values[at]! < level
          if (here === values[at + stride[axis]!]! < level) continue
          const [u, v] = [stride[(axis + 1) % 3]!, stride[(axis + 2) % 3]!]
          const [a, b, c, d] = [pointOf[at]!, pointOf[at - u]!, pointOf[at - u - v]!, pointOf[at - v]!]
          if (here) triangles.push(a, b, c, a, c, d)
          else triangles.push(a, c, b, a, d, c)
        }
      }
  return { positions: Float64Array.from(points), indices: Uint32Array.from(triangles) }
}

/**
 * The grid's distance, each point the mean of itself and its six neighbours: where two sheets part by a cell the level pinches to an edge four faces share, which the simplifier may not touch
 * (it left the latissimus a tenth of its triangles folded over there); smoothed over two steps, the sheets are joined or apart.
 */
const smoothed = ({ min, size, values }: Grid): Grid => {
  const [nx, ny, nz] = size
  const out = Float32Array.from(values)
  for (let x = 1; x < nx - 1; x++)
    for (let y = 1; y < ny - 1; y++)
      for (let z = 1; z < nz - 1; z++) {
        const at = (x * ny + y) * nz + z
        out[at] = (values[at]! + values[at - 1]! + values[at + 1]! + values[at - nz]! + values[at + nz]! + values[at - ny * nz]! + values[at + ny * nz]!) / 7
      }
  return { min, size, values: out }
}

/** The one solid the shells of a mesh make together (above). */
export const fuseShells = (mesh: Reduced): Reduced => {
  const grown = surfaceAt(distanceTo(mesh), GAP_CLOSED / 2)
  return surfaceAt(smoothed(smoothed(distanceTo(grown))), -GAP_CLOSED / 2)
}
