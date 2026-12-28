/**
 * BodyParts3D models the sheet muscles lying on each other (the latissimus dorsi over the teres major, the trapezius over the latissimus, the rhomboids on the splenius, the two
 * heads of the flexor carpi ulnaris along their seam) and some of them folding onto themselves: faces in the same plane, facing the same way, over each other, which flicker
 * (CLAUDE.md §13). The rule is that the detail goes in: of two such faces the one behind (along their normal) is pushed `GAP` (2 mm) into the body, its vertices along its inward normal.
 *
 * A push knows nothing of how thick the piece is, and the passes add up: a sheet of a few millimetres pushed from both sides came out inside out (the diaphragm from 317 cm3 to -180, the
 * rhomboid major from 20 to -9) or folded flat (the teres major from 30 to 4). So after each pass the piece takes its shape back (`keepShape`): what stands across the pushed face goes in with
 * it, as far as the piece's own thickness there asks, and a thin sheet moves whole while a thick belly is only dented.
 */
import { dominantAxis, overlapOfTriangles, projectTriangle } from '../../../packages/game-shapes/src/coincident-geometry.ts'
import type { Vec3 } from '../../../packages/game-shapes/src/coincident-geometry.ts'
import { shellOfVertices } from './fuse.ts'

/**
 * The gap the face behind is pushed to, and the band within which two faces count as flush, in BodyParts3D's body (a margin over the game's depth precision at 30 m, 1.07 mm,
 * game-shapes' GAME_DEPTH_PRECISION). Measured: 4 mm, to outlast the registration's scale on a child, parts no more on the grid than 2 mm (the longer pushes bring new faces flush).
 */
export const GAP = 0.002
/** Two faces nearer than `FLUSH` along their normal, facing the same way within `FACING`, and over each other by `MIN_AREA`, are flush. */
const FLUSH = GAP
export const FACING = Math.cos((15 * Math.PI) / 180)
export const MIN_AREA = 1e-6
const CELL = 0.02
/** How much thinner or thicker than its source a piece may get anywhere (a share of its own thickness there). */
const THINNING = 0.1
/** The most of its volume a piece may lose to the parting, all passes together (a share of the source's). */
export const MAX_LOSS = 0.05
/** What the rounds a shape settles in may leave short of that. */
const LOSS_SLACK = 0.001
/** The passes it takes at most. */
const PASSES = 40
/**
 * The passes in which a sheet that moves goes into the body, never out toward the skin (`Deep`); a stack held between two others does not part by going in alone, and from then on the face
 * behind goes, whichever way that is. Measured: with none, the teres major stood 14 mm out of the skin of a body touching its toes (6.5 with 4).
 */
const INWARD = 4
/** The rounds in which a pass's shape settles, and the correction (metres) under which it has. */
const ROUNDS = 60
const SETTLED = 1e-5
/** How readily a vertex pushed in this pass gives way, against 1 for one that was not: measured, 0.2 took half as many passes again to part the muscles. */
const PUSHED = 0.5

type V3 = readonly [number, number, number]
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

export type MeshData = { readonly positions: Float64Array; readonly indices: Uint32Array | Uint16Array }

type Face = { readonly mesh: number; readonly a: number; readonly b: number; readonly c: number; readonly centre: readonly [number, number, number]; readonly normal: readonly [number, number, number] }

export const facesOf = (meshes: readonly MeshData[]): Face[] => {
  const faces: Face[] = []
  meshes.forEach(({ positions: p, indices }, mesh) => {
    for (let k = 0; k < indices.length; k += 3) {
      const a = indices[k]!
      const b = indices[k + 1]!
      const c = indices[k + 2]!
      const ux = p[b * 3]! - p[a * 3]!
      const uy = p[b * 3 + 1]! - p[a * 3 + 1]!
      const uz = p[b * 3 + 2]! - p[a * 3 + 2]!
      const vx = p[c * 3]! - p[a * 3]!
      const vy = p[c * 3 + 1]! - p[a * 3 + 1]!
      const vz = p[c * 3 + 2]! - p[a * 3 + 2]!
      const nx = uy * vz - uz * vy
      const ny = uz * vx - ux * vz
      const nz = ux * vy - uy * vx
      const n = Math.sqrt(nx * nx + ny * ny + nz * nz)
      if (n < 1e-12) continue
      const centre = [(p[a * 3]! + p[b * 3]! + p[c * 3]!) / 3, (p[a * 3 + 1]! + p[b * 3 + 1]! + p[c * 3 + 1]!) / 3, (p[a * 3 + 2]! + p[b * 3 + 2]! + p[c * 3 + 2]!) / 3] as const
      faces.push({ mesh, a, b, c, centre, normal: [nx / n, ny / n, nz / n] })
    }
  })
  return faces
}

/** The area the two faces of a mesh (or of two) lie over each other by, seen along the first one's normal (the kit's z-fighting detector's own overlap, game-shapes). */
export const overlapOf = (meshes: readonly MeshData[], f: Face, g: Face): number => {
  const corner = (m: number, v: number): Vec3 => {
    const p = meshes[m]!.positions
    return [p[v * 3]!, p[v * 3 + 1]!, p[v * 3 + 2]!]
  }
  const drop = dominantAxis(f.normal)
  const a = projectTriangle([corner(f.mesh, f.a), corner(f.mesh, f.b), corner(f.mesh, f.c)], drop)
  const b = projectTriangle([corner(g.mesh, g.a), corner(g.mesh, g.b), corner(g.mesh, g.c)], drop)
  return overlapOfTriangles(a, b)?.area ?? 0
}

/** The way into the body at a point: toward the bone nearest to it. */
export type Deep = (point: V3) => V3

type Pair = { readonly front: Face; readonly behind: Face }

/**
 * The flush pairs of the meshes, each with the face behind along the first one's normal (a tie: the later one). Two faces of one piece that share a vertex are not among them: no push parts
 * them, for the vertex goes with both (unpleat.ts).
 */
const flushPairs = (meshes: readonly MeshData[]): Pair[] => {
  const faces = facesOf(meshes)
  const grid = new Map<string, number[]>()
  faces.forEach((f, i) => {
    const key = f.centre.map((x) => Math.floor(x / CELL)).join()
    const list = grid.get(key)
    if (list) list.push(i)
    else grid.set(key, [i])
  })
  const pairs: Pair[] = []
  const look = (f: Face, g: Face): void => {
    if (g.mesh === f.mesh && [g.a, g.b, g.c].some((v) => v === f.a || v === f.b || v === f.c)) return
    if (dot(f.normal, g.normal) < FACING) return
    const along = dot(g.centre, f.normal) - dot(f.centre, f.normal)
    if (Math.abs(along) > FLUSH || overlapOf(meshes, f, g) < MIN_AREA) return
    pairs.push(along <= 0 ? { front: f, behind: g } : { front: g, behind: f })
  }
  faces.forEach((f, i) => {
    const [cx, cy, cz] = f.centre.map((x) => Math.floor(x / CELL)) as [number, number, number]
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (const j of grid.get(`${cx + dx},${cy + dy},${cz + dz}`) ?? []) if (j > i) look(f, faces[j]!)
  })
  return pairs
}

/** How many flush pairs the meshes have. */
export const countFlush = (meshes: readonly MeshData[]): number => flushPairs(meshes).length

/** The volume the triangles enclose, and how it changes with each coordinate. */
const volumeAndSlope = ({ positions: p, indices }: MeshData): { readonly volume: number; readonly slope: Float64Array } => {
  const slope = new Float64Array(p.length)
  for (let k = 0; k < indices.length; k += 3) {
    const [a, b, c] = [indices[k]! * 3, indices[k + 1]! * 3, indices[k + 2]! * 3]
    for (const [i, j, l] of [[a, b, c], [b, c, a], [c, a, b]] as const) {
      slope[i] = slope[i]! + (p[j + 1]! * p[l + 2]! - p[j + 2]! * p[l + 1]!) / 6
      slope[i + 1] = slope[i + 1]! + (p[j + 2]! * p[l]! - p[j]! * p[l + 2]!) / 6
      slope[i + 2] = slope[i + 2]! + (p[j]! * p[l + 1]! - p[j + 1]! * p[l]!) / 6
    }
  }
  return { volume: p.reduce((sum, x, i) => sum + (x * slope[i]!) / 3, 0), slope }
}

/** The share of its source volume a piece has lost (none for a surface that encloses nothing). */
const lossOf = (source: number, mesh: MeshData): number => (source > 0 ? 1 - volumeAndSlope(mesh).volume / source : 0)
/** Whether a piece kept what it must of its source volume (`MAX_LOSS`). */
export const isWhole = (source: number, mesh: MeshData): boolean => lossOf(source, mesh) <= MAX_LOSS + LOSS_SLACK

/** The piece's thickness under one vertex: the vertex, the point of the far side straight in from it (a triangle's corners and their shares), the way out, and the thickness. */
type Strut = { readonly v: number; readonly at: readonly [number, number, number]; readonly share: V3; readonly out: V3; readonly thickness: number }

const strutsOf = ({ positions: p, indices }: MeshData): Strut[] => {
  const normals = new Float64Array(p.length)
  const sidesOf = (k: number) => {
    const [a, b, c] = [indices[k]! * 3, indices[k + 1]! * 3, indices[k + 2]! * 3]
    const u: V3 = [p[b]! - p[a]!, p[b + 1]! - p[a + 1]!, p[b + 2]! - p[a + 2]!]
    const v: V3 = [p[c]! - p[a]!, p[c + 1]! - p[a + 1]!, p[c + 2]! - p[a + 2]!]
    const normal: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    return { a, b, c, u, v, normal }
  }
  const triangles = Array.from({ length: indices.length / 3 }, (_, t) => sidesOf(t * 3))
  for (const { a, b, c, normal } of triangles) for (const v of [a, b, c]) for (let k = 0; k < 3; k++) normals[v + k] = normals[v + k]! + normal[k]!
  const shell = shellOfVertices(p.length / 3, indices)
  const struts: Strut[] = []
  for (let v = 0; v < p.length; v += 3) {
    const n = Math.sqrt(normals[v]! ** 2 + normals[v + 1]! ** 2 + normals[v + 2]! ** 2)
    if (n === 0) continue
    const out: V3 = [normals[v]! / n, normals[v + 1]! / n, normals[v + 2]! / n]
    const [dx, dy, dz] = [-out[0], -out[1], -out[2]]
    const hits: { readonly leaves: boolean; readonly strut: Strut }[] = []
    for (const { a, b, c, u, v: w, normal } of triangles) {
      if (a === v || b === v || c === v) continue
      // Moller and Trumbore 1997 (Fast, minimum storage ray-triangle intersection), the ray from the vertex inward
      const [hx, hy, hz] = [dy * w[2] - dz * w[1], dz * w[0] - dx * w[2], dx * w[1] - dy * w[0]]
      const det = u[0] * hx + u[1] * hy + u[2] * hz
      if (Math.abs(det) < 1e-18) continue
      const [sx, sy, sz] = [p[v]! - p[a]!, p[v + 1]! - p[a + 1]!, p[v + 2]! - p[a + 2]!]
      const s = (sx * hx + sy * hy + sz * hz) / det
      if (s < 0 || s > 1) continue
      const [qx, qy, qz] = [sy * u[2] - sz * u[1], sz * u[0] - sx * u[2], sx * u[1] - sy * u[0]]
      const t = (dx * qx + dy * qy + dz * qz) / det
      if (t < 0 || s + t > 1) continue
      const thickness = (w[0] * qx + w[1] * qy + w[2] * qz) / det
      if (thickness > 0) hits.push({ leaves: dx * normal[0] + dy * normal[1] + dz * normal[2] > 0, strut: { v, at: [a, b, c], share: [1 - s - t, s, t], out, thickness } })
    }
    hits.sort((m, o) => m.strut.thickness - o.strut.thickness)
    // the far side is where the ray leaves the vertex's own shell, or everything it is in (the wall of a hollow organ ends at its cavity, a shell of its own); a coil of the bowel that runs
    // through this one is entered and left on the way
    let depth = 1
    for (const { leaves, strut } of hits) {
      depth += leaves ? -1 : 1
      if (!leaves || (depth > 0 && shell[strut.at[0] / 3] !== shell[v / 3])) continue
      struts.push(strut)
      break
    }
  }
  return struts
}

/** A piece as it came: what `keepShape` gives back to it. A surface with no far side (open) has no struts, and only takes the pushes. */
type Shape = { readonly struts: readonly Strut[]; readonly volume: number }

/**
 * Gives a pushed piece its thickness and its volume back, in place: each strut to within `THINNING` of its length and the volume to `MAX_LOSS` of the source's, each by the smallest move of
 * the vertices it holds, round after round until all of them stand (position based dynamics: Mueller et al. 2007, J. Vis. Commun. Image Represent. 18(2):109-118). `ease`: how readily each
 * vertex gives way.
 */
const keepShape = (mesh: MeshData, { struts, volume: source }: Shape, ease: Float64Array): void => {
  const p = mesh.positions
  for (let round = 0; round < ROUNDS; round++) {
    let worst = 0
    for (const { v, at, share, out, thickness } of struts) {
      let now = 0
      for (let c = 0; c < 3; c++) now += out[c]! * (p[v + c]! - share[0] * p[at[0] + c]! - share[1] * p[at[1] + c]! - share[2] * p[at[2] + c]!)
      const off = Math.max(thickness * (1 - THINNING), Math.min(thickness * (1 + THINNING), now)) - now
      if (off === 0) continue
      worst = Math.max(worst, Math.abs(off))
      const by = off / (ease[v / 3]! + at.reduce((sum, w, j) => sum + ease[w / 3]! * share[j]! ** 2, 0))
      for (let c = 0; c < 3; c++) {
        p[v + c] = p[v + c]! + out[c]! * by * ease[v / 3]!
        for (let j = 0; j < 3; j++) p[at[j]! + c] = p[at[j]! + c]! - out[c]! * by * ease[at[j]! / 3]! * share[j]!
      }
    }
    const { volume, slope } = volumeAndSlope(mesh)
    const lack = source * (1 - MAX_LOSS) - volume
    if (lack > 0) {
      const by = lack / slope.reduce((sum, s, i) => sum + ease[Math.floor(i / 3)]! * s * s, 0)
      slope.forEach((s, i) => {
        const move = by * ease[Math.floor(i / 3)]! * s
        p[i] = p[i]! + move
        worst = Math.max(worst, Math.abs(move))
      })
    }
    if (worst < SETTLED) break
  }
}

/**
 * Pushes the face behind of every flush pair `GAP` in, in place, each piece keeping its shape (above), pass after pass until none is flush; returns how many pairs it parted.
 * `sources`: each piece's volume before any parting, when these come from an earlier one.
 */
export const separateFlush = (meshes: readonly MeshData[], sources = meshes.map((mesh) => volumeAndSlope(mesh).volume), deep?: Deep): number => {
  let parted = 0
  let shapes: Shape[] | undefined
  for (let pass = 0; pass < PASSES; pass++) {
    const pairs = flushPairs(meshes)
    const short = meshes.map((mesh, k) => !isWhole(sources[k]!, mesh))
    if (pairs.length === 0 && !short.includes(true)) break
    parted += pairs.length
    shapes ??= meshes.map((mesh, k) => ({ struts: strutsOf(mesh), volume: sources[k]! }))
    const push = meshes.map((m) => new Float64Array(m.positions.length))
    for (const { front, behind } of pairs) {
      // two inner faces: the one behind would go out toward the skin, and its sheet with it; the one in front goes further in instead
      const into = pass < INWARD ? deep?.(front.centre) : undefined
      const inner = into !== undefined && dot(front.normal, into) > 0
      const face = inner ? front : behind
      const target = push[face.mesh]!
      for (const v of [face.a, face.b, face.c]) for (let c = 0; c < 3; c++) target[v * 3 + c] = target[v * 3 + c]! + (inner ? 1 : -1) * face.normal[c]!
    }
    meshes.forEach((mesh, k) => {
      const d = push[k]!
      const p = mesh.positions
      const ease = new Float64Array(p.length / 3).fill(1)
      for (let v = 0; v < d.length; v += 3) {
        const n = Math.sqrt(d[v]! ** 2 + d[v + 1]! ** 2 + d[v + 2]! ** 2)
        // two pushes against each other leave no direction to go in
        if (n < 1e-6) continue
        ease[v / 3] = PUSHED
        for (let c = 0; c < 3; c++) p[v + c] = p[v + c]! + (d[v + c]! / n) * GAP
      }
      if ((ease.includes(PUSHED) || short[k]) && shapes![k]!.struts.length > 0) keepShape(mesh, shapes![k]!, ease)
    })
  }
  return parted
}

/** Stops the build when the parting took more of a piece than it may: a piece folded flat or inside out never reaches the asset. */
export const assertWhole = (id: string, source: number, mesh: MeshData): void => {
  if (!isWhole(source, mesh)) throw new Error(`${id}: ${(source * 1e6).toFixed(1)} cm3, and ${(lossOf(source, mesh) * 100).toFixed(1)} % of it lost when its flush faces were parted, over ${MAX_LOSS * 100} %`)
}
