/**
 * BodyParts3D models the sheet muscles lying on each other (the latissimus dorsi over the teres major, the trapezius over the latissimus, the rhomboids on the splenius, the two
 * heads of the flexor carpi ulnaris along their seam) and some of them folding onto themselves: faces in the same plane, facing the same way, over each other, which flicker
 * (CLAUDE.md §13). The rule is that the detail goes in: of two such faces the one behind (along their normal) is pushed `GAP` (2 mm) into the body, its vertices along its inward normal.
 */
import { dominantAxis, overlapOfTriangles, projectTriangle } from '../../../packages/game-shapes/src/coincident-geometry.ts'
import type { Vec3 } from '../../../packages/game-shapes/src/coincident-geometry.ts'

/**
 * The gap the face behind is pushed to, and the band within which two faces count as flush, in BodyParts3D's body (a margin over the game's depth precision at 30 m, 1.07 mm,
 * game-shapes' GAME_DEPTH_PRECISION). Measured: 4 mm, to outlast the registration's scale on a child, parts no more on the grid than 2 mm (the longer pushes bring new faces flush).
 */
export const GAP = 0.002
/** Two faces nearer than `FLUSH` along their normal, facing the same way within `FACING`, and over each other by `MIN_AREA`, are flush. */
const FLUSH = GAP
const FACING = Math.cos((15 * Math.PI) / 180)
const MIN_AREA = 1e-6
const CELL = 0.02

export type MeshData = { readonly positions: Float64Array; readonly indices: Uint32Array | Uint16Array }

type Face = { readonly mesh: number; readonly a: number; readonly b: number; readonly c: number; readonly centre: readonly [number, number, number]; readonly normal: readonly [number, number, number] }

const facesOf = (meshes: readonly MeshData[]): Face[] => {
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

/** Whether the two faces, projected on the plane of the first, overlap by `MIN_AREA` or more (the kit's z-fighting detector's own overlap, game-shapes). */
const overlaps = (meshes: readonly MeshData[], f: Face, g: Face): boolean => {
  const corner = (m: number, v: number): Vec3 => {
    const p = meshes[m]!.positions
    return [p[v * 3]!, p[v * 3 + 1]!, p[v * 3 + 2]!]
  }
  const drop = dominantAxis(f.normal)
  const a = projectTriangle([corner(f.mesh, f.a), corner(f.mesh, f.b), corner(f.mesh, f.c)], drop)
  const b = projectTriangle([corner(g.mesh, g.a), corner(g.mesh, g.b), corner(g.mesh, g.c)], drop)
  return (overlapOfTriangles(a, b)?.area ?? 0) >= MIN_AREA
}

/** Pushes the face behind of every flush pair `GAP` in, in place; returns how many pairs it parted. A few passes part the pairs a push makes. */
export const separateFlush = (meshes: readonly MeshData[], passes = 6): number => {
  let parted = 0
  for (let pass = 0; pass < passes; pass++) {
    const faces = facesOf(meshes)
    const grid = new Map<string, number[]>()
    const cellOf = (x: number, y: number, z: number): string => `${Math.floor(x / CELL)},${Math.floor(y / CELL)},${Math.floor(z / CELL)}`
    faces.forEach((f, i) => {
      const key = cellOf(f.centre[0], f.centre[1], f.centre[2])
      const list = grid.get(key)
      if (list) list.push(i)
      else grid.set(key, [i])
    })
    const push = meshes.map((m) => new Float64Array(m.positions.length))
    let found = 0
    faces.forEach((f, i) => {
      const [cx, cy, cz] = f.centre.map((x) => Math.floor(x / CELL)) as [number, number, number]
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dz = -1; dz <= 1; dz++) {
            for (const j of grid.get(`${cx + dx},${cy + dy},${cz + dz}`) ?? []) {
              if (j <= i) continue
              const g = faces[j]!
              if (g.mesh === f.mesh && (g.a === f.a || g.a === f.b || g.a === f.c || g.b === f.a || g.b === f.b || g.b === f.c || g.c === f.a || g.c === f.b || g.c === f.c)) continue
              const facing = f.normal[0] * g.normal[0] + f.normal[1] * g.normal[1] + f.normal[2] * g.normal[2]
              if (facing < FACING) continue
              const dx_ = g.centre[0] - f.centre[0]
              const dy_ = g.centre[1] - f.centre[1]
              const dz_ = g.centre[2] - f.centre[2]
              const along = dx_ * f.normal[0] + dy_ * f.normal[1] + dz_ * f.normal[2]
              if (Math.abs(along) > FLUSH) continue
              if (!overlaps(meshes, f, g)) continue
              // the one behind along the normal goes in (a tie: the later one)
              const behind = along <= 0 ? g : f
              const target = push[behind.mesh]!
              for (const v of [behind.a, behind.b, behind.c]) {
                target[v * 3] = target[v * 3]! - behind.normal[0]
                target[v * 3 + 1] = target[v * 3 + 1]! - behind.normal[1]
                target[v * 3 + 2] = target[v * 3 + 2]! - behind.normal[2]
              }
              found++
            }
          }
    })
    if (found === 0) break
    parted += found
    meshes.forEach((m, k) => {
      const d = push[k]!
      for (let v = 0; v < d.length; v += 3) {
        const n = Math.sqrt(d[v]! ** 2 + d[v + 1]! ** 2 + d[v + 2]! ** 2)
        if (n === 0) continue
        m.positions[v] = m.positions[v]! + (d[v]! / n) * GAP
        m.positions[v + 1] = m.positions[v + 1]! + (d[v + 1]! / n) * GAP
        m.positions[v + 2] = m.positions[v + 2]! + (d[v + 2]! / n) * GAP
      }
    })
  }
  return parted
}
