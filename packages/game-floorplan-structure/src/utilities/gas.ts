import type { Plan, PlanWall, ResultItem, Room } from '@adatechnology/game-floorplan'
import type { Rect } from '../types'
import type { Rng } from './shared'
import { HALF_WALL, clamp, groundExteriorWalls, inner, isSolid, outwardOf, overlaps, round2, round3, sideNameOf } from './shared'

export const CYLINDER_TYPE = 'cooking_gas_cylinder'
const CYLINDER = { w: 0.36, d: 0.36, h: 0.48 }
const CYLINDER_KG = 13

export interface GasMeter {
  id: 'gas.meter'
  u: number
  v: number
  y: number
  side: string
  w: number
  d: number
  h: number
}

/** Where the cylinder of a house stands. */
export const GAS_LAYOUT = { OUTDOOR_SHELTER: 'outdoor_shelter', INDOOR_BESIDE_STOVE: 'indoor_beside_stove' } as const
export type GasLayout = (typeof GAS_LAYOUT)[keyof typeof GAS_LAYOUT]

/** The standard of the external shelter of a cooking gas cylinder. */
export const SHELTER_STANDARD = 'NBR 13523'
/** Rigid copper tube of the line from the shelter to the stove's valve, millimetres. */
const PIPE_DIAMETER_MM = 15
/** The shelter: the cylinder with 10 cm round it, ventilated high and low (the gas is heavier than air), backed on the wall. */
const SHELTER = { side: 0.56, h: 0.7 }
const VALVE_HEIGHT = 0.55
const PIPE_WALL_HEIGHT = 0.6

export interface Gas {
  type: 'piped' | 'cylinder'
  meter: GasMeter | null
  /** The variant of the cylinder's position (a house with cylinders; none in the Visor's golden). */
  layout?: GasLayout
}

export type GasValve = { readonly id: string; readonly x: number; readonly z: number; readonly y: number }

interface Spot {
  mode: 'beside' | 'niche' | 'under'
  x: number
  z: number
  rect: Rect
  outdoor?: boolean
  cabinet?: string
  /** The shelter's box (outdoor shelter) and the wall it is backed on. */
  shelter?: Rect
  wall?: PlanWall
}

/** Gas meter on the front wall of the ground floor, 1.2 m up. */
function placeMeter(plan: Plan): GasMeter | null {
  const segments = groundExteriorWalls(plan).sort((a, b) => (b.sides.includes('outside') ? 1 : 0) - (a.sides.includes('outside') ? 1 : 0) || (a.axis === 'u' && a.v0 === 0 ? -1 : 1))
  const wall = segments.find((w) => w.axis === 'u' && w.v0 === 0) || segments[0]
  if (!wall) return null
  const centre = wall.axis === 'u' ? (wall.u0 + wall.u1) / 2 : (wall.v0 + wall.v1) / 2
  const vector = outwardOf(wall)
  const offset = HALF_WALL + 0.1
  return {
    id: 'gas.meter', u: round2(wall.axis === 'u' ? centre : wall.u0 + vector[0] * offset), v: round2(wall.axis === 'u' ? wall.v0 + vector[1] * offset : centre), y: 1.2, side: sideNameOf(vector), w: 0.3, d: 0.15, h: 0.4,
  }
}

interface Context {
  plan: Plan
  items: ResultItem[]
  stateItems: ResultItem[]
  rng: Rng
  /** The Visor de casas 3D's gas as it was: a niche at the wall with a hose, no shelter nor copper line (its golden). */
  visor?: boolean
  /** The layout asked for: the ventilated outdoor shelter unless the cylinder is explicitly asked to stand in the kitchen. */
  layout?: GasLayout
}

function besideStove(context: Context, stove: ResultItem, room: Room, solids: Rect[], doorZones: Rect[]): Spot | undefined {
  const t: [number, number] = [-(stove.frontV ?? 1), (stove.frontU ?? 0)]
  const parts = room.parts.map(inner)
  for (const s of context.rng() < 0.5 ? [1, -1] : [-1, 1]) {
    const cx = stove.x + t[0] * s * (stove.w / 2 + CYLINDER.w / 2 + 0.03) - ((stove.frontU ?? 0) * (stove.d - CYLINDER.d)) / 2
    const cz = stove.z + t[1] * s * (stove.w / 2 + CYLINDER.w / 2 + 0.03) - ((stove.frontV ?? 1) * (stove.d - CYLINDER.d)) / 2
    const rect = [cx - CYLINDER.w / 2, cz - CYLINDER.d / 2, cx + CYLINDER.w / 2, cz + CYLINDER.d / 2].map(round2) as Rect
    const inside = parts.some((q: Rect) => rect[0] >= q[0] - 0.011 && rect[2] <= q[2] + 0.011 && rect[1] >= q[1] - 0.011 && rect[3] <= q[3] + 0.011)
    if (inside && !solids.some((o) => overlaps(rect, o, 0.011)) && !doorZones.some((z) => overlaps(rect, z, 0.011))) return { mode: 'beside', x: cx, z: cz, rect }
  }
  return undefined
}

/** The shelter's line may run this far from the stove to the exterior wall of its kitchen, metres. */
const MAX_PIPE_RUN = 4

const distanceToWall = (stove: ResultItem, wall: PlanWall): number =>
  wall.axis === 'u' ? Math.hypot(stove.x - clamp(stove.x, wall.u0, wall.u1), stove.z - wall.v0) : Math.hypot(stove.x - wall.u0, stove.z - clamp(stove.z, wall.v0, wall.v1))

function inNiche(context: Context, stove: ResultItem, room: Room, doorZones: Rect[]): Spot | undefined {
  const { plan } = context
  if (stove.floor !== 0) return undefined
  const walls = plan.walls.filter((p) => p.exterior && p.floor === stove.floor && p.type === 'wall' && p.sides.includes(room.id))
  if (context.visor) {
    // the Visor's niche: the first wall of the room within 1.6 m of the stove on both axes
    const wall = walls.find((p) => (p.axis === 'u' ? Math.abs(stove.x - clamp(stove.x, p.u0, p.u1)) < 1.6 && Math.abs(stove.z - p.v0) < 1.6 : Math.abs(stove.z - clamp(stove.z, p.v0, p.v1)) < 1.6 && Math.abs(stove.x - p.u0) < 1.6))
    return wall ? nicheAt(context, stove, wall, doorZones) : undefined
  }
  // the shelter: the nearest exterior wall of the kitchen with room for it, the copper line runs as far as it needs
  for (const wall of walls.filter((p) => distanceToWall(stove, p) <= MAX_PIPE_RUN).sort((x, y) => distanceToWall(stove, x) - distanceToWall(stove, y))) {
    const spot = nicheAt(context, stove, wall, doorZones)
    if (spot) return spot
  }
  return undefined
}

function nicheAt(context: Context, stove: ResultItem, wall: PlanWall, doorZones: Rect[]): Spot | undefined {
  const { plan, items, stateItems } = context
  const shelter = !context.visor
  const vector = outwardOf(wall)
  const reachU = shelter ? SHELTER.side / 2 : CYLINDER.w / 2 + 0.05
  const reachV = shelter ? SHELTER.side / 2 : CYLINDER.d / 2 + 0.05
  const cx = wall.axis === 'u' ? clamp(stove.x, wall.u0 + 0.4, wall.u1 - 0.4) : wall.u0 + vector[0] * (HALF_WALL + reachU)
  const cz = wall.axis === 'u' ? wall.v0 + vector[1] * (HALF_WALL + reachV) : clamp(stove.z, wall.v0 + 0.4, wall.v1 - 0.4)
  const cylinder = [cx - CYLINDER.w / 2, cz - CYLINDER.d / 2, cx + CYLINDER.w / 2, cz + CYLINDER.d / 2].map(round2) as Rect
  const box = shelter ? ([cx - SHELTER.side / 2, cz - SHELTER.side / 2, cx + SHELTER.side / 2, cz + SHELTER.side / 2].map(round2) as Rect) : cylinder
  const rect = box
  const blockedByItem = items.some((o) => o.outdoor && isSolid(o) && overlaps(rect, o.aabb, 0.011))
  const blockedByState = stateItems.some((o) => o.outdoor && o.aabb && !o.flat && o.mount !== 'ground' && overlaps(rect, o.aabb, 0.011))
  const blockedByPath = plan.paths.some((c) => c.rects.some((z: Rect) => overlaps(rect, z, 0.011)))
  const blockedByGate = plan.gates.some((g) => g.zones.some((z: Rect) => overlaps(rect, z, 0.011)))
  const blockedByFence = !plan.lot || plan.lot.perimeter.some((q) => overlaps(rect, [Math.min(q.u0, q.u1) - HALF_WALL, Math.min(q.v0, q.v1) - HALF_WALL, Math.max(q.u0, q.u1) + HALF_WALL, Math.max(q.v0, q.v1) + HALF_WALL], 0.011))
  if (blockedByItem || blockedByState || blockedByPath || doorZones.some((z) => overlaps(rect, z, 0.011)) || blockedByGate || blockedByFence) return undefined
  return { mode: 'niche', x: cx, z: cz, rect: cylinder, outdoor: true, ...(shelter ? { shelter: box, wall } : {}) }
}

function underCounter(context: Context, stove: ResultItem): Spot | undefined {
  const distance = (m: ResultItem): number => Math.hypot(m.x - stove.x, m.z - stove.z)
  const cabinets = context.items
    .filter(
      (m) => m.floor === stove.floor && m.room === stove.room && !m.outdoor && !m.on && !m.flat && ['kitchen_cabinet', 'workbench'].includes(m.category) && m.aabb && m.id !== stove.id &&
        Math.min(m.aabb[2] - m.aabb[0], m.aabb[3] - m.aabb[1]) >= CYLINDER.d - 0.011 && Math.max(m.aabb[2] - m.aabb[0], m.aabb[3] - m.aabb[1]) >= CYLINDER.w + 0.02,
    )
    .sort((a, b) => (a.category === 'kitchen_cabinet' ? 0 : 1) - (b.category === 'kitchen_cabinet' ? 0 : 1) || distance(a) - distance(b))
  for (const cabinet of cabinets) {
    if (distance(cabinet) > 3) continue
    const box = cabinet.aabb as Rect
    const hw = CYLINDER.w / 2
    const hd = CYLINDER.d / 2
    const cx = clamp(stove.x, box[0] + hw + 0.01, box[2] - hw - 0.01)
    const cz = clamp(stove.z, box[1] + hd + 0.01, box[3] - hd - 0.01)
    const rect = [cx - hw, cz - hd, cx + hw, cz + hd].map(round2) as Rect
    if (rect[0] < box[0] || rect[2] > box[2] || rect[1] < box[1] || rect[3] > box[3] || overlaps(rect, stove.aabb, 0.011)) continue
    return { mode: 'under', x: cx, z: cz, rect, cabinet: cabinet.id }
  }
  return undefined
}

const PLACEMENT = { beside: 'beside', niche: 'external_niche', under: 'under_counter' } as const
const OUTDOOR_SHELTER_PLACEMENT = 'outdoor_shelter'

/** How far past the stove's side the valve stands on the wall, metres: beside the stove, where a hand reaches it (NBR 15526: the valve stays accessible). */
const VALVE_BESIDE = 0.12
/** How near (m) to a cabinet or appliance the valve may stand on the wall: no closer, or it is behind it. */
const VALVE_CLEAR = 0.03
/** How far out of its seat in the wall the valve's body stands, metres: the hose leaves it outside the render. */
const VALVE_OUT = 0.055

/**
 * How far a stove stands off the wall it backs on, metres, past the planner's flush place: its hose (8 mm) runs down the gap behind it, outside the render, 4 cm off
 * its back (`STOVE_WALL_GAP` of the kit's stove), and the valve on the wall stands in the same gap.
 */
const STOVE_OFF_WALL = 0.055
/** How far off its wall a stove may stand and still back on it, metres (past the wall's half). */
const BACKS_ON = 0.03

/** Moves a stove that backs on a wall out by `STOVE_OFF_WALL`, what stands on it with it. */
function standOffWall(plan: Plan, items: readonly ResultItem[], stove: ResultItem): void {
  const fu = stove.frontU ?? 0, fv = stove.frontV ?? 1, u = stove.x - fu * (stove.d / 2), v = stove.z - fv * (stove.d / 2)
  const backed = plan.walls.some((w) => w.floor === stove.floor && (w.axis === 'u' ? u >= w.u0 && u <= w.u1 && Math.abs(v - w.v0) <= HALF_WALL + BACKS_ON : v >= w.v0 && v <= w.v1 && Math.abs(u - w.u0) <= HALF_WALL + BACKS_ON))
  if (!backed) return
  const du = fu * STOVE_OFF_WALL, dv = fv * STOVE_OFF_WALL
  for (const item of [stove, ...items.filter((m) => m.on === stove.id)]) {
    item.x = round3(item.x + du)
    item.z = round3(item.z + dv)
    if (item.aabb) item.aabb = [round3(item.aabb[0]! + du), round3(item.aabb[1]! + dv), round3(item.aabb[2]! + du), round3(item.aabb[3]! + dv)]
  }
}

/**
 * The valve (registro) at the stove, on the wall it backs on: beside the stove (the side clear of the furniture round it), where it is seen and reached; behind
 * the stove's back only when both sides are taken. Where the copper line ends and the flexible hose to the stove starts.
 */
function valveOf(plan: Plan, stove: ResultItem, solids: readonly Rect[]): GasValve {
  const back = stove.d / 2 + 0.04, fu = stove.frontU ?? 0, fv = stove.frontV ?? 1
  const wall = [stove.x - fu * back, stove.z - fv * back] as const
  // (nor in a door's opening on that wall: the line rising to it stood in the doorway)
  const inDoor = (x: number, z: number): boolean => plan.doors.some((door) => door.floor === stove.floor && Math.abs((door.axis === 'u' ? z : x) - door.pos) < HALF_WALL + VALVE_BESIDE && Math.abs((door.axis === 'u' ? x : z) - door.at) < door.width / 2 + VALVE_BESIDE)
  const free = (x: number, z: number): boolean => !inDoor(x, z) && !solids.some((r) => x > r[0] - VALVE_CLEAR && x < r[2] + VALVE_CLEAR && z > r[1] - VALVE_CLEAR && z < r[3] + VALVE_CLEAR)
  for (const side of [1, -1]) {
    // along the wall: across the stove's front
    const out = stove.w / 2 + VALVE_BESIDE, x = wall[0] + -fv * side * out, z = wall[1] + fu * side * out
    if (free(x, z)) return { id: `${stove.id}.gas_valve`, x: round2(x), z: round2(z), y: VALVE_HEIGHT }
  }
  return { id: `${stove.id}.gas_valve`, x: round2(wall[0]), z: round2(wall[1]), y: VALVE_HEIGHT }
}

/** How far inside the wall's planned face the copper line lies, metres: in a chase cut in the masonry, under the render (NBR 15526, embedded). */
const PIPE_IN_WALL = 0.02
/** Where the line passes under a doorway, metres: under the threshold and under the ground beam, never along it (it goes through the beam straight down, in a sleeve). */
const PIPE_UNDER_FLOOR = -0.36
/** A door's opening is clear up to this height, metres: a line in the wall under it would cross the doorway. */
const DOOR_HEIGHT = 2.1

/** True when a stretch of the line, laid at `height` in plan from a to b, runs through a door's opening of the ground floor. */
function crossesDoor(plan: Plan, a: readonly [number, number], b: readonly [number, number], height: number): boolean {
  if (height >= DOOR_HEIGHT || height < 0) return false
  return plan.doors.some((door) => {
    if (door.floor !== 0) return false
    const alongU = door.axis === 'u'
    const [p0, p1] = alongU ? [a[1], b[1]] : [a[0], b[0]]
    const [q0, q1] = alongU ? [a[0], b[0]] : [a[1], b[1]]
    const across = Math.max(Math.min(p0, p1), door.pos - HALF_WALL) <= Math.min(Math.max(p0, p1), door.pos + HALF_WALL)
    const along = Math.max(Math.min(q0, q1), door.at - door.width / 2) < Math.min(Math.max(q0, q1), door.at + door.width / 2)
    return across && along
  })
}

/** How far out of the wall's face the exposed line runs on the facade, metres: on its clamps, over the render (NBR 15526, line run in the open). */
const PIPE_OFF_FACADE = 0.03
/** How far out of the wall's line the exposed line runs: past the wall's own half (a thick wall's face stands farther out) and off it. */
const facadeOffsetOf = (wall: PlanWall): number => (wall.thickness > 0 ? wall.thickness / 2 : HALF_WALL) + PIPE_OFF_FACADE
/** How far past the shelter's side the line runs exposed on the facade before it goes into the wall, metres. */
const EXPOSED_RUN = 0.35
/** How near a wall's ends the line may go into it, metres: clear of the pillar at the corner. */
const WALL_END_CLEAR = 0.2
/** How far past where the line goes into the wall a door's side must stay, metres: the masonry beside a door's frame. */
const DOOR_SIDE_CLEAR = 0.15

/** The point at `along` on the wall's line (`offset` metres out of it, inward when negative), in plan (x, z). */
function onWall(wall: PlanWall, along: number, offset: number): [number, number] {
  const out = outwardOf(wall)
  return wall.axis === 'u' ? [round2(along), round2(wall.v0 + out[1]! * offset)] : [round2(wall.u0 + out[0]! * offset), round2(along)]
}

/**
 * Where the line leaves the shelter and runs exposed on the facade before it goes into the wall: the coordinate along the wall past the shelter's side, toward the
 * valve when the facade there is clear (no door in the way, not at the wall's end), else the other side; undefined when neither side is clear.
 */
function exposedExit(plan: Plan, spot: Spot, valve: GasValve): number | undefined {
  const wall = spot.wall!
  const [low, high] = wall.axis === 'u' ? [wall.u0, wall.u1] : [wall.v0, wall.v1]
  const start = wall.axis === 'u' ? spot.x : spot.z
  const toward = Math.sign((wall.axis === 'u' ? valve.x : valve.z) - start) || 1
  for (const side of [toward, -toward]) {
    const exit = round2(start + side * (SHELTER.side / 2 + EXPOSED_RUN))
    if (exit < low + WALL_END_CLEAR || exit > high - WALL_END_CLEAR) continue
    // (nor goes into the wall at a door's side: down there to pass under the threshold it stood in the doorway)
    if (crossesDoor(plan, onWall(wall, start, 0), onWall(wall, exit + side * DOOR_SIDE_CLEAR, 0), PIPE_WALL_HEIGHT)) continue
    return exit
  }
  return undefined
}

/**
 * The copper line from the shelter's outlet to the stove's valve: points of plan (x, z) and height. It leaves the shelter by its side and runs exposed on the facade,
 * on clamps, then goes through the wall and on in a chase inside it at the height of the valve (NBR 15526); with no clear facade beside the shelter it goes into the
 * wall straight behind it. Where a door stands on its way, the line goes down into the subfloor and passes under the threshold (it never crosses an opening).
 */
function copperLine(plan: Plan, spot: Spot, seat: GasValve, valve: GasValve): [number, number, number][] {
  const wall = spot.wall!
  const inset = HALF_WALL - PIPE_IN_WALL
  const outlet: [number, number, number] = [round2(spot.x), round2(spot.z), CYLINDER.h]
  const start = wall.axis === 'u' ? spot.x : spot.z
  const exit = exposedExit(plan, spot, valve)
  const line: [number, number, number][] = [outlet]
  // (out of the shelter at its side, straight from the outlet: run along the facade behind the shelter, it lay inside the shelter's back)
  const side = exit === undefined ? 0 : start + Math.sign(exit - start) * (SHELTER.side / 2)
  if (exit !== undefined) for (const [x, z] of [onWall(wall, side, facadeOffsetOf(wall)), onWall(wall, exit, facadeOffsetOf(wall))]) line.push([x, z, PIPE_WALL_HEIGHT])
  const enter = exit ?? start
  const through = onWall(wall, enter, 0)
  const chase = onWall(wall, enter, -inset)
  const corner: [number, number] = wall.axis === 'u' ? [seat.x, chase[1]] : [chase[0], seat.z]
  const blocked = crossesDoor(plan, chase, corner, PIPE_WALL_HEIGHT) || crossesDoor(plan, corner, [seat.x, seat.z], PIPE_WALL_HEIGHT)
  const height = blocked ? PIPE_UNDER_FLOOR : PIPE_WALL_HEIGHT
  line.push([through[0], through[1], PIPE_WALL_HEIGHT], [chase[0], chase[1], PIPE_WALL_HEIGHT])
  if (blocked) line.push([chase[0], chase[1], height])
  line.push([corner[0], corner[1], height])
  // to the valve's seat in the stove's wall, unless the corner already faces it (the valve on the wall the line goes through)
  const faces = Math.abs((corner[0] - valve.x) * (seat.z - valve.z) - (corner[1] - valve.z) * (seat.x - valve.x)) < 1e-6
  const end: [number, number] = faces ? corner : [seat.x, seat.z]
  if (!faces) line.push([end[0], end[1], height])
  line.push([end[0], end[1], valve.y], [valve.x, valve.z, valve.y])
  return line
}

function cylinderItem(plan: Plan, stove: ResultItem, spot: Spot, solids: readonly Rect[]): ResultItem {
  const item: ResultItem = {
    id: `${stove.room}.${CYLINDER_TYPE}`, type: CYLINDER_TYPE, category: CYLINDER_TYPE, x: round2(spot.x), z: round2(spot.z), ry: 0, w: CYLINDER.w, d: CYLINDER.d, h: CYLINDER.h, y: 0,
    frontU: -(stove.frontU ?? 0), frontV: -(stove.frontV ?? 1), room: stove.room, floor: stove.floor, outdoor: !!spot.outdoor, slot: 'cylinder', on: null, mode: null, clearance: 0, flat: false, low: false,
    aabb: spot.rect, link: stove.id, placement: PLACEMENT[spot.mode], hose: [[round2(spot.x), round2(spot.z), 0.3], [stove.x, stove.z, 0.5]], capacityKg: CYLINDER_KG,
  }
  if (spot.cabinet) {
    item.on = spot.cabinet
    item.hidden = true
  }
  if (spot.shelter) {
    // the registro's body stands out of the wall's face; the line reaches it from its seat in the wall
    const seat = valveOf(plan, stove, solids)
    const facing: [number, number] = [stove.frontU ?? 0, stove.frontV ?? 1]
    const valve: GasValve = { ...seat, x: round3(seat.x + facing[0] * VALVE_OUT), z: round3(seat.z + facing[1] * VALVE_OUT) }
    item.placement = OUTDOOR_SHELTER_PLACEMENT
    item.shelter = { standard: SHELTER_STANDARD, ventilated: true, ventilation: { low: true, high: true }, aabb: spot.shelter, h: SHELTER.h, outward: outwardOf(spot.wall!) }
    // (`valveFacing`: the way the valve faces out of the wall into the kitchen, the stove's front: its body is drawn half out of the wall's face that way)
    item.pipe = { material: 'copper', diameterMm: PIPE_DIAMETER_MM, route: copperLine(plan, spot, seat, valve), valve: valve.id, valveFacing: facing }
    item.valve = valve
    item.hose = [[valve.x, valve.z, valve.y], [stove.x, stove.z, 0.5]]
    stove.gasValve = valve
  }
  if (spot.outdoor) item.floor = -1
  item.color = stove.color
  return item
}

/**
 * Gas for the stoves of the house. By default the cylinder stands in a ventilated outdoor shelter (NBR 13523) backed on the kitchen wall, with a copper line
 * through the wall to the valve at the stove; the cylinder in the kitchen beside the stove is only an explicit option (`gasLayout`). Under the counter is the last
 * resort, and (high-end houses, or when nothing fits) piped gas with a meter on the facade. The cylinders are added to `items`; the stoves are annotated
 * (`gas`, `cylinder`, `gasMeter`, `gasValve`). The Visor's golden (`visor`) keeps its niche with a hose and its order of draws.
 */
export function planGas(context: Context): Gas | null {
  const { plan, items, stateItems, rng } = context
  const stoves = items.filter((m) => m.category === 'stove' && !m.outdoor)
  if (!stoves.length) return null
  const high = plan.style === 'high'
  const piped = plan.style !== 'commercial' && (high ? rng() < 0.8 : plan.style === 'mid' ? rng() < 0.1 : false)
  const out: Gas = { type: piped ? 'piped' : 'cylinder', meter: null }
  const layout = context.visor || piped ? undefined : (context.layout ?? GAS_LAYOUT.OUTDOOR_SHELTER)
  if (layout) out.layout = layout
  const ensureMeter = (): void => {
    if (!out.meter) out.meter = placeMeter(plan)
  }
  for (const stove of stoves) {
    const room = plan.rooms.find((c) => c.id === stove.room && c.floor === stove.floor)
    if (!room) continue
    stove.gas = piped ? 'piped' : 'cylinder'
    if (piped) {
      ensureMeter()
      stove.gasMeter = 'gas.meter'
      continue
    }
    const solids = items.filter((m) => m.floor === stove.floor && m.room === stove.room && isSolid(m) && m.id !== stove.id).map((m) => m.aabb as Rect)
      .concat(stateItems.filter((m) => m.aabb && m.room === stove.room && m.floor === stove.floor && !m.flat && !m.on && m.mount !== 'window' && m.mount !== 'ground').map((m) => m.aabb as Rect))
    const doorZones = plan.doors.filter((p) => p.floor === stove.floor).flatMap((p) => p.zones as Rect[])
    const indoorFirst = layout ? layout === GAS_LAYOUT.INDOOR_BESIDE_STOVE : rng() < 0.7
    // a cylinder asked for outdoors stands in the shelter or, where none fits, the house goes on piped gas: it is never put in the kitchen unasked
    const order: Spot['mode'][] = indoorFirst ? ['beside', 'niche', 'under'] : layout === GAS_LAYOUT.OUTDOOR_SHELTER ? ['niche'] : ['niche', 'beside', 'under']
    let spot: Spot | undefined
    for (const mode of order) {
      if (spot) break
      spot = mode === 'beside' ? besideStove(context, stove, room, solids, doorZones) : mode === 'niche' ? inNiche(context, stove, room, doorZones) : underCounter(context, stove)
    }
    if (!spot) {
      stove.gas = 'piped'
      out.type = 'piped'
      ensureMeter()
      stove.gasMeter = 'gas.meter'
      continue
    }
    const cylinder = cylinderItem(context.plan, stove, spot, solids)
    items.push(cylinder)
    stove.cylinder = cylinder.id
  }
  // after every place is chosen: the stoves stand off their walls (the Visor's scene keeps them flush, its golden)
  if (!context.visor) for (const stove of stoves) {
    standOffWall(plan, items, stove)
    for (const cylinder of items) if (cylinder.link === stove.id && cylinder.hose) cylinder.hose = [(cylinder.hose as number[][])[0]!, [stove.x, stove.z, 0.5]]
  }
  return out
}
