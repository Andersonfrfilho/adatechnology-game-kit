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
  /** Whether what the receiver runs under lies flat over at least a centimetre of it, so it can be bolted there; false when the lowest thing over it is an edge (a hanging plate, thin or not) or when it would cross the body. */
  readonly held: boolean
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

/** How far the receiver reaches across, each side of the middle (m): the drawn receiver's half-width, the strip it is seated under. */
const RECEIVER_HALF_WIDTH = 0.022
/** Past the vehicle's rear measure, what lies further forward than this never decides the seat (m): the rear is capped at the measure, the receiver reaches 11 cm. */
const FORWARD_REACH = 0.2

/** How far above the lowest thing over the receiver the face it is bolted under may lie (m): an edge hanging lower than that leaves it unheld. */
const HELD_REACH = 0.015
/** A face lies flat when its normal points this much up or down (either way: a double-sided plane may be wound upward). */
const LYING_FLAT = 0.5
/** How long a stretch along the receiver the flat face it is bolted under must cover (m): a hanging plate's bottom, a few millimetres thick, does not hold it. */
const HELD_LENGTH = 0.01

/** Whether a triangle lies flat, facing up or down. */
function liesFlat([a, b, c]: Point[]): boolean {
  const ux = b![0] - a![0], uy = b![1] - a![1], uz = b![2] - a![2]
  const vx = c![0] - a![0], vy = c![1] - a![1], vz = c![2] - a![2]
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
  const length = Math.hypot(nx, ny, nz)
  return length > 0 && Math.abs(ny) / length > LYING_FLAT
}

/** Whether a node and every one of its ancestors up to the vehicle are drawn. */
function isDrawn(node: Object3D, vehicle: Object3D): boolean {
  for (let at: Object3D | null = node; at && at !== vehicle; at = at.parent) if (!at.visible) return false
  return vehicle.visible
}

/** The triangles of the drawn body (every visible mesh but decals), in the vehicle's own space, that reach the strip across its middle near its rear. */
function bodyTriangles(vehicle: Object3D, inverse: Matrix4, rear: number): Point[][] {
  const half = HITCH_SIZE[2] / 2 + BODY_GAP
  const front = rear + FORWARD_REACH
  const triangles: Point[][] = []
  const toVehicle = inverse.clone()
  vehicle.traverse((node) => {
    const mesh = node as Mesh
    if (!mesh.isMesh || mesh.userData.decal || !mesh.geometry || !isDrawn(mesh, vehicle)) return
    const position = mesh.geometry.getAttribute('position')
    // a piece a blast emptied (its geometry handed to the fragments) draws nothing
    if (!position) return
    const e = toVehicle.copy(inverse).multiply(mesh.matrixWorld).elements
    const count = position.count
    const xs = new Float32Array(count)
    const ys = new Float32Array(count)
    const zs = new Float32Array(count)
    let reaches = false
    for (let v = 0; v < count; v++) {
      const x = position.getX(v), y = position.getY(v), z = position.getZ(v)
      const w = e[3]! * x + e[7]! * y + e[11]! * z + e[15]!
      xs[v] = (e[0]! * x + e[4]! * y + e[8]! * z + e[12]!) / w
      ys[v] = (e[1]! * x + e[5]! * y + e[9]! * z + e[13]!) / w
      zs[v] = (e[2]! * x + e[6]! * y + e[10]! * z + e[14]!) / w
      if (xs[v]! <= front) reaches = true
    }
    if (!reaches) return
    const index = mesh.geometry.getIndex()
    const corners = index ? index.count : count
    for (let t = 0; t + 2 < corners; t += 3) {
      const a = index ? index.getX(t) : t, b = index ? index.getX(t + 1) : t + 1, c = index ? index.getX(t + 2) : t + 2
      if (xs[a]! > front && xs[b]! > front && xs[c]! > front) continue
      if ((zs[a]! > half && zs[b]! > half && zs[c]! > half) || (zs[a]! < -half && zs[b]! < -half && zs[c]! < -half)) continue
      triangles.push([[xs[a]!, ys[a]!, zs[a]!], [xs[b]!, ys[b]!, zs[b]!], [xs[c]!, ys[c]!, zs[c]!]])
    }
  })
  return triangles
}

/** The polygon of a triangle inside the strip across the middle (`half` each side), between `x` (along) and `y` (up) when given. */
function inside(triangle: Point[], { half, x, y }: { half: number; x?: readonly [number, number]; y?: readonly [number, number] }): Point[] {
  let polygon = clipped(clipped(triangle, 2, half, true), 2, -half, false)
  if (x && polygon.length) polygon = clipped(clipped(polygon, 0, x[1], true), 0, x[0], false)
  if (y && polygon.length) polygon = clipped(clipped(polygon, 1, y[1], true), 1, y[0], false)
  return polygon
}

/** The least coordinate (`axis`) of the body inside the strip (`half` each side) and the given stretches. */
function leastIn(triangles: Point[][], { axis, half, x, y }: { axis: 0 | 1; half: number; x?: readonly [number, number]; y?: readonly [number, number] }): number {
  let least = Infinity
  for (const triangle of triangles) for (const p of inside(triangle, { half, x, y })) if (p[axis] < least) least = p[axis]
  return least
}

/**
 * Where a tow hitch sits, from the drawn body across the middle of the vehicle: its neck and ball just behind the rearmost part of the body at the
 * hitch's height (the bumper, its skirt, a step) and never forward of the vehicle's rear measure, its receiver just under what it runs beneath.
 * Undefined when nothing is drawn across the middle (the caller places it from the vehicle's measures).
 */
export function hitchSeatOf({ vehicle, inverse, height, rear: tail }: HitchSeatParams): HitchSeat | undefined {
  const triangles = bodyTriangles(vehicle, inverse, tail)
  if (!triangles.length) return undefined
  const hitchHalf = HITCH_SIZE[2] / 2 + BODY_GAP
  // the receiver is seated under what is over it, in its own width: something beside it (a plate's edge, a step's corner) does not hold it
  const receiverHalf = RECEIVER_HALF_WIDTH + BODY_GAP
  const rearAt = (y: number): number => {
    const rear = leastIn(triangles, { axis: 0, half: hitchHalf, y: [y + HEIGHT_SPAN[0] - BODY_GAP, y + HEIGHT_SPAN[1] + BODY_GAP] })
    return Math.min(rear - RISER_FRONT - BODY_GAP, tail + TAIL_REACH)
  }
  let y = height
  let x = Infinity
  for (let round = 0; round < SETTLE_ROUNDS; round++) {
    const nextX = rearAt(y)
    const under = leastIn(triangles, { axis: 1, half: receiverHalf, x: [nextX + RECEIVER_SPAN[0], nextX + RECEIVER_SPAN[1]] })
    const nextY = Number.isFinite(under) ? under - BODY_GAP - RECEIVER_TOP : height
    const settled = Math.abs(nextX - x) < 1e-4 && Math.abs(nextY - y) < 1e-4
    x = nextX
    y = nextY
    if (settled) break
  }
  // the rear read once more at the height the hitch ended at: a part that only reaches into the band there pushes the hitch back, never into it
  x = Math.min(x, rearAt(y))
  const span: readonly [number, number] = [x + RECEIVER_SPAN[0], x + RECEIVER_SPAN[1]]
  const lowest = leastIn(triangles, { axis: 1, half: receiverHalf, x: span })
  // moved back, the receiver may now run where the body hangs lower than its top: it would cross it
  const crosses = lowest < y + RECEIVER_TOP + BODY_GAP - 1e-6
  const held = Number.isFinite(lowest) && !crosses && heldLength(triangles.filter(liesFlat), { half: receiverHalf, x: span, y: [lowest, lowest + HELD_REACH] }) >= HELD_LENGTH
  return { center: [x, y, 0], held }
}

/** The longest stretch along x the given faces cover, unbroken, inside the strip and the stretches. */
function heldLength(triangles: Point[][], { half, x, y }: { half: number; x: readonly [number, number]; y: readonly [number, number] }): number {
  const stretches: [number, number][] = []
  for (const triangle of triangles) {
    const polygon = inside(triangle, { half, x, y })
    if (polygon.length < 3) continue
    let from = Infinity, to = -Infinity
    for (const p of polygon) {
      from = Math.min(from, p[0])
      to = Math.max(to, p[0])
    }
    stretches.push([from, to])
  }
  stretches.sort((a, b) => a[0] - b[0])
  let longest = 0
  let from = -Infinity, to = -Infinity
  for (const [a, b] of stretches) {
    if (a > to + 1e-4) [from, to] = [a, b]
    else to = Math.max(to, b)
    longest = Math.max(longest, to - from)
  }
  return longest
}
