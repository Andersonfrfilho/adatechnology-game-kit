import { DEFERRED_QUEUE_ID, drainDetached } from '@adatechnology/game-contracts'
import { BREACH_GRID_CAP } from '@adatechnology/game-destruction'
import { markPositionsWritten } from '@adatechnology/game-shapes-three'
import type * as THREE_NS from 'three'
import type { DeferredQueue, DestructionEvent, PartUnits, WarmUpProbes } from '@adatechnology/game-contracts'
import type { Kernel, Shared } from '../kernel-types.js'

import type { BreachChange, BreachViewOptions, HouseStructurePart, StructureRangeItem } from './types.js'
import { indexSpansAlong } from './span-index.js'
import { isCoreThrough, isPlasterGone, stampMask } from './stamp-mask.js'
import { publishSolids, standingSolids, withdrawSolids } from './standing-solids.js'
import { extentOf, planeAxesOf, pointOf } from './plane-axes.js'
import type { PlaneAxes } from './plane-axes.js'
export type { BreachViewOptions }

/**
 * Collapses the vertices of a range of a merged mesh to one point (the piece vanishes) and returns what it overwrote. The range is listed in
 * `userData.collapsedRanges` and the mesh's first positions kept in `userData._p0`, so a renderer that rewrites the mesh (the destruction renderer's dents
 * and hidden parts) keeps it collapsed and puts back the right positions.
 */
export function collapseRange(mesh: THREE_NS.Mesh, v0: number, v1: number): Float32Array {
  const pos = mesh.geometry.attributes.position
  const a = pos.array as Float32Array
  const u = mesh.userData
  if (!u._p0) u._p0 = a.slice()
  // what a renderer that takes the range out of the mesh (a part that comes down) draws it with; not enumerable, so it stays out of what copies userData
  if (!u.plainPositions) Object.defineProperty(u, 'plainPositions', { value: u._p0, enumerable: false, configurable: true, writable: true })
  const list: Array<[number, number]> = (u.collapsedRanges ??= [])
  if (!list.some((r) => r[0] === v0 && r[1] === v1)) list.push([v0, v1])
  const saved = a.slice(v0 * 3, v1 * 3)
  const x = a[v0 * 3], y = a[v0 * 3 + 1], z = a[v0 * 3 + 2]
  for (let k = v0; k < v1; k++) { a[k * 3] = x; a[k * 3 + 1] = y; a[k * 3 + 2] = z }
  markPositionsWritten(mesh, v0, v1)
  return saved
}

/** Puts back what `collapseRange` overwrote. */
export function restoreRange(mesh: THREE_NS.Mesh, v0: number, saved: Float32Array): void {
  const pos = mesh.geometry.attributes.position
  ;(pos.array as Float32Array).set(saved, v0 * 3)
  markPositionsWritten(mesh, v0, v0 + saved.length / 3)
  const list: Array<[number, number]> | undefined = mesh.userData.collapsedRanges
  if (list) mesh.userData.collapsedRanges = list.filter((r) => r[0] !== v0)
  withdrawSolids(mesh, v0)
}

/** A stable pseudo-random value in [0, 1) for a grid corner. */
const hash2 = (i: number, j: number): number => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s) }
/** Value noise in [0, 1] on a metric grid (`cell` metres), stable for a point: the ragged edge of the plaster around a hole. */
function noise2(x: number, y: number, cell: number): number {
  const fx = x / cell, fy = y / cell, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j
  const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v)
  return (hash2(i, j) * (1 - su) + hash2(i + 1, j) * su) * (1 - sv) + (hash2(i, j + 1) * (1 - su) + hash2(i + 1, j + 1) * su) * sv
}

/** Metres per texel of the mask that cuts a wall where its units came out. */
const MASK_TEXEL = 0.02
/** Plaster (or concrete cover) that breaks off around a hole: the least and the extra a ragged edge adds, in metres. */
const SPALL_MIN = 0.025, SPALL_RAGGED = 0.045
const PLASTER_REACH = { least: SPALL_MIN, band: SPALL_RAGGED } as const
/** Gap between two blocks of cast concrete laid bare (metres): drawn touching, their faces lay back to back in one plane. */
const CAST_GAP = 0.002
/** Depth of the plaster over the units: what is seen inside the edge of a hole is the units this far behind the face. */
const COVER = 0.015
/** The lumps of concrete left on a member's bars where its blocks broke off: how far in from its faces the bars run, how many a block can leave on each bar, the chance of each and their size (m). */
const LUMP_BAR_INSET = 0.035
const LUMPS_PER_BAR = 1
const LUMP_CHANCE = 0.5
const LUMP_MIN = 0.025
const LUMP_MAX = 0.05
/** The broken stones on the faces of the break above and under a block that came out: how many on each face and their size (m). */
const EDGE_LUMPS = 2
const EDGE_LUMP_MIN = 0.04
const EDGE_LUMP_MAX = 0.08
/** Patches of plaster off a wall a view keeps (the oldest goes). */
const MAX_FLAKES = 64
/** Frames, the strike frame included, a wall may wait in the paint queue before it is painted whatever the frame deadline says. */
const PAINT_WINDOW_TICKS = 3

/** A unit laid bare in a wall, a box in the house's space (centre and size) with its colour. */
interface UnitBox { x: number; y: number; z: number; sx: number; sy: number; sz: number; colour: number }

/** A cell of a wall in the plane of its mask: along the wall from its start (`a` to `b`) and up (`y0` to `y1`). */
interface Span { a: number; b: number; y0: number; y1: number }

/** How far (m) a pillar reaches into a wall's plan box, both ways, to be under that wall's plaster too (a corner pillar in the end of the wall that meets it). */
const PILLAR_REACH = 0.02

/** What a `chip` took out, in the house's space: its centre and its half extents along the wall and up. */
interface ChipBox { center: number[]; along: number; up: number }

/** A round patch in the house's space: an opening or a spall. */
interface Disc { center: number[]; radius: number }

/** A mask in the plane of a wall (along × height): what is cut of the wall's face, or of the units laid bare behind it. */
interface WallMask {
  data: Uint8Array
  texture: THREE_NS.DataTexture
  w: number
  h: number
  /** The plane of the mask: `along` from `start` over `len`, `up` from `y0` over `height` (up the wall, or across a slab lying flat). */
  axes: PlaneAxes
  start: number
  len: number
  y0: number
  height: number
  rect: THREE_NS.Vector4
}

/** The damage view of a wall: its ranges, the shells that draw it cut, the masks, the units laid bare and the damage of each part it draws. */
interface WallView {
  host: string
  parts: string[]
  items: StructureRangeItem[]
  mask: WallMask
  core: WallMask
  unitMaterial: THREE_NS.MeshLambertMaterial
  shells: THREE_NS.Mesh<THREE_NS.BufferGeometry, THREE_NS.Material>[]
  saved: { it: StructureRangeItem; v0: number; data: Float32Array }[] | null
  units: THREE_NS.InstancedMesh | null
  gone: number
  pits: number
  bounds: number[]
  chips: Map<string, ChipBox[]>
  spalls: Map<string, Disc[]>
  openings: Map<string, Disc>
  flakes: number
  fallen: Set<string>
  /** The units of each part still drawn at the last paint, along the wall from its start: what a body bumps into. */
  kept: Map<string, Span[]>
  /** The world recorded damage (chips, an opening) that `kept` does not show yet: `standing` works it out when asked, the paint may come later. */
  keptStale: boolean
}

/** The part of `unit` inside `box` (house space, `[minX, minY, minZ, maxX, maxY, maxZ]`), or null when nothing of it is. */
export function clipToBox(unit: UnitBox, box: readonly number[]): UnitBox | null {
  const lo = [Math.max(unit.x - unit.sx / 2, box[0]!), Math.max(unit.y - unit.sy / 2, box[1]!), Math.max(unit.z - unit.sz / 2, box[2]!)]
  const hi = [Math.min(unit.x + unit.sx / 2, box[3]!), Math.min(unit.y + unit.sy / 2, box[4]!), Math.min(unit.z + unit.sz / 2, box[5]!)]
  if (hi[0]! - lo[0]! <= 1e-4 || hi[1]! - lo[1]! <= 1e-4 || hi[2]! - lo[2]! <= 1e-4) return null
  return { x: (lo[0]! + hi[0]!) / 2, y: (lo[1]! + hi[1]!) / 2, z: (lo[2]! + hi[2]!) / 2, sx: hi[0]! - lo[0]!, sy: hi[1]! - lo[1]!, sz: hi[2]! - lo[2]!, colour: unit.colour }
}

/**
 * Damage of a masonry wall or a concrete member, drawn where it happened. At full detail (LOD 0) the first `chip` (a unit that came out, or a crater a
 * shot broke through one) or the opening of stage 2 moves the wall's range of the merged mesh to a mesh of its own with the same geometry, the same
 * paint and the same material, plus a mask in the plane of the wall: the face is cut only where units came out or were broken through, with a ragged
 * edge of plaster around them. Behind the cut the units next to the hole are drawn (brick with its mortar joints, or rough concrete), themselves cut
 * through where a shot broke them (an irregular crater; the rest of the unit stays), so a hole shows the bricks of the wall and goes through where
 * units are missing or broken. The rest of the wall stays exactly as the house painted it. At LOD 1 and 2 the wall goes back to its box (the
 * renderer's patch marks the damage). Fragments, spalling and the rebar cage belong to the destruction renderer.
 */
/** The unit vector of an axis, for a shader that reads a coordinate as `dot(position, axis)`. */
const axisVector = (axis: number): [number, number, number] => [axis === 0 ? 1 : 0, axis === 1 ? 1 : 0, axis === 2 ? 1 : 0]

/** Whether a stone `unit` was cut by the part's box to less than half of what it was laid as (`size`, along, up, across) on some side. */
function isSliver(unit: UnitBox, size: readonly [number, number, number]): boolean {
  return Math.min(unit.sx, unit.sy, unit.sz) < 0.5 * Math.min(...size)
}

/** Whether two broken stones (drawn as icosahedra a little over half their box across, turned any way) can meet: their centres closer than their reach. */
function overlapsStone(a: UnitBox, b: UnitBox): boolean {
  const reach = 0.62 * (Math.max(a.sx, a.sy, a.sz) + Math.max(b.sx, b.sy, b.sz))
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < reach
}

/** A unit box from its centre and size along the plane's axes (along, up, across). */
function unitBoxOf(axes: PlaneAxes, centre: readonly [number, number, number], size: readonly [number, number, number], colour: number): UnitBox {
  const [x, y, z] = pointOf(axes, centre[0], centre[1], centre[2]), [sx, sy, sz] = pointOf(axes, size[0], size[1], size[2])
  return { x, y, z, sx, sy, sz, colour }
}

/**
 * Inside the coat of a part drawn by a view (`bounds`, house space): the coat covers its two faces and closes a wall at its two ends and over its top, a slab lying flat at its four edges, so a
 * unit laid bare stops under it there as it does under the faces (`COVER`), or its face lies in the plane of the coat's and the two fight (CLAUDE.md §13).
 */
function coatedInside(bounds: readonly number[], axes: PlaneAxes): number[] {
  const inner = [...bounds]
  inner[axes.along] = bounds[axes.along]! + COVER
  inner[axes.along + 3] = bounds[axes.along + 3]! - COVER
  inner[axes.up + 3] = bounds[axes.up + 3]! - COVER
  if (axes.up !== 1) inner[axes.up] = bounds[axes.up]! + COVER
  // and under its faces: a part drawn thinner than the structure's box (a balcony's slab) would have the units' faces in the plane of its own
  inner[axes.across] = bounds[axes.across]! + COVER
  inner[axes.across + 3] = bounds[axes.across + 3]! - COVER
  return inner
}

export function installDestructionBreach(K: Kernel, _shared: Shared): void {
  const { THREE, fragmentMaterial, invalidate, invalidateShadow } = K

  /** The painting of every house of this renderer, as one queue for a frame budget; `attached` is set by the budget and read by every view's `flush()`. */
  const paintState = { attached: false }
  const paintQueues = new Set<DeferredQueue>()
  const paintQueue: DeferredQueue = {
    id: DEFERRED_QUEUE_ID.BREACH_PAINT,
    pending: (frame) => { advanceTick(frame); let n = 0; for (const q of paintQueues) n += q.pending(); return n },
    run(deadline, clock) {
      countRunAsFrame()
      strike.inRenderer = true
      let ran = 0
      try {
        // each house keeps its own quota of walls (`owedWalls`): one house spending the deadline cannot starve the walls of another
        for (const q of [...paintQueues]) if (q.pending() > 0) ran += q.run(deadline, clock)
      } finally {
        strike.inRenderer = false
      }
      return ran
    },
    flush() { for (const q of [...paintQueues]) q.flush() },
    attach() { paintState.attached = true },
    detach() { paintState.attached = false },
  }

  /**
   * The walls cut since the last frame, of every house of this renderer, as one queue for a frame budget: a blast sends a wall many events (one per part
   * it cuts) and each used to repaint it; each wall cut is painted once, every house in one unit, every frame before the render (`DEFERRED_PRIORITY`).
   */
  const cutState = { attached: false }
  /** Frames the budget has polled the breach queues: `tick` advances once per new `pending(frame)`; a wall queued at tick `n` is overdue from tick `n + PAINT_WINDOW_TICKS`. */
  const strike = { tick: 0, frame: undefined as number | undefined, polled: false, inRenderer: false }
  /** No frame number polled since the last run: the run is the frame, so the window still counts down. */
  const countRunAsFrame = (): void => {
    if (!strike.polled) strike.tick++
    strike.polled = false
  }
  const advanceTick = (frame: number | undefined): void => {
    if (frame === undefined) return
    strike.polled = true
    if (frame === strike.frame) return
    strike.frame = frame
    strike.tick++
  }
  const cutPainters = new Set<{ pending(): boolean; run(): void }>()
  const cutQueue: DeferredQueue = {
    id: DEFERRED_QUEUE_ID.BREACH_CUT,
    // the whole pass is one unit: a forced run (the budget spent by the blast's own events) still paints every house cut in that frame
    pending: (frame) => {
      advanceTick(frame)
      for (const painter of cutPainters) if (painter.pending()) return 1
      return 0
    },
    run() {
      let ran = 0
      for (const painter of [...cutPainters]) {
        if (!painter.pending()) continue
        painter.run()
        ran = 1
      }
      return ran
    },
    flush() { for (const painter of [...cutPainters]) painter.run() },
    attach() { cutState.attached = true },
    detach() {
      cutState.attached = false
      for (const painter of [...cutPainters]) painter.run()
    },
  }

  function createBreachView(opts: BreachViewOptions) {
    const { house, structure } = opts
    const views = new Map<string, WallView>()
    /** Walls whose damage changed and whose masks and units are repainted at the next `flush` or by the paint queue (value: the tick they were queued at). */
    const dirty = new Map<WallView, number>()
    /** Where the last damage event of this house landed (its space; the events carry no blast centre): the paint queue takes the walls nearest to it first. */
    const lastStrike = [0, 0, 0]
    let hasStrike = false
    const strikeDistance = (view: WallView): number => {
      if (!hasStrike) return 0
      const b = view.bounds
      const dx = (b[0]! + b[3]!) / 2 - lastStrike[0]!, dy = (b[1]! + b[4]!) / 2 - lastStrike[1]!, dz = (b[2]! + b[5]!) / 2 - lastStrike[2]!
      const distance = dx * dx + dy * dy + dz * dz
      return Number.isFinite(distance) ? distance : Infinity
    }
    /** Frames since the frame whose drain first saw the wall: 0 in the strike frame (the tick advances before the run). */
    const ageOf = (queuedAt: number): number => strike.tick - queuedAt - 1
    const isOverdue = (view: WallView): boolean => ageOf(dirty.get(view)!) >= PAINT_WINDOW_TICKS - 1
    /** `view` goes before `best`: overdue walls first, then the nearest to the last strike, then by id (a total order that does not depend on the order they were queued). */
    const comesBefore = (view: WallView, best: WallView): boolean => {
      const overdue = isOverdue(view)
      if (overdue !== isOverdue(best)) return overdue
      const distance = strikeDistance(view), bestDistance = strikeDistance(best)
      return distance !== bestDistance ? distance < bestDistance : view.host < best.host
    }
    /** The next wall to paint. Without a frame budget: the order they were queued (the house keeps that child order of its unit meshes). */
    const nextDirty = (): WallView | undefined => {
      if (!paintState.attached) return dirty.keys().next().value
      let best: WallView | undefined
      for (const view of dirty.keys()) if (best === undefined || comesBefore(view, best)) best = view
      return best
    }
    /**
     * How many walls the next run must paint whatever the deadline says: the walls past their window; else enough of the walls of earlier frames to empty
     * the queue by the window, none for the walls that entered in this frame (21 queued at once: 0, 11, 10). Without a frame budget: one.
     */
    const owedWalls = (): number => {
      if (!paintState.attached) return 1
      let oldest = 0, overdue = 0, older = 0
      for (const queuedAt of dirty.values()) {
        const age = ageOf(queuedAt)
        if (age >= PAINT_WINDOW_TICKS - 1) overdue++
        if (age >= 1) older++
        oldest = Math.max(oldest, age)
      }
      if (overdue > 0) return overdue
      return older === 0 ? 0 : Math.ceil(older / (PAINT_WINDOW_TICKS - oldest))
    }
    const queueForPaint = (view: WallView): void => { if (!dirty.has(view)) dirty.set(view, strike.tick) }
    /** Walls cut since the cut queue last ran, while a frame budget owns it (`cutQueue`): painted once each by it. */
    const cutWalls = new Set<WallView>()
    const paintCut = (): void => {
      if (cutWalls.size === 0) return
      for (const view of cutWalls) paint(view)
      cutWalls.clear()
      invalidate(); invalidateShadow()
    }
    const cutPainter = { pending: () => cutWalls.size > 0, run: paintCut }
    cutPainters.add(cutPainter)
    const paintBudgetMs = opts.paintBudgetMs ?? Infinity
    /** Views of walls that broke or fell, whose ranges are still collapsed. */
    const dropped: WallView[] = []
    let lod = 0
    let paintsWaitForFlush = false
    const unitGeometry = new THREE.BoxGeometry(1, 1, 1)
    let released = false
    let lumpShape: THREE_NS.BufferGeometry | null = null
    /** A broken stone of unit size: an icosahedron with its corners pushed in and out, flat-shaded so its facets read as fractures. */
    const lumpGeometry = (): THREE_NS.BufferGeometry => {
      if (lumpShape) return lumpShape
      const g = new THREE.IcosahedronGeometry(0.62, 0).toNonIndexed()
      const at = g.getAttribute('position')
      const moved = new Map<string, number>()
      for (let i = 0; i < at.count; i++) {
        const key = `${at.getX(i).toFixed(3)},${at.getY(i).toFixed(3)},${at.getZ(i).toFixed(3)}`
        let k = moved.get(key)
        if (k === undefined) { const x = Math.sin(moved.size * 12.9898 + 4.1) * 43758.5453; k = 0.7 + 0.45 * (x - Math.floor(x)); moved.set(key, k) }
        at.setXYZ(i, at.getX(i) * k, at.getY(i) * k * 0.85, at.getZ(i) * k)
      }
      g.computeVertexNormals()
      lumpShape = g
      return g
    }
    const tmp = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(), c: new THREE.Color() }

    /** A world point in the house's own space (the space of the structure's parts). */
    const local = (p: number[]): number[] => {
      // only the house itself (and its parents): the point needs its matrix, not the ~1,300 parts under it
      house.updateWorldMatrix(true, false)
      const v = house.worldToLocal(tmp.p.set(p[0]!, p[1]!, p[2]!))
      return [v.x, v.y, v.z]
    }

    const markStrike = (point: number[]): void => {
      if (!paintState.attached) return
      house.updateWorldMatrix(true, false)
      const v = house.worldToLocal(tmp.p.set(point[0]!, point[1]!, point[2]!))
      lastStrike[0] = v.x; lastStrike[1] = v.y; lastStrike[2] = v.z
      hasStrike = true
    }

    /**
     * The units of a part: one cell per unit of its courses (running or stack bond), up from `y0`, along the host wall (`mask`) from the wall's start: a beam
     * on the wall starts where the wall does, a pillar in the wall where it stands along it.
     */
    function cells(part: HouseStructurePart, units: PartUnits, mask: { axes: PlaneAxes; start: number }) {
      const [a0, a1] = extentOf(part, mask.axes.along), [up0, up1] = extentOf(part, mask.axes.up)
      const len = a1 - a0
      const offset = a0 - mask.start
      // a part with more units than the world's grid takes is laid, as the world lays it (`unitGrid`), in merged units: a whole floor slab in blocks of 10 cm was
      // tens of thousands of cells a hit
      const merge = Math.max(1, Math.ceil(Math.sqrt((Math.max(1, Math.round((up1 - up0) / units.size[1])) * Math.max(1, Math.round(len / units.size[0]))) / BREACH_GRID_CAP)))
      const ul = units.size[0] * merge, uh = units.size[1] * merge
      const rows = Math.max(1, Math.round((up1 - up0) / uh))
      const rowH = (up1 - up0) / rows
      const per = Math.max(1, Math.round(len / ul))
      const w = len / per
      const out: { a: number; b: number; y0: number; y1: number; r: number; i: number }[] = []
      for (let r = 0; r < rows; r++) {
        const shift = units.bond === 'running' && (r & 1) ? w / 2 : 0
        for (let i = 0; i < per + (shift ? 1 : 0); i++) {
          const a = Math.max(0, i * w - shift), b = Math.min(len, i * w - shift + w)
          if (b - a > 1e-3) out.push({ a: offset + a, b: offset + b, y0: up0 + r * rowH, y1: up0 + (r + 1) * rowH, r, i })
        }
      }
      return out
    }

    // the riders of a wall ask for the spec of every part of the house on every hit: an index per spec object, not a scan per id
    const specIndex = new WeakMap<object, Map<string, NonNullable<ReturnType<typeof opts.spec>>['parts'][number]>>()
    const specOf = (id: string) => {
      const spec = opts.spec()
      if (!spec?.parts) return undefined
      let index = specIndex.get(spec.parts)
      if (!index) {
        index = new Map()
        for (const q of spec.parts) if (!index.has(q.id)) index.set(q.id, q)
        specIndex.set(spec.parts, index)
      }
      return index.get(id)
    }
    const same = (a: number[], b: number[]) => a.every((x, k) => Math.abs(x - b[k]!) < 1e-3)

    /**
     * The part whose mesh draws `partId`: itself, or for a beam the house draws inside the wall under it (a bond beam behind the wall's plaster), that
     * wall.
     */
    // the structure's parts and their meshes are fixed once the house is built (`pieces.ts`): who draws a part never changes, so each answer is kept
    const hostOfCache = new Map<string, string | null>()
    function hostOf(partId: string): string | null {
      let host = hostOfCache.get(partId)
      if (host === undefined) hostOfCache.set(partId, (host = findHostOf(partId)))
      return host
    }
    function findHostOf(partId: string): string | null {
      if (structure.meshesOf(partId).some((it) => it.mesh)) return partId
      const part = structure.byId.get(partId)
      if (!part) return null
      for (const q of structure.parts) {
        if (q.id !== partId && same(q.aabb, part.aabb) && Math.abs(q.y1 - part.y0) < 0.01 && structure.meshesOf(q.id).some((it) => it.mesh)) return q.id
      }
      return part.role === 'column' ? wallAround(part) : null
    }

    /**
     * Every wall that draws `partId`: its host, and for a pillar each drawn wall it stands in. A pillar at a corner is under the plaster of both walls that meet there (each
     * wall's mesh runs past the other's face to close the corner): what breaks off it opens both faces, and the corner itself goes, not the face of one wall only.
     */
    const hostsOfCache = new Map<string, readonly string[]>()
    function hostsOf(partId: string): readonly string[] {
      let hosts = hostsOfCache.get(partId)
      if (!hosts) hostsOfCache.set(partId, (hosts = findHostsOf(partId)))
      return hosts
    }
    function findHostsOf(partId: string): readonly string[] {
      const part = structure.byId.get(partId)
      if (part?.role === 'column' && !structure.meshesOf(partId).some((it) => it.mesh)) return wallsAround(part)
      const host = hostOf(partId)
      return host ? [host] : []
    }

    /** The drawn wall a pillar stands in (its centre in the wall's plan box, its height along the wall's): the pillar is under that wall's plaster. */
    function wallAround(part: { id: string; aabb: readonly number[]; y0: number; y1: number }): string | null {
      return wallsAround(part)[0] ?? null
    }

    /**
     * The drawn walls a pillar stands in, along their height: first the one its centre is in (the wall it is laid in), then any other whose plan box it reaches into by more
     * than `PILLAR_REACH` both ways. A corner pillar (laid along one wall, 30 x 14 cm) reaches into the end of the other wall, which runs over it to close the corner.
     */
    const wallsAroundCache = new Map<string, readonly string[]>()
    function wallsAround(part: { id: string; aabb: readonly number[]; y0: number; y1: number }): readonly string[] {
      let walls = wallsAroundCache.get(part.id)
      if (!walls) wallsAroundCache.set(part.id, (walls = findWallsAround(part)))
      return walls
    }
    function findWallsAround(part: { id: string; aabb: readonly number[]; y0: number; y1: number }): readonly string[] {
      const cu = (part.aabb[0]! + part.aabb[2]!) / 2, cv = (part.aabb[1]! + part.aabb[3]!) / 2
      const first: string[] = [], other: string[] = []
      for (const q of structure.parts) {
        if (q.id === part.id || (q.role !== 'wall' && q.role !== 'partition') || !structure.meshesOf(q.id).some((it: { mesh?: unknown }) => it.mesh)) continue
        if (Math.min(q.y1, part.y1) - Math.max(q.y0, part.y0) <= 0.5) continue
        const inside = cu >= q.aabb[0] - 1e-3 && cu <= q.aabb[2] + 1e-3 && cv >= q.aabb[1] - 1e-3 && cv <= q.aabb[3] + 1e-3
        const reaches = Math.min(q.aabb[2], part.aabb[2]!) - Math.max(q.aabb[0], part.aabb[0]!) > PILLAR_REACH && Math.min(q.aabb[3], part.aabb[3]!) - Math.max(q.aabb[1], part.aabb[1]!) > PILLAR_REACH
        if (inside) first.push(q.id)
        else if (reaches) other.push(q.id)
      }
      return [...first, ...other]
    }

    /**
     * The along range of the host wall (from its start) where pillars stand in it, drawn by the wall or by their own mesh: no brick of the wall is drawn
     * there, even once the pillar's concrete is gone (its cage is left).
     */
    const pillarSpans = (view: { host: string; mask: { axes: PlaneAxes; start: number } }): { a: number; b: number; y0: number; y1: number }[] =>
      structure.parts.filter((q: { id: string; role: string; aabb: number[]; y0: number; y1: number }) => q.role === 'column' && wallsAround(q).includes(view.host)).map((q: { aabb: number[]; y0: number; y1: number }) => {
        const [from, to] = extentOf(q, view.mask.axes.along), [y0, y1] = extentOf(q, view.mask.axes.up)
        return { a: from - view.mask.start, b: to - view.mask.start, y0, y1 }
      })

    /**
     * The window gaps of the host wall, along it (from its start) and up: the plan's openings of that wall. No brick of the wall is drawn in them; a window
     * stands there (its frame and glass are pieces of their own), and a wall drawn with bricks behind its glass is a wall that was never cut for it.
     */
    const windowGaps = (view: { host: string; mask: { start: number } }): Span[] =>
      ((structure.openings ?? []) as readonly { kind: string; wall: string; from: number; to: number; y0: number; y1: number }[])
        .filter((o) => o.kind === 'window' && o.wall === view.host)
        .map((o) => ({ a: Math.min(o.from, o.to) - view.mask.start, b: Math.max(o.from, o.to) - view.mask.start, y0: o.y0, y1: o.y1 }))

    /**
     * A brick cut at the edges of the window gaps it meets (the courses are laid up to the jamb, the sill and the lintel); nothing when its middle lies in
     * one. A brick that only reaches into a gap is cut along the side its middle is on.
     */
    function outsideGaps<T extends Span>(c: T, gaps: readonly Span[]): T[] {
      let { a, b, y0, y1 } = c
      for (const g of gaps) {
        if (y1 <= g.y0 || y0 >= g.y1 || b <= g.a || a >= g.b) continue
        const s = (a + b) / 2, y = (y0 + y1) / 2
        const outS = Math.max(g.a - s, s - g.b, 0), outY = Math.max(g.y0 - y, y - g.y1, 0)
        if (outS <= 0 && outY <= 0) return []
        if (outS >= outY) { if (s <= g.a) b = Math.min(b, g.a); else a = Math.max(a, g.b) }
        else if (y <= g.y0) y1 = Math.min(y1, g.y0)
        else y0 = Math.max(y0, g.y1)
      }
      return b - a > 1e-3 && y1 - y0 > 1e-3 ? [{ ...c, a, b, y0, y1 }] : []
    }

    /** The beams with units the house draws inside the range of `hostId` (see `hostOf`). */
    const ridersCache = new Map<string, readonly string[]>()
    const riders = (hostId: string): readonly string[] => {
      const cached = ridersCache.get(hostId)
      if (cached) return cached
      const found = findRiders(hostId)
      // the units come from the spec: before the house has one, the answer is not kept
      if (opts.spec()) ridersCache.set(hostId, found)
      return found
    }
    const findRiders = (hostId: string): readonly string[] =>
      structure.parts.filter((q) => q.id !== hostId && specOf(q.id)?.units && hostsOf(q.id).includes(hostId) && !structure.meshesOf(q.id).some((it) => it.mesh)).map((q) => q.id)

    /**
     * The clone of a wall's material that a shell draws with: it discards what `mask` cuts, through the matrix `toHouse` (the shell's space to the house's). The one
     * maker of the shell's material: the shells of play and the house's warm-up probe (`warmUpProbes`) take it here, so the probe links the very programs of play.
     */
    function shellMaterial(base: THREE_NS.Material, mask: WallMask, toHouse: { value: THREE_NS.Matrix4 }): THREE_NS.Material {
      const material = base.clone()
      // the hook and the key are read now, not through `base` later: the clone the warm-up keeps for its program must not hold the wall's material (and its textures)
      const baseCompile = base.onBeforeCompile as ((sh: THREE_NS.WebGLProgramParametersWithUniforms) => void) | undefined
      const baseKey = base.customProgramCacheKey?.() ?? ''
      material.onBeforeCompile = (sh: THREE_NS.WebGLProgramParametersWithUniforms) => {
        baseCompile?.(sh)
        sh.uniforms.uToHouse = toHouse
        sh.uniforms.uMask = { value: mask.texture }
        sh.uniforms.uMaskRect = { value: mask.rect }
        sh.uniforms.uMaskAlong = { value: axisVector(mask.axes.along) }
        sh.uniforms.uMaskUp = { value: axisVector(mask.axes.up) }
        sh.vertexShader = sh.vertexShader
          .replace('void main() {', 'uniform mat4 uToHouse;\nvarying vec3 vHousePos;\nvoid main() {')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHousePos = (uToHouse * vec4(transformed, 1.0)).xyz;')
        sh.fragmentShader = sh.fragmentShader
          .replace('void main() {', 'uniform sampler2D uMask;\nuniform vec4 uMaskRect;\nuniform vec3 uMaskAlong;\nuniform vec3 uMaskUp;\nvarying vec3 vHousePos;\nvoid main() {\n'
            + '  vec2 mUv = vec2((dot(vHousePos, uMaskAlong) - uMaskRect.x) / uMaskRect.z, (dot(vHousePos, uMaskUp) - uMaskRect.y) / uMaskRect.w);\n'
            + '  if (mUv.x >= 0.0 && mUv.x <= 1.0 && mUv.y >= 0.0 && mUv.y <= 1.0 && texture2D(uMask, mUv).r > 0.5) discard;')
      }
      material.customProgramCacheKey = () => 'breachMask' + baseKey
      return material
    }

    /** The wall's range of the merged mesh as a mesh of its own, same transform, with a clone of its material that discards what the mask cuts. */
    function shell(it: StructureRangeItem, mask: WallMask) {
      const g0 = it.mesh.geometry, g = new THREE.BufferGeometry()
      const src = it.mesh.userData._p0 || g0.attributes.position.array
      for (const [name, attr] of Object.entries(g0.attributes)) {
        const k = attr.itemSize
        g.setAttribute(name, new THREE.BufferAttribute((name === 'position' ? src : attr.array).slice(it.v0 * k, it.v1 * k), k))
      }
      if (g0.index) {
        const ix = g0.index.array.slice(it.i0, it.i1)
        for (let k = 0; k < ix.length; k++) ix[k] -= it.v0
        g.setIndex(new THREE.BufferAttribute(ix, 1))
      }
      g.computeBoundingBox(); g.computeBoundingSphere()
      const toHouse = { value: new THREE.Matrix4() }
      const material = shellMaterial(it.mesh.material as THREE_NS.Material, mask, toHouse)
      const mesh = new THREE.Mesh(g, material)
      mesh.name = 'breach-shell'
      mesh.userData.breachMask = mask
      // a mark that lands on the wall where it is cut goes on what is behind (the decals of the destruction renderer ask this)
      mesh.userData.cutAt = (p: { x: number; y: number; z: number }) => {
        const v = local([p.x, p.y, p.z])
        const i = Math.floor((v[mask.axes.along]! - mask.start) / mask.len * mask.w), j = Math.floor((v[mask.axes.up]! - mask.y0) / mask.height * mask.h)
        return i >= 0 && i < mask.w && j >= 0 && j < mask.h && mask.data[j * mask.w + i] > 127
      }
      mesh.position.copy(it.mesh.position); mesh.quaternion.copy(it.mesh.quaternion); mesh.scale.copy(it.mesh.scale)
      mesh.castShadow = it.mesh.castShadow; mesh.receiveShadow = it.mesh.receiveShadow; mesh.renderOrder = it.mesh.renderOrder
      mesh.onBeforeRender = () => { house.updateWorldMatrix(true, false); toHouse.value.copy(house.matrixWorld).invert().multiply(mesh.matrixWorld) }
      it.mesh.parent!.add(mesh)
      mesh.updateMatrixWorld(true)
      toHouse.value.copy(house.matrixWorld).invert().multiply(mesh.matrixWorld)
      return mesh
    }

    /**
     * The material of the units laid bare in a wall: white lit by the colour of each instance, cut through where shots broke the units (`core`, a mask
     * like the wall's), and darker on the faces seen from inside a unit (the walls of a crater).
     */
    /** The plaster mask of the view on its units' material too (`breachMask`), beside the core mask, so what reads the view (a test) finds both. */
    const withMask = <TMaterial extends THREE_NS.Material>(material: TMaterial, mask: WallMask): TMaterial => {
      material.userData.breachMask = mask
      return material
    }

    function unitsMaterial(core: WallMask) {
      const material = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide })
      material.onBeforeCompile = (sh: THREE_NS.WebGLProgramParametersWithUniforms) => {
        sh.uniforms.uCore = { value: core.texture }
        sh.uniforms.uCoreRect = { value: core.rect }
        sh.uniforms.uCoreAlong = { value: axisVector(core.axes.along) }
        sh.uniforms.uCoreUp = { value: axisVector(core.axes.up) }
        sh.vertexShader = sh.vertexShader
          .replace('void main() {', 'varying vec3 vHousePos;\nvoid main() {')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nvHousePos = (instanceMatrix * vec4(transformed, 1.0)).xyz;\n#else\nvHousePos = transformed;\n#endif')
        sh.fragmentShader = sh.fragmentShader
          .replace('void main() {', 'uniform sampler2D uCore;\nuniform vec4 uCoreRect;\nuniform vec3 uCoreAlong;\nuniform vec3 uCoreUp;\nvarying vec3 vHousePos;\nvoid main() {\n'
            + '  vec2 cUv = vec2((dot(vHousePos, uCoreAlong) - uCoreRect.x) / uCoreRect.z, (dot(vHousePos, uCoreUp) - uCoreRect.y) / uCoreRect.w);\n'
            + '  if (cUv.x >= 0.0 && cUv.x <= 1.0 && cUv.y >= 0.0 && cUv.y <= 1.0 && texture2D(uCore, cUv).r > 0.5) discard;')
          .replace('#include <color_fragment>', '#include <color_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb *= 0.55;')
      }
      material.customProgramCacheKey = () => 'breachCore'
      material.userData.breachCore = core
      return material
    }

    /** The box, in the house's space, of what the merged mesh draws of a wall (its ranges, as the house built them): no unit of its damage goes past it. */
    function drawnBounds(items: StructureRangeItem[]): number[] {
      // the house and the chain over each mesh, not the whole tree under the house
      house.updateWorldMatrix(true, false)
      const box = new THREE.Box3(), toHouse = new THREE.Matrix4().copy(house.matrixWorld).invert()
      for (const it of items) {
        it.mesh.updateWorldMatrix(true, false)
        const a = it.mesh.userData._p0 || it.mesh.geometry.attributes.position.array
        tmp.m.multiplyMatrices(toHouse, it.mesh.matrixWorld)
        for (let k = it.v0; k < it.v1; k++) box.expandByPoint(tmp.p.set(a[k * 3], a[k * 3 + 1], a[k * 3 + 2]).applyMatrix4(tmp.m))
      }
      return [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z]
    }

    /** The mask in the plane of the host wall (along the wall × height), spanning the host and the beams it draws. */
    function maskOf(hostId: string, parts: string[]): WallMask {
      const host = structure.byId.get(hostId)!
      const axes = planeAxesOf(host)
      const [start, end] = extentOf(host, axes.along)
      const y0 = Math.min(...parts.map((id) => extentOf(structure.byId.get(id)!, axes.up)[0])), y1 = Math.max(...parts.map((id) => extentOf(structure.byId.get(id)!, axes.up)[1]))
      const len = end - start
      const w = Math.max(2, Math.min(2048, Math.ceil(len / MASK_TEXEL))), h = Math.max(2, Math.min(1024, Math.ceil((y1 - y0) / MASK_TEXEL)))
      const data = new Uint8Array(w * h)
      const texture = new THREE.DataTexture(data, w, h, THREE.RedFormat)
      texture.magFilter = THREE.LinearFilter; texture.minFilter = THREE.LinearFilter; texture.needsUpdate = true
      return { data, texture, w, h, axes, start, len, y0, height: y1 - y0, rect: new THREE.Vector4(start, y0, len, y1 - y0) }
    }

    /** A brick cut at the faces of the pillars it meets (the wall is laid against the pillar); nothing when it lies inside one. */
    function besidePillars<T extends { a: number; b: number; y0: number; y1: number }>(c: T, pillars: readonly { a: number; b: number; y0: number; y1: number }[]): T[] {
      let { a, b } = c
      for (const k of pillars) {
        if (c.y1 <= k.y0 || c.y0 >= k.y1 || b <= k.a || a >= k.b) continue
        const centre = (a + b) / 2
        if (centre > k.a && centre < k.b) return []
        if (centre <= k.a) b = Math.min(b, k.a)
        else a = Math.max(a, k.b)
      }
      return b - a > 1e-3 ? [{ ...c, a, b }] : []
    }

    /** Distance from a point (along, y) to a box [a, b] × [c, d] (0 inside). */
    const boxDistance = (s: number, y: number, a: number, b: number, c: number, d: number) => Math.hypot(Math.max(a - s, 0, s - b), Math.max(c - y, 0, y - d))

    /** Distance outside the ellipse inscribed in a box (centre `cs`, `cy`, half sizes `rs`, `ry`), roughly in metres (negative inside). */
    const ellipseDistance = (s: number, y: number, cs: number, cy: number, rs: number, ry: number) =>
      (Math.hypot((s - cs) / Math.max(rs, 1e-4), (y - cy) / Math.max(ry, 1e-4)) - 1) * Math.min(rs, ry)

    /** Share of a cell [a, b] × [y0, y1] the boxes cover (overlaps between them counted once, on a coarse grid). */
    function covered(c: Span, boxes: { s0: number; s1: number; y0: number; y1: number }[]): number {
      const n = 8
      let hit = 0
      for (let j = 0; j < n; j++) {
        const y = c.y0 + ((j + 0.5) / n) * (c.y1 - c.y0)
        for (let i = 0; i < n; i++) {
          const s = c.a + ((i + 0.5) / n) * (c.b - c.a)
          if (boxes.some((k) => s >= k.s0 && s <= k.s1 && y >= k.y0 && y <= k.y1)) hit++
        }
      }
      return hit / (n * n)
    }

    /**
     * The bricks of `id` the world took (its chips, its opening) and the ones left, along the wall: all of it from what the world recorded in the view,
     * never from what is painted, so what a body bumps into does not wait for the paint.
     */
    function splitUnits(view: WallView, id: string, around: { pillars: readonly { a: number; b: number; y0: number; y1: number }[]; gaps: readonly Span[] }) {
      const { mask } = view
      const along = (p: number[]) => p[mask.axes.along]! - mask.start
      const upOf = (p: number[]) => p[mask.axes.up]!
      const part = structure.byId.get(id)!, units = specOf(id)!.units!, chips = view.chips.get(id)!, opening = view.openings.get(id)
      // the bricks stop at the pillars standing in the wall (the concrete is cast between them); a part that broke or fell has none left
      const own = cells(part, units, mask)
      const all = (id === view.host ? own.flatMap((c) => besidePillars(c, around.pillars)) : own).flatMap((c) => outsideGaps(c, around.gaps))
      const holes: typeof all = [], kept: typeof all = []
      if (view.fallen.has(id)) return { all, kept, holes: all, boxes: [] }
      const boxes = chips.map((k) => ({ s0: along(k.center) - k.along, s1: along(k.center) + k.along, y0: upOf(k.center) - k.up, y1: upOf(k.center) + k.up }))
      // the world's units and the drawn bricks do not share joints (its units are merged and shifted by bond): a brick goes when the world took most
      // of it and the unit under its middle, or it is drawn hanging where the world has nothing
      const gone = (c: Span) => {
        const over = boxes.filter((k) => k.s1 > c.a && k.s0 < c.b && k.y1 > c.y0 && k.y0 < c.y1)
        const share = covered(c, over)
        if (share >= 0.9) return true
        const s = (c.a + c.b) / 2, y = (c.y0 + c.y1) / 2
        return share >= 0.5 && over.some((k) => s >= k.s0 && s <= k.s1 && y >= k.y0 && y <= k.y1)
      }
      const open = (c: Span) => gone(c) || (opening !== undefined && Math.hypot((c.a + c.b) / 2 - along(opening.center), (c.y0 + c.y1) / 2 - upOf(opening.center)) < opening.radius)
      for (const c of all) (open(c) ? holes : kept).push(c)
      return { all, kept, holes, boxes }
    }

    /** `kept` of every part of the view from what the world recorded, without painting. */
    function refreshKept(view: WallView): void {
      const around = { pillars: pillarSpans(view), gaps: windowGaps(view) }
      for (const id of view.parts) view.kept.set(id, splitUnits(view, id, around).kept)
      view.keptStale = false
      publishStanding(view)
    }

    /**
     * What stands of the wall (`kept`), as the boxes an engine collides with in place of the ranges the cut collapsed: the first range lists them, the others none (they draw the
     * same wall). Without them the collapsed range measures to nothing and the wall has no body: a thrown grenade went through it after one shot.
     */
    function publishStanding(view: WallView): void {
      if (!view.saved) return
      const { mask } = view
      const along = (p: number[]) => p[mask.axes.along]! - mask.start
      const upOf = (p: number[]) => p[mask.axes.up]!
      const parts = view.parts.map((id) => {
        const part = structure.byId.get(id)!
        const [across0, across1] = extentOf(part, mask.axes.across)
        const thick = across1 - across0, mid = (across0 + across1) / 2
        const gone = (view.chips.get(id) ?? []).map((k) => ({ a: along(k.center) - k.along, b: along(k.center) + k.along, y0: upOf(k.center) - k.up, y1: upOf(k.center) + k.up }))
        return { spans: view.kept.get(id) ?? [], gone, thick, mid }
      })
      const line = { axes: mask.axes, start: mask.start, open: view.core }
      view.items.forEach((it, k) => publishSolids(it.mesh, it.v0, it.v1, k === 0 ? standingSolids(THREE, house, it.mesh, line, parts) : []))
    }

    /**
     * The damage of the view, drawn again: which units of each part are gone, where shots broke through the units that stay (a crater: an irregular
     * hole through the unit, the plaster broken off around it), the masks (what is gone or broken through, plus a ragged edge of plaster around it,
     * and the opening) and the units seen inside the edge of the cut.
     */
    function paint(view: WallView) {
      const { mask, core } = view
      const along = (p: number[]) => p[mask.axes.along]! - mask.start
      const upOf = (p: number[]) => p[mask.axes.up]!
      const holes: { a: number; b: number; y0: number; y1: number }[] = []
      const pits: { s: number; y: number; rs: number; ry: number }[] = []
      const discs: { s: number; y: number; r: number }[] = []
      // where the plaster (or the cover) came off and the unit under it stayed: a patch of the face, ragged at the edge
      const flakes: { s: number; y: number; r: number }[] = []
      const shown: { c: Span; part: HouseStructurePart; units: PartUnits; thick: number; mid: number }[] = []
      // the blocks of a cast member (a pillar, a beam) that broke off: lumps of their concrete stay stuck on the bars that ran through them
      const castGone: { c: Span; part: HouseStructurePart; thick: number; mid: number }[] = []
      const pillars = pillarSpans(view), gaps = windowGaps(view)
      for (const id of view.parts) {
        const part = structure.byId.get(id)!, units = specOf(id)!.units!, opening = view.openings.get(id), spalls = view.spalls.get(id)!
        const { all, kept, holes: lost, boxes } = splitUnits(view, id, { pillars, gaps })
        if (view.fallen.has(id)) { holes.push(...all); view.kept.set(id, []); continue }
        const [across0, across1] = extentOf(part, mask.axes.across)
        const thick = across1 - across0, mid = (across0 + across1) / 2
        if (opening) discs.push({ s: along(opening.center), y: upOf(opening.center), r: opening.radius })
        for (const k of spalls) flakes.push({ s: along(k.center), y: upOf(k.center), r: k.radius })
        holes.push(...lost)
        view.kept.set(id, kept)
        if (units.mortar === part.material) for (const c of all) if (!kept.includes(c)) castGone.push({ c, part, thick, mid })
        for (const c of kept) shown.push({ c, part, units, thick, mid })
        // the shots that broke a unit and left the rest of it: a crater in it
        for (const box of boxes) {
          if (holes.some((h) => box.s0 >= h.a - 1e-4 && box.s1 <= h.b + 1e-4 && box.y0 >= h.y0 - 1e-4 && box.y1 <= h.y1 + 1e-4)) continue
          // the wall's units behind a pillar are not drawn (the pillar is cast there): what the world took of them is no crater in the pillar's concrete
          const k = id === view.host ? besidePillars({ a: box.s0, b: box.s1, y0: box.y0, y1: box.y1 }, pillars)[0] : { a: box.s0, b: box.s1, y0: box.y0, y1: box.y1 }
          if (!k) continue
          // a unit the world knocked out of a window gap was never laid there: no crater in the glass
          if (outsideGaps(k, gaps).length === 0) continue
          pits.push({ s: (k.a + k.b) / 2, y: (k.y0 + k.y1) / 2, rs: (k.b - k.a) / 2, ry: (k.y1 - k.y0) / 2 })
        }
      }
      view.keptStale = false
      // the masks: what came out or was broken through goes through, the plaster breaks off around it with a ragged edge
      const reach = SPALL_MIN + SPALL_RAGGED
      const ragged = (s: number, y: number) => 0.6 * noise2(s, y, 0.03) + 0.4 * noise2(s + 7.3, y - 3.1, 0.011)
      mask.data.fill(0)
      core.data.fill(0)
      const stamp = (m: WallMask, s0: number, s1: number, y0: number, y1: number, inside: (s: number, y: number) => boolean) => stampMask(m, { s0, s1, y0, y1, reach }, inside)
      // the texel the stamp asks about: the noise callbacks read it, made once per paint and not once per texel (a blast paints hundreds of thousands)
      const texel = { s: 0, y: 0 }
      const raggedAtTexel = () => ragged(texel.s, texel.y)
      const coreNoiseAtTexel = () => noise2(texel.s * 1.7, texel.y * 1.3, 0.012)
      const plaster = (d: number, s: number, y: number) => {
        texel.s = s
        texel.y = y
        return isPlasterGone(d, PLASTER_REACH, raggedAtTexel)
      }
      const coreThrough = (distance: number, depth: number, s: number, y: number) => {
        texel.s = s
        texel.y = y
        return isCoreThrough(distance, depth, coreNoiseAtTexel)
      }
      for (const c of holes) stamp(mask, c.a, c.b, c.y0, c.y1, (s, y) => plaster(boxDistance(s, y, c.a, c.b, c.y0, c.y1), s, y))
      for (const d of discs) stamp(mask, d.s - d.r, d.s + d.r, d.y - d.r, d.y + d.r, (s, y) => plaster(Math.max(0, Math.hypot(s - d.s, y - d.y) - d.r), s, y))
      for (const f of flakes) {
        const rough = (s: number, y: number) => Math.hypot(s - f.s, y - f.y) - f.r * (0.65 + 0.7 * ragged(s * 2.3, y * 2.3))
        stamp(mask, f.s - 2 * f.r, f.s + 2 * f.r, f.y - 2 * f.r, f.y + 2 * f.r, (s, y) => rough(s, y) <= 0)
      }
      for (const p of pits) {
        stamp(mask, p.s - p.rs, p.s + p.rs, p.y - p.ry, p.y + p.ry, (s, y) => plaster(Math.max(0, ellipseDistance(s, y, p.s, p.y, p.rs, p.ry)), s, y))
        // the hole through the unit: a little inside the crater, with a broken edge
        stamp(core, p.s - p.rs, p.s + p.rs, p.y - p.ry, p.y + p.ry, (s, y) => coreThrough(ellipseDistance(s, y, p.s, p.y, p.rs, p.ry), 0.35 * Math.min(p.rs, p.ry), s, y))
      }
      // the plaster over a pillar is one sheet: torn off at both of its edges by the masonry that went beside it, it comes off the whole face between them
      for (const q of pillars) {
        const i0 = Math.max(0, Math.floor((q.a + 0.005) / mask.len * mask.w)), i1 = Math.min(mask.w - 1, Math.floor((q.b - 0.005) / mask.len * mask.w))
        const j0 = Math.max(0, Math.floor((q.y0 - mask.y0) / mask.height * mask.h)), j1 = Math.min(mask.h - 1, Math.floor((q.y1 - mask.y0) / mask.height * mask.h))
        for (let j = j0; j <= j1; j++) if (mask.data[j * mask.w + i0] && mask.data[j * mask.w + i1]) mask.data.fill(255, j * mask.w + i0, j * mask.w + i1 + 1)
      }
      mask.texture.needsUpdate = true
      core.texture.needsUpdate = true
      // the units the cut lays bare: those within reach of a hole or a crater
      // the holes near a unit along the wall: one within `reach` of it meets the unit's stretch along the wall grown by `reach` (a long cast face asks only its own cells)
      const holesAt = indexSpansAlong(holes, reach + 1e-6)
      const near = (c: Span) => holesAt(c.a, c.b).some((h) => boxDistance((c.a + c.b) / 2, (c.y0 + c.y1) / 2, h.a - (c.b - c.a) / 2, h.b + (c.b - c.a) / 2, h.y0 - (c.y1 - c.y0) / 2, h.y1 + (c.y1 - c.y0) / 2) <= reach)
        || discs.some((d) => boxDistance(d.s, d.y, c.a, c.b, c.y0, c.y1) <= d.r + reach)
        || pits.some((p) => boxDistance(p.s, p.y, c.a, c.b, c.y0, c.y1) <= Math.max(p.rs, p.ry) + reach)
        || flakes.some((f) => boxDistance(f.s, f.y, c.a, c.b, c.y0, c.y1) <= 2 * f.r)
      const list: UnitBox[] = []
      const tone = (hex: number, k: number) => tmp.c.setHex(hex).multiplyScalar(k).getHex()
      // the coat closes the wall at its ends and over its top too: a unit stops under it there, as it does under the faces (`COVER`), or its face lies in
      // the plane of the coat's and the two fight (the grey of a pillar's block over the plaster of the wall's end, CLAUDE.md §13)
      const b = view.bounds
      const inner = coatedInside(b, mask.axes)
      for (const { c, part, units, thick, mid } of shown) {
        if (!near(c)) continue
        const centre = mask.start + (c.a + c.b) / 2, y = (c.y0 + c.y1) / 2, len = c.b - c.a, h = c.y1 - c.y0
        // the structure's part reaches past the drawn wall (half the thickness at each end, to close a corner): a unit is drawn only inside the wall drawn
        const at = (s: number, dy: number, d: number, colour: number) => {
          const unit = clipToBox(unitBoxOf(mask.axes, [centre, y, mid], [s, dy, d], colour), inner)
          // cut to the wall drawn, what is left of a unit at the edge of a breach may have its middle in the breach: it went with it
          if (unit && !discs.some((k) => { const p = [unit.x, unit.y, unit.z]; return Math.hypot(p[mask.axes.along]! - mask.start - k.s, p[mask.axes.up]! - k.y) < k.r })) list.push(unit)
        }
        const base = fragmentMaterial(part.material).color.getHex()
        const n = noise2(centre * 3.1, y * 2.7, 0.07)
        if (units.mortar === 'concrete') {
          // cast concrete: one face with no joints (the cells only cut it where a shot went through), its grey a little uneven; each block 2 mm short of the next,
          // or the two faces where they meet lie in one plane back to back and fight (CLAUDE.md §13)
          at(len - CAST_GAP, h - CAST_GAP, thick - 2 * COVER, tone(base, 0.9 + 0.04 * n))
        } else {
          // brick in its mortar: the joint behind, the unit a little smaller and standing out of it
          at(len, h, thick - 2 * COVER - 0.012, 0x9d978c)
          at(len - 0.012, h - 0.012, thick - 2 * COVER, tone(base, 0.8 + 0.35 * n))
        }
      }
      const lumps = stuckLumps(castGone, mask, view.bounds)
      if (view.units) dropUnits(view.units)
      const units = new THREE.InstancedMesh(unitGeometry, view.unitMaterial, Math.max(1, list.length))
      units.name = 'breach:' + view.host
      list.forEach((u, i) => {
        tmp.m.compose(tmp.p.set(u.x, u.y, u.z), tmp.q.identity(), tmp.s.set(u.sx, u.sy, u.sz))
        units.setMatrixAt(i, tmp.m)
        units.setColorAt(i, tmp.c.setHex(u.colour))
      })
      units.count = list.length
      units.instanceMatrix.needsUpdate = true
      if (units.instanceColor) units.instanceColor.needsUpdate = true
      units.castShadow = true
      units.receiveShadow = true
      units.visible = lod === 0
      if (lumps.length > 0) units.add(lumpMesh(lumps, view.unitMaterial))
      // painted in the order the queue picks, so the order of the house's unit meshes follows it (draw order only; nothing reads it)
      house.add(units)
      view.units = units
      view.gone = holes.length
      view.pits = pits.length
      view.flakes = flakes.length
      publishStanding(view)
      // the marks of the rounds laid on the plaster that just came off go onto the units under it, or go with what went (`reseatMarks` of the destruction renderer)
      for (const mesh of new Set(view.items.map((it) => it.mesh))) (mesh.userData.reseatMarks as ((shells: readonly THREE_NS.Object3D[]) => void) | undefined)?.(view.shells)
    }

    /**
     * What a `chip` took out, in the house's space: its centre, and its half extents along the wall (`along`) and up (`up`) from its box in the part's
     * axes turned by its world rotation.
     */
    function chipBox(chip: { center: number[]; size: number[]; rotation: number[] }, axes: PlaneAxes) {
      house.updateWorldMatrix(true, false)
      const q = tmp.q.set(chip.rotation[0]!, chip.rotation[1]!, chip.rotation[2]!, chip.rotation[3]!).premultiply(house.getWorldQuaternion(new THREE.Quaternion()).invert())
      let a = 0, u = 0
      for (let k = 0; k < 3; k++) {
        const axis = tmp.p.set(k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0).applyQuaternion(q)
        a += Math.abs(axis.getComponent(axes.along)) * chip.size[k]! / 2
        u += Math.abs(axis.getComponent(axes.up)) * chip.size[k]! / 2
      }
      return { center: local(chip.center), along: a, up: u }
    }

    /** The damage view of a wall (not yet cut): the wall and what it draws inside it (its bond beam, its pillars). Null when the wall has no mesh range. */
    function newView(hostId: string): WallView | null {
      const items = structure.meshesOf(hostId).filter((it): it is StructureRangeItem => !!it.mesh)
      if (!items.length) return null
      const parts = [hostId, ...riders(hostId)].filter((id) => structure.byId.get(id) && specOf(id)?.units)
      const mask = maskOf(hostId, parts), core = maskOf(hostId, parts)
      return {
        host: hostId, parts, items, mask, core, unitMaterial: withMask(unitsMaterial(core), mask), shells: [], saved: null, units: null, gone: 0, pits: 0, bounds: drawnBounds(items),
        chips: new Map(parts.map((id) => [id, [] as ChipBox[]])), spalls: new Map(parts.map((id) => [id, [] as Disc[]])), openings: new Map<string, Disc>(), flakes: 0, fallen: new Set<string>(), kept: new Map<string, Span[]>(), keptStale: false,
      }
    }

    /**
     * Lumps of concrete left on the bars where blocks of a cast member broke off: concrete is bonded to its steel, so what a cut or a crater takes out
     * leaves broken pieces around the bars that ran through it (at the member's corners, under the cover), more or fewer by the block. Deterministic by place.
     */
    function stuckLumps(gone: readonly { c: Span; part: HouseStructurePart; thick: number; mid: number }[], mask: WallMask, bounds: number[]): UnitBox[] {
      const out: UnitBox[] = []
      const grey = fragmentMaterial('concrete').color.getHex()
      const stone = (s: number, y: number, d: number, size: [number, number, number], r: (n: number) => number): void => {
        const centre = mask.start + s
        const unit = clipToBox(unitBoxOf(mask.axes, [centre, y, d], size, tmp.c.setHex(grey).multiplyScalar(0.85 + 0.2 * r(7)).getHex()), bounds)
        // a stone cut by the part's faces to a sliver is no stone (squashed, its two sides lie back to back); two stones of two blocks side by side may fall on one
        // place, the second inside the first (CLAUDE.md §13)
        if (unit && !isSliver(unit, size) && !out.some((k) => overlapsStone(k, unit))) out.push(unit)
      }
      for (const { c, part, thick, mid } of gone) {
        const [from, to] = extentOf(part, mask.axes.along), [up0, up1] = extentOf(part, mask.axes.up)
        const p0 = from - mask.start, p1 = to - mask.start
        // a beam (a bond beam, a lintel) runs along the wall: its bars run along it at its bottom and top; a pillar's stand at its two sides
        const lying = p1 - p0 > up1 - up0
        const random = (seed: number) => (n: number) => { const x = Math.sin(seed + n * 3.3) * 43758.5453; return x - Math.floor(x) }
        // the faces of the break: not flat, broken stones sit on them half in the concrete
        const faces: Array<[number, number]> = lying ? [[c.a, 1], [c.b, 2]] : [[c.y0, 1], [c.y1, 2]]
        for (const [face, f] of faces) {
          // a face against another block that came out is no face: nothing to sit on there
          const open = gone.some((g) => g.part === part && g.c !== c && (lying ? Math.abs((f === 1 ? g.c.b : g.c.a) - face) < 1e-4 && g.c.y1 > c.y0 + 1e-4 && g.c.y0 < c.y1 - 1e-4 : Math.abs((f === 1 ? g.c.y1 : g.c.y0) - face) < 1e-4 && g.c.b > c.a + 1e-4 && g.c.a < c.b - 1e-4))
          if (open) continue
          for (let k = 0; k < EDGE_LUMPS; k++) {
            const r = random(c.a * 63.1 + c.y0 * 29.7 + mid * 17.3 + f * 11.1 + k * 5.3)
            const size = EDGE_LUMP_MIN + (EDGE_LUMP_MAX - EDGE_LUMP_MIN) * r(1)
            const d = mid + (r(3) - 0.5) * (thick - 2 * LUMP_BAR_INSET)
            const s = lying ? face : c.a + (0.1 + 0.8 * r(2)) * (c.b - c.a)
            const y = lying ? c.y0 + (0.1 + 0.8 * r(2)) * (c.y1 - c.y0) : face
            stone(s, y, d, [size, size * (0.6 + 0.5 * r(4)), size], r)
          }
        }
        // and lumps of it on the bars that ran through the block
        const bars = lying ? [up0 + LUMP_BAR_INSET, up1 - LUMP_BAR_INSET].filter((y) => y >= c.y0 - 1e-6 && y <= c.y1 + 1e-6) : [p0 + LUMP_BAR_INSET, p1 - LUMP_BAR_INSET].filter((s) => s >= c.a - 1e-6 && s <= c.b + 1e-6)
        for (const bar of bars) {
          for (const side of [-1, 1]) {
            const d = mid + side * (thick / 2 - LUMP_BAR_INSET)
            for (let k = 0; k < LUMPS_PER_BAR; k++) {
              const r = random(bar * 91.7 + d * 47.3 + c.y0 * 113.1 + c.a * 19.9 + k * 7.9)
              if (r(1) > LUMP_CHANCE) continue
              const at = 0.15 + 0.7 * r(2), jitter = (r(6) - 0.5) * 0.02
              const s = lying ? c.a + at * (c.b - c.a) : bar + jitter
              const y = lying ? bar + jitter : c.y0 + at * (c.y1 - c.y0)
              stone(s, y, d, [LUMP_MIN + (LUMP_MAX - LUMP_MIN) * r(3), LUMP_MIN + (LUMP_MAX - LUMP_MIN) * r(4), LUMP_MIN + (LUMP_MAX - LUMP_MIN) * r(5)], r)
            }
          }
        }
      }
      return out
    }

    /** Takes the units a view drew out of the house, with the lumps drawn on them. */
    function dropUnits(units: THREE_NS.InstancedMesh): void {
      for (const child of [...units.children]) if (child instanceof THREE.InstancedMesh) child.dispose()
      units.removeFromParent()
      units.dispose()
    }

    /** The lumps of concrete stuck on a member's bars: broken stones, each turned its own way (deterministic by place), not boxes. */
    function lumpMesh(lumps: readonly UnitBox[], material: THREE_NS.Material): THREE_NS.InstancedMesh {
      const mesh = new THREE.InstancedMesh(lumpGeometry(), material, lumps.length)
      mesh.name = 'breach-lumps'
      lumps.forEach((u, i) => {
        const r = (n: number) => { const x = Math.sin(u.x * 71.3 + u.y * 37.9 + u.z * 53.1 + n * 9.7) * 43758.5453; return x - Math.floor(x) }
        tmp.q.setFromEuler(new THREE.Euler(r(1) * Math.PI, r(2) * Math.PI, r(3) * Math.PI))
        tmp.m.compose(tmp.p.set(u.x, u.y, u.z), tmp.q, tmp.s.set(u.sx, u.sy, u.sz))
        mesh.setMatrixAt(i, tmp.m)
        mesh.setColorAt(i, tmp.c.setHex(u.colour))
      })
      mesh.castShadow = true
      mesh.receiveShadow = true
      return mesh
    }

    /** Moves the wall's range to the masked shells (once): from then on the wall is drawn cut where its units went. */
    function cut(view: WallView): void {
      if (view.saved) return
      view.shells = view.items.map((it) => shell(it, view.mask))
      // and what shows where it is cut: the units
      for (const m of view.shells) m.userData.behind = () => view.units
      view.saved = view.items.map((it) => ({ it, v0: it.v0, data: collapseRange(it.mesh, it.v0, it.v1) }))
      // the wall the range drew collides as what stands of it from now on, before the paint comes
      refreshKept(view)
    }

    /** Takes out of the wall of `partId` (or of the wall that draws it) the units the change removed, and draws the damage again. */
    function draw(partId: string, change: { opening?: { center: number[]; radius: number }; chip?: { center: number[]; size: number[]; rotation: number[] }; chips?: { center: number[]; size: number[]; rotation: number[] }[]; spall?: { center: number[]; radius: number } }): boolean {
      if (lod !== 0) return false
      if (!specOf(partId)?.units) return false
      let drawn = false
      for (const hostId of hostsOf(partId)) drawn = drawIn(hostId, partId, change) || drawn
      return drawn
    }

    /** `draw` in the wall `hostId` (one of the walls that draw `partId`). */
    function drawIn(hostId: string, partId: string, change: BreachChange): boolean {
      const view = views.get(hostId) ?? newView(hostId)
      if (!view || !view.chips.has(partId)) return false
      if (change.opening) {
        if (view.openings.has(partId)) return false
        view.openings.set(partId, { center: local(change.opening.center), radius: change.opening.radius })
      }
      if (change.chip) view.chips.get(partId)!.push(chipBox(change.chip, view.mask.axes))
      for (const chip of change.chips ?? []) view.chips.get(partId)!.push(chipBox(chip, view.mask.axes))
      if (change.spall) {
        const list = view.spalls.get(partId)!
        list.push({ center: local(change.spall.center), radius: change.spall.radius })
        if (list.length > MAX_FLAKES) list.shift()
      }
      cut(view)
      view.keptStale = true
      views.set(hostId, view)
      const point = change.opening?.center ?? change.spall?.center ?? change.chip?.center ?? change.chips?.[0]?.center
      if (point) markStrike(point)
      // an opening shows at once, on every path; the plaster chipping and the units knocked out fill in later, and a wall already waiting keeps its age
      if (cutState.attached && change.opening) { dirty.delete(view); cutWalls.add(view) }
      else if (opts.deferPaint && change.spall) { if (!cutWalls.has(view)) queueForPaint(view) }
      else if (cutState.attached && paintState.attached && !cutWalls.has(view)) queueForPaint(view)
      else if (cutState.attached) { dirty.delete(view); cutWalls.add(view) }
      else if (paintsWaitForFlush && !change.opening) queueForPaint(view)
      else { dirty.delete(view); paint(view); invalidate(); invalidateShadow() }
      return true
    }

    function plain(view: WallView, shown: boolean) {
      for (const s of view.saved!) {
        if (shown) restoreRange(s.it.mesh, s.v0, s.data)
        else s.data = collapseRange(s.it.mesh, s.v0, s.it.v1)
      }
      if (!shown) publishStanding(view)
    }

    /** Repaints the walls whose damage changed since the last call, until the budget is spent; the rest wait for the next call. Returns how many walls wait. */
    function flush(budgetMs?: number): number {
      if (budgetMs !== undefined || !cutState.attached) paintCut()
      if (dirty.size === 0) return 0
      // a frame budget owns the painting: only an explicit budget (the emergency flush, LOD, statistics) paints from here
      if (budgetMs === undefined && paintState.attached) return dirty.size
      budgetMs ??= paintBudgetMs
      drainDetached(queue, budgetMs)
      return dirty.size
    }

    /** How long the last wall took to paint, by the budget's clock (the walls are alike): a wall that does not fit what is left of the deadline waits. */
    let lastPaintMs: number | undefined
    const fitsDeadline = (deadline: number, clock: () => number): boolean => {
      const left = deadline - clock()
      return left > 0 && left >= (lastPaintMs ?? 1)
    }
    // with a frame budget this queue may run no wall (`run` returns 0 with walls waiting): the window forces the ones past it, which is what keeps it moving
    const queue: DeferredQueue = {
      id: DEFERRED_QUEUE_ID.BREACH_PAINT,
      pending: () => dirty.size,
      run(deadline, clock) {
        if (!strike.inRenderer) countRunAsFrame()
        let ran = 0
        const owed = owedWalls()
        for (let view = nextDirty(); view; view = nextDirty()) {
          if (ran >= owed && (paintState.attached ? !fitsDeadline(deadline, clock) : clock() >= deadline)) break
          const started = clock()
          dirty.delete(view)
          paint(view)
          lastPaintMs = clock() - started
          ran++
        }
        if (ran > 0) { invalidate(); invalidateShadow() }
        return ran
      },
      flush() { flush(Infinity) },
      attach() { paintState.attached = true },
      detach() { paintState.attached = false },
    }
    paintQueues.add(queue)

    function dispose(view: WallView) {
      dirty.delete(view)
      cutWalls.delete(view)
      if (view.units) dropUnits(view.units)
      view.unitMaterial.dispose()
      for (const m of view.shells) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose() }
      view.mask.texture.dispose(); view.core.texture.dispose()
    }

    /**
     * Throwaway meshes with every material a cut of this house makes (`WarmUpProbes`, drawn once by the host's warm-up): a shell with the material of each kind of
     * wall that can be cut (one triangle of the wall, its very attributes), and the units laid bare, instanced with and without colours, lit and casting, as play
     * draws them. Made by the makers of play (`shellMaterial`, `unitsMaterial`), so the programs are the same. Null while no part of the house has units.
     */
    function cuttableWalls(): Map<THREE_NS.Material, StructureRangeItem> {
      const hosts = new Set<string>()
      for (const part of structure.parts) if (specOf(part.id)?.units) for (const host of hostsOf(part.id)) hosts.add(host)
      const walls = new Map<THREE_NS.Material, StructureRangeItem>()
      for (const host of hosts) {
        for (const it of structure.meshesOf(host)) if (it.mesh && !walls.has(it.mesh.material as THREE_NS.Material)) walls.set(it.mesh.material as THREE_NS.Material, it as StructureRangeItem)
      }
      return walls
    }

    /**
     * What makes three link another program for a shell: the wall material's kind, key, each map it holds (`map`, `normalMap`, `bumpMap`...), colours, faces, blending,
     * `alphaTest`, `flatShading`, `dithering`, `toneMapped` and fog, the attributes of the wall's geometry as the probe copies them (name and size: `uv`, a colour of 3 or 4
     * channels, `normal`) and the mesh's shadow. The units' programs are the same in every house.
     */
    function warmUpKey(): string | null {
      if (released) return null
      const kinds = new Set<string>()
      for (const [base, it] of cuttableWalls()) {
        const m = base as THREE_NS.Material & Record<string, unknown>
        const maps = Object.keys(m).filter((name) => (name === 'map' || name.endsWith('Map')) && !!m[name]).sort()
        const attributes = Object.entries(it.mesh.geometry.attributes).map(([name, attr]) => `${name}${attr.itemSize}`).sort()
        kinds.add([
          m.type, m.customProgramCacheKey?.() ?? '', maps.join(','), m.vertexColors === true, m.side, m.transparent, (m.alphaTest as number) > 0, m.flatShading === true,
          m.dithering === true, m.toneMapped !== false, m.fog === true, attributes.join(','), it.mesh.castShadow, it.mesh.receiveShadow,
        ].join('|'))
      }
      return kinds.size === 0 ? null : `breach:${[...kinds].sort().join(';')}`
    }

    function warmUpProbes(): WarmUpProbes | null {
      // after `release` the shapes are freed: drawing the probes would send them to the GPU again with nobody left to free them
      if (released) return null
      const walls = cuttableWalls()
      if (walls.size === 0) return null
      const data = new Uint8Array(4)
      const texture = new THREE.DataTexture(data, 2, 2, THREE.RedFormat)
      const mask: WallMask = { data, texture, w: 2, h: 2, axes: { along: 0, up: 1, across: 2 }, start: 0, len: 1, y0: 0, height: 1, rect: new THREE.Vector4(0, 0, 1, 1) }
      const group = new THREE.Group()
      const geometries: THREE_NS.BufferGeometry[] = []
      for (const [base, it] of walls) {
        const g = new THREE.BufferGeometry()
        for (const [name, attr] of Object.entries(it.mesh.geometry.attributes)) {
          const k = attr.itemSize
          g.setAttribute(name, new THREE.BufferAttribute(attr.array.slice(it.v0 * k, (it.v0 + 3) * k), k))
        }
        geometries.push(g)
        const shellProbe = new THREE.Mesh(g, shellMaterial(base, mask, { value: new THREE.Matrix4() }))
        shellProbe.castShadow = it.mesh.castShadow
        shellProbe.receiveShadow = it.mesh.receiveShadow
        group.add(shellProbe)
      }
      const units = unitsMaterial(mask)
      const brickMeshes: THREE_NS.InstancedMesh[] = []
      for (const isColoured of [true, false]) {
        const bricks = new THREE.InstancedMesh(unitGeometry, units, 1)
        brickMeshes.push(bricks)
        bricks.setMatrixAt(0, tmp.m.identity())
        if (isColoured) bricks.setColorAt(0, tmp.c.setHex(0xffffff))
        bricks.castShadow = true
        bricks.receiveShadow = true
        group.add(bricks)
      }
      group.traverse((node) => (node.frustumCulled = false))
      return {
        group,
        // the materials stay: the warm-up keeps them, and the last material of a program disposed frees the program
        dispose: () => {
          for (const g of geometries) g.dispose()
          for (const bricks of brickMeshes) bricks.dispose()
          texture.dispose()
        },
      }
    }

    return {
      /** The drawn walls that draw `partId` (its host; for a pillar under their plaster, each wall it stands in): where its marks go. */
      hosts(partId: string): string[] { return [...hostsOf(partId)] },
      /**
       * What still stands of the units of `partId` once its wall is cut, as drawn: spans along the wall from `start` (in the house's space, along u when
       * `axes.along`) and up `axes.up`. Null while the wall is whole (all of the part stands).
       */
      standing(partId: string): { spans: readonly Span[]; axes: PlaneAxes; start: number } | null {
        const hostId = hostOf(partId), view = hostId ? views.get(hostId) : undefined
        if (view?.keptStale) refreshKept(view)
        const spans = view?.saved ? view.kept.get(partId) : undefined
        return view && spans ? { spans, axes: view.mask.axes, start: view.mask.start } : null
      },
      /** Handles a `stage` event of the house's object. Returns true when the wall was cut. */
      stage(event: Extract<DestructionEvent, { type: 'stage' }>): boolean { return event.stage === 2 && !!event.opening ? draw(event.part, { opening: event.opening }) : false },
      /**
       * Handles a `spall` of a wall of units: the coat comes off in a ragged patch and the units show under it, drawn by the house (the destruction
       * renderer leaves its flat patch out on the meshes `claim` marked). Returns true when the wall was cut.
       */
      spall(event: Extract<DestructionEvent, { type: 'spall' }>): boolean {
        const r = Math.sqrt(Math.max(0, event.area) / Math.PI)
        return r > 0 ? draw(event.part, { spall: { center: event.point, radius: r } }) : false
      },
      /** While on, chips wait for the host's flush: one repaint per wall instead of one per event. */
      waitForFlush(on: boolean): void { paintsWaitForFlush = on },
      /**
       * Marks the meshes that draw a wall of units as drawing its spalls itself (`userData.drawnSpalls`, the part ids): the destruction renderer then
       * throws the bits and leaves its patch out. Call it once the spec is known.
       */
      claim(): void {
        released = false
        paintQueues.add(queue)
        cutPainters.add(cutPainter)
        for (const q of opts.spec()?.parts ?? []) {
          if (!q.units) continue
          for (const host of hostsOf(q.id)) for (const it of structure.meshesOf(host)) {
            if (!it.mesh) continue
            const list = (it.mesh.userData.drawnSpalls ??= [])
            if (!list.includes(q.id)) list.push(q.id)
          }
        }
      },
      /**
       * Handles a `chip` event: what came out (a unit, or a crater a shot broke through one) leaves a hole in the wall where it was; a `torn` chip (what a blow
       * tore off a face) leaves the marks the renderer drew. Returns true when the wall was cut.
       */
      chip(event: Extract<DestructionEvent, { type: 'chip' }>): boolean {
        if (event.torn) return false
        const rotation = event.rotation ?? [0, 0, 0, 1]
        // a blast's units come in one event and are painted once
        if (event.units?.length) return draw(event.part, { chips: event.units.map((unit: { center: number[]; size: number[] }) => ({ center: unit.center, size: unit.size, rotation })) })
        return draw(event.part, { chip: { center: event.center, size: event.size ?? [0, 0, 0], rotation } })
      },
      /** The part broke or fell: its damage goes (the plain range stays collapsed, the renderer hides the part). */
      drop(partId: string): void {
        // every wall that draws it: a pillar at a corner is in the views of both walls
        const hosts: WallView[] = [...new Set([views.get(partId), ...[...views.values()].filter((view) => view.parts.includes(partId))].filter((v): v is WallView => !!v))]
        // a wall that falls whole before any damage was drawn on it: its pillars and bond beam still stand where it was
        if (!hosts.length && lod === 0 && riders(partId).length > 0) {
          const made = newView(partId)
          if (made) { cut(made); views.set(partId, made); hosts.push(made) }
        }
        for (const host of hosts) {
          // the wall or a pillar in it broke or fell: what still stands in the view (the pillars, the bond beam on them) stays drawn, bare where the bricks went
          host.fallen.add(partId)
          if (host.parts.some((id: string) => !host.fallen.has(id))) {
            dirty.delete(host); cutWalls.delete(host); paint(host); invalidate(); invalidateShadow()
            continue
          }
          dispose(host); views.delete(host.host)
          // the range stays collapsed (the renderer hides the part); `restore` puts it back
          if (host.saved) dropped.push(host)
        }
      },
      /** LOD 0 draws the cut wall; LOD 1 and 2 give the wall its box back. */
      setLod(level: number): void {
        flush(Infinity)
        const was = lod; lod = level
        if ((was === 0) === (level === 0)) return
        for (const v of views.values()) {
          v.units!.visible = level === 0
          for (const m of v.shells) m.visible = level === 0
          plain(v, level !== 0)
        }
        invalidate(); invalidateShadow()
      },
      /** Everything back to what it was (after `world.reset`). */
      restore(): void {
        for (const v of views.values()) {
          dispose(v)
          if (lod === 0) plain(v, true)
        }
        views.clear(); hasStrike = false
        for (const v of dropped) plain(v, true)
        dropped.length = 0
      },
      flush,
      warmUpProbes,
      warmUpKey,
      /** Takes this house's painting out of the renderer's queue (the house goes away) and frees the unit shapes on the GPU; `claim` puts it back (three.js uploads the shapes again when drawn). */
      release(): void { released = true; paintQueues.delete(queue); cutPainters.delete(cutPainter); unitGeometry.dispose(); lumpShape?.dispose() },
      /** The painting of this house alone. */
      deferredQueue: (): DeferredQueue => queue,
      /** The wall has damage drawn. */
      has(partId: string): boolean { return views.has(partId) },
      /** Walls with damage drawn, units out of them, craters shots broke through units that stay, and units laid bare at the edge of the cuts. */
      statistics: () => (flush(Infinity), {
        walls: views.size,
        gone: [...views.values()].reduce((n, v) => n + v.gone, 0),
        craters: [...views.values()].reduce((n, v) => n + v.pits, 0),
        flakes: [...views.values()].reduce((n, v) => n + v.flakes, 0),
        units: [...views.values()].reduce((n, v) => n + v.units!.count, 0),
      }),
    }
  }

  Object.assign(K, { createBreachView, breachPaintQueue: paintQueue, breachCutQueue: cutQueue })
}
