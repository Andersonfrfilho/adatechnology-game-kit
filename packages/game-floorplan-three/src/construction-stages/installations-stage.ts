import type * as THREE_NS from 'three'
import type { GroundExcavation } from '@adatechnology/game-contracts'

import type { HouseRecord, Three } from '../kernel-types.js'
import type { Aabb } from '../house/solids.js'
import { BoxBatch } from './box-batch.js'
import { PUBLIC_SIDEWALK } from '../lot/terrain.js'
import { SAND_BOX } from '../roof/gutters.js'
import { sewerNetworkOf } from '@adatechnology/game-floorplan-structure'
import type { SewerBeam, SewerNetwork } from '@adatechnology/game-floorplan-structure'
import { FEED_EXIT_Y, FEED_Y, houseFootprint, routingPlanOf } from './installation-routes.js'
import type { RoutePoint } from './installation-routes.js'

/** What drains into the sewer, and the bore of its pipe (metres). */
export const DRAIN_BORE: Readonly<Record<string, number>> = { flush: 0.1, shower: 0.05, tap: 0.05, tub: 0.05, machine: 0.05 }
/** A trench is dug to its pipe: the sand bed under it (NBR 12266, 0.10 m) and the working room each side of it, metres. */
const BEDDING = 0.1
const WORKING_ROOM = 0.15
/** Loose earth takes this much more room than it did in the ground. */
export const SPOIL_BULKING = 1.25
/** The heap stands this far back from the trench's lip, and rests at this angle (loose soil, 35 degrees), and is at least this wide at its crest. */
const SPOIL_SET_BACK = 0.5
const REPOSE = Math.tan((35 * Math.PI) / 180)
const CREST = 0.12
/** How many times wider than its ideal a ridge may be made where the yard leaves too little room along the trench. */
const WIDENINGS = [1, 1.5, 2.2, 3.2] as const
/** A heap never rises over this, metres: a trench that is deeper than the room allows leaves the rest of its earth to be carted off. */
const SPOIL_MAX_HEIGHT = 1.2
/** The name of the mesh of the spoil heaped by the trenches. */
export const SPOIL_HEAP = 'excavation:heap'

/** How far the spoil heaps stand off a trench's edge, metres: past the ground's cell the trench wall slopes in (`game-terrain` digs by its cells). */
const SPOIL_CLEAR = 0.12

/** How long one shovelful's hump of a heap runs, metres, and how much its height varies from one to the next. */
const HUMP = { length: 0.7, vary: 0.25, overlap: 0.25 } as const

/**
 * A heap laid as the shovel leaves it: humps one after another along it, each its own height (the same every time for the same place), running into each other.
 * One surface for the whole heap (the highest hump over each point), never two humps crossing: two slopes crossing at a shallow angle flicker along the seam.
 */
function addHumps(batch: BoxBatch, rect: Rect, peak: number): number {
  const alongX = rect[2] - rect[0] >= rect[3] - rect[1]
  const from = alongX ? rect[0] : rect[1], to = alongX ? rect[2] : rect[3]
  const count = Math.max(1, Math.round((to - from) / HUMP.length)), step = (to - from) / count
  const humps = Array.from({ length: count }, (_, k) => {
    const a = Math.max(from, from + k * step - (k > 0 ? HUMP.overlap / 2 : 0)), b = Math.min(to, from + (k + 1) * step + (k < count - 1 ? HUMP.overlap / 2 : 0))
    // a height of its own from where it lies: a hash of its place, not a random draw
    const seed = Math.sin((rect[0] + rect[1]) * 12.9898 + (from + k * step) * 78.233) * 43758.5453
    return { a: a - from, b: b - from, h: peak * (1 + HUMP.vary * (2 * (seed - Math.floor(seed)) - 1)) }
  })
  const rise = (s: number): number => Math.max(0, ...humps.map(({ a, b, h }) => (s <= a || s >= b ? 0 : (h + MOUND_SINK) * Math.pow(Math.sin((Math.PI * (s - a)) / (b - a)), 0.6))))
  return addHeap(batch, rect, rise, count)
}

/** A face of four corners, wound and lit as it faces (its normal from its corners). */
function addFacet(batch: BoxBatch, corners: readonly (readonly [number, number, number])[]): void {
  const [a, b, , d] = corners as [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]]
  const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]
  const n = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!]
  const length = Math.hypot(n[0]!, n[1]!, n[2]!) || 1
  batch.addQuad(corners, [n[0]! / length, n[1]! / length, n[2]! / length])
}

/** How many facets a mound has along and across. */
const MOUND_GRID = { along: 8, across: 5 } as const
/** How far a mound's edge and ends sink under the ground, metres: the toe crosses the ground's plane at a slope instead of lying on it. */
const MOUND_SINK = 0.04

/**
 * A mound of dug earth: highest along its middle, falling off into the ground at its edges and ends as loose earth does (a bell across and along, its toe a few
 * centimetres under the surface so no face lies on the ground's plane); no face under it.
 */
function addHeap(batch: BoxBatch, [x0, z0, x1, z1]: Rect, rise: (s: number) => number, humps: number): number {
  const alongX = x1 - x0 >= z1 - z0
  const width = alongX ? z1 - z0 : x1 - x0, length = alongX ? x1 - x0 : z1 - z0
  const along = MOUND_GRID.along * humps, { across } = MOUND_GRID
  const sAt = (i: number): number => (length * i) / along, tAt = (j: number): number => (width * j) / across
  const heights = Array.from({ length: along + 1 }, (_, i) => Array.from({ length: across + 1 }, (_, j) => rise(sAt(i)) * Math.pow(Math.max(0, Math.sin((Math.PI * tAt(j)) / width)), 0.8) - MOUND_SINK))
  erodeToe(heights, sAt, tAt)
  const at = (i: number, j: number): [number, number, number] => (alongX ? [x0 + sAt(i), heights[i]![j]!, z0 + tAt(j)] : [x0 + tAt(j), heights[i]![j]!, z0 + sAt(i)])
  let volume = 0
  for (let i = 0; i < along; i++) {
    for (let j = 0; j < across; j++) {
      const quad = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]
      // wound to look up and out of the mound
      const e1 = [quad[1]![0] - quad[0]![0], quad[1]![1] - quad[0]![1], quad[1]![2] - quad[0]![2]], e2 = [quad[3]![0] - quad[0]![0], quad[3]![1] - quad[0]![1], quad[3]![2] - quad[0]![2]]
      const up = e1[2]! * e2[0]! - e1[0]! * e2[2]!
      addFacet(batch, up >= 0 ? quad : [quad[0]!, quad[3]!, quad[2]!, quad[1]!])
      // the earth over the ground's plane: the quad's mean height over its footprint
      volume += Math.max(0, (quad[0]![1] + quad[1]![1] + quad[2]![1] + quad[3]![1]) / 4) * (length / along) * (width / across)
    }
  }
  return volume
}

/** A face that crosses the ground meets it at this slope or steeper (20 degrees), so the depth buffer has a line to cut it on, not a band. */
const MIN_CROSSING_SLOPE = Math.tan(Math.PI / 9)

/**
 * The toe of a mound where its facets would cross the ground at a shallower slope than `MIN_CROSSING_SLOPE` (a thin low skirt of earth, wide and nearly flat): those corners go under the
 * ground, and so on until every facet that is left crosses it steeply. The mound's edge stands a little farther in, as a loose pile's edge does.
 */
function erodeToe(heights: number[][], sAt: (i: number) => number, tAt: (j: number) => number): void {
  type Corner = readonly [number, number, number]
  const rows = heights.length - 1, columns = heights[0]!.length - 1
  const isShallow = (a: Corner, b: Corner, c: Corner): boolean => {
    if (Math.min(a[1], b[1], c[1]) >= 0.002 || Math.max(a[1], b[1], c[1]) <= -0.002) return false
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const normal = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!]
    return Math.hypot(normal[0]!, normal[2]!) < Math.abs(normal[1]!) * MIN_CROSSING_SLOPE
  }
  // a facet's corners in order, and its two triangles (they share the diagonal from the first corner to the third)
  const CELL = [[0, 0], [1, 0], [1, 1], [0, 1]] as const
  const TRIANGLES = [[0, 1, 2], [0, 2, 3]] as const
  let changed = true
  while (changed) {
    changed = false
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < columns; j++) {
        const corners = CELL.map(([di, dj]): Corner => [sAt(i + di), heights[i + di]![j + dj]!, tAt(j + dj)])
        for (const [p, q, r] of TRIANGLES) {
          if (!isShallow(corners[p]!, corners[q]!, corners[r]!)) continue
          for (const k of [p, q, r]) {
            const [di, dj] = CELL[k]!
            if (heights[i + di]![j + dj]! <= -MOUND_SINK) continue
            heights[i + di]![j + dj] = -MOUND_SINK
            changed = true
          }
        }
      }
    }
  }
}
/** The capped end of a fixture's drain waits just under the ground, in its pit, for the floor and the fixture. */
export const RISER_TOP = -0.02
/** A box's lid stands this little over the ground: flush to the eye and the foot, never on the ground's plane. */
const LID_TOP = 0.009

type Rect = readonly [number, number, number, number]

interface SewerPiece {
  readonly points: readonly RoutePoint[]
  readonly bore: number
}

/** Metres a ridge's footprint of a pile is wide: the 35 degrees of repose of the height that holds the earth (a triangle's area is its height squared over the repose's tangent). */
const ridgeWidthOf = (height: number): number => Math.max(CREST * 2, (2 * height) / REPOSE)

/** The earth a trench or pit has dug out, cubic metres: its rectangle by the mean depth of its bed. */
function dugVolumeOf(excavation: GroundExcavation): number {
  const [x0, z0, x1, z1] = excavation.rect
  return (x1 - x0) * (z1 - z0) * ((excavation.depth + (excavation.toDepth ?? excavation.depth)) / 2)
}

/** The part of a rectangle that lies in `bound`, or undefined when nothing is left of it. */
function clipTo(rect: Rect, bound: Rect): Rect | undefined {
  const clipped: Rect = [Math.max(rect[0], bound[0]), Math.max(rect[1], bound[1]), Math.min(rect[2], bound[2]), Math.min(rect[3], bound[3])]
  return clipped[2] - clipped[0] > 0.05 && clipped[3] - clipped[1] > 0.05 ? clipped : undefined
}

/** Everything outside `bound`, as rectangles to take away from a heap (the lot's neighbours and the street: earth is never heaped on a sidewalk or the road). */
const outsideOf = (bound: Rect): Rect[] => [[-1e4, -1e4, 1e4, bound[1]], [-1e4, bound[3], 1e4, 1e4], [-1e4, bound[1], bound[0], bound[3]], [bound[2], bound[1], 1e4, bound[3]]]

type SpoilSite = { readonly solids: readonly Rect[]; readonly footprint: Rect; readonly buildings: readonly Rect[]; readonly lot?: Rect }

/** The ridge of a trench on one of its four sides (`out` is the unit step away from the trench): set back from the lip, as long as the side, as wide as its repose needs. */
function ridgeOn(rect: Rect, out: readonly [number, number], width: number): Rect {
  const [x0, z0, x1, z1] = rect
  if (out[0]) return [out[0] > 0 ? x1 + SPOIL_SET_BACK : x0 - SPOIL_SET_BACK - width, z0, out[0] > 0 ? x1 + SPOIL_SET_BACK + width : x0 - SPOIL_SET_BACK, z1]
  return [x0, out[1] > 0 ? z1 + SPOIL_SET_BACK : z0 - SPOIL_SET_BACK - width, x1, out[1] > 0 ? z1 + SPOIL_SET_BACK + width : z0 - SPOIL_SET_BACK]
}

/**
 * The earth each trench and pit dug out, heaped as one ridge along one side of it (the side with the most room free of other holes, buildings and the public ground), set back from the lip:
 * as much as it dug times the bulking of loose soil, at the angle of repose. The hole itself is the ground's (`GroundExcavation`, dug by the host's terrain): this draws only the spoil.
 */
function addSpoil(THREE: Three, parent: THREE_NS.Group, trenches: readonly Trench[], material: THREE_NS.Material, site: SpoilSite): void {
  const heap = new BoxBatch()
  const rects = trenches.map((t) => t.rect)
  // the heaps already laid: a piece of another trench's heap is cut off them, so no two heaps lie one through the other
  const laid: Rect[] = []
  const heapObstacles = [...(site.lot ? outsideOf(site.lot) : []), ...[site.footprint, ...site.buildings].map(([bx0, bz0, bx1, bz1]): Rect => [bx0 - 0.4, bz0 - 0.4, bx1 + 0.4, bz1 + 0.4]), ...rects.map((t): Rect => [t[0] - SPOIL_CLEAR, t[1] - SPOIL_CLEAR, t[2] + SPOIL_CLEAR, t[3] + SPOIL_CLEAR])]
  const sides = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const
  let excavated = 0, heaped = 0
  // the long trenches choose their side first; what a trench has no room to heap (inside the house, among other holes) is carried to the next with room
  let carried = 0
  const areaOf = (rect: Rect): number => (rect[2] - rect[0]) * (rect[3] - rect[1])
  const dugFirst = trenches.map((trench) => ({ trench, earth: dugVolumeOf(excavationOf(trench)) * SPOIL_BULKING })).sort((a, b) => b.earth - a.earth)
  // where trenches cross or join, the ground is dug once: a trench's earth is the share of its rectangle no larger one has dug already
  const dug: Rect[] = []
  const loaded = dugFirst.map(({ trench, earth }) => {
    const fresh = rectMinus(trench.rect, dug).reduce((sum, piece) => sum + areaOf(piece), 0)
    dug.push(trench.rect)
    return { trench, earth: earth * (fresh / Math.max(areaOf(trench.rect), 1e-9)) }
  })
  for (const { trench, earth: own } of loaded) {
    excavated += own
    const earth = own + carried
    carried = earth
    // no piece steeper than the repose lets its width stand, none over the height the yard allows
    const heightOf = (piece: Rect, peak: number): number => Math.min(peak, SPOIL_MAX_HEIGHT, (Math.min(piece[2] - piece[0], piece[3] - piece[1]) / 2) * REPOSE)
    const options = WIDENINGS.flatMap((widening) => sides.map((out) => {
      const length = out[0] ? trench.rect[3] - trench.rect[1] : trench.rect[2] - trench.rect[0]
      const height = Math.min(SPOIL_MAX_HEIGHT, Math.sqrt((earth / length) * REPOSE))
      const pieces = rectMinus(ridgeOn(trench.rect, out, ridgeWidthOf(height) * widening), [...heapObstacles, ...laid]).filter((piece) => Math.min(piece[2] - piece[0], piece[3] - piece[1]) >= CREST * 2)
      const capacity = pieces.reduce((sum, piece) => sum + addHumps(new BoxBatch(), piece, heightOf(piece, SPOIL_MAX_HEIGHT)), 0)
      return { pieces, capacity, height, widening }
    }))
    // the narrowest ridge that holds it all (the one with the most room among the sides), else the one that holds the most: the rest is carted off
    const holds = options.filter((option) => option.capacity >= earth)
    const narrowest = Math.min(...holds.map((option) => option.widening))
    const best = holds.length ? holds.filter((option) => option.widening === narrowest).reduce((x, y) => (y.capacity > x.capacity ? y : x)) : options.reduce((x, y) => (y.capacity > x.capacity ? y : x))
    if (best.pieces.length === 0) continue
    // the height that makes the pieces hold the earth: the volume grows with it, so a few passes land on it
    let peak = best.height
    for (let pass = 0; pass < 4; pass++) {
      const volume = best.pieces.reduce((sum, piece) => sum + addHumps(new BoxBatch(), piece, heightOf(piece, peak)), 0)
      peak = Math.min(SPOIL_MAX_HEIGHT * 4, peak * (earth / Math.max(volume, 1e-6)))
    }
    for (const piece of best.pieces) {
      const volume = addHumps(heap, piece, heightOf(piece, peak))
      heaped += volume
      carried -= volume
      laid.push(piece)
    }
    carried = Math.max(0, carried)
  }
  parent.userData.spoil = { excavated, heaped }
  const mound = heap.mesh(THREE, material, SPOIL_HEAP)
  if (mound) parent.add(mound)
}

/** A trench or pit as the ground has it dug: its rectangle and the depth of its bed under the surface at each end of its length. */
function excavationOf(t: Trench): GroundExcavation {
  const [x0, z0, x1, z1] = t.rect
  const alongX = x1 - x0 >= z1 - z0
  const midX = (x0 + x1) / 2, midZ = (z0 + z1) / 2
  const near = alongX ? -t.bed(x0, midZ) : -t.bed(midX, z0), far = alongX ? -t.bed(x1, midZ) : -t.bed(midX, z1)
  return Math.abs(far - near) < 1e-4 ? { rect: t.rect, depth: near } : { rect: t.rect, depth: near, toDepth: far, along: alongX ? 'x' : 'z' }
}

/** A pipe: a cylinder per straight stretch, a fitting at each bend (an elbow's socket) so the stretches meet. */
function addPipe(THREE: Three, parent: THREE_NS.Group, points: readonly RoutePoint[], radius: number, material: THREE_NS.Material): void {
  const up = new THREE.Vector3(0, 1, 0)
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i]!, b = points[i + 1]!
    const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const len = dir.length()
    if (len < 1e-3) continue
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 12), material)
    mesh.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
    mesh.quaternion.setFromUnitVectors(up, dir.normalize())
    parent.add(mesh)
  }
  for (let i = 1; i + 1 < points.length; i++) {
    const p = points[i]!
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.25, 12, 8), material)
    elbow.position.set(p[0], p[1], p[2])
    parent.add(elbow)
  }
}

/** Metres a lid's side keeps from the plane of a sidewalk slab's joint it lies in, and the step it is drawn in by to get there. */
const LID_JOINT_CLEAR = 0.002, LID_JOINT_STEP = 0.003

/** A lid's box drawn in, a few millimetres, on each side that would lie on the plane of a face of a sidewalk slab it is set in (`paving`): never on a joint's plane. */
function clearOfPaving(lid: Aabb, paving: readonly Aabb[]): Aabb {
  const out: [number, number, number, number, number, number] = [...lid]
  for (const slab of paving) {
    if (slab[0] > lid[3] || slab[3] < lid[0] || slab[1] > lid[4] || slab[4] < lid[1] || slab[2] > lid[5] || slab[5] < lid[2]) continue
    for (const axis of [0, 2] as const) for (const face of [slab[axis], slab[axis + 3]]) {
      if (Math.abs(out[axis]! - face) < LID_JOINT_CLEAR) out[axis] = face + LID_JOINT_STEP
      if (Math.abs(out[axis + 3]! - face) < LID_JOINT_CLEAR) out[axis + 3] = face - LID_JOINT_STEP
    }
  }
  return out
}

/**
 * A sewer box (inspection, grease or floor drain) set in the ground: its walls down to its floor, its concrete lid on top, flush with the ground (9 mm over, clear of the compacted bed under the house at 6 mm,
 * it, never on its plane). The trench reaches its sides; nothing is dug round it.
 */
function addSunkBox(THREE: Three, parent: THREE_NS.Group, box: SunkBox, mats: { readonly concrete: THREE_NS.Material; readonly lid: THREE_NS.Material }, paving: readonly Aabb[] = []): void {
  const { u, v, size, bottom } = box
  const body = new BoxBatch()
  const wall = 0.05
  const top = -0.004
  body.add([u - size / 2, bottom, v - size / 2, u + size / 2, bottom + wall, v + size / 2])
  body.add([u - size / 2, bottom, v - size / 2, u - size / 2 + wall, top, v + size / 2])
  body.add([u + size / 2 - wall, bottom, v - size / 2, u + size / 2, top, v + size / 2])
  body.add([u - size / 2 + wall, bottom, v - size / 2, u + size / 2 - wall, top, v - size / 2 + wall])
  body.add([u - size / 2 + wall, bottom, v + size / 2 - wall, u + size / 2 - wall, top, v + size / 2])
  const mesh = body.mesh(THREE, mats.concrete, 'sewer:box')
  if (mesh) parent.add(mesh)
  if (box.lid === false) return
  const lid = new BoxBatch()
  lid.add(clearOfPaving([u - size / 2, top, v - size / 2, u + size / 2, LID_TOP, v + size / 2], paving))
  const cover = lid.mesh(THREE, mats.lid, 'sewer:lid')
  if (cover) parent.add(cover)
}

export interface Drain {
  readonly u: number
  readonly v: number
  readonly bore: number
  readonly kind: string
}

/** The sewer runs of the plan's drains: each fixture down into the ground, a branch with its fall to the collector, the collector to the street. */
/** A stretch of trench: its plan rectangle and its bed, which falls with the pipe laid on it (from `high` at one end of its length to `low` at the other). */
interface Trench {
  readonly rect: Rect
  readonly bed: (x: number, z: number) => number
  /** A box's pit, dug to the box's floor round it. */
  readonly pit?: true
}

/** Working room dug round a sewer box on each side, metres: the box stands in its own pit, its walls clear of the earth until the backfill. */
const PIT_MARGIN = 0.15

/** `r` less the rectangles `holes` (each cut leaves up to four pieces). */
export function rectMinus(r: Rect, holes: readonly Rect[]): Rect[] {
  let pieces: Rect[] = [r]
  for (const h of holes) {
    pieces = pieces.flatMap((p): Rect[] => {
      if (h[0] >= p[2] || h[2] <= p[0] || h[1] >= p[3] || h[3] <= p[1]) return [p]
      const out: Rect[] = []
      if (h[0] > p[0]) out.push([p[0], p[1], h[0], p[3]])
      if (h[2] < p[2]) out.push([h[2], p[1], p[2], p[3]])
      const x0 = Math.max(p[0], h[0]), x1 = Math.min(p[2], h[2])
      if (h[1] > p[1]) out.push([x0, p[1], x1, h[1]])
      if (h[3] < p[3]) out.push([x0, h[3], x1, p[3]])
      return out
    })
  }
  return pieces
}

/** A trench along a straight run from (a) to (b), its bed `under` the run's line (the pipe lies on it). */
function trenchAlong(a: RoutePoint, b: RoutePoint, halfWidth: number, under: number): Trench {
  const rect: Rect = [Math.min(a[0], b[0]) - halfWidth, Math.min(a[2], b[2]) - halfWidth, Math.max(a[0], b[0]) + halfWidth, Math.max(a[2], b[2]) + halfWidth]
  const alongX = Math.abs(b[0] - a[0]) >= Math.abs(b[2] - a[2])
  const from = alongX ? a[0] : a[2], to = alongX ? b[0] : b[2]
  const bed = (x: number, z: number): number => {
    const t = Math.abs(to - from) < 1e-6 ? 0 : Math.max(0, Math.min(1, ((alongX ? x : z) - from) / (to - from)))
    return a[1] + (b[1] - a[1]) * t - under
  }
  return { rect, bed }
}

/** A trench along a straight run of a pipe of this bore: its bed the bedding under the pipe, its width the pipe and the working room on each side. */
const trenchFor = (a: RoutePoint, b: RoutePoint, bore: number): Trench => trenchAlong(a, b, bore / 2 + WORKING_ROOM, bore / 2 + BEDDING)

/** A box set in the ground: its centre, side, floor; a yard box stays after the backfill; a sand box is open (its grate is set with the sidewalk). */
interface SunkBox {
  readonly u: number
  readonly v: number
  readonly size: number
  readonly bottom: number
  readonly yard: boolean
  readonly lid?: false
}

/** Each box is set in a pit of its own, dug to its floor: its walls stand clear in it, never through the trench's earth. */
const pitOf = (b: SunkBox): Trench => {
  const half = b.size / 2 + PIT_MARGIN
  return { rect: [b.u - half, b.v - half, b.u + half, b.v + half], bed: () => b.bottom, pit: true }
}

/** A sand box at the foot of a downpipe (the gutters drew it): where it is in plan. */
export interface RainDrain {
  readonly x: number
  readonly z: number
}

/** How far past the lot's front edge a house's trench is dug, metres: the boxes of the connection stand just over it, the sidewalk beyond is the street's. */
const DIG_PAST_FRONT = 0.5

/** Clear metres between two pipes where one crosses the other (the street's `rules.crossing.separation`). */
const CROSSING_CLEAR = 0.2
/** The lateral of the street's sewer falls at most this much per metre from the inspection box to the collector, and the water service lies at its deepest this far down (cover 0.8 and its bore). */
const LATERAL_FALL_BOUND = 0.03
const WATER_SERVICE_BOTTOM = -0.85

/** The street pipes that run across the kerb line under the sidewalk, from the house's connections: where each lies along the kerb (`x`) and how low its bottom can be there. */
function overCrossingsOf(connections: readonly { readonly network: string; readonly at: readonly number[]; readonly invert?: number }[], kerb: number): { readonly x: number; readonly bottom: number }[] {
  return connections.flatMap((connection) => {
    if (connection.network === 'water') return [{ x: connection.at[0]!, bottom: WATER_SERVICE_BOTTOM }]
    if (connection.network !== 'sewer') return []
    return [{ x: connection.at[0]!, bottom: (connection.invert ?? -0.4) - LATERAL_FALL_BOUND * Math.max(0, connection.at[2]! - kerb) }]
  })
}

/** The rainwater pipe (NBR 10844): its fall (0.5 % the least), how deep it leaves the sand box, its bore. */
const RAIN = { fall: 0.01, cover: 0.3, bore: 0.1 } as const

/**
 * The rain pipe of one sand box (plan points `[u, y, v]`): along v down to the kerb, then along the kerb under the public sidewalk to the outlet the plan's storm connection declares
 * (`utilities.connections`), falling at `RAIN.fall` the whole way; with no declared outlet it ends straight under the box.
 */
export function rainRunOf(plan: HouseRecord, drain: RainDrain): RoutePoint[] {
  const footprint = houseFootprint(routingPlanOf(plan))
  const kerb = (plan.lot?.rect?.[1] ?? footprint[1] - 1.5) - PUBLIC_SIDEWALK
  const connections = plan.utilities?.connections ?? []
  const outlet = connections.find((c) => c.network === 'storm')?.at[0] ?? drain.x
  const down = Math.max(0, drain.z - kerb)
  const across = Math.abs(outlet - drain.x)
  const first: RoutePoint = [drain.x, -RAIN.cover - RAIN.fall * down, kerb]
  const run: RoutePoint[] = [[drain.x, -RAIN.cover, drain.z], first]
  if (across <= 1e-6) return run
  // the pipes that cross the kerb line over the rain's way pass above it (NBR 12266 and the street's separation table): the rain goes under them, dropped at the kerb before the crossing
  const [from, to] = [Math.min(drain.x, outlet), Math.max(drain.x, outlet)]
  const needed = overCrossingsOf(connections, kerb).filter((crossing) => crossing.x > from - 0.2 && crossing.x < to + 0.2).map((crossing) => crossing.bottom - CROSSING_CLEAR - RAIN.bore / 2)
  const level = Math.min(first[1], ...needed)
  if (level < first[1] - 1e-6) run.push([drain.x, level, kerb])
  run.push([outlet, level - RAIN.fall * across, kerb])
  return run
}

/**
 * The rainwater of the roof, never in the sewer (NBR 10844 and the sewer's operator): from each sand box a pipe of its own falls to the front of the lot and on
 * under the public sidewalk to the kerb, where it lets out into the street's gutter at the connection's outlet.
 */
function rainLayout(plan: HouseRecord, drains: readonly RainDrain[]): { pieces: SewerPiece[]; trenches: Trench[]; boxes: SunkBox[] } {
  const pieces: SewerPiece[] = [], trenches: Trench[] = [], boxes: SunkBox[] = []
  for (const d of drains) {
    const run = rainRunOf(plan, d)
    pieces.push({ points: run, bore: RAIN.bore })
    for (let i = 1; i < run.length; i++) trenches.push(trenchFor(run[i - 1]!, run[i]!, RAIN.bore))
    boxes.push({ u: d.x, v: d.z, size: SAND_BOX.side, bottom: -SAND_BOX.depth, yard: false, lid: false })
  }
  return { pieces, trenches, boxes }
}

/** The house's whole sewer as it is drawn (`sewerNetworkOf`): the collector ends at the outlet the plan's connection declares, else in front of the main drain. */
function sewerNetworkFor(plan: HouseRecord, drains: readonly Drain[]): SewerNetwork {
  const footprint = houseFootprint(routingPlanOf(plan))
  const main = drains.find((d) => d.kind === 'flush') ?? drains[0]!
  const frontV = Math.min(footprint[1] - 1.2, (plan.lot?.rect?.[1] ?? footprint[1] - 1.8) + 0.6)
  const declared = (plan.utilities?.connections ?? []).find((c) => c.network === 'sewer')
  const outlet: readonly [number, number] = declared ? [declared.at[0], declared.at[2]] : [main.u, frontV]
  const parts = (plan as { structure?: { parts?: readonly { id: string; beamKind?: string; aabb: readonly number[]; y0?: number }[] } }).structure?.parts ?? []
  const beams: SewerBeam[] = parts.flatMap((part) => (part.beamKind === 'ground_beam' && part.y0 !== undefined ? [{ rect: [part.aabb[0]!, part.aabb[1]!, part.aabb[2]!, part.aabb[3]!] as const, underside: part.y0 }] : []))
  return sewerNetworkOf({ drains, outlet, beams })!
}

/** The sewer as drawn, for the checks (`validateSewer`): undefined for a plan with no drain. */
export function houseSewerOf(plan: HouseRecord): SewerNetwork | undefined {
  const drains = drainsOf(plan)
  return drains.length ? sewerNetworkFor(plan, drains) : undefined
}

/**
 * The sewer runs of the plan's drains: each fixture down into the ground, a branch with its fall to the collector, the collector to the street. On a street with a network the
 * collector ends at the connection's inspection box (`utilities.connections`), where the street's lateral takes it up at the invert the connection declares.
 */
function sewerLayout(plan: HouseRecord, drains: readonly Drain[]): { pieces: SewerPiece[]; trenches: Trench[]; boxes: SunkBox[] } {
  const network = sewerNetworkFor(plan, drains)
  const pieces: SewerPiece[] = network.pipes.map((pipe) => ({ points: pipe.role === 'branch' ? [[pipe.points[0]![0], RISER_TOP, pipe.points[0]![2]], ...pipe.points] : pipe.points, bore: pipe.bore }))
  const trenches: Trench[] = network.pipes.flatMap((pipe) => pipe.points.slice(1).map((to, step) => trenchFor(pipe.points[step]!, to, pipe.bore)))
  const boxes: SunkBox[] = network.boxes.map(({ u, v, size, bottom, yard }) => ({ u, v, size, bottom, yard }))
  return { pieces, trenches, boxes }
}

/** The plan's drains that go to the sewer, with the bore of each. */
export function drainsOf(plan: HouseRecord): Drain[] {
  return (plan.utilities?.plumbing?.points ?? []).filter((p) => DRAIN_BORE[p.kind] !== undefined).map((p) => ({ u: p.u, v: p.v, bore: DRAIN_BORE[p.kind]!, kind: p.kind }))
}

/** The sewer's buried stretches (points [u, y, v]): what a feed laid later keeps clear of (`RoutingPlan.buried`). */
export function buriedSewerOf(plan: HouseRecord): { readonly a: RoutePoint; readonly b: RoutePoint }[] {
  const drains = drainsOf(plan)
  if (!drains.length) return []
  return sewerLayout(plan, drains).pieces.flatMap((piece) => piece.points.slice(1).map((b, i) => ({ a: piece.points[i]!, b })))
}

/** The electrical feed's trench (NBR 5410): narrow, its bed a sand layer under the conduit; the warning tape laid in the backfill this far over the conduit. */
const FEED = { bore: 0.032, tape: { over: 0.3, width: 0.1, thickness: 0.002 }, box: { side: 0.3, floor: 0.1 } } as const

/** The buried stretches of the plan's conduits (plan points [u, v, y]): where each goes along under the ground, and where it comes up into a ground box. */
function feedLayout(plan: HouseRecord): { readonly runs: { readonly a: RoutePoint; readonly b: RoutePoint }[]; readonly trenches: Trench[]; readonly boxes: SunkBox[] } {
  const conduits = plan.utilities?.electrical?.conduits ?? []
  const runs: { a: RoutePoint; b: RoutePoint }[] = [], trenches: Trench[] = [], boxes: SunkBox[] = []
  const seen = new Set<string>()
  for (const c of conduits) {
    const points = c.points.map((p): RoutePoint => [p[0]!, p[2]!, p[1]!])
    for (let i = 0; i + 1 < points.length; i++) {
      const a = points[i]!, b = points[i + 1]!
      if (a[1] <= FEED_Y + 1e-6 && b[1] <= FEED_Y + 1e-6) {
        runs.push({ a, b })
        trenches.push(trenchFor(a, b, FEED.bore))
        continue
      }
      // where it goes down from the wall's foot to the feed's depth stands a ground box
      const vertical = Math.hypot(a[0] - b[0], a[2] - b[2]) < 1e-3
      const spans = Math.min(a[1], b[1]) <= FEED_Y + 1e-6 && Math.max(a[1], b[1]) >= FEED_EXIT_Y - 1e-6
      const key = `${a[0].toFixed(3)}:${a[2].toFixed(3)}`
      if (!vertical || !spans || seen.has(key)) continue
      seen.add(key)
      boxes.push({ u: a[0], v: a[2], size: FEED.box.side, bottom: FEED_Y - FEED.box.floor, yard: true })
    }
  }
  return { runs, trenches, boxes }
}

/** The bore of the gas line's copper tube, metres (15 mm, NBR 15526). */
const GAS_BORE = 0.015

/** The stretches of the gas lines that pass under the floor (a doorway on their way): each in a trench of its own. The line itself is the house's (`gas_pipe`). */
function gasTrenches(plan: HouseRecord): Trench[] {
  const items = (plan.items ?? []) as readonly { pipe?: { route?: readonly (readonly number[])[] } }[]
  return items.flatMap((item) => {
    const points = (item.pipe?.route ?? []).map((p): RoutePoint => [p[0]!, p[2]!, p[1]!])
    return points.slice(1).flatMap((b, i) => (points[i]![1] < 0 && b[1] < 0 ? [trenchFor(points[i]!, b, GAS_BORE)] : []))
  })
}

/** The warning tape over a buried feed, laid in the backfill: a strip along each run. */
function addWarningTape(THREE: Three, parent: THREE_NS.Group, runs: readonly { readonly a: RoutePoint; readonly b: RoutePoint }[]): void {
  const tape = new BoxBatch()
  const { over, width, thickness } = FEED.tape
  for (const { a, b } of runs) {
    const y = Math.max(a[1], b[1]) + over
    const alongX = Math.abs(b[0] - a[0]) >= Math.abs(b[2] - a[2])
    const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), z0 = Math.min(a[2], b[2]), z1 = Math.max(a[2], b[2])
    tape.add(alongX ? [x0, y, (z0 + z1) / 2 - width / 2, x1, y + thickness, (z0 + z1) / 2 + width / 2] : [(x0 + x1) / 2 - width / 2, y, z0, (x0 + x1) / 2 + width / 2, y + thickness, z1])
  }
  const mesh = tape.mesh(THREE, new THREE.MeshStandardMaterial({ color: 0xd62828, roughness: 0.7 }), 'feed:warning_tape')
  if (mesh) parent.add(mesh)
}

/**
 * The rough-in stage the finished house does not draw: the sewer, laid in its open trenches under the ground (the water and the conduits are the house's own
 * runs, cut into the bare masonry at this stage and embedded later; see `installation-routes`).
 */
export function buildInstallationsStage(THREE: Three, plan: HouseRecord, rain: readonly RainDrain[] = [], paving: readonly Aabb[] = []): THREE_NS.Group {
  const group = new THREE.Group()
  group.name = 'stage:4:installations'
  const drains = drainsOf(plan)
  const feeds = feedLayout(plan)
  const gas = gasTrenches(plan)
  if (!drains.length && !rain.length && !feeds.runs.length && !gas.length) return group
  const mats = {
    pipe: new THREE.MeshStandardMaterial({ color: 0xe8e4dc, roughness: 0.65 }),
    rain: new THREE.MeshStandardMaterial({ color: 0xc8ccd0, roughness: 0.6 }),
    // loose earth, the colour of the soil the trench is dug in, a shade lighter (dry, broken up)
    heap: new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 1 }),
    concrete: new THREE.MeshStandardMaterial({ color: 0x7c7f82, roughness: 0.9 }),
    lid: new THREE.MeshStandardMaterial({ color: 0x8d8f91, roughness: 0.92 }),
  }
  const layout = drains.length ? sewerLayout(plan, drains) : { pieces: [], trenches: [], boxes: [] }
  const rainwater = rainLayout(plan, rain)
  const boxes = [...layout.boxes, ...rainwater.boxes, ...feeds.boxes]
  const parts = (plan as { structure?: { parts?: readonly { id: string; beamKind?: string; aabb: readonly number[] }[] } }).structure?.parts ?? []
  const solids = parts.filter((p) => p.beamKind === 'ground_beam' || /^(ground_beam_|footing_pier_)/.test(p.id)).map((p) => p.aabb as unknown as Rect)
  // the electrical feed has a trench of its own, apart from the sewer's and the rain's
  const lot = plan.lot?.rect as Rect | undefined
  // the lot's own ground is dug open; the public sidewalk and the street, already finished, are not (the connections to the network are cut there by the street's own works)
  const diggable: Rect | undefined = lot && [lot[0], lot[1] - DIG_PAST_FRONT, lot[2], lot[3]]
  const dug = [...layout.trenches, ...rainwater.trenches, ...feeds.trenches, ...gas, ...boxes.map(pitOf)].flatMap((trench): Trench[] => {
    const rect = diggable ? clipTo(trench.rect, diggable) : trench.rect
    return rect ? [{ ...trench, rect }] : []
  })
  addSpoil(THREE, group, dug, mats.heap, { solids, footprint: houseFootprint(routingPlanOf(plan)) as Rect, buildings: (plan.outbuildings ?? []).map((o) => o.aabb as unknown as Rect), ...(lot ? { lot } : {}) })
  // the trenches and pits themselves are the ground's: the house hands them to the host's terrain (`House.excavations`), which digs them for real
  group.userData.excavations = dug.map(excavationOf)
  for (const piece of layout.pieces) addPipe(THREE, group, piece.points, piece.bore / 2, mats.pipe)
  // the rainwater runs apart from the sewer, in a group of its own
  const rainGroup = new THREE.Group()
  rainGroup.name = 'rain_drains'
  for (const piece of rainwater.pieces) addPipe(THREE, rainGroup, piece.points, piece.bore / 2, mats.rain)
  group.add(rainGroup)
  addWarningTape(THREE, group, feeds.runs)
  // the yard's inspection boxes stay once the trench is filled: their lids flush with the ground, from the rough-in to the finished house
  const yard = new THREE.Group()
  yard.name = 'stage:4:sewer_boxes'
  group.userData.yardBoxes = yard
  for (const b of boxes) addSunkBox(THREE, b.yard ? yard : group, b, mats, paving)
  group.userData.sewer = { pieces: layout.pieces, trenches: [...layout.trenches, ...layout.boxes.map(pitOf)].map((t) => t.rect), boxes: layout.boxes }
  group.userData.feeds = { runs: feeds.runs, trenches: [...feeds.trenches, ...feeds.boxes.map(pitOf)].map((t) => t.rect), boxes: feeds.boxes }
  group.userData.rain = { pieces: rainwater.pieces, trenches: [...rainwater.trenches, ...rainwater.boxes.map(pitOf)].map((t) => t.rect), boxes: rainwater.boxes }
  return group
}
