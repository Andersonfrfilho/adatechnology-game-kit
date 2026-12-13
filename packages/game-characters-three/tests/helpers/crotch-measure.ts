import type * as THREE from 'three'

import { namedMesh, posedAt } from './lower-trunk-profile'
import type { RowBody, Station } from './lower-trunk-profile'

/**
 * What the crotch guards (g1 to g3, tests/crotch) and the baseline of the skin:pelvis mesh (tests/crotch/baseline.crotch.ts) read: the built lower trunk of a body at rest, in the pelvis node's
 * frame, measured against the rest of the same skin (spec 027, plano-virilha.md section 6). Nothing here is a number taken from a print: every limit is another part of the same mesh.
 */
export const STEP = 0.005
const H = 0.01
const CM = 0.01
/** A hair below a ring: a horizontal cut exactly through ring vertices is degenerate. */
const NUDGE = 1e-6

export type Loop = { readonly segments: readonly (readonly [number, number, number, number])[]; readonly minX: number; readonly maxX: number; readonly minZ: number; readonly maxZ: number }
export type Placed = { readonly value: number; readonly x: number; readonly y: number }

export type CrotchBody = {
  readonly id: string
  readonly mesh: THREE.Mesh
  readonly positions: Float32Array
  readonly triangles: readonly (readonly [number, number, number])[]
  readonly stations: readonly Station[]
  readonly rings: readonly { readonly y: number }[]
  readonly splitY: number
  readonly crotchY: number
  readonly topY: number
  readonly bottomY: number
  readonly waistY: number
  readonly crestY: number | undefined
  /** x of the left thigh's centre at the crotch ring, and its half breadth there. */
  readonly thighX: number
  readonly thighHalf: number
  readonly columns: readonly (readonly number[])[]
  readonly dispose: () => void
}

export const crotchBody = (body: RowBody): CrotchBody => {
  const { mannequin, show, rest } = posedAt(body)
  show(rest())
  const mesh = namedMesh(mannequin, 'skin:pelvis')
  const info = mesh.userData.lowerTrunk as { splitY: number; crotchY: number; crotchRings: { L: number[] }; columns: number[][] }
  const stations = mesh.userData.stations as Station[]
  const rings = mesh.userData.rings as { y: number }[]
  const positions = mesh.geometry.getAttribute('position').array as Float32Array
  const index = mesh.geometry.index!
  const skinCount = mesh.geometry.groups[0]!.count
  let bottomY = Infinity
  for (let v = 0; v < positions.length / 3; v++) bottomY = Math.min(bottomY, positions[v * 3 + 1]!)
  const triangles: [number, number, number][] = []
  for (let t = 0; t < skinCount; t += 3) {
    const tri: [number, number, number] = [index.getX(t), index.getX(t + 1), index.getX(t + 2)]
    // the thighs' knee-side caps are flat, in one horizontal plane: they are the piece's ends, not its skin
    if (tri.every((v) => Math.abs(positions[v * 3 + 1]! - bottomY) < 1e-9)) continue
    triangles.push(tri)
  }
  const xs = info.crotchRings.L.map((v) => positions[v * 3]!)
  const waist = stations.find((s) => s.id === 'torso.waist')!
  return {
    id: body.id,
    mesh,
    positions,
    triangles,
    stations,
    rings,
    splitY: info.splitY,
    crotchY: info.crotchY,
    topY: rings[0]!.y,
    bottomY,
    waistY: waist.y,
    crestY: stations.find((s) => s.id === 'torso.iliacCrest')?.y,
    thighX: (Math.min(...xs) + Math.max(...xs)) / 2,
    thighHalf: (Math.max(...xs) - Math.min(...xs)) / 2,
    columns: info.columns,
    dispose: () => mannequin.dispose(),
  }
}

const levels = (from: number, to: number): number[] => {
  const out: number[] = []
  for (let y = from; y <= to + 1e-12; y += STEP) out.push(y)
  return out
}

/**
 * The front columns of the surface (the lower trunk's own vertex columns that start on the front half of a thigh's crotch ring), each from the thigh's end up to the top ring: the columns
 * the build exposes (crotch ring up) with the thigh's rings below the crotch ring added (one ring after the other, in the order the build made them: a ring is n consecutive vertices at one height).
 */
export const frontColumns = (b: CrotchBody): number[][] => {
  const p = b.positions
  const n = b.mesh.userData.lowerTrunk.crotchRings.L.length as number
  const sides = [b.mesh.userData.lowerTrunk.crotchRings.L as number[], b.mesh.userData.lowerTrunk.crotchRings.R as number[]]
  const out: number[][] = []
  for (const ring of sides) {
    const zs = ring.map((v) => p[v * 3 + 2]!)
    const centre = (Math.min(...zs) + Math.max(...zs)) / 2
    // the rings below the crotch's: consecutive blocks of n vertices at one height, each lower than the one above, as far as the build made them
    let below = 0
    for (;;) {
      const first = ring[0]! + (below + 1) * n
      if (first + n > p.length / 3) break
      const y = p[first * 3 + 1]!
      const flat = Array.from({ length: n }, (_, k) => p[(first + k) * 3 + 1]!).every((h) => Math.abs(h - y) < 1e-9)
      if (!flat || y >= p[(first - n) * 3 + 1]! - 1e-9) break
      below++
    }
    for (const column of b.columns) {
      const start = column[0]!
      const k = start - ring[0]!
      if (k < 0 || k >= n || ring[k] !== start || p[start * 3 + 2]! < centre) continue
      out.push([...Array.from({ length: below }, (_, j) => start + (below - j) * n), ...column])
    }
  }
  return out
}

/** The angle between two vertex normals of the mesh as the renderer sees them, degrees. */
const normalAngle = (normals: ArrayLike<number>, a: number, c: number): number => {
  const dot = normals[a * 3]! * normals[c * 3]! + normals[a * 3 + 1]! * normals[c * 3 + 1]! + normals[a * 3 + 2]! * normals[c * 3 + 2]!
  return (Math.acos(Math.max(-1, Math.min(1, dot))) * 180) / Math.PI
}

/** How fast the normal turns along a column (degrees per centimetre) between each two neighbouring vertices of it, at the height of their middle (the column runs from the thigh's end up). */
export const columnTurning = (b: CrotchBody, column: readonly number[]): Placed[] => {
  const p = b.positions
  const normals = b.mesh.geometry.getAttribute('normal').array as Float32Array
  return column.slice(1).map((v, i) => {
    const u = column[i]!
    const length = Math.hypot(p[v * 3]! - p[u * 3]!, p[v * 3 + 1]! - p[u * 3 + 1]!, p[v * 3 + 2]! - p[u * 3 + 2]!)
    return { value: normalAngle(normals, u, v) / (length / CM), x: (p[u * 3]! + p[v * 3]!) / 2, y: (p[u * 3 + 1]! + p[v * 3 + 1]!) / 2 }
  })
}

const worst = (list: readonly Placed[]): Placed => list.reduce<Placed>((a, p) => (p.value > a.value ? p : a), { value: -Infinity, x: NaN, y: NaN })

/** The skin's turning in the junction (the waist down to 5 cm under the crotch) and in the rest of the same skin (the trunk above the waist, the thigh from 6 cm under the crotch down, away from the stations), over every front column. */
export const junctionTurning = (b: CrotchBody) => {
  const bandFrom = b.crotchY - 0.05
  const all = frontColumns(b).flatMap((column) => columnTurning(b, column))
  const near = (y: number): boolean => b.stations.some((s) => s.side !== undefined && Math.abs(s.y - y) < 0.015)
  const inBand = all.filter((q) => q.y >= bandFrom && q.y <= b.waistY)
  const rest = all.filter((q) => q.y > b.waistY || (q.y < bandFrom - H && !near(q.y)))
  const at = (y: number) => worst(all.filter((q) => Math.abs(q.y - y) <= 0.003))
  return { band: worst(inBand), rest: worst(rest), atCrotch: at(b.crotchY), atSplit: at(b.splitY), atCrest: b.crestY === undefined ? undefined : at(b.crestY) }
}

/** The outline of the skin at height y: the segments the horizontal plane cuts out of the triangles (the trunk's one loop above the split, the left thigh's below it). */
export const loopAt = (b: CrotchBody, y: number): Loop => {
  const left = y < b.splitY
  const segments: [number, number, number, number][] = []
  let minX = Infinity
  let maxX = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  const p = b.positions
  for (const tri of b.triangles) {
    const cuts: [number, number][] = []
    for (let k = 0; k < 3; k++) {
      const a = tri[k]!
      const c = tri[(k + 1) % 3]!
      const ya = p[a * 3 + 1]!
      const yc = p[c * 3 + 1]!
      if ((ya - y) * (yc - y) < 0) {
        const u = (y - ya) / (yc - ya)
        cuts.push([p[a * 3]! + (p[c * 3]! - p[a * 3]!) * u, p[a * 3 + 2]! + (p[c * 3 + 2]! - p[a * 3 + 2]!) * u])
      }
    }
    if (cuts.length !== 2) continue
    const [[x0, z0], [x1, z1]] = cuts as [[number, number], [number, number]]
    if (left && x0 + x1 <= 0) continue
    segments.push([x0, z0, x1, z1])
    minX = Math.min(minX, x0, x1)
    maxX = Math.max(maxX, x0, x1)
    minZ = Math.min(minZ, z0, z1)
    maxZ = Math.max(maxZ, z0, z1)
  }
  return { segments, minX, maxX, minZ, maxZ }
}

/** The azimuth of the outline's front (degrees off straight ahead) where it is a share `f` of the half breadth out from the loop's centre, on the +x side: 0 is a flat front. */
export const azimuthAt = (b: CrotchBody, y: number, f: number): number => {
  const loop = loopAt(b, y)
  const cx = (loop.minX + loop.maxX) / 2
  const target = cx + (f * (loop.maxX - loop.minX)) / 2
  const midZ = (loop.minZ + loop.maxZ) / 2
  let best = NaN
  let bestZ = -Infinity
  for (const [x0, z0, x1, z1] of loop.segments) {
    if ((x0 - target) * (x1 - target) >= 0 || (z0 + z1) / 2 < midZ) continue
    if ((z0 + z1) / 2 > bestZ) {
      bestZ = (z0 + z1) / 2
      best = (Math.atan(Math.abs((z1 - z0) / (x1 - x0))) * 180) / Math.PI
    }
  }
  return best
}

/** The heights from the waist down to the crotch the azimuth is read at: every 5 mm, a hair under each. */
export const azimuthLevels = (b: CrotchBody): number[] => levels(b.crotchY, b.waistY).map((y) => y - NUDGE)

/** The dihedral angle (degrees) of every interior edge of the skin: the angle between the normals of its two triangles; with the edge's end vertices. */
export const dihedrals = (b: CrotchBody): { readonly angle: number; readonly a: number; readonly b: number }[] => {
  const p = b.positions
  const normals = b.triangles.map(([i, j, k]) => {
    const u = [p[j * 3]! - p[i * 3]!, p[j * 3 + 1]! - p[i * 3 + 1]!, p[j * 3 + 2]! - p[i * 3 + 2]!]
    const w = [p[k * 3]! - p[i * 3]!, p[k * 3 + 1]! - p[i * 3 + 1]!, p[k * 3 + 2]! - p[i * 3 + 2]!]
    const n = [u[1]! * w[2]! - u[2]! * w[1]!, u[2]! * w[0]! - u[0]! * w[2]!, u[0]! * w[1]! - u[1]! * w[0]!]
    const l = Math.hypot(n[0]!, n[1]!, n[2]!) || 1
    return [n[0]! / l, n[1]! / l, n[2]! / l] as const
  })
  const owner = new Map<number, number>()
  const out: { angle: number; a: number; b: number }[] = []
  const count = p.length / 3
  b.triangles.forEach((tri, t) => {
    for (let k = 0; k < 3; k++) {
      const a = Math.min(tri[k]!, tri[(k + 1) % 3]!)
      const c = Math.max(tri[k]!, tri[(k + 1) % 3]!)
      const key = a * count + c
      const other = owner.get(key)
      if (other === undefined) owner.set(key, t)
      else {
        const [n0, n1] = [normals[other]!, normals[t]!]
        const dot = Math.max(-1, Math.min(1, n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2]))
        out.push({ angle: (Math.acos(dot) * 180) / Math.PI, a, b: c })
      }
    }
  })
  return out
}

/** The saddle region: the vertices closer to the midline than a thigh's half breadth, from 3 cm under the crotch to 3 cm over the split (the ring the two thighs part at: its front midline is the junction's own sharpest point). */
export const inSaddle = (b: CrotchBody, v: number): boolean => Math.abs(b.positions[v * 3]!) < b.thighHalf && b.positions[v * 3 + 1]! >= b.crotchY - 0.03 && b.positions[v * 3 + 1]! <= b.splitY + 0.03

export const dihedralSplit = (b: CrotchBody) => {
  const saddle = { angle: -Infinity, at: [NaN, NaN] as [number, number] }
  const rest = { angle: -Infinity, at: [NaN, NaN] as [number, number] }
  for (const e of dihedrals(b)) {
    const target = inSaddle(b, e.a) && inSaddle(b, e.b) ? saddle : inSaddle(b, e.a) || inSaddle(b, e.b) ? null : rest
    if (target && e.angle > target.angle) {
      target.angle = e.angle
      target.at = [(b.positions[e.a * 3]! + b.positions[e.b * 3]!) / 2, (b.positions[e.a * 3 + 1]! + b.positions[e.b * 3 + 1]!) / 2]
    }
  }
  return { saddle, rest }
}

/** The spans between the rings along each column (3D distances, from the crotch ring up to the top), and the largest ratio between two neighbouring spans of a column. */
export const spacing = (b: CrotchBody) => {
  const p = b.positions
  let ratio = 1
  let where = -1
  let sample: number[] = []
  b.columns.forEach((column, c) => {
    const spans = column.slice(1).map((v, i) => Math.hypot(p[v * 3]! - p[column[i]! * 3]!, p[v * 3 + 1]! - p[column[i]! * 3 + 1]!, p[v * 3 + 2]! - p[column[i]! * 3 + 2]!))
    for (let i = 1; i < spans.length; i++) {
      const r = Math.max(spans[i]! / spans[i - 1]!, spans[i - 1]! / spans[i]!)
      if (r > ratio) {
        ratio = r
        where = c
        sample = spans
      }
    }
  })
  return { ratio, column: where, spans: sample.map((s) => s / CM) }
}

/** The gap between the two thighs (metres) at height y: twice the nearest x of the left thigh's outline. */
export const gapAt = (b: CrotchBody, y: number): number => 2 * loopAt(b, y).minX
