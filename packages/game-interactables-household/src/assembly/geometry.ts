// Geometry of the primitives a household builder draws: the axis-aligned box of each call, in the frame it was drawn in.
import type { PartSolid } from '@adatechnology/game-contracts'

import type { HouseholdApi } from '../types'

export type Triple = [number, number, number]
/** A box as `[minX, minY, minZ, maxX, maxY, maxZ]`. */
export type Box6 = number[]
export type PrimitiveKind = 'box' | 'cylinder' | 'plane' | 'leaf' | 'lathe'

/** What one primitive call takes up: its render material key, its box and its volume. */
export interface PrimitiveShape {
  key: string
  aabb: Box6
  vol: number
}

/** One recorded primitive call, with the member it is a stretch of (a pole's shaft laid in stretches). */
export interface RecordedPrimitive extends PrimitiveShape {
  fn: PrimitiveKind
  args: unknown[]
  member?: number
  /** Drawn as a fitting (`HouseholdApi.fitting`): it hangs from the pieces it touches and holds none of them. */
  fitting?: true
  /** Drawn enclosed (`HouseholdApi.enclosed`): every face against the masonry around it; drawn hidden until that opens. */
  enclosed?: true
  /** What fills the joints round it (`HouseholdApi.filler`), drawn with it: no primitive of the pieces, so it changes none of them. */
  fillers?: Array<{ fn: PrimitiveKind; args: unknown[] }>
}

/** The primitives drawn inside one movable part, in the part's frame (relative to `pivot`, turned by `ry`). */
export interface RecordedMover {
  id: string
  pivot: number[]
  ry: number
  prims: RecordedPrimitive[]
}

export const round = (value: number, digits = 4): number => Math.round(value * 10 ** digits) / 10 ** digits

export const sanitize = (id: unknown): string =>
  String(id)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')

const rotateX = (v: number[], angle: number): number[] => [v[0], v[1] * Math.cos(angle) - v[2] * Math.sin(angle), v[1] * Math.sin(angle) + v[2] * Math.cos(angle)]
export const rotateY = (v: number[], angle: number): number[] => [v[0] * Math.cos(angle) + v[2] * Math.sin(angle), v[1], -v[0] * Math.sin(angle) + v[2] * Math.cos(angle)]
const rotateZ = (v: number[], angle: number): number[] => [v[0] * Math.cos(angle) - v[1] * Math.sin(angle), v[0] * Math.sin(angle) + v[1] * Math.cos(angle), v[2]]

interface Turn {
  ry?: number
  rx?: number
  rz?: number
}

/** The axis-aligned box round a box of `size` centred on `center`, turned by `rz`, then `rx`, then `ry`. */
export function aabbOfBox(center: number[], size: number[], turn: Turn = {}): Box6 {
  const { ry = 0, rx = 0, rz = 0 } = turn
  const lo = [Infinity, Infinity, Infinity]
  const hi = [-Infinity, -Infinity, -Infinity]
  for (const sx of [-0.5, 0.5])
    for (const sy of [-0.5, 0.5])
      for (const sz of [-0.5, 0.5]) {
        let v = [sx * size[0], sy * size[1], sz * size[2]]
        if (rz) v = rotateZ(v, rz)
        if (rx) v = rotateX(v, rx)
        if (ry) v = rotateY(v, ry)
        for (let k = 0; k < 3; k++) {
          lo[k] = Math.min(lo[k], center[k] + v[k])
          hi[k] = Math.max(hi[k], center[k] + v[k])
        }
      }
  return [...lo, ...hi]
}

/** The box round the solid of revolution, and its volume by Pappus: 2π × the profile's area moment about the axis (shoelace). */
function latheShape(args: unknown[]): PrimitiveShape {
  const [, material, x, y, z, points, , rx = 0, rz = 0] = args as Parameters<NonNullable<HouseholdApi['lathe']>>
  const radius = Math.max(...points.map((q) => q[0]))
  const heights = points.map((q) => q[1])
  const lo = Math.min(...heights)
  const hi = Math.max(...heights)
  let moment = 0
  for (let i = 0; i < points.length; i++) {
    const [r0, y0] = points[i]
    const [r1, y1] = points[(i + 1) % points.length]
    moment += ((r0 * y1 - r1 * y0) * (r0 + r1)) / 6
  }
  const vol = Math.max(1e-6, 2 * Math.PI * Math.abs(moment))
  if (!rx && !rz) return { key: material, aabb: [x - radius, y + lo, z - radius, x + radius, y + hi, z + radius], vol }
  // tilted about (x, y, z): the box round it turned as the lathe is, about its own middle turned the same way
  const mid = rotateX(rotateZ([0, (lo + hi) / 2, 0], rz), rx)
  return { key: material, aabb: aabbOfBox([x + mid[0], y + mid[1], z + mid[2]], [2 * radius, hi - lo, 2 * radius], { rx, rz }), vol }
}

/** Box, volume and render material key of one primitive call (`args` as the api received them). */
export function describePrimitive(fn: PrimitiveKind, args: unknown[]): PrimitiveShape {
  if (fn === 'box') {
    const [, material, x, y, z, w, h, d, , ry = 0, rx = 0, rz = 0] = args as Parameters<HouseholdApi['box']>
    return { key: material, aabb: aabbOfBox([x, y + h / 2, z], [w, h, d], { ry, rx, rz }), vol: w * h * d }
  }
  if (fn === 'cylinder') {
    const [, material, x, y, z, r, h, , rx = 0, rz = 0, shape] = args as Parameters<HouseholdApi['cylinder']>
    const tilted = rx || rz
    const share = shape === 'cone' ? 1 / 3 : shape === 'sphere' ? 2 / 3 : 1
    return { key: material, aabb: aabbOfBox([x, tilted ? y : y + h / 2, z], [2 * r, h, 2 * r], { rx, rz }), vol: Math.PI * r * r * h * share }
  }
  if (fn === 'plane') {
    const [, material, x, y, z, w, h, , ry = 0, rx = 0, rz = 0] = args as Parameters<HouseholdApi['plane']>
    return { key: material, aabb: aabbOfBox([x, y, z], [w, h, 0.012], { ry, rx, rz }), vol: w * h * 0.012 }
  }
  if (fn === 'lathe') return latheShape(args)
  const [, x, y, z, w, h, , ry = 0] = args as Parameters<HouseholdApi['leaf']>
  return { key: 'plant', aabb: aabbOfBox([x, y + h / 2, z], [w, h, w * 0.2], { ry }), vol: w * h * w * 0.1 }
}

export const unionBox = (a: Box6, b: Box6): Box6 => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[3], b[3]), Math.max(a[4], b[4]), Math.max(a[5], b[5])]
export const thinnestOf = (b: Box6): number => Math.min(b[3] - b[0], b[4] - b[1], b[5] - b[2])
export const boxVolume = (b: Box6): number => Math.max(1e-9, (b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2]))
export const centre = (b: Box6): number[] => [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2]

/** The share of the face of the thin box `skin` (across its thinnest axis) that box `under` covers. */
export function coverOf(skin: Box6, under: Box6): number {
  const sizes = [skin[3] - skin[0], skin[4] - skin[1], skin[5] - skin[2]]
  const thin = sizes.indexOf(Math.min(...sizes))
  let share = 1
  for (let k = 0; k < 3; k++) {
    if (k === thin) continue
    const overlap = Math.max(0, Math.min(skin[k + 3], under[k + 3]) - Math.max(skin[k], under[k]))
    share *= overlap / Math.max(sizes[k], 1e-9)
  }
  return share
}

export function boxGap(a: Box6, b: Box6): number {
  const dx = Math.max(0, a[0] - b[3], b[0] - a[3])
  const dy = Math.max(0, a[1] - b[4], b[1] - a[4])
  const dz = Math.max(0, a[2] - b[5], b[2] - a[5])
  return Math.hypot(dx, dy, dz)
}

/** Thinnest side a drawn solid is given (a plane is drawn with none), metres. */
const SOLID_MIN = 0.002

/**
 * The solids a piece is drawn with (each primitive's box), in the piece's own space, centred on its box: the world breaks the piece into fragments of these, never of the
 * air the piece's box holds between them (a cabinet's boards, a sofa's cushions and frame, the courses of a barbecue). A piece of one primitive is its box and needs none.
 */
export function solidsOf(prims: ReadonlyArray<{ aabb: Box6 }>, box: Box6): PartSolid[] | undefined {
  if (prims.length < 2) return undefined
  const c = centre(box)
  return prims.map((p) => {
    const at = centre(p.aabb)
    return {
      center: [round(at[0] - c[0]), round(at[1] - c[1]), round(at[2] - c[2])],
      size: [0, 1, 2].map((k) => round(Math.max(SOLID_MIN, p.aabb[k + 3] - p.aabb[k]))) as Triple,
    }
  })
}

/** The box of one primitive of a part in object space, closed pose: the drawn boxes are relative to the pivot and turned by `ry`. */
export function primitiveBoxInObject(mover: RecordedMover, prim: { aabb: Box6 }): Box6 {
  let box: Box6 | undefined
  for (const sx of [prim.aabb[0], prim.aabb[3]])
    for (const sy of [prim.aabb[1], prim.aabb[4]])
      for (const sz of [prim.aabb[2], prim.aabb[5]]) {
        const v = mover.ry ? rotateY([sx, sy, sz], mover.ry) : [sx, sy, sz]
        const w = [v[0] + mover.pivot[0], v[1] + mover.pivot[1], v[2] + mover.pivot[2]]
        box = box ? unionBox(box, [...w, ...w]) : [...w, ...w]
      }
  return box as Box6
}

/** The part's closed-pose box in object space. */
export function moverBox(mover: RecordedMover): Box6 | undefined {
  let box: Box6 | undefined
  for (const p of mover.prims) {
    const b = primitiveBoxInObject(mover, p)
    box = box ? unionBox(box, b) : b
  }
  return box
}
