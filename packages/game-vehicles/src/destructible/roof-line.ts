/**
 * The line of a vehicle's roof over its cabin, read from the body as it is drawn: the box of the cabin is as high as the roof's highest point, and the
 * roof comes down from there to the windshield and the rear glass. Held by the box alone, a flame under the glass showed over it
 * (`Enclosure.ceiling` of the contracts). The engine bay needs none: its box is under the hood all along (measured on the fleet's sedan).
 */
import type { Object3D } from '../three-types'

/** The footprint and the heights of a closed space in the vehicle's own frame: x along it, `z` its half width, `floor` to `top`. */
export interface RoofLineBox {
  readonly x0: number
  readonly x1: number
  readonly floor: number
  readonly top: number
  readonly z: number
}

/** Places along the space where the roof is read (both ends and fifteen between: one about every 15 cm of a car's cabin). */
export const ROOF_LINE_SAMPLES = 17
/** Across the space, the lines the roof is read on, as shares of its half width: the roof is lower towards the doors, and the lowest of them holds. */
const ACROSS: readonly number[] = [0, 0.5, -0.5]
/** The air stops this far under the outer skin: the sheet or the glass and what lines it. */
export const UNDER_SKIN = 0.04
/**
 * What is drawn more than this over the box stands over the space: an accessory on the roof (a light bar, a rack) when the skin is there under it, no
 * more than this under the top of the box; else the cover itself, higher than the box (a hood over the bay's box), and the box's top holds.
 */
const OVER_ROOF = 0.08
/** The roof is never read lower than this over the floor of the space (a sample under an open sky reads the seats). */
const LEAST_ROOM = 0.15

type Drawn = Object3D & {
  isMesh?: boolean
  visible: boolean
  matrixWorld: { elements: ArrayLike<number> }
  geometry?: { attributes?: { position?: { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number } }; index?: { count: number; getX(i: number): number } | null }
}

/** The roof lines read so far, by the vehicle's group and by space: the body is read once, as it was built, with everything shut. */
const KNOWN = new WeakMap<object, Map<string, readonly number[]>>()

/** The roof line of the space `space` (`'cabin'`) of the vehicle whose group is `node`, when it was read already. */
export function knownRoofLine(node: object | null | undefined, space: string): readonly number[] | undefined {
  return node ? KNOWN.get(node)?.get(space) : undefined
}

/** Keeps the roof line of a space of a vehicle for {@link knownRoofLine}. */
export function rememberRoofLine(node: object, space: string, line: readonly number[]): void {
  let lines = KNOWN.get(node)
  if (!lines) KNOWN.set(node, (lines = new Map()))
  lines.set(space, line)
}

/** The height of a roof line (over the middle of its box) at `x`, between the two samples around it; the box runs from `x0` to `x1`. */
export function roofLineAt(line: readonly number[], x0: number, x1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - x0) / (x1 - x0))) * (line.length - 1)
  const i = Math.min(line.length - 2, Math.floor(t))
  return line[i]! + (line[i + 1]! - line[i]!) * (t - i)
}

/**
 * The roof over `box`, as `ROOF_LINE_SAMPLES` heights over the middle of the box at equal steps from `x0` to `x1` (the `ceiling` of an `Enclosure`):
 * at each place the highest drawn surface (not what stands on the roof), less the skin, and never over the box. Where nothing is drawn over the space (an open car), the top of the
 * box. `node`: the vehicle's own group (`VehicleContext.vehicle`), in whose frame the box is.
 */
export function roofLine(node: Object3D, box: RoofLineBox): number[] {
  const n = ROOF_LINE_SAMPLES
  const step = (box.x1 - box.x0) / (n - 1)
  const limit = box.top + OVER_ROOF
  /** Per place: the highest surface that is not over the box, and the highest of all. */
  const high = new Float64Array(n * ACROSS.length).fill(-Infinity)
  const highest = new Float64Array(n * ACROSS.length).fill(-Infinity)
  node.updateWorldMatrix(true, true)
  const inverse = node.matrixWorld.clone().invert().elements
  const m = new Float64Array(16)
  let local = new Float64Array(0)
  node.traverse((object) => {
    const mesh = object as Drawn
    const position = mesh.geometry?.attributes?.position
    if (!mesh.isMesh || !mesh.visible || !position) return
    // the mesh in the vehicle's frame: inverse(vehicle) * mesh, column-major as three.js keeps them
    const w = mesh.matrixWorld.elements
    for (let col = 0; col < 4; col++)
      for (let row = 0; row < 4; row++) m[col * 4 + row] = inverse[row]! * w[col * 4]! + inverse[4 + row]! * w[col * 4 + 1]! + inverse[8 + row]! * w[col * 4 + 2]! + inverse[12 + row]! * w[col * 4 + 3]!
    const count = position.count
    if (local.length < count * 3) local = new Float64Array(count * 3)
    for (let i = 0; i < count; i++) {
      const x = position.getX(i)
      const y = position.getY(i)
      const z = position.getZ(i)
      local[i * 3] = m[0]! * x + m[4]! * y + m[8]! * z + m[12]!
      local[i * 3 + 1] = m[1]! * x + m[5]! * y + m[9]! * z + m[13]!
      local[i * 3 + 2] = m[2]! * x + m[6]! * y + m[10]! * z + m[14]!
    }
    const index = mesh.geometry?.index ?? null
    const corners = index ? index.count : count
    for (let t = 0; t + 2 < corners; t += 3) {
      const a = (index ? index.getX(t) : t) * 3
      const b = (index ? index.getX(t + 1) : t + 1) * 3
      const c = (index ? index.getX(t + 2) : t + 2) * 3
      const ax = local[a]!
      const bx = local[b]!
      const cx = local[c]!
      const minX = Math.min(ax, bx, cx)
      const maxX = Math.max(ax, bx, cx)
      const first = Math.max(0, Math.ceil((minX - box.x0) / step))
      const last = Math.min(n - 1, Math.floor((maxX - box.x0) / step))
      if (first > last) continue
      const az = local[a + 2]!
      const bz = local[b + 2]!
      const cz = local[c + 2]!
      const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az)
      if (area === 0) continue
      const ay = local[a + 1]!
      const by = local[b + 1]!
      const cy = local[c + 1]!
      for (let j = 0; j < ACROSS.length; j++) {
        const z = ACROSS[j]! * box.z
        if (z < Math.min(az, bz, cz) || z > Math.max(az, bz, cz)) continue
        for (let i = first; i <= last; i++) {
          const x = box.x0 + i * step
          // where (x, z) is in the triangle seen from above
          const u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / area
          const v = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / area
          if (u < 0 || v < 0 || u + v > 1) continue
          const y = ay + u * (by - ay) + v * (cy - ay)
          if (y <= limit && y > high[j * n + i]!) high[j * n + i] = y
          if (y > highest[j * n + i]!) highest[j * n + i] = y
        }
      }
    }
  })
  const mid = (box.floor + box.top) / 2
  const line: number[] = []
  for (let i = 0; i < n; i++) {
    let roof = Infinity
    for (let j = 0; j < ACROSS.length; j++) {
      const at = j * n + i
      if (highest[at] === -Infinity) continue
      // something stands over the box here and the skin is not right under it: the cover is over the box
      const skin = highest[at]! > limit && high[at]! < box.top - OVER_ROOF ? box.top + UNDER_SKIN : high[at]!
      roof = Math.min(roof, skin)
    }
    const under = roof === Infinity ? box.top : Math.min(box.top, Math.max(box.floor + LEAST_ROOM, roof - UNDER_SKIN))
    line.push(under - mid)
  }
  return line
}
