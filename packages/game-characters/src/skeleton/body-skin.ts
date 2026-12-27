import { AIM_REGIONS, ROW, surfacesOf } from './aim-region'
import type { AimBody, AimRegion, Piece, Surfaces } from './aim-region'
import type { Side } from './joints'

/**
 * How far a point is from the skin of a body as it is posed, legs and feet too: the surfaces the aim picks a region on (`createRegionAim`: the rings the mannequin's skin is lofted through), read as a
 * volume. A leg that kicks keeps out of it and knows when it touches it; `interaction/shell.ts` has the head, the trunk and the arms only.
 */
export type SkinBody = Pick<AimBody, 'skeleton' | 'posed' | 'frame'>

export type BodySkin = {
  /** The body as it is now: read before `distance`, again when it moves. */
  read(body: SkinBody): void
  /** Metres from the skin to (x, y, z), world: negative inside. `within` is as far as it is worth looking: farther than that any answer past it is good. */
  distance(x: number, y: number, z: number, within?: number): number
}

/** A leg is swept at this share of the way from its knee to its ankle: the thin of the shin, by the ankle. CHOSEN. */
export const SWEPT_AT = 0.82
/**
 * Where a sweep that comes from `from` (world) meets the leg of `side` of `body` (`skin` read by the caller): the skin of its shin by the ankle (`SWEPT_AT`) that faces it, and the unit normal out of it,
 * level with the floor. World, into `point` and `normal`.
 */
export const sweptPointOf = (body: SkinBody, skin: BodySkin, side: Side, from: ArrayLike<number>, point: Float64Array, normal: Float64Array, along = SWEPT_AT): void => {
  const { skeleton, posed, frame } = body
  const knee = skeleton.index.get(`knee${side}`)! * 3, ankle = skeleton.index.get(`ankle${side}`)! * 3
  const c = Math.cos(frame.yaw), s = Math.sin(frame.yaw)
  const [x, y, z] = [0, 1, 2].map((k) => posed.position[knee + k]! + (posed.position[ankle + k]! - posed.position[knee + k]!) * along) as [number, number, number]
  const wx = frame.x + x * c + z * s, wy = frame.y + y, wz = frame.z - x * s + z * c
  const far = Math.hypot(from[0]! - wx, from[2]! - wz) || 1
  normal[0] = (from[0]! - wx) / far
  normal[1] = 0
  normal[2] = (from[2]! - wz) / far
  // from inside the leg out to its skin
  let out = 0
  for (let turn = 0; turn < 20; turn++) {
    const d = skin.distance(wx + normal[0]! * out, wy, wz + normal[2]! * out)
    if (d > -1e-4) break
    out -= d
  }
  point[0] = wx + normal[0]! * out
  point[1] = wy
  point[2] = wz + normal[2]! * out
}

/** The turns the search for the ring of a loft a point is beside takes: the rings of a piece differ little. */
const TURNS = 3

/** `of`: the regions its skin is read on; all of them when left out. */
export const createBodySkin = (of?: (region: AimRegion) => boolean): BodySkin => {
  let surfaces: Surfaces | null = null
  let pieces: readonly Piece[] = []
  let rows = new Float64Array(0)
  /** Per piece: the middle of it and the radius of the ball round it (4 numbers). */
  let balls = new Float64Array(0)
  let fx = 0, fy = 0, fz = 0, c = 1, s = 0

  const lengthAt = (o: number): number => Math.sqrt(rows[o]! ** 2 + rows[o + 1]! ** 2 + rows[o + 2]! ** 2)
  const loft = (from: number, to: number, px: number, py: number, pz: number): number => {
    const a = from * ROW, b = to * ROW
    const wx = rows[b]! - rows[a]!, wy = rows[b + 1]! - rows[a + 1]!, wz = rows[b + 2]! - rows[a + 2]!
    const qx = px - rows[a]!, qy = py - rows[a + 1]!, qz = pz - rows[a + 2]!
    let u = 0.5, x = 0, y = 0, w = 0
    let ax = 0, ay = 0, az = 0, bx = 0, by = 0, bz = 0
    for (let turn = 0; turn < TURNS; turn++) {
      ax = rows[a + 3]! + (rows[b + 3]! - rows[a + 3]!) * u
      ay = rows[a + 4]! + (rows[b + 4]! - rows[a + 4]!) * u
      az = rows[a + 5]! + (rows[b + 5]! - rows[a + 5]!) * u
      bx = rows[a + 6]! + (rows[b + 6]! - rows[a + 6]!) * u
      by = rows[a + 7]! + (rows[b + 7]! - rows[a + 7]!) * u
      bz = rows[a + 8]! + (rows[b + 8]! - rows[a + 8]!) * u
      const cx = by * wz - bz * wy, cy = bz * wx - bx * wz, cz = bx * wy - by * wx
      const det = ax * cx + ay * cy + az * cz || 1e-12
      x = (qx * cx + qy * cy + qz * cz) / det
      y = (qx * (wy * az - wz * ay) + qy * (wz * ax - wx * az) + qz * (wx * ay - wy * ax)) / det
      w = (qx * (ay * bz - az * by) + qy * (az * bx - ax * bz) + qz * (ax * by - ay * bx)) / det
      u = Math.max(0, Math.min(1, w))
    }
    const rho = Math.sqrt(x * x + y * y)
    if (rho < 1) {
      if (w < 0 || w > 1) return Math.abs(w - u) * Math.sqrt(wx * wx + wy * wy + wz * wz)
      if (rho < 1e-9) return -Math.min(Math.sqrt(ax * ax + ay * ay + az * az), Math.sqrt(bx * bx + by * by + bz * bz))
    }
    // to the ring's own skin in the point's direction, on the ring it is beside
    const dx = qx - wx * u - (ax * x + bx * y) / rho, dy = qy - wy * u - (ay * x + by * y) / rho, dz = qz - wz * u - (az * x + bz * y) / rho
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz)
    return rho < 1 ? -d : d
  }
  const ellipsoid = (row: number, px: number, py: number, pz: number): number => {
    const o = row * ROW
    const dx = px - rows[o]!, dy = py - rows[o + 1]!, dz = pz - rows[o + 2]!
    let square = 0
    for (let k = 3; k < ROW; k += 3) {
      const size = rows[o + k]! ** 2 + rows[o + k + 1]! ** 2 + rows[o + k + 2]! ** 2
      square += ((dx * rows[o + k]! + dy * rows[o + k + 1]! + dz * rows[o + k + 2]!) / size) ** 2
    }
    const rho = Math.sqrt(square)
    return rho < 1e-9 ? -Math.min(lengthAt(o + 3), lengthAt(o + 6), lengthAt(o + 9)) : (1 - 1 / rho) * Math.sqrt(dx * dx + dy * dy + dz * dz)
  }

  return {
    read(body) {
      const { skeleton, posed, frame } = body
      const read = surfacesOf(skeleton)
      if (read !== surfaces) pieces = of ? read.pieces.filter((piece) => of(AIM_REGIONS[piece.region]!)) : read.pieces
      surfaces = read
      const { count } = surfaces
      if (rows.length < count * ROW) rows = new Float64Array(count * ROW)
      if (balls.length < pieces.length * 4) balls = new Float64Array(pieces.length * 4)
      fx = frame.x
      fy = frame.y
      fz = frame.z
      c = Math.cos(frame.yaw)
      s = Math.sin(frame.yaw)
      const { position, orientation: q } = posed
      const from = surfaces.rows
      for (let i = 0; i < count; i++) {
        const r = i * (ROW + 1)
        const j = from[r]!
        const qx = q[j * 4]!, qy = q[j * 4 + 1]!, qz = q[j * 4 + 2]!, qw = q[j * 4 + 3]!
        for (let k = 0; k < ROW; k += 3) {
          const x = from[r + 1 + k]!, y = from[r + 2 + k]!, z = from[r + 3 + k]!
          const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x)
          const o = i * ROW + k
          rows[o] = x + qw * tx + qy * tz - qz * ty + (k === 0 ? position[j * 3]! : 0)
          rows[o + 1] = y + qw * ty + qz * tx - qx * tz + (k === 0 ? position[j * 3 + 1]! : 0)
          rows[o + 2] = z + qw * tz + qx * ty - qy * tx + (k === 0 ? position[j * 3 + 2]! : 0)
        }
      }
      for (let p = 0; p < pieces.length; p++) {
        const a = pieces[p]!.from * ROW, b = pieces[p]!.to * ROW
        let across = 0
        for (let k = 3; k < ROW; k += 3) across = Math.max(across, lengthAt(a + k), lengthAt(b + k))
        for (let k = 0; k < 3; k++) balls[p * 4 + k] = (rows[a + k]! + rows[b + k]!) / 2
        balls[p * 4 + 3] = across + Math.sqrt((rows[b]! - rows[a]!) ** 2 + (rows[b + 1]! - rows[a + 1]!) ** 2 + (rows[b + 2]! - rows[a + 2]!) ** 2) / 2
      }
    },
    distance(x, y, z, within = Infinity) {
      if (!surfaces) return Infinity
      const dx = x - fx, dz = z - fz
      const px = dx * c - dz * s, py = y - fy, pz = dx * s + dz * c
      let best = within
      for (let p = 0; p < pieces.length; p++) {
        const o = p * 4
        if (Math.sqrt((px - balls[o]!) ** 2 + (py - balls[o + 1]!) ** 2 + (pz - balls[o + 2]!) ** 2) - balls[o + 3]! >= Math.max(0, best)) continue
        const piece = pieces[p]!
        const d = piece.from === piece.to ? ellipsoid(piece.from, px, py, pz) : loft(piece.from, piece.to, px, py, pz)
        if (d < best) best = d
      }
      return best
    },
  }
}
