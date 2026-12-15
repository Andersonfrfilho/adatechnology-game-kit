/**
 * How far the organs of BodyParts3D run into each other as the asset keeps them (reduced, parted, 3.0's brought into 4.0): the source's own overlap, which the kit's organ test
 * allows on top of its tolerance (packages/game-characters-three/tests/fixtures/anatomy-organ-ledger.json says why for each pair). A point is inside a closed surface by the parity
 * of a ray's crossings; its depth is its distance to the nearest triangle.
 */
import type { MeshData } from './separate.ts'

const RAY: readonly [number, number, number] = (() => {
  const [x, y, z] = [0.31, 0.77, 0.55]
  const n = Math.sqrt(x * x + y * y + z * z)
  return [x / n, y / n, z / n]
})()

const inside = (mesh: MeshData, px: number, py: number, pz: number): boolean => {
  const { positions: p, indices } = mesh
  let crossings = 0
  for (let k = 0; k < indices.length; k += 3) {
    const a = indices[k]! * 3
    const b = indices[k + 1]! * 3
    const c = indices[k + 2]! * 3
    const e1x = p[b]! - p[a]!
    const e1y = p[b + 1]! - p[a + 1]!
    const e1z = p[b + 2]! - p[a + 2]!
    const e2x = p[c]! - p[a]!
    const e2y = p[c + 1]! - p[a + 1]!
    const e2z = p[c + 2]! - p[a + 2]!
    const qx = RAY[1] * e2z - RAY[2] * e2y
    const qy = RAY[2] * e2x - RAY[0] * e2z
    const qz = RAY[0] * e2y - RAY[1] * e2x
    const det = e1x * qx + e1y * qy + e1z * qz
    if (Math.abs(det) < 1e-14) continue
    const sx = px - p[a]!
    const sy = py - p[a + 1]!
    const sz = pz - p[a + 2]!
    const u = (sx * qx + sy * qy + sz * qz) / det
    if (u < 0 || u > 1) continue
    const rx = sy * e1z - sz * e1y
    const ry = sz * e1x - sx * e1z
    const rz = sx * e1y - sy * e1x
    const v = (RAY[0] * rx + RAY[1] * ry + RAY[2] * rz) / det
    if (v < 0 || u + v > 1) continue
    if ((e2x * rx + e2y * ry + e2z * rz) / det > 0) crossings++
  }
  return crossings % 2 === 1
}

/** The distance from a point to the nearest vertex of a mesh (a bound on the depth from above, close enough at the meshes' few-millimetre spacing). */
const nearest = (mesh: MeshData, px: number, py: number, pz: number): number => {
  const p = mesh.positions
  let best = Infinity
  for (let i = 0; i < p.length; i += 3) best = Math.min(best, (p[i]! - px) ** 2 + (p[i + 1]! - py) ** 2 + (p[i + 2]! - pz) ** 2)
  return Math.sqrt(best)
}

type Box = readonly [number, number, number, number, number, number]
const boxOf = ({ positions: p }: MeshData): Box => {
  const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
  for (let i = 0; i < p.length; i += 3) for (let c = 0; c < 3; c++) {
    b[c] = Math.min(b[c]!, p[i + c]!)
    b[c + 3] = Math.max(b[c + 3]!, p[i + c]!)
  }
  return b as unknown as Box
}

/** Per pair of organs (`a|b`, `a`'s points in `b`), the deepest point, in millimetres; pairs under 0.5 mm left out. */
export const organOverlaps = (organs: ReadonlyMap<string, readonly MeshData[]>): Record<string, number> => {
  const out: Record<string, number> = {}
  const entries = [...organs].map(([organ, meshes]) => ({ organ, meshes: meshes.map((mesh) => ({ mesh, box: boxOf(mesh) })) }))
  for (const a of entries) {
    for (const b of entries) {
      if (a === b) continue
      let worst = 0
      for (const { mesh: x, box: bx } of a.meshes) {
        for (const { mesh: y, box: by } of b.meshes) {
          if (bx[0] > by[3] || by[0] > bx[3] || bx[1] > by[4] || by[1] > bx[4] || bx[2] > by[5] || by[2] > bx[5]) continue
          const p = x.positions
          for (let i = 0; i < p.length; i += 3) {
            const [px, py, pz] = [p[i]!, p[i + 1]!, p[i + 2]!]
            if (px < by[0] || px > by[3] || py < by[1] || py > by[4] || pz < by[2] || pz > by[5]) continue
            if (inside(y, px, py, pz)) worst = Math.max(worst, nearest(y, px, py, pz))
          }
        }
      }
      if (worst * 1000 >= 0.5) out[`${a.organ}|${b.organ}`] = Math.round(worst * 10000) / 10
    }
  }
  return out
}
