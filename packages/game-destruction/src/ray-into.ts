import { sidesOf } from './math'
import type { PartShape, Quat, Vec3 } from './types'

const EPS = 1e-9

/**
 * `rayShape` and `rotateVec` of `math.ts` that write into what the caller keeps, for the world's ray (`raycast`), which the air asks once per puff of smoke per
 * frame. The same arithmetic in the same order, so the same numbers: only where they go changes. The ray needs the entry only: `t0`, `t1` and the entry normal.
 */
export interface ShapeRayInto {
  t0: number
  t1: number
  readonly n0: [number, number, number]
}

/** `rotateVec(q, v)` into `out` (which may be `v`). */
export const rotateVecInto = (q: Quat, v: Vec3, out: [number, number, number]): [number, number, number] => {
  const qx = q[0], qy = q[1], qz = q[2], qw = q[3]
  const tx = 2 * (qy * v[2] - qz * v[1])
  const ty = 2 * (qz * v[0] - qx * v[2])
  const tz = 2 * (qx * v[1] - qy * v[0])
  const x = v[0] + qw * tx + (qy * tz - qz * ty)
  const y = v[1] + qw * ty + (qz * tx - qx * tz)
  const z = v[2] + qw * tz + (qx * ty - qy * tx)
  out[0] = x
  out[1] = y
  out[2] = z
  return out
}

/** `vec.normalize([x, y, z], fallback)` into `out`. */
const normalizeInto = (x: number, y: number, z: number, out: [number, number, number], fx: number, fy: number, fz: number): void => {
  const l = Math.sqrt(x * x + y * y + z * z)
  if (l < EPS) {
    out[0] = fx
    out[1] = fy
    out[2] = fz
    return
  }
  out[0] = x / l
  out[1] = y / l
  out[2] = z / l
}

const boxInto = (size: Vec3, o: Vec3, d: Vec3, out: ShapeRayInto): boolean => {
  let tmin = -Infinity, tmax = Infinity
  let a0 = 0, s0 = 1
  for (let i = 0; i < 3; i++) {
    const h = size[i]! / 2
    if (Math.abs(d[i]!) < EPS) {
      if (Math.abs(o[i]!) > h) return false
      continue
    }
    let ta = (-h - o[i]!) / d[i]!
    let tb = (h - o[i]!) / d[i]!
    let sa = -1
    if (ta > tb) {
      const t = ta
      ta = tb
      tb = t
      sa = 1
    }
    if (ta > tmin) {
      tmin = ta
      a0 = i
      s0 = sa
    }
    if (tb < tmax) tmax = tb
    if (tmin > tmax) return false
  }
  if (tmax < 0 || !Number.isFinite(tmin) || !Number.isFinite(tmax)) return false
  out.t0 = tmin
  out.t1 = tmax
  out.n0[0] = 0
  out.n0[1] = 0
  out.n0[2] = 0
  out.n0[a0] = s0
  return true
}

const sphereInto = (radius: number, o: Vec3, d: Vec3, out: ShapeRayInto): boolean => {
  const b = o[0] * d[0] + o[1] * d[1] + o[2] * d[2]
  const a = d[0] * d[0] + d[1] * d[1] + d[2] * d[2]
  const c = o[0] * o[0] + o[1] * o[1] + o[2] * o[2] - radius * radius
  const disc = b * b - a * c
  if (disc < 0) return false
  const sq = Math.sqrt(disc)
  const t0 = (-b - sq) / a
  const t1 = (-b + sq) / a
  if (t1 < 0) return false
  out.t0 = t0
  out.t1 = t1
  normalizeInto(o[0] + d[0] * t0, o[1] + d[1] * t0, o[2] + d[2] * t0, out.n0, 0, 1, 0)
  return true
}

const cylinderInto = (radius: number, height: number, o: Vec3, d: Vec3, out: ShapeRayInto): boolean => {
  const hh = height / 2
  const a = d[0] * d[0] + d[2] * d[2]
  const c = o[0] * o[0] + o[2] * o[2] - radius * radius
  let tA = -Infinity, tB = Infinity
  if (a > EPS) {
    const b = o[0] * d[0] + o[2] * d[2]
    const disc = b * b - a * c
    if (disc < 0) return false
    const sq = Math.sqrt(disc)
    tA = (-b - sq) / a
    tB = (-b + sq) / a
  } else if (c > 0) return false
  let yA = -Infinity, yB = Infinity
  if (Math.abs(d[1]) > EPS) {
    yA = (-hh - o[1]) / d[1]
    yB = (hh - o[1]) / d[1]
    if (yA > yB) {
      const t = yA
      yA = yB
      yB = t
    }
  } else if (Math.abs(o[1]) > hh) return false
  const t0 = Math.max(tA, yA)
  const t1 = Math.min(tB, yB)
  if (t0 > t1 || t1 < 0 || !Number.isFinite(t0) || !Number.isFinite(t1)) return false
  out.t0 = t0
  out.t1 = t1
  if (tA >= yA) normalizeInto(o[0] + d[0] * t0, 0, o[2] + d[2] * t0, out.n0, 1, 0, 0)
  else {
    out.n0[0] = 0
    out.n0[1] = d[1] > 0 ? -1 : 1
    out.n0[2] = 0
  }
  return true
}

const prismInto = (outline: Extract<PartShape, { kind: 'prism' }>['outline'], height: number, o: Vec3, d: Vec3, out: ShapeRayInto): boolean => {
  const hh = height / 2
  let tmin = -Infinity, tmax = Infinity
  let nx = 0, ny = 0, nz = 0
  if (Math.abs(d[1]) < EPS) {
    if (Math.abs(o[1]) > hh) return false
  } else {
    const ta = (-hh - o[1]) / d[1], tb = (hh - o[1]) / d[1]
    tmin = Math.min(ta, tb)
    tmax = Math.max(ta, tb)
    ny = d[1] > 0 ? -1 : 1
  }
  for (const side of sidesOf(outline)) {
    const towards = side.nx * d[0] + side.nz * d[2]
    const room = side.c - (side.nx * o[0] + side.nz * o[2])
    if (Math.abs(towards) < EPS) {
      if (room < 0) return false
      continue
    }
    const t = room / towards
    if (towards < 0) {
      if (t > tmin) {
        tmin = t
        nx = side.nx
        ny = 0
        nz = side.nz
      }
    } else if (t < tmax) tmax = t
    if (tmin > tmax) return false
  }
  if (tmax < 0 || !Number.isFinite(tmin) || !Number.isFinite(tmax)) return false
  out.t0 = tmin
  out.t1 = tmax
  out.n0[0] = nx
  out.n0[1] = ny
  out.n0[2] = nz
  return true
}

/** `rayShape(s, o, d)` into `out`: false where it answers null. */
export const rayShapeInto = (s: PartShape, o: Vec3, d: Vec3, out: ShapeRayInto): boolean => {
  if (s.kind === 'box') return boxInto(s.size, o, d, out)
  if (s.kind === 'sphere') return sphereInto(s.radius, o, d, out)
  if (s.kind === 'prism') return prismInto(s.outline, s.height, o, d, out)
  return cylinderInto(s.radius, s.height, o, d, out)
}
