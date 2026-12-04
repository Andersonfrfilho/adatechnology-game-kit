import type { Matrix4, Mesh, Object3D } from '../three-types'

/** The box of a tow hitch (m, x along the vehicle, y up, z across): the receiver, the swan neck and the ball the visual draws around its middle. */
export const HITCH_SIZE: readonly [number, number, number] = [0.22, 0.17, 0.1]
/** The receiver's top, below the hitch's middle (m): it runs under the rear skirt, forward to where it is bolted. */
const RECEIVER_TOP = -0.032
/** The receiver's stretch along x around the hitch's middle (m). */
const RECEIVER_SPAN: readonly [number, number] = [-0.05, 0.11]
/** How far forward of the hitch's middle the neck, the collar and the ball reach (m): all of them stand behind the rearmost part of the body. */
const RISER_FRONT = -0.018
/** The hitch's height around its middle (m): the receiver's bottom to the ball's top. */
const HEIGHT_SPAN: readonly [number, number] = [-0.065, 0.082]
/** Kept between the hitch and the body (m). */
const BODY_GAP = 0.006
/** The seat is settled again this many times at most: the rear is read at the hitch's height, and the height at the rear. */
const SETTLE_ROUNDS = 6
/** The hitch's middle sits at most this behind the vehicle's rear measure (m): further forward, what stands at its height is an axle under the middle. */
const TAIL_REACH = 0.01

export interface HitchSeat {
  readonly center: readonly [number, number, number]
}

export interface HitchSeatParams {
  /** The vehicle, drawn. */
  readonly vehicle: Object3D
  /** From the world into the vehicle's own space. */
  readonly inverse: Matrix4
  /** The height the search starts from (m): the hitch's middle by the vehicle's measures. */
  readonly height: number
  /** The vehicle's rear by its measures (m, along x). */
  readonly rear: number
}

type Point = [number, number, number]

/** The part of a polygon on one side of an axis-aligned plane (Sutherland–Hodgman). */
function clipped(polygon: Point[], axis: 0 | 1 | 2, value: number, keepBelow: boolean): Point[] {
  const inside = (p: Point): boolean => (keepBelow ? p[axis] <= value : p[axis] >= value)
  const out: Point[] = []
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]!
    const b = polygon[(i + 1) % polygon.length]!
    if (inside(a)) out.push(a)
    if (inside(a) !== inside(b)) {
      const t = (value - a[axis]) / (b[axis] - a[axis])
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t])
    }
  }
  return out
}

/** The triangles of the drawn body (every visible mesh but decals), in the vehicle's own space, that reach the strip across its middle. */
function bodyTriangles(vehicle: Object3D, inverse: Matrix4): Point[][] {
  const half = HITCH_SIZE[2] / 2 + BODY_GAP
  const triangles: Point[][] = []
  vehicle.traverse((node) => {
    const mesh = node as Mesh
    if (!mesh.isMesh || !mesh.visible || mesh.userData.decal || !mesh.geometry) return
    const position = mesh.geometry.getAttribute('position')
    // a piece a blast emptied (its geometry handed to the fragments) draws nothing
    if (!position) return
    const index = mesh.geometry.getIndex()
    const toVehicle = inverse.clone().multiply(mesh.matrixWorld).elements
    const count = index ? index.count : position.count
    const at = (k: number): Point => {
      const v = index ? index.getX(k) : k
      const x = position.getX(v), y = position.getY(v), z = position.getZ(v)
      const e = toVehicle
      const w = e[3]! * x + e[7]! * y + e[11]! * z + e[15]!
      return [(e[0]! * x + e[4]! * y + e[8]! * z + e[12]!) / w, (e[1]! * x + e[5]! * y + e[9]! * z + e[13]!) / w, (e[2]! * x + e[6]! * y + e[10]! * z + e[14]!) / w]
    }
    for (let t = 0; t + 2 < count; t += 3) {
      const triangle: Point[] = [at(t), at(t + 1), at(t + 2)]
      if (triangle.every((p) => p[2] > half) || triangle.every((p) => p[2] < -half)) continue
      triangles.push(triangle)
    }
  })
  return triangles
}

/** The polygon of a triangle inside the strip across the middle, between `x` (along) and `y` (up) when given. */
function inside(triangle: Point[], x?: readonly [number, number], y?: readonly [number, number]): Point[] {
  const half = HITCH_SIZE[2] / 2 + BODY_GAP
  let polygon = clipped(clipped(triangle, 2, half, true), 2, -half, false)
  if (x) polygon = clipped(clipped(polygon, 0, x[1], true), 0, x[0], false)
  if (y) polygon = clipped(clipped(polygon, 1, y[1], true), 1, y[0], false)
  return polygon
}

/** The least coordinate (`axis`) of the body inside the strip and the given stretches. */
function leastIn(triangles: Point[][], axis: 0 | 1, x?: readonly [number, number], y?: readonly [number, number]): number {
  let least = Infinity
  for (const triangle of triangles) for (const p of inside(triangle, x, y)) if (p[axis] < least) least = p[axis]
  return least
}

/**
 * Where a tow hitch sits, from the drawn body across the middle of the vehicle: its neck and ball just behind the rearmost part of the body at the
 * hitch's height (the bumper, its skirt, a step) and never forward of the vehicle's rear measure, its receiver just under what it runs beneath.
 * Undefined when nothing is drawn across the middle (the caller places it from the vehicle's measures).
 */
export function hitchSeatOf({ vehicle, inverse, height, rear: tail }: HitchSeatParams): HitchSeat | undefined {
  const triangles = bodyTriangles(vehicle, inverse)
  if (!triangles.length) return undefined
  let y = height
  let x = Infinity
  for (let round = 0; round < SETTLE_ROUNDS; round++) {
    const rear = leastIn(triangles, 0, undefined, [y + HEIGHT_SPAN[0] - BODY_GAP, y + HEIGHT_SPAN[1] + BODY_GAP])
    const nextX = Math.min(rear - RISER_FRONT - BODY_GAP, tail + TAIL_REACH)
    const under = leastIn(triangles, 1, [nextX + RECEIVER_SPAN[0], nextX + RECEIVER_SPAN[1]])
    const nextY = Number.isFinite(under) ? under - BODY_GAP - RECEIVER_TOP : height
    const settled = Math.abs(nextX - x) < 1e-4 && Math.abs(nextY - y) < 1e-4
    x = nextX
    y = nextY
    if (settled) break
  }
  return { center: [x, y, 0] }
}
