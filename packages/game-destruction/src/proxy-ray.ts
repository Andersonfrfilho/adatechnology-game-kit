import type { ProxyBox } from '@adatechnology/game-contracts'

import type { Quat, Vec3 } from './types'

/** The part a hit on a proxy names: none. */
export const PROXY_PART = ''

/** A point this close (m) to a box's faces is on them, not inside: rounding never lets a step on the face in. */
const EDGE = 1e-9

/** Numbers per placed box: centre (3), half sizes (3), turn (4), all in the world. */
const STRIDE = 10

/** A hosted body's proxy (`DestructibleImpl.proxy`) placed in the world, and the box around all of it. */
export interface PlacedProxy {
  readonly source: readonly ProxyBox[]
  readonly key: readonly number[]
  readonly boxes: Float64Array
  readonly bounds: { readonly min: Vec3; readonly max: Vec3 }
}

/** Where a ray met a proxy: its distance, the thickness of the box it crosses and the face's outward normal in the world. */
export interface ProxyHit {
  t: number
  pathLen: number
  readonly normal: Vec3
}

/** `v` turned by `q` (unit quaternion `[x, y, z, w]`), written into `out`. */
function turnInto(q: ArrayLike<number>, at: number, x: number, y: number, z: number, out: Vec3): Vec3 {
  const qx = q[at]!, qy = q[at + 1]!, qz = q[at + 2]!, qw = q[at + 3]!
  const tx = 2 * (qy * z - qz * y)
  const ty = 2 * (qz * x - qx * z)
  const tz = 2 * (qx * y - qy * x)
  out[0] = x + qw * tx + (qy * tz - qz * ty)
  out[1] = y + qw * ty + (qz * tx - qx * tz)
  out[2] = z + qw * tz + (qx * ty - qy * tx)
  return out
}

const turnScratch: Vec3 = [0, 0, 0]
const turnBack: number[] = [0, 0, 0, 1]

/** The proxy of a body at `position`, turned by `rotation`: each box in the world, and the box around them. */
export function placeProxy(source: readonly ProxyBox[], position: Vec3, rotation: Quat, key: readonly number[]): PlacedProxy {
  const boxes = new Float64Array(source.length * STRIDE)
  const min: Vec3 = [Infinity, Infinity, Infinity]
  const max: Vec3 = [-Infinity, -Infinity, -Infinity]
  const corner: Vec3 = [0, 0, 0]
  for (let i = 0; i < source.length; i++) {
    const box = source[i]!
    const at = i * STRIDE
    turnInto(rotation, 0, box.center[0], box.center[1], box.center[2], corner)
    boxes[at] = position[0] + corner[0]
    boxes[at + 1] = position[1] + corner[1]
    boxes[at + 2] = position[2] + corner[2]
    boxes[at + 3] = box.half[0]
    boxes[at + 4] = box.half[1]
    boxes[at + 5] = box.half[2]
    // the body's turn after the box's own: (rotation · box.rotation)
    const [ax, ay, az, aw] = rotation
    const [bx, by, bz, bw] = box.rotation
    boxes[at + 6] = aw * bx + ax * bw + ay * bz - az * by
    boxes[at + 7] = aw * by - ax * bz + ay * bw + az * bx
    boxes[at + 8] = aw * bz + ax * by - ay * bx + az * bw
    boxes[at + 9] = aw * bw - ax * bx - ay * by - az * bz
    // a unit turn, so its conjugate turns back (`rayProxyInto`)
    const length = Math.hypot(boxes[at + 6]!, boxes[at + 7]!, boxes[at + 8]!, boxes[at + 9]!) || 1
    for (let k = 6; k < 10; k++) boxes[at + k] = boxes[at + k]! / length
    for (let s = 0; s < 8; s++) {
      turnInto(boxes, at + 6, s & 1 ? box.half[0] : -box.half[0], s & 2 ? box.half[1] : -box.half[1], s & 4 ? box.half[2] : -box.half[2], corner)
      for (let k = 0; k < 3; k++) {
        const value = boxes[at + k]! + corner[k]!
        if (value < min[k]!) min[k] = value
        if (value > max[k]!) max[k] = value
      }
    }
  }
  return { source, key, boxes, bounds: { min, max } }
}

/**
 * The first box of `proxy` the ray from `origin` along unit `d` enters within `maxDist`, into `hit`. A ray that starts inside a box meets none of the proxy:
 * what is inside the body (smoke in its cabin, a fire in its engine) is let out, as a step that starts in a solid is (`worldAirSolids`).
 * Answers whether a box was met.
 */
export function rayProxyInto(proxy: PlacedProxy, origin: Vec3, d: Vec3, maxDist: number, hit: ProxyHit): boolean {
  const boxes = proxy.boxes
  const count = boxes.length / STRIDE
  let nearest = Infinity
  for (let i = 0; i < count; i++) {
    const at = i * STRIDE
    turnBack[0] = -boxes[at + 6]!
    turnBack[1] = -boxes[at + 7]!
    turnBack[2] = -boxes[at + 8]!
    turnBack[3] = boxes[at + 9]!
    const local = turnInto(turnBack, 0, origin[0] - boxes[at]!, origin[1] - boxes[at + 1]!, origin[2] - boxes[at + 2]!, turnScratch)
    const ox = local[0], oy = local[1], oz = local[2]
    const hx = boxes[at + 3]!, hy = boxes[at + 4]!, hz = boxes[at + 5]!
    if (Math.abs(ox) < hx - EDGE && Math.abs(oy) < hy - EDGE && Math.abs(oz) < hz - EDGE) return false
    const dl = turnInto(turnBack, 0, d[0], d[1], d[2], turnScratch)
    let t0 = -Infinity
    let t1 = Infinity
    let axis = -1
    let sign = 0
    for (let k = 0; k < 3; k++) {
      const o = k === 0 ? ox : k === 1 ? oy : oz
      const h = k === 0 ? hx : k === 1 ? hy : hz
      const dk = dl[k]!
      if (dk === 0) {
        // along a face (or outside it) a ray never enters: it slides past
        if (Math.abs(o) >= h - EDGE) {
          t0 = Infinity
          break
        }
        continue
      }
      const near = ((dk > 0 ? -h : h) - o) / dk
      const far = ((dk > 0 ? h : -h) - o) / dk
      if (near > t0) {
        t0 = near
        axis = k
        sign = dk > 0 ? -1 : 1
      }
      if (far < t1) t1 = far
    }
    if (axis < 0) continue
    // a ray from on a face (within `EDGE`, not inside) meets it where it starts, if it goes in: one leaving the face meets nothing
    if (!(t0 > 0)) t0 = 0
    if (!(t1 > t0 + EDGE)) continue
    if (t0 > maxDist || t0 >= nearest) continue
    nearest = t0
    hit.t = t0
    hit.pathLen = t1 - t0
    turnInto(boxes, at + 6, axis === 0 ? sign : 0, axis === 1 ? sign : 0, axis === 2 ? sign : 0, hit.normal)
  }
  return nearest !== Infinity
}
