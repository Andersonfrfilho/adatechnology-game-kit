/**
 * The vertex loops of `kit.impact`, pure over typed arrays: no three.js, no allocation in a loop, so the same bytes come out on the main thread (a bullet, a
 * crash) and in a worker (a blast, `destructible/blast-shape.ts`, CLAUDE.md §14). The arithmetic and its order are those of the Vector3 and Matrix4 operations
 * the loop was written with (`applyMatrix4`, `addScaledVector`, `setLength`): changing one changes the bytes of every dented car.
 */

/** The dent of one impact in the vehicle's space: point, direction into the body, radius, depth, ripple phase, the body centre it never crosses, and the cabin the body does not enter. */
export type DentSpec = {
  readonly px: number
  readonly py: number
  readonly pz: number
  readonly dx: number
  readonly dy: number
  readonly dz: number
  readonly R: number
  readonly depth: number
  readonly ph: number
  readonly cx: number
  readonly cy: number
  readonly cz: number
  /** The deepest a vertex goes from where it started. */
  readonly maxD: number
  /** The outer face of the cabin's liner (`meta.cabin`), or null. */
  readonly cab: { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number; readonly z: number } | null
}

/**
 * Dents the vertices of one mesh in place, those within `reach2` (squared, in the mesh's own space) of `local` (the impact point in that space): each goes through `rel`
 * (mesh to vehicle), is pushed along the dent field and goes back through `irel`. `p0` holds the vertices as they started (a vertex never goes more than `maxD` from it).
 * Answers whether any moved.
 */
export function dentVertices(arr: Float32Array, p0: ArrayLike<number>, count: number, rel: ArrayLike<number>, irel: ArrayLike<number>, lx: number, ly: number, lz: number, reach2: number, s: DentSpec): boolean {
  const { px, py, pz, dx: ddx, dy: ddy, dz: ddz, R, depth, ph, cx, cy, cz, maxD, cab } = s
  const e0 = rel[0]!, e1 = rel[1]!, e2 = rel[2]!, e3 = rel[3]!, e4 = rel[4]!, e5 = rel[5]!, e6 = rel[6]!, e7 = rel[7]!
  const e8 = rel[8]!, e9 = rel[9]!, e10 = rel[10]!, e11 = rel[11]!, e12 = rel[12]!, e13 = rel[13]!, e14 = rel[14]!, e15 = rel[15]!
  const i0 = irel[0]!, i1 = irel[1]!, i2 = irel[2]!, i3 = irel[3]!, i4 = irel[4]!, i5 = irel[5]!, i6 = irel[6]!, i7 = irel[7]!
  const i8 = irel[8]!, i9 = irel[9]!, i10 = irel[10]!, i11 = irel[11]!, i12 = irel[12]!, i13 = irel[13]!, i14 = irel[14]!, i15 = irel[15]!
  let changed = false
  for (let i = 0; i < count; i++) {
    const ax = arr[3 * i]! - lx
    const ay = arr[3 * i + 1]! - ly
    const az = arr[3 * i + 2]! - lz
    if (ax * ax + ay * ay + az * az >= reach2) continue
    // v = rel * vertex
    let x = arr[3 * i]!
    let y = arr[3 * i + 1]!
    let z = arr[3 * i + 2]!
    let w = 1 / (e3 * x + e7 * y + e11 * z + e15)
    let vx = (e0 * x + e4 * y + e8 * z + e12) * w
    let vy = (e1 * x + e5 * y + e9 * z + e13) * w
    let vz = (e2 * x + e6 * y + e10 * z + e14) * w
    // the dent field at v
    const qx = vx - px
    const qy = vy - py
    const qz = vz - pz
    const d = Math.sqrt(qx * qx + qy * qy + qz * qz)
    if (d >= R) continue
    const t = 1 - d / R
    const f = t * t * (3 - 2 * t)
    const a0 = depth * f + 0.015 * f * Math.sin(vx * 2.1 + vz * 1.7 + ph) * Math.cos(vy * 1.9)
    const lim = -((vx - cx) * ddx + (vy - cy) * ddy + (vz - cz) * ddz) - 0.03
    const a = Math.max(0, Math.min(a0, lim))
    if (a <= 0) continue
    vx += ddx * a
    vy += ddy * a
    vz += ddz * a
    // v0 = rel * rest vertex
    x = p0[3 * i]!
    y = p0[3 * i + 1]!
    z = p0[3 * i + 2]!
    w = 1 / (e3 * x + e7 * y + e11 * z + e15)
    const v0x = (e0 * x + e4 * y + e8 * z + e12) * w
    const v0y = (e1 * x + e5 * y + e9 * z + e13) * w
    const v0z = (e2 * x + e6 * y + e10 * z + e14) * w
    let wx = vx - v0x
    let wy = vy - v0y
    let wz = vz - v0z
    const len = Math.sqrt(wx * wx + wy * wy + wz * wz)
    if (len > maxD) {
      // w.setLength(maxD): normalise (divideScalar is a multiply by the inverse), then scale
      const inv = 1 / (Math.sqrt(wx * wx + wy * wy + wz * wz) || 1)
      wx *= inv
      wy *= inv
      wz *= inv
      wx *= maxD
      wy *= maxD
      wz *= maxD
      vx = v0x + wx
      vy = v0y + wy
      vz = v0z + wz
    }
    /* the bodywork does not enter the cabin: it stops at the outer face of the liner (meta.cabin) */
    if (cab && v0x > cab.x0 && v0x < cab.x1 && v0y > cab.y0 && v0y < cab.y1 && Math.abs(v0z) >= cab.z && Math.abs(vz) < cab.z) vz = (v0z > 0 ? 1 : -1) * cab.z
    // back to the mesh's space
    w = 1 / (i3 * vx + i7 * vy + i11 * vz + i15)
    const ox = (i0 * vx + i4 * vy + i8 * vz + i12) * w
    const oy = (i1 * vx + i5 * vy + i9 * vz + i13) * w
    const oz = (i2 * vx + i6 * vy + i10 * vz + i14) * w
    arr[3 * i] = ox
    arr[3 * i + 1] = oy
    arr[3 * i + 2] = oz
    changed = true
  }
  return changed
}

/**
 * The bounds three.js keeps of a position array, in two passes: the box (`out` 0-5: min x y z, max x y z) and the sphere round its centre (`out` 6-8 the centre,
 * 9 the radius). `count` is the number of vertices.
 */
export function positionBounds(arr: ArrayLike<number>, count: number, out: Float64Array): void {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity
  for (let i = 0; i < count * 3; i += 3) {
    const x = arr[i]!, y = arr[i + 1]!, z = arr[i + 2]!
    if (x < x0) x0 = x
    if (y < y0) y0 = y
    if (z < z0) z0 = z
    if (x > x1) x1 = x
    if (y > y1) y1 = y
    if (z > z1) z1 = z
  }
  const cx = (x0 + x1) * 0.5, cy = (y0 + y1) * 0.5, cz = (z0 + z1) * 0.5
  let far2 = 0
  for (let i = 0; i < count * 3; i += 3) {
    const dx = cx - arr[i]!, dy = cy - arr[i + 1]!, dz = cz - arr[i + 2]!
    far2 = Math.max(far2, dx * dx + dy * dy + dz * dz)
  }
  out[0] = x0
  out[1] = y0
  out[2] = z0
  out[3] = x1
  out[4] = y1
  out[5] = z1
  out[6] = cx
  out[7] = cy
  out[8] = cz
  out[9] = Math.sqrt(far2)
}

/** What a blast's frame hands `kit.impact` (`options.later`) instead of the dent's loops and the marks: where the dent's numbers go, and where the work on the surface is queued. */
export type ImpactLater = {
  /** The dent, as `dentVertices` takes it: the body is dented later, in `destructible/blast-shape.ts`. */
  dent(spec: DentSpec): void
  /** The stain and scratches on the surface the impact found (`findSurface` and what it leaves), to run in a later step. */
  surface(run: () => void): void
}
