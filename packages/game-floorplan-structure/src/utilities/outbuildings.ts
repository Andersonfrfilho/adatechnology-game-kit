import type { FurnitureDef, Plan, ResultItem, ResultLot, Vec2 } from '@adatechnology/game-floorplan'
import type { Rect } from '../types'
import type { Rng } from './shared'
import type { Outbuilding, OutbuildingItem, OutbuildingOpening, OutbuildingWall } from './types'
import { isSolid, overlaps, round2 } from './shared'

const WALL = 0.15
const DOOR_WIDTH = 0.85
const DOOR_HEIGHT = 2.1
const SHED_DOOR_WIDTH = 2.6
const SHED_DOOR_HEIGHT = 2.8
const isOutbuildingItem = (item: ResultItem): boolean => item.category === 'outbuilding' || item.type === 'machine_shed'
const USES: Record<string, string[]> = { guest_room: ['single_bed', 'nightstand'], office: ['desk', 'shelf_unit_small'], storage: ['tool_shelf', 'crate'], gourmet: ['dining_table_small', 'workbench'] }
const USE_WEIGHTS: Record<string, number> = { guest_room: 3, office: 2, storage: 2, gourmet: 2 }
const PATH_WIDTH = 1.0

export interface OutbuildingContext {
  plan: Plan
  items: ResultItem[]
  catalog: Record<string, FurnitureDef>
  rngFor(key: string): Rng
  /** The Visor de casas 3D's outbuilding (its golden): each wall cut at the door into two walls. */
  visor?: boolean
}

/**
 * Name of the seeded stream of an outbuilding. It is the name the Visor de casas 3D gave it (`edif:<room>.<slot>` in Portuguese: `quintal.edicula`), kept verbatim so that an
 * old seed draws the same use and furniture; it never appears in the output.
 */
const LEGACY_ROOMS: Record<string, string> = { backyard: 'quintal' }
const LEGACY_SLOTS: Record<string, string> = { outbuilding: 'edicula' }
export const streamOf = (itemId: string): string => {
  const [room = '', ...slot] = itemId.split('.')
  return `edif:${LEGACY_ROOMS[room] ?? room}.${slot.map((part) => LEGACY_SLOTS[part] ?? part).join('.')}`
}

function pickWeighted(rng: Rng, weights: Record<string, number>): string {
  const keys = Object.keys(weights)
  let x = rng() * keys.reduce((sum, key) => sum + weights[key]!, 0)
  for (const key of keys) {
    x -= weights[key]!
    if (x < 0) return key
  }
  return keys[keys.length - 1]!
}

const sideOf = (x: number, z: number): string => (Math.abs(x) > Math.abs(z) ? (x > 0 ? 'right' : 'left') : z > 0 ? 'back' : 'front')

interface Frame {
  n: [number, number]
  t: [number, number]
  cx: number
  cz: number
  depth: number
  width: number
  horizontal: boolean
  sideToMiddle: number
}

const at = (frame: Frame, a: number, b: number): [number, number] => [frame.cx + frame.n[0] * a + frame.t[0] * b, frame.cz + frame.n[1] * a + frame.t[1] * b]

function opening(frame: Frame, id: string, a: number, b: number, vector: [number, number], width: number, extra: Partial<OutbuildingOpening>): OutbuildingOpening {
  const [u, v] = at(frame, a, b)
  const alongU = Math.abs(vector[0]) !== 1
  return { id, axis: alongU ? 'u' : 'v', pos: round2(alongU ? v : u), at: round2(alongU ? u : v), u: round2(u), v: round2(v), width: round2(width), side: sideOf(vector[0], vector[1]), ...extra }
}

/**
 * The four walls of the outbuilding, each whole: the door is an opening in its wall (as in the house), not a gap between two walls. Cut at the door, the
 * header over it and the wall beside it were two pieces, and their seam ran up the render from the door's corner to the slab. The Visor's (`cutAt`) cut it.
 */
function wallsOf(box: Rect, height: number, cutAt: OutbuildingOpening | null): OutbuildingWall[] {
  const walls: OutbuildingWall[] = []
  const sides: { axis: 'u' | 'v'; pos: number; i0: number; i1: number; side: string }[] = [
    { axis: 'u', pos: box[1], i0: box[0], i1: box[2], side: 'front' }, { axis: 'u', pos: box[3], i0: box[0], i1: box[2], side: 'back' },
    { axis: 'v', pos: box[0], i0: box[1], i1: box[3], side: 'left' }, { axis: 'v', pos: box[2], i0: box[1], i1: box[3], side: 'right' },
  ]
  for (const w of sides) {
    const cut = cutAt && w.axis === cutAt.axis && Math.abs(w.pos - cutAt.pos) < 0.02 ? [cutAt.at - cutAt.width / 2, cutAt.at + cutAt.width / 2] : null
    const segments: [number, number][] = cut ? [[w.i0, cut[0]!], [cut[1]!, w.i1]] : [[w.i0, w.i1]]
    for (const [x0, x1] of segments) {
      if (x1 - x0 <= 1e-3) continue
      walls.push(w.axis === 'u' ? { axis: 'u', u0: round2(x0), v0: round2(w.pos), u1: round2(x1), v1: round2(w.pos), thickness: WALL, h: height, side: w.side } : { axis: 'v', u0: round2(w.pos), v0: round2(x0), u1: round2(w.pos), v1: round2(x1), thickness: WALL, h: height, side: w.side })
    }
  }
  return walls
}

/** Gap between a nightstand and the bed it stands beside, metres. */
const BESIDE_BED_GAP = 0.03

const insideRect = (box: Rect, interior: Rect): boolean => box[0] >= interior[0] - 0.011 && box[2] <= interior[2] + 0.011 && box[1] >= interior[1] - 0.011 && box[3] <= interior[3] + 0.011

/** The strip in front of an item that its doors or drawers open into (`opening` of the catalogue), or `null` for an item without one. */
function frontStrip(box: Rect, facing: [number, number], depth: number | undefined): Rect | null {
  if (!depth) return null
  if (facing[1] !== 0) return facing[1] > 0 ? [box[0], box[3], box[2], box[3] + depth] : [box[0], box[1] - depth, box[2], box[1]]
  return facing[0] > 0 ? [box[2], box[1], box[2] + depth, box[3]] : [box[0] - depth, box[1], box[0], box[3]]
}

/**
 * Where each item of the use may stand, `[a, b]` in the frame with its facing, in the order to try: the first item backed on the back wall; a nightstand
 * beside the head of the bed, backed on the same wall and facing the room as the bed does (its drawer opens to the free side); anything else against
 * the side wall, facing the middle.
 */
function spotsFor(context: OutbuildingContext, frame: Frame, def: FurnitureDef, k: number, placed: readonly OutbuildingItem[]): { a: number; b: number; facing: [number, number] }[] {
  const back = -frame.depth / 2 + WALL + def.d / 2
  if (k === 0) return [{ a: back, b: frame.sideToMiddle * -0.4, facing: frame.n }]
  const bed = placed[0]
  if (def.category === 'nightstand' && bed?.category === 'bed' && !context.visor) {
    const bedB = (bed.u - frame.cx) * frame.t[0] + (bed.v - frame.cz) * frame.t[1]
    const offset = bed.w / 2 + BESIDE_BED_GAP + def.w / 2
    return [-frame.sideToMiddle, frame.sideToMiddle].map((side) => ({ a: back, b: bedB + side * offset, facing: frame.n }))
  }
  return [{ a: -0.1, b: -frame.sideToMiddle * (frame.width / 2 - WALL - def.d / 2), facing: [frame.t[0] * frame.sideToMiddle, frame.t[1] * frame.sideToMiddle] }]
}

function furnish(context: OutbuildingContext, frame: Frame, use: string, interior: Rect, insideDoor: Rect): OutbuildingItem[] {
  const placed: OutbuildingItem[] = []
  USES[use]!.forEach((type, k) => {
    const def = context.catalog[type]
    if (!def) return
    for (const { a, b, facing } of spotsFor(context, frame, def, k, placed)) {
      const [u, v] = at(frame, a, b)
      const eu = Math.abs(facing[0]) === 1 ? def.d : def.w
      const ev = Math.abs(facing[0]) === 1 ? def.w : def.d
      const box = [u - eu / 2, v - ev / 2, u + eu / 2, v + ev / 2].map(round2) as Rect
      if (!insideRect(box, interior) || overlaps(box, insideDoor) || placed.some((o) => overlaps(box, o.aabb))) continue
      // the doors and drawers open into free room: inside the walls, clear of the furniture and of the way in
      const strip = context.visor ? null : frontStrip(box, facing, def.opening) // (the Visor de casas 3D's golden keeps its furniture where it put it)
      if (strip && (!insideRect(strip, interior) || overlaps(strip, insideDoor) || placed.some((o) => overlaps(strip, o.aabb, 0.011)))) continue
      placed.push({ type, category: def.category, u: round2(u), v: round2(v), w: def.w, d: def.d, h: def.h, ry: Math.atan2(facing[0], facing[1]), frontU: facing[0], frontV: facing[1], aabb: box })
      return
    }
  })
  return placed
}

/**
 * The outbuilding at the back of the yard is a small building of its own: walls with a gap for the door, a door of 0.85 m facing the yard, two windows and the
 * furniture of a drawn use (guest room, office, storage, gourmet space).
 */
export function planOutbuildings(context: OutbuildingContext): Outbuilding[] {
  const { plan, items } = context
  const lot = plan.lot
  if (!lot) return []
  const out: Outbuilding[] = []
  for (const item of items.filter(isOutbuildingItem)) {
    const isShed = item.type === 'machine_shed'
    const rng = context.rngFor(streamOf(item.id))
    const [a0, a1, a2, a3] = item.aabb as Rect
    const frontU = item.frontU ?? 0
    const frontV = item.frontV ?? 1
    const n: [number, number] = [frontU, frontV]
    const t: [number, number] = [-frontV, frontU]
    const horizontal = Math.abs(frontU) === 1
    const cx = (a0 + a2) / 2
    const cz = (a1 + a3) / 2
    const depth = horizontal ? a2 - a0 : a3 - a1
    const width = horizontal ? a3 - a1 : a2 - a0
    const sideToMiddle = ((lot.rect[0] + lot.rect[2]) / 2 - cx) * t[0] + ((lot.rect[1] + lot.rect[3]) / 2 - cz) * t[1] >= 0 ? 1 : -1
    const frame: Frame = { n, t, cx, cz, depth, width, horizontal, sideToMiddle }
    const doorWidth = isShed ? Math.min(SHED_DOOR_WIDTH, width - 1.2) : DOOR_WIDTH
    const doorHeight = isShed ? Math.min(SHED_DOOR_HEIGHT, item.h - 0.5) : DOOR_HEIGHT
    const doorOffset = isShed ? 0 : sideToMiddle * (width / 2 - 0.95)
    const door = opening(frame, `${item.id}.d0`, depth / 2, doorOffset, n, doorWidth, { height: doorHeight, exterior: true })
    const windowFront = opening(frame, `${item.id}.w0`, depth / 2, isShed ? (width / 2 - 1.2) : -sideToMiddle * (width / 2 - 0.9), n, Math.min(1.0, width / 2 - 0.6), { y0: 1.0, y1: 2.0 })
    const windowSide = opening(frame, `${item.id}.w1`, 0, (sideToMiddle * width) / 2, [t[0] * sideToMiddle, t[1] * sideToMiddle], Math.min(1.0, depth - 0.8), { y0: 1.0, y1: 2.0 })
    const [p, q] = [at(frame, depth / 2, doorOffset), at(frame, depth / 2 - 0.9, doorOffset)]
    door.zone = (horizontal ? [Math.min(p[0], q[0]), p[1] - door.width / 2, Math.max(p[0], q[0]), p[1] + door.width / 2] : [p[0] - door.width / 2, Math.min(p[1], q[1]), p[0] + door.width / 2, Math.max(p[1], q[1])]).map(round2) as Rect
    const interior: Rect = [a0 + WALL, a1 + WALL, a2 - WALL, a3 - WALL]
    const use = isShed ? 'storage' : pickWeighted(rng, USE_WEIGHTS)
    out.push({ id: item.id, type: 'outbuilding', use, floor: 0, aabb: item.aabb.slice() as Rect, interior: [interior.map(round2) as Rect], ceiling: item.h, thickness: WALL, front: n, walls: wallsOf(item.aabb, item.h, context.visor ? door : null), doors: [door], windows: [windowFront, windowSide], items: furnish(context, frame, use, interior, door.zone) })
  }
  return out
}

/** A pedestrian path from every door of an outbuilding: a 1 m stub out of the door and an L to the nearest existing path, away from furniture, the building and the fence. */
export function addOutbuildingPaths(lot: ResultLot, outbuildings: Outbuilding[], items: ResultItem[]): void {
  const half = PATH_WIDTH / 2
  const rect = lot.rect
  const solids = items.filter((m) => m.outdoor && m.aabb && isSolid(m)).map((m) => m.aabb as Rect)
  const fence = lot.perimeter.map((q) => [Math.min(q.u0, q.u1) - 0.075, Math.min(q.v0, q.v1) - 0.075, Math.max(q.u0, q.u1) + 0.075, Math.max(q.v0, q.v1) + 0.075] as Rect)
  const strip = (p: number[], q: number[]): Rect => [Math.min(p[0]!, q[0]!) - half, Math.min(p[1]!, q[1]!) - half, Math.max(p[0]!, q[0]!) + half, Math.max(p[1]!, q[1]!) + half]
  for (const building of outbuildings) {
    for (const door of building.doors) {
      if (lot.paths.some((c) => c.to === door.id)) continue
      const z = door.zone as Rect
      const zc = door.axis === 'v' ? (z[0] + z[2]) / 2 : (z[1] + z[3]) / 2
      const outside = zc > door.pos ? -1 : 1
      const A = door.axis === 'v' ? [door.pos, door.at] : [door.at, door.pos]
      const S = door.axis === 'v' ? [door.pos + outside * PATH_WIDTH, door.at] : [door.at, door.pos + outside * PATH_WIDTH]
      const stub: Rect = door.axis === 'v' ? [Math.min(A[0]!, S[0]!), A[1]! - half, Math.max(A[0]!, S[0]!), A[1]! + half] : [A[0]! - half, Math.min(A[1]!, S[1]!), A[0]! + half, Math.max(A[1]!, S[1]!)]
      const cost = (rs: Rect[]): number => {
        let n = 0
        for (const r of rs) {
          const c: Rect = [r[0] + 0.02, r[1] + 0.02, r[2] - 0.02, r[3] - 0.02]
          for (const q of solids) if (overlaps(c, q, 0.011)) n += 2
          if (overlaps(c, building.aabb, 0.011)) n += 3
          for (const q of fence) if (overlaps(c, q, 0.011)) n += 3
          if (r[0] < rect[0] || r[1] < rect[1] || r[2] > rect[2] || r[3] > rect[3]) n += 3
        }
        return n
      }
      let best: { v: number; k: { rects: Rect[]; points: number[][] }; from: string | null } | null = null
      for (const c of lot.paths.filter((p) => p.type === 'pedestrian' || p.id === 'cargo_path')) {
        for (const r of c.rects as Rect[]) {
          const T = [Math.min(Math.max(S[0]!, r[0] + half), r[2] - half), Math.min(Math.max(S[1]!, r[1] + half), r[3] - half)]
          const candidates: { rects: Rect[]; points: number[][] }[] = []
          if (Math.abs(T[0]! - S[0]!) < 1e-6 && Math.abs(T[1]! - S[1]!) < 1e-6) candidates.push({ rects: [stub], points: [A, S] })
          else for (const via of [[T[0]!, S[1]!], [S[0]!, T[1]!]]) candidates.push({ rects: [stub, strip(S, via), strip(via, T)].filter((q) => q[2] - q[0] > 1e-6), points: [A, S, via, T] })
          for (const k of candidates) {
            const distance = k.points.slice(1).reduce((sum, q, i) => sum + Math.abs(q[0]! - k.points[i]![0]!) + Math.abs(q[1]! - k.points[i]![1]!), 0)
            const value = cost(k.rects.slice(1)) * 100 + distance
            if (!best || value < best.v) best = { v: value, k, from: c.from }
          }
        }
      }
      const chosen = best ? best.k : { rects: [stub], points: [A, S] }
      lot.paths.push({ id: `path_${door.id}`, type: 'pedestrian', from: best ? best.from : null, to: door.id, width: PATH_WIDTH, rects: chosen.rects.map((q) => q.map(round2) as Rect), points: chosen.points.map((q) => q.map(round2) as Vec2) })
    }
  }
}

/** The room an outbuilding of each use is, as the plan names room types (a gourmet space is a living room with a counter). */
export const OUTBUILDING_ROOM_TYPE: Readonly<Record<string, string>> = { guest_room: 'bedroom', office: 'office', storage: 'stockroom', gourmet: 'living' }

/**
 * The plan with each outbuilding as a room of its own on the ground floor (its walls, door and windows), for what is planned room by room: the electrical
 * installation gives it a circuit, a switch by its door, sockets and its ceiling light, as any room of the house.
 */
export function withOutbuildingRooms(plan: Plan, outbuildings: readonly Outbuilding[]): Plan {
  if (!outbuildings.length) return plan
  const rooms = [...plan.rooms], walls = [...plan.walls], doors = [...plan.doors], windows = [...plan.windows]
  for (const building of outbuildings) {
    const inside = building.interior[0]
    if (!inside) continue
    const [cu, cv] = [(inside[0] + inside[2]) / 2, (inside[1] + inside[3]) / 2]
    const outward = (axis: 'u' | 'v', pos: number): boolean => pos < (axis === 'u' ? cv : cu)
    rooms.push({
      id: building.id, type: OUTBUILDING_ROOM_TYPE[building.use] ?? 'living', floor: 0, parts: building.interior.map((part) => [...part] as Rect), library: null, without: [], overrides: {},
      extras: [], slots: null, link: null, outdoor: false, ceiling: building.ceiling,
    })
    for (const wall of building.walls) {
      const before = outward(wall.axis, wall.axis === 'u' ? wall.v0 : wall.u0)
      walls.push({ floor: 0, axis: wall.axis, u0: wall.u0, v0: wall.v0, u1: wall.u1, v1: wall.v1, thickness: wall.thickness, sides: before ? ['outside', building.id] : [building.id, 'outside'], exterior: true, type: 'wall', h: wall.h })
    }
    for (const door of building.doors) {
      const before = outward(door.axis, door.pos)
      doors.push({
        id: door.id, floor: 0, u: door.u, v: door.v, axis: door.axis, pos: door.pos, at: door.at, width: door.width, a: before ? 'outside' : building.id, b: before ? building.id : 'outside',
        opensTo: building.id, exterior: true, side: door.side, leaves: 1, model: 'single', type: 'door', steps: 0, hinge: 'start', zones: door.zone ? [door.zone] : [],
      })
    }
    for (const window of building.windows) {
      windows.push({ id: window.id, floor: 0, u: window.u, v: window.v, axis: window.axis, pos: window.pos, at: window.at, width: window.width, y0: window.y0 ?? 1, y1: window.y1 ?? 2, room: building.id, side: window.side })
    }
  }
  return { ...plan, rooms, walls, doors, windows }
}

/** Side of the ceiling light of an outbuilding and how far it hangs under the ceiling, metres. */
const CEILING_LIGHT = 0.35
const CEILING_LIGHT_DROP = 0.1

/** The ceiling light in the middle of an outbuilding, an item of the plan: its switch, its circuit and its drawing all name it. */
export function outbuildingCeilingLight(building: Outbuilding): ResultItem {
  const inside = building.interior[0] ?? building.aabb
  const [u, v] = [(inside[0] + inside[2]) / 2, (inside[1] + inside[3]) / 2]
  const half = CEILING_LIGHT / 2
  return {
    id: `${building.id}.ceiling_light`, type: 'ceiling_light', category: 'ceiling_light', x: u, z: v, ry: 0, w: CEILING_LIGHT, d: CEILING_LIGHT, h: CEILING_LIGHT_DROP,
    y: building.ceiling - CEILING_LIGHT_DROP, room: building.id, floor: building.floor, outdoor: false, aabb: [u - half, v - half, u + half, v + half], assembly: 'ceiling', color: 'metal', decor: true,
  }
}
