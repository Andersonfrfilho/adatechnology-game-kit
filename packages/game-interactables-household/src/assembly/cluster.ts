// Static primitives of a household drawing → the destruction pieces of the object (a few blocks, glass apart, skins and collars with what they cover).
import type { HouseholdApi } from '../types'
import { boxGap, boxVolume, coverOf, describePrimitive, thinnestOf, unionBox } from './geometry'
import type { Box6, RecordedPrimitive } from './geometry'

/** Most pieces a type is assembled in; the rest are `DEFAULT_MAX_PIECES`. */
const MAX_PIECES: Readonly<Record<string, number>> = {
  service_entrance: 32,
  service_mast: 24,
  bbq: 30,
  well: 64,
  gourmet_counter: 36,
  gourmet_counter_small: 36,
  fountain: 12,
  wall_ac: 10,
  clothesline: 24,
  dog_house: 24,
  gas_bottle: 6,
  microwave: 10,
  washing_machine: 12,
  tv: 8,
  fridge_compact: 12,
  utility_sink: 12,
  wall_socket: 3,
  wall_switch: 3,
}
const DEFAULT_MAX_PIECES = 18
/**
 * A long upright cylinder of what is set in the ground (the pole's shaft, the mast's pipe) is laid in stretches at least this many diameters long: one cast or one pipe,
 * the bars or the steel running through them all, so a cut at one height brings down what stands above it whole and leaves the stub. A stretch is at least twice as
 * long as its side, as a member is (NBR 6118 22.4), so each one keeps its own bands.
 */
const STRETCH_DIAMETERS = 2.5
/** Thickest panel that is a skin on a thicker one, metres; how far apart they may be, and the share of the skin's face the other must cover. */
const SKIN_MAX = 0.004
const SKIN_GAP = 0.001
const SKIN_COVER = 0.9
/** Smallest piece of its own (screws, hinges, handles are smaller in every direction and join the nearest piece), metres. */
const SPECK = 0.02
/** A board is sawn this many times longer than it is wide and wide than it is thick (a plank of a wall, a slat); thinner than `BOARD_MIN` it is a veneer, a skin. */
const BOARD_RATIO = 3
const BOARD_MIN = 0.01

export interface Cluster {
  /** A fitting's piece (`RecordedPrimitive.fitting`): never merged with the body it hangs from. */
  fitting: boolean
  indices: number[]
  box: Box6
  vol: number
  keys: Set<string>
  area: Record<string, number>
}

/** What is cast with a stretch of a member (`castWithMember` of game-interactables): a collar round it, a foot or a cap on its end. */
export type CastWith = (member: Box6, other: Box6) => boolean

/**
 * Lays each long upright cylinder of `statics` in stretches (`STRETCH_DIAMETERS`), in place: the stretches are drawn as the cylinder was, one after the other, and share a
 * `member` number so the joints between them are the member's own.
 */
export function layInStretches(statics: RecordedPrimitive[]): void {
  let member = 0
  for (let i = statics.length - 1; i >= 0; i--) {
    const prim = statics[i]
    if (prim.fn !== 'cylinder') continue
    const [, , , y, , r, h, , rx = 0, rz = 0, shape] = prim.args as Parameters<HouseholdApi['cylinder']>
    if (rx || rz || (shape !== undefined && shape !== 'cyl' && shape !== 'cyl6') || h < 2 * STRETCH_DIAMETERS * 2 * r) continue
    const count = Math.floor(h / (STRETCH_DIAMETERS * 2 * r))
    const id = member++
    const stretches = Array.from({ length: count }, (_, k): RecordedPrimitive => {
      const args = prim.args.slice()
      args[3] = y + (h * k) / count
      args[6] = h / count
      return { fn: prim.fn, args, member: id, ...describePrimitive(prim.fn, args), ...(prim.fitting ? { fitting: true as const } : {}) }
    })
    statics.splice(i, 1, ...stretches)
  }
}

const glassy = (p: Cluster): boolean => p.keys.has('glass') || p.keys.has('emissive')
const sizeOf = (p: Cluster): number => Math.max(p.box[3] - p.box[0], p.box[4] - p.box[1], p.box[5] - p.box[2])

function merge(into: Cluster, from: Cluster): void {
  into.indices.push(...from.indices)
  into.box = unionBox(into.box, from.box)
  into.vol += from.vol
  for (const k of from.keys) into.keys.add(k)
  for (const [k, v] of Object.entries(from.area)) into.area[k] = (into.area[k] ?? 0) + v
}

/** How close (metres) two primitives are drawn to count as one touching the other. */
const TOUCHING = 0.01

/** Whether a primitive of one is drawn against a primitive of the other: the boxes of the clusters do not tell, they may hold air. */
const touches = (a: Cluster, b: Cluster, statics: readonly RecordedPrimitive[]): boolean =>
  boxGap(a.box, b.box) <= TOUCHING && a.indices.some((i) => b.indices.some((j) => boxGap(statics[i].aabb, statics[j].aabb) <= TOUCHING))

/**
 * The piece `small` joins: among those of its kind (glass with glass) drawn against it, so a piece never holds a part that hangs in the air once its neighbour breaks
 * (CLAUDE.md §12), the nearest, the biggest at the same gap; with none against it, the same choice among all of its kind.
 */
function hostOf(pieces: readonly Cluster[], small: Cluster, statics: readonly RecordedPrimitive[]): Cluster | undefined {
  const kind = pieces.filter((q) => q !== small && glassy(q) === glassy(small) && q.fitting === small.fitting)
  const against = kind.filter((q) => touches(small, q, statics))
  let best: Cluster | undefined
  let bestScore = Infinity
  for (const q of against.length > 0 ? against : kind) {
    const score = boxGap(small.box, q.box) * 1000 - Math.log(boxVolume(q.box))
    if (score < bestScore) {
      bestScore = score
      best = q
    }
  }
  return best
}

interface ClusterParams {
  type: string
  statics: readonly RecordedPrimitive[]
  castWith?: CastWith
  /** The unit the body is laid in (`PartDestruction.units.size`): a plain block no bigger than it is one unit, a piece of its own. */
  unit?: readonly number[]
}

/** How much bigger than the unit a laid block may be (a brick stretched to close a course) and still be one unit. */
const UNIT_STRETCH = 1.15

/** Whether the primitive is a plain block that fits inside the unit's size, in whatever way it lies. */
function fitsUnit(prim: RecordedPrimitive, unit: readonly number[]): boolean {
  if (prim.fn !== 'box' || prim.key !== 'plain') return false
  const side = [0, 1, 2].map((k) => prim.aabb[k + 3] - prim.aabb[k]).sort((a, b) => a - b)
  const limit = [...unit].sort((a, b) => a - b)
  return side.every((value, k) => value <= limit[k] * UNIT_STRETCH && value >= 0.01)
}

/** Whether the block is turned off the grid the masonry is laid on (a lump of charcoal in its tray), never a brick. */
function isTurned(prim: RecordedPrimitive): boolean {
  const [ry = 0, rx = 0, rz = 0] = prim.args.slice(9) as number[]
  return ry !== 0 || rx !== 0 || rz !== 0
}

/** Whether the primitive is one unit of the masonry (a brick, a closer cut from one): a block that fits the unit's size, laid square. */
function isUnitBlock(prim: RecordedPrimitive, unit: readonly number[]): boolean {
  if (!fitsUnit(prim, unit) || isTurned(prim)) return false
  // a brick cut to close a course is shorter, never thinner than its height and width: a pipe or a rod of the same length is not one
  const [, height, width] = [0, 1, 2].map((k) => prim.aabb[k + 3] - prim.aabb[k]).sort((a, b) => a - b)
  return height >= Math.min(...unit) / UNIT_STRETCH && width >= Math.min(...unit) / UNIT_STRETCH
}

/** Whether the primitive is one sawn board (a plank, a slat): its own piece, nailed to the next, never glued into a lump whose strength is many boards'. */
function isBoard(prim: RecordedPrimitive): boolean {
  if (prim.fn !== 'box' || prim.key !== 'wood') return false
  const [thick, wide, long] = [0, 1, 2].map((k) => prim.aabb[k + 3] - prim.aabb[k]).sort((a, b) => a - b)
  return thick >= BOARD_MIN && wide >= BOARD_RATIO * thick && long >= BOARD_RATIO * wide
}

/**
 * Clusters the static primitives into at most the type's count of pieces: skins go with the panel they cover, collars with their stretch, specks with the nearest piece,
 * then the smallest join their neighbours.
 */
export function clusterStatics({ type, statics, castWith, unit }: ClusterParams): Cluster[] {
  const max = MAX_PIECES[type] ?? DEFAULT_MAX_PIECES
  const clusterOf = (p: RecordedPrimitive, i: number): Cluster => ({ fitting: p.fitting === true, indices: [i], box: p.aabb.slice(), vol: p.vol, keys: new Set([p.key]), area: { [p.key]: p.vol } })
  // masonry: every brick is a piece of its own, laid as the wall is, never merged into a slab of many
  const units = unit ? statics.flatMap((p, i) => (isUnitBlock(p, unit) ? [clusterOf(p, i)] : [])) : []
  const laid = new Set(units.map((cluster) => cluster.indices[0]))
  // water is no solid: it is no piece, it is drawn inside the vessel that holds it (`attachLiquid`)
  let pieces: Cluster[] = statics.flatMap((p, i) => (laid.has(i) || p.key === 'water' ? [] : [clusterOf(p, i)]))
  // boards: every plank is a piece of its own, as a brick is; it takes its skins and nails, but is never merged into another, and is not counted against the type's count
  const boards = new Set(pieces.filter((p) => isBoard(statics[p.indices[0]])))
  const join = (host: Cluster, piece: Cluster) => {
    merge(host, piece)
    pieces = pieces.filter((q) => q !== piece)
  }
  const absorb = (small: Cluster): boolean => {
    const host = hostOf(pieces, small, statics)
    if (!host) return false
    join(host, small)
    return true
  }
  // skins: a panel a few millimetres thin laid on the face of a thicker one is that panel's face, never a plate left standing once the wall is gone
  for (const p of pieces.slice()) {
    if (glassy(p) || pieces.length < 2) continue
    const thin = thinnestOf(p.box)
    if (thin > SKIN_MAX) continue
    const host = pieces.find((q) => q !== p && !glassy(q) && q.fitting === p.fitting && thinnestOf(q.box) > thin && boxGap(p.box, q.box) <= SKIN_GAP && coverOf(p.box, q.box) >= SKIN_COVER)
    if (host) join(host, p)
  }
  // masonry: a small block turned off the grid is no brick (charcoal in its tray): it is part of what it lies on, never a stone left lying once the tray is gone
  if (unit) for (const p of pieces.slice()) if (pieces.length > 1 && p.indices.length === 1 && fitsUnit(statics[p.indices[0]], unit) && isTurned(statics[p.indices[0]])) absorb(p)
  // collars, feet and caps cast with a stretch of a member are that stretch's concrete, never a ring left on the stub
  for (const p of pieces.slice()) {
    if (p.indices.length !== 1 || statics[p.indices[0]].member !== undefined || boards.has(p)) continue
    const host = pieces.find((q) => q !== p && q.fitting === p.fitting && q.indices.some((i) => statics[i].member !== undefined) && castWith?.(q.box, p.box))
    if (host) join(host, p)
  }
  for (const p of pieces.slice()) if (sizeOf(p) < SPECK && pieces.length > 1 && !glassy(p)) absorb(p)
  while (pieces.length - boards.size > max) {
    // a fitting joins only a fitting: one with none to join stays a piece of its own
    const loose = pieces.filter((p) => !boards.has(p))
    const candidates = loose.filter((p) => (!glassy(p) || pieces.filter(glassy).length > 3) && hostOf(pieces, p, statics) !== undefined)
    const small = (candidates.length ? candidates : loose).reduce((m, p) => (boxVolume(p.box) < boxVolume(m.box) ? p : m))
    if (!absorb(small)) break
  }
  return [...pieces, ...units].sort((a, b) => boxVolume(b.box) - boxVolume(a.box))
}
