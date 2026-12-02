/**
 * How a box of effect debris (a workshop piece, an explosion chunk) stands on the ground, whatever its size: the height of its lowest point under the
 * centre for the pose it has (three.js Euler XYZ, as the renderers draw it), the face it lies on once it stops, and the spin a throw gives it. A chip and a
 * car bonnet go through the same rules; nothing here is a number of radians that ignores how big the piece is.
 */

/**
 * How effect debris comes to rest. `face` (default): on the face nearest the ground it can stand on, its tips thrown at a speed that ignores its size.
 * `labQuarterTurn`: the team pages' rule (x and z turns rounded to a quarter turn, the turn about y left as it was, held up by half its thinnest side,
 * spun at a fixed rate), kept only so the recordings of those pages still compare the port; a game never asks for it.
 */
export type DebrisRest = 'face' | 'labQuarterTurn'

/** A box turned by Euler XYZ angles, with its full sizes along its own axes (metres). */
export interface TurnedBox {
  rx: number
  ry: number
  rz: number
  readonly sx: number
  readonly sy: number
  readonly sz: number
}

/**
 * A tumbling box only comes to rest on a face it is not taller than the narrow side of: a plate never stays on its rim, a plank never on its end or edge,
 * a wheel lies on its side; a cube may stay on any face. The thinnest axis always qualifies.
 */
const STANDING_RATIO = 1
/** Below this horizontal length an axis has no heading to keep (it points straight up or down). */
const NO_HEADING = 1e-6

/** The world direction of each local axis, as three columns `[x0, y0, z0, x1, y1, z1, x2, y2, z2]` of Rx·Ry·Rz. */
function axesOf(box: Readonly<TurnedBox>): number[] {
  const cx = Math.cos(box.rx), sx = Math.sin(box.rx), cy = Math.cos(box.ry), sy = Math.sin(box.ry), cz = Math.cos(box.rz), sz = Math.sin(box.rz)
  return [
    cy * cz, sx * sy * cz + cx * sz, sx * sz - cx * sy * cz,
    -cy * sz, cx * cz - sx * sy * sz, cx * sy * sz + sx * cz,
    sy, -sx * cy, cx * cy,
  ]
}

const sizesOf = (box: Readonly<TurnedBox>): readonly [number, number, number] => [box.sx, box.sy, box.sz]

/** Half sizes of the box along the world axes (metres), in the pose it has now; written into `out`. */
export function worldHalfExtents(box: Readonly<TurnedBox>, out: { x: number; y: number; z: number }): void {
  const axes = axesOf(box)
  const hx = box.sx * 0.5, hy = box.sy * 0.5, hz = box.sz * 0.5
  out.x = Math.abs(axes[0]!) * hx + Math.abs(axes[3]!) * hy + Math.abs(axes[6]!) * hz
  out.y = Math.abs(axes[1]!) * hx + Math.abs(axes[4]!) * hy + Math.abs(axes[7]!) * hz
  out.z = Math.abs(axes[2]!) * hx + Math.abs(axes[5]!) * hy + Math.abs(axes[8]!) * hz
}

/** Metres from the centre of the box down to its lowest point, in the pose it has now. */
export function halfHeightOf(box: Readonly<TurnedBox>): number {
  const axes = axesOf(box)
  const sizes = sizesOf(box)
  return (Math.abs(axes[1]!) * sizes[0] + Math.abs(axes[4]!) * sizes[1] + Math.abs(axes[7]!) * sizes[2]) * 0.5
}

/** Whether the box can stay on the face across `axis`: no taller than the narrow side of that face. */
function canStandOn(axis: number, sizes: readonly [number, number, number]): boolean {
  return sizes[axis]! <= Math.min(sizes[(axis + 1) % 3]!, sizes[(axis + 2) % 3]!) * STANDING_RATIO
}

/** The local axis the box comes to rest on: of the faces it can stand on, the one nearest the ground, weighted by its area. */
function restingAxis(axes: readonly number[], sizes: readonly [number, number, number]): number {
  let best = 0
  let bestScore = -1
  for (let axis = 0; axis < 3; axis++) {
    if (!canStandOn(axis, sizes)) continue
    const faceArea = sizes[(axis + 1) % 3]! * sizes[(axis + 2) % 3]!
    const score = Math.abs(axes[3 * axis + 1]!) * faceArea
    if (score > bestScore) {
      bestScore = score
      best = axis
    }
  }
  return best
}

/** The horizontal heading (unit x, z) the box keeps when it is laid down: the first other axis that is not upright. */
function keptHeading(axes: readonly number[], resting: number): { readonly x: number; readonly z: number; readonly axis: number } {
  for (const step of [1, 2]) {
    const axis = (resting + step) % 3
    const x = axes[3 * axis]!
    const z = axes[3 * axis + 2]!
    const length = Math.hypot(x, z)
    if (length > NO_HEADING) return { x: x / length, z: z / length, axis }
  }
  return { x: 1, z: 0, axis: (resting + 1) % 3 }
}

/** Euler XYZ angles of a rotation given by its columns (three.js `Euler.setFromRotationMatrix`, order XYZ). */
function setEulerFromAxes(box: TurnedBox, columns: readonly number[]): void {
  const m11 = columns[0]!, m12 = columns[3]!, m13 = columns[6]!
  const m22 = columns[4]!, m23 = columns[7]!, m32 = columns[5]!, m33 = columns[8]!
  box.ry = Math.asin(Math.max(-1, Math.min(1, m13)))
  if (Math.abs(m13) < 0.9999999) {
    box.rx = Math.atan2(-m23, m33)
    box.rz = Math.atan2(-m12, m11)
  } else {
    box.rx = Math.atan2(m32, m22)
    box.rz = 0
  }
}

/**
 * Lays the box on a face, as a piece that has stopped tumbling does: the face nearest the ground that it can stand on (a slab on its wide face), the same side up, the same
 * heading. Returns the half height it then has (metres from its centre to the ground).
 */
export function layOnFace(box: TurnedBox): number {
  const axes = axesOf(box)
  const sizes = sizesOf(box)
  const resting = restingAxis(axes, sizes)
  const heading = keptHeading(axes, resting)
  const columns = [0, 0, 0, 0, 0, 0, 0, 0, 0]
  columns[3 * resting + 1] = axes[3 * resting + 1]! < 0 ? -1 : 1
  columns[3 * heading.axis] = heading.x
  columns[3 * heading.axis + 2] = heading.z
  // the third axis closes a right-handed frame: a × b = c for (a, b, c) in cyclic order
  const third = 3 - resting - heading.axis
  const [first, second] = (third + 1) % 3 === resting ? [resting, heading.axis] : [heading.axis, resting]
  const ax = columns[3 * first]!, ay = columns[3 * first + 1]!, az = columns[3 * first + 2]!
  const bx = columns[3 * second]!, by = columns[3 * second + 1]!, bz = columns[3 * second + 2]!
  columns[3 * third] = ay * bz - az * by
  columns[3 * third + 1] = az * bx - ax * bz
  columns[3 * third + 2] = ax * by - ay * bx
  setEulerFromAxes(box, columns)
  return sizes[resting]! * 0.5
}

/** The team pages' rest pose (`labQuarterTurn`): x and z turns rounded to a quarter turn, written as each page wrote it (`quarterTurn`, bit for bit). */
export function snapToQuarterTurn(box: TurnedBox, quarterTurn: number): void {
  box.rx = Math.round(box.rx / quarterTurn) * quarterTurn
  box.rz = Math.round(box.rz / quarterTurn) * quarterTurn
}

/** Radians per second that move the tips of a box of these sizes at `tipSpeed` (m/s): a long piece turns slower than a chip for the same throw. */
export function spinForTipSpeed(tipSpeed: number, sizes: readonly [number, number, number]): number {
  const reach = Math.hypot(sizes[0], sizes[1], sizes[2]) * 0.5
  return reach > 0 ? tipSpeed / reach : 0
}

/** Writes the quaternion (x, y, z, w) of the box's Euler XYZ turn into `out` from `offset` (three.js `Quaternion.setFromEuler`, order XYZ). */
export function quaternionOf(box: Readonly<TurnedBox>, out: number[] | Float64Array, offset: number): void {
  const c1 = Math.cos(box.rx / 2), c2 = Math.cos(box.ry / 2), c3 = Math.cos(box.rz / 2)
  const s1 = Math.sin(box.rx / 2), s2 = Math.sin(box.ry / 2), s3 = Math.sin(box.rz / 2)
  out[offset] = s1 * c2 * c3 + c1 * s2 * s3
  out[offset + 1] = c1 * s2 * c3 - s1 * c2 * s3
  out[offset + 2] = c1 * c2 * s3 + s1 * s2 * c3
  out[offset + 3] = c1 * c2 * c3 - s1 * s2 * s3
}

const TURN = [0, 0, 0, 0, 0, 0, 0, 0, 0]

/** Sets the box's Euler XYZ turn from a quaternion (x, y, z, w), as a host's body hands it back. */
export function setTurnFromQuaternion(box: TurnedBox, x: number, y: number, z: number, w: number): void {
  const x2 = x + x, y2 = y + y, z2 = z + z
  const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2
  // columns of the rotation matrix, as `axesOf` lays them out
  TURN[0] = 1 - (yy + zz); TURN[1] = xy + wz; TURN[2] = xz - wy
  TURN[3] = xy - wz; TURN[4] = 1 - (xx + zz); TURN[5] = yz + wx
  TURN[6] = xz + wy; TURN[7] = yz - wx; TURN[8] = 1 - (xx + yy)
  setEulerFromAxes(box, TURN)
}
