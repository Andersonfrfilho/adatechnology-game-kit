/**
 * BodyParts3D 3.0 (2011) and 4.0 (2013) are two meshings of the same body, not in the same place: the 3.0 mandible stands about 14 mm higher than the 4.0 one and a little
 * smaller. A piece that only 3.0 has (the latissimus dorsi, the rectus abdominis, the masseter, the temporalis) is brought into 4.0 by the similarity (scale, rotation,
 * translation) that best takes the bones both releases have, near it, from 3.0 to 4.0: Horn's closed form (1987, "Closed-form solution of absolute orientation using unit
 * quaternions", J Opt Soc Am A 4(4):629-642) on the bones' surface centroids, which do not depend on how finely each release meshed them.
 */
import type { V3 } from './math.ts'
import type { ObjMesh } from './obj.ts'

/** The centroid of a mesh's surface (each triangle by its area). */
export const surfaceCentroid = (mesh: Pick<ObjMesh, 'positions' | 'indices'>): V3 => {
  const p = mesh.positions
  let area = 0
  let x = 0
  let y = 0
  let z = 0
  for (let k = 0; k < mesh.indices.length; k += 3) {
    const a = mesh.indices[k]! * 3
    const b = mesh.indices[k + 1]! * 3
    const c = mesh.indices[k + 2]! * 3
    const ux = p[b]! - p[a]!
    const uy = p[b + 1]! - p[a + 1]!
    const uz = p[b + 2]! - p[a + 2]!
    const vx = p[c]! - p[a]!
    const vy = p[c + 1]! - p[a + 1]!
    const vz = p[c + 2]! - p[a + 2]!
    const nx = uy * vz - uz * vy
    const ny = uz * vx - ux * vz
    const nz = ux * vy - uy * vx
    const w = Math.sqrt(nx * nx + ny * ny + nz * nz) / 2
    area += w
    x += (w * (p[a]! + p[b]! + p[c]!)) / 3
    y += (w * (p[a + 1]! + p[b + 1]! + p[c + 1]!)) / 3
    z += (w * (p[a + 2]! + p[b + 2]! + p[c + 2]!)) / 3
  }
  if (area === 0) throw new Error('surfaceCentroid: a mesh with no area')
  return [x / area, y / area, z / area]
}

export type Similarity = {
  readonly scale: number
  /** Row-major 3 x 3 rotation. */
  readonly rotation: readonly number[]
  readonly translation: V3
  /** Root mean square distance, after the fit, between the taken points and their targets (metres). */
  readonly rms: number
  apply(p: V3): V3
}

/** The largest eigenvector of a symmetric 4 x 4 matrix (cyclic Jacobi). */
const topEigenvector = (n: number[][]): number[] => {
  const a = n.map((row) => [...row])
  const v: number[][] = [0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((j) => (i === j ? 1 : 0)))
  for (let sweep = 0; sweep < 64; sweep++) {
    let off = 0
    for (let p = 0; p < 4; p++) for (let q = p + 1; q < 4; q++) off += a[p]![q]! ** 2
    if (off < 1e-30) break
    for (let p = 0; p < 4; p++) {
      for (let q = p + 1; q < 4; q++) {
        if (Math.abs(a[p]![q]!) < 1e-300) continue
        const theta = (a[q]![q]! - a[p]![p]!) / (2 * a[p]![q]!)
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1))
        const c = 1 / Math.sqrt(t * t + 1)
        const s = t * c
        for (let k = 0; k < 4; k++) {
          const akp = a[k]![p]!
          const akq = a[k]![q]!
          a[k]![p] = c * akp - s * akq
          a[k]![q] = s * akp + c * akq
        }
        for (let k = 0; k < 4; k++) {
          const apk = a[p]![k]!
          const aqk = a[q]![k]!
          a[p]![k] = c * apk - s * aqk
          a[q]![k] = s * apk + c * aqk
        }
        for (let k = 0; k < 4; k++) {
          const vkp = v[k]![p]!
          const vkq = v[k]![q]!
          v[k]![p] = c * vkp - s * vkq
          v[k]![q] = s * vkp + c * vkq
        }
      }
    }
  }
  let best = 0
  for (let i = 1; i < 4; i++) if (a[i]![i]! > a[best]![best]!) best = i
  return [0, 1, 2, 3].map((k) => v[k]![best]!)
}

/** The similarity taking each point of `from` nearest to the same point of `to` (at least three points, not on one line). */
export const fitSimilarity = (from: readonly V3[], to: readonly V3[]): Similarity => {
  if (from.length !== to.length || from.length < 3) throw new Error('fitSimilarity: at least three matched points')
  const mean = (points: readonly V3[]): V3 => [0, 1, 2].map((k) => points.reduce((sum, p) => sum + p[k]!, 0) / points.length) as unknown as V3
  const ca = mean(from)
  const cb = mean(to)
  const a = from.map((p): V3 => [p[0] - ca[0], p[1] - ca[1], p[2] - ca[2]])
  const b = to.map((p): V3 => [p[0] - cb[0], p[1] - cb[1], p[2] - cb[2]])
  const s = (i: number, j: number): number => a.reduce((sum, p, k) => sum + p[i]! * b[k]![j]!, 0)
  const [sxx, sxy, sxz, syx, syy, syz, szx, szy, szz] = [s(0, 0), s(0, 1), s(0, 2), s(1, 0), s(1, 1), s(1, 2), s(2, 0), s(2, 1), s(2, 2)]
  const n = [
    [sxx + syy + szz, syz - szy, szx - sxz, sxy - syx],
    [syz - szy, sxx - syy - szz, sxy + syx, szx + sxz],
    [szx - sxz, sxy + syx, -sxx + syy - szz, syz + szy],
    [sxy - syx, szx + sxz, syz + szy, -sxx - syy + szz],
  ]
  const [w, x, y, z] = topEigenvector(n) as [number, number, number, number]
  const rotation = [
    w * w + x * x - y * y - z * z, 2 * (x * y - w * z), 2 * (x * z + w * y),
    2 * (x * y + w * z), w * w - x * x + y * y - z * z, 2 * (y * z - w * x),
    2 * (x * z - w * y), 2 * (y * z + w * x), w * w - x * x - y * y + z * z,
  ]
  const squared = (points: readonly V3[]): number => points.reduce((sum, p) => sum + p[0] * p[0] + p[1] * p[1] + p[2] * p[2], 0)
  const scale = Math.sqrt(squared(b) / squared(a))
  const turn = (p: V3): V3 => [rotation[0]! * p[0] + rotation[1]! * p[1] + rotation[2]! * p[2], rotation[3]! * p[0] + rotation[4]! * p[1] + rotation[5]! * p[2], rotation[6]! * p[0] + rotation[7]! * p[1] + rotation[8]! * p[2]]
  const rc = turn(ca)
  const translation: V3 = [cb[0] - scale * rc[0], cb[1] - scale * rc[1], cb[2] - scale * rc[2]]
  const apply = (p: V3): V3 => {
    const r = turn(p)
    return [scale * r[0] + translation[0], scale * r[1] + translation[1], scale * r[2] + translation[2]]
  }
  const rms = Math.sqrt(from.reduce((sum, p, k) => {
    const q = apply(p)
    const t = to[k]!
    return sum + (q[0] - t[0]) ** 2 + (q[1] - t[1]) ** 2 + (q[2] - t[2]) ** 2
  }, 0) / from.length)
  return { scale, rotation, translation, rms, apply }
}
