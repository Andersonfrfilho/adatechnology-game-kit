/**
 * Where the drain of each fixture runs (NBR 8160) without cutting the structure (NBR 6118): never through a pillar or a lintel, in a chase no deeper than a third of
 * the masonry, through a ground or bond beam only straight down and through a sleeve no wider than a third of it. What does not fit a chase (the toilet's DN100) or
 * comes down from an upper storey goes in a shaft against the wall, outside the masonry and beside its beams; a shaft stands against a wall in every storey it
 * passes, and a drain goes level under a slab (boxed in the ceiling), never inside it.
 */

import { PLASTER_PER_FACE } from '../masonry-units'
import type { PlumbingPoint } from './types'

/** The bore of the drain of each kind of fixture, metres. */
export const DRAIN_BORE: Readonly<Record<string, number>> = { tap: 0.05, flush: 0.1, shower: 0.05, tub: 0.05, machine: 0.05 }
/** How far under the top of a slab a water pipe or a conduit crosses it, metres: through the middle of its thickness. */
export const SLAB_MIDDLE = 0.065
/** The ground floor's drains run to the riser of the buried branch at this height, metres: under the ground beams (`GROUND_BEAM_DEPTH`) with the widest pipe. */
export const SUBFLOOR_Y = -0.38
/** The top of a ground beam as it is built over the ground, metres. */
export const GROUND_BEAM_TOP = 0.08
/** Height over its storey's floor of the drain's outlet (ponto de esgoto) of a basin, a tub or a machine, metres. */
const WALL_OUTLET_HEIGHT: Readonly<Record<string, number>> = { tap: 0.5, tub: 0.45, machine: 0.5 }
/** A toilet's and a shower's drain leaves the fixture through the floor: its capped top just under the floor's face, metres. */
const FLOOR_OUTLET_DROP = 0.003
/** How far a drain coming across the subfloor stops off the riser's side, metres. */
const RISER_CLEAR = 0.002
/** The room a chase leaves round its pipe, metres. */
const CHASE_CLEARANCE = 0.004
/** How far off the wall's face the pipe of a shaft stands, metres. */
export const SHAFT_CLEARANCE = 0.008
/** How far a shaft's pipe keeps from a beam standing out past its wall's face, metres. */
const BEAM_GAP = 0.002
/** The gypsum of a shaft's boxing: its boards and the room round the pipe inside them, metres. */
export const SHAFT_BOARD = 0.012
export const SHAFT_ROOM = 0.012
/** How far the boxing keeps from any masonry or concrete but the wall it is against, metres (§13: never on its plane). */
const BOXING_CLEARANCE = 0.005
/** How far under its floor the render of a storey's wall comes down over the slab's rim, metres: a boxing of the storey under keeps off it too. */
const RIM_DROP = 0.25
/** The room a sleeve leaves round its pipe, on the diameter, metres. */
export const SLEEVE_CLEARANCE = 0.004
/** The least concrete between a sleeve through a beam and the beam's faces, metres (NBR 6118 13.2.5). */
const SLEEVE_COVER = 0.05
/** The slab under a storey's floor when the plan has no structure to measure it on, metres. */
const PLAIN_SLAB = 0.13
/** How far a wall's finished face may lie from the face of its built box, and a slab's top from its storey's floor, metres. */
const BUILT_SLACK = 0.02
const OPENING_CLEARANCE = 0.12
/** How far a boxing's pipe keeps from a door or window: the boxing and the frame's trim stand out beside it. */
const SHAFT_OPENING_CLEARANCE = 0.2
/** How much longer a drain may run to keep its boxing off the furniture, metres. */
const FURNITURE_DETOUR = 1
const END_CLEAR = 0.1
const STEP = 0.02
const DEFAULT_THICKNESS = 0.15
const LINTEL = /lintel|sill_?beam/

type Vec3 = [number, number, number]

export interface DrainWall { readonly floor: number; readonly axis: 'u' | 'v'; readonly u0: number; readonly v0: number; readonly u1: number; readonly v1: number; readonly thickness?: number; readonly outbuilding?: string }
export interface DrainOpening { readonly floor: number; readonly axis: 'u' | 'v'; readonly pos: number; readonly at: number; readonly width: number; readonly y1?: number }
/** A built part of the house: its box in plan [x0, z0, x1, z1] and its heights. */
export interface DrainSolid { readonly id: string; readonly role: string; readonly beamKind?: string; readonly aabb: readonly number[]; readonly y0: number; readonly y1: number }

export interface DrainPlan {
  readonly walls: readonly DrainWall[]
  readonly openings: readonly DrainOpening[]
  readonly floors: readonly { readonly y0: number; readonly ceiling: number }[]
  /** The house's structure: without it only the openings are kept clear of. */
  readonly parts?: readonly DrainSolid[]
  /** What stands against the walls (furniture, appliances): a boxing keeps off it where it can. */
  readonly obstacles?: readonly { readonly aabb: readonly number[]; readonly y0: number; readonly y1: number }[]
}

/** Where a drain stands clear of its wall, boxed in: its axis in plan, the wall's face it is against and the heights of each storey it passes. */
export interface DrainShaft {
  readonly u: number
  readonly v: number
  readonly axis: 'u' | 'v'
  /** The wall's face, across the wall, and the side of it the shaft is on. */
  readonly face: number
  readonly side: number
  readonly storeys: readonly { readonly floor: number; readonly y0: number; readonly y1: number }[]
}

export interface DrainRun { readonly points: readonly Vec3[]; readonly shafts: readonly DrainShaft[] }

export interface Sleeve { readonly part: string; readonly at: Vec3; readonly bore: number; readonly y0: number; readonly y1: number }

const coreOf = (thickness: number): number => thickness - 2 * PLASTER_PER_FACE

/** How much a stretch from `a` to `b` shares with [low, high] along one axis; flat along it, the pipe takes `r` to each side. */
function sharedAlong(a: number, b: number, low: number, high: number, r: number): number {
  const half = Math.abs(a - b) < 1e-4 ? r : 0
  return Math.min(high, Math.max(a, b) + half) - Math.max(low, Math.min(a, b) - half)
}

/** How much of the square section of a stretch lies inside a part, per axis [x, y, z]; undefined when it keeps out of it. */
export function insideSolid(a: Readonly<Vec3>, b: Readonly<Vec3>, bore: number, part: DrainSolid): Vec3 | undefined {
  // asked of every part for every spot tried: nothing is made until it is inside on all three axes
  const r = bore / 2, top = part.beamKind === 'ground_beam' ? Math.max(part.y1, GROUND_BEAM_TOP) : part.y1
  const x = sharedAlong(a[0], b[0], part.aabb[0]!, part.aabb[2]!, r)
  if (!(x > 0.001)) return undefined
  const y = sharedAlong(a[1], b[1], part.y0, top, r)
  if (!(y > 0.001)) return undefined
  const z = sharedAlong(a[2], b[2], part.aabb[1]!, part.aabb[3]!, r)
  return z > 0.001 ? [x, y, z] : undefined
}

/** The sleeves a pipe needs where it goes straight down through a ground or bond beam, or through a slab (the opening left in its concrete). */
export function sleevesOf(parts: readonly DrainSolid[], route: readonly Readonly<Vec3>[], bore: number): Sleeve[] {
  return route.slice(1).flatMap((b, i) => {
    const a = route[i]!
    if (Math.abs(a[0] - b[0]) > 1e-4 || Math.abs(a[2] - b[2]) > 1e-4) return []
    return parts.filter((p) => (p.role === 'slab' || (p.role === 'beam' && !LINTEL.test(p.id))) && insideSolid(a, b, bore, p)).map((p) => {
      const top = p.beamKind === 'ground_beam' ? Math.max(p.y1, GROUND_BEAM_TOP) : p.y1
      return { part: p.id, at: [a[0], top, a[2]] as Vec3, bore: bore + SLEEVE_CLEARANCE, y0: p.y0, y1: top }
    })
  })
}

/** The concrete a sleeve at (u, v) leaves between itself and the nearer long face of a beam, metres. */
function sleeveCover(beam: DrainSolid, u: number, v: number, bore: number): number {
  const [x0, z0, x1, z1] = beam.aabb as readonly [number, number, number, number]
  const [across, low, high] = x1 - x0 >= z1 - z0 ? [v, z0, z1] : [u, x0, x1]
  return Math.min(across - low, high - across) - (bore + SLEEVE_CLEARANCE) / 2
}

/** True when the plumb stretch of a chase may be there: in no pillar nor lintel, no deeper than a third of any masonry, sleeved at most a third of a beam and clear of its faces. */
function chaseFits(parts: readonly DrainSolid[], a: Vec3, b: Vec3, bore: number): boolean {
  return parts.every((part) => {
    if (!insideSolid(a, b, bore, part)) return true
    if (part.role === 'column' || LINTEL.test(part.id)) return false
    const du = part.aabb[2]! - part.aabb[0]!, dv = part.aabb[3]! - part.aabb[1]!
    if (part.role === 'beam') return bore + SLEEVE_CLEARANCE <= Math.min(du, dv) / 3 && sleeveCover(part, a[0], a[2], bore) >= SLEEVE_COVER - 1e-6
    if (part.role !== 'wall' && part.role !== 'partition') return true
    const alongX = du >= dv, across = alongX ? 2 : 0
    const low = alongX ? part.aabb[1]! : part.aabb[0]!, high = alongX ? part.aabb[3]! : part.aabb[2]!
    const core = coreOf(high - low), off = Math.abs(a[across]! - (low + high) / 2)
    return core / 2 - (off - bore / 2 - 0.003) <= core / 3 + 0.001
  })
}

/** True when a wall stands behind a shaft in every storey it passes over the ground: what its brackets and its boxing are fixed to. */
function backed(plan: DrainPlan, spot: Spot, [bottom, top]: readonly [number, number]): boolean {
  if (!plan.parts) return true
  const alongU = spot.wall.axis === 'u'
  const along = alongU ? spot.u : spot.v
  const face = (alongU ? spot.wall.v0 : spot.wall.u0) + spot.side * (thicknessOf(spot.wall) / 2)
  return plan.floors.every((level, index) => {
    const low = Math.max(level.y0, bottom, 0)
    const high = Math.min(level.y0 + level.ceiling, plan.floors[index + 1]?.y0 ?? Infinity, top)
    if (high - low <= 0.05) return true
    return plan.parts!.some((p) => {
      if (p.role !== 'wall' && p.role !== 'partition') return false
      const [x0, z0, x1, z1] = p.aabb as readonly [number, number, number, number]
      const [a0, a1, side] = alongU ? [x0, x1, spot.side > 0 ? z1 : z0] : [z0, z1, spot.side > 0 ? x1 : x0]
      return along >= a0 && along <= a1 && Math.abs(side - face) <= BUILT_SLACK && Math.min(p.y1, high) - Math.max(p.y0, low) > 0.05
    })
  })
}

/**
 * How far off a wall's line the concrete along it stands out on one side, metres: the wall's face, or farther where a beam under or over it (a ground beam, a
 * panel beam of a slab) is wider than the wall or off its line. A shaft's pipe goes down beside it.
 */
function reachOf(plan: DrainPlan, wall: DrainWall, side: number): number {
  const alongU = wall.axis === 'u'
  const line = alongU ? wall.v0 : wall.u0, a0 = alongU ? wall.u0 : wall.v0, a1 = alongU ? wall.u1 : wall.v1
  return (plan.parts ?? []).reduce((reach, p) => {
    if (p.role !== 'beam' || LINTEL.test(p.id)) return reach
    const [x0, z0, x1, z1] = p.aabb as readonly [number, number, number, number]
    const [b0, b1, low, high] = alongU ? [x0, x1, z0, z1] : [z0, z1, x0, x1]
    if (b1 - b0 < high - low || b0 >= a1 || b1 <= a0 || line < low || line > high) return reach
    return Math.max(reach, side > 0 ? high - line : line - low)
  }, thicknessOf(wall) / 2)
}

/** True when a shaft may be there: its pipe in no pillar, beam, wall nor stair, its boxing clear of them all but the face it is against. */
function shaftFits(parts: readonly DrainSolid[], spot: Spot, bore: number, [bottom, top]: readonly [number, number], obstacles: NonNullable<DrainPlan['obstacles']> = []): boolean {
  const alongU = spot.wall.axis === 'u'
  const half = bore / 2 + SHAFT_ROOM + SHAFT_BOARD + BOXING_CLEARANCE
  const line = alongU ? spot.wall.v0 : spot.wall.u0
  const axis = alongU ? spot.v : spot.u, along = alongU ? spot.u : spot.v
  const far = axis + spot.side * half
  // the boxing from `off` the wall's line to past the pipe, in plan (the built boxes are rounded to the centimetre: it is checked from just past them)
  const clear = (off: number) => (box: readonly number[], y0: number, y1: number): boolean => {
    const near = line + spot.side * (off + 0.008)
    const low = [alongU ? along - half : Math.min(near, far), alongU ? Math.min(near, far) : along - half], high = [alongU ? along + half : Math.max(near, far), alongU ? Math.max(near, far) : along + half]
    return y1 <= Math.max(0, bottom) || y0 >= top || box[0]! >= high[0]! || box[2]! <= low[0]! || box[1]! >= high[1]! || box[3]! <= low[1]!
  }
  // a beam along the wall may stand out of it: the boards are cut round it
  const offWall = clear(thicknessOf(spot.wall) / 2), offBeam = clear(Math.max(thicknessOf(spot.wall) / 2, (spot.reach ?? 0) - SHAFT_CLEARANCE + BEAM_GAP))
  // over the ground, where the boxing stands
  return obstacles.every((o) => offWall(o.aabb, o.y0, o.y1)) && parts.every((p) => p.role === 'slab' || (!insideSolid([spot.u, top, spot.v], [spot.u, bottom, spot.v], bore, p) && (p.role === 'beam' ? offBeam : offWall)(p.aabb, p.role === 'wall' || p.role === 'partition' ? p.y0 - RIM_DROP : p.y0, p.y1)))
}

/** How many parts a level stretch runs into. */
const hits = (parts: readonly DrainSolid[], route: readonly Vec3[], bore: number): number =>
  route.slice(1).reduce((sum, b, i) => sum + parts.filter((p) => (p.role === 'column' || p.role === 'beam' || p.role === 'wall' || p.role === 'partition') && insideSolid(route[i]!, b, bore, p)).length, 0)

/** A level run from a to b at height y in square legs (first along `first`), after its start. */
function square(a: readonly [number, number], b: readonly [number, number], y: number, first: 'u' | 'v' = 'u'): Vec3[] {
  const out: Vec3[] = []
  if (Math.abs(b[0] - a[0]) > 1e-4 && Math.abs(b[1] - a[1]) > 1e-4) out.push(first === 'u' ? [b[0], y, a[1]] : [a[0], y, b[1]])
  out.push([b[0], y, b[1]])
  return out
}

interface Spot { readonly u: number; readonly v: number; readonly wall: DrainWall; readonly side: number; readonly reach?: number }

/** The spots beside the walls of a storey where a plumb pipe `offset` off the wall's line may go down, clear of the openings. */
function spotsOf(plan: DrainPlan, floor: number, from: readonly [number, number], offset: (wall: DrainWall, side: number) => number | undefined, clearance = OPENING_CLEARANCE): Spot[] {
  const house = plan.walls.filter((w) => !w.outbuilding && w.floor === floor)
  if (!house.length) return []
  const centre = [(Math.min(...house.map((w) => w.u0)) + Math.max(...house.map((w) => w.u1))) / 2, (Math.min(...house.map((w) => w.v0)) + Math.max(...house.map((w) => w.v1))) / 2] as const
  return house.flatMap((wall) => {
    const alongU = wall.axis === 'u'
    const line = alongU ? wall.v0 : wall.u0, a0 = alongU ? wall.u0 : wall.v0, a1 = alongU ? wall.u1 : wall.v1
    const across = (alongU ? from[1] : from[0]) - line
    // the face of the room the fixture is in; a fixture on the wall's line is served from inside the house
    const side = Math.abs(across) > 1e-3 ? Math.sign(across) : (alongU ? centre[1] : centre[0]) - line >= 0 ? 1 : -1
    const off = offset(wall, side)
    if (off === undefined) return []
    const nearest = Math.max(a0 + END_CLEAR, Math.min(a1 - END_CLEAR, alongU ? from[0] : from[1]))
    const tries = [nearest]
    for (let along = a0 + END_CLEAR; along <= a1 - END_CLEAR; along += STEP) tries.push(along)
    const open = plan.openings.filter((o) => o.axis === wall.axis && Math.abs(o.pos - line) <= 0.05 && (o.floor === floor || (o.floor < floor && o.y1 !== undefined && (plan.floors[o.floor]?.y0 ?? 0) + o.y1 > (plan.floors[floor]?.y0 ?? 0))))
    return tries.filter((along) => open.every((o) => Math.abs(along - o.at) >= o.width / 2 + clearance - 1e-6)).map((along) => {
      const at = line + side * off
      return { u: alongU ? along : at, v: alongU ? at : along, wall, side }
    })
  })
}

const thicknessOf = (wall: DrainWall): number => wall.thickness ?? DEFAULT_THICKNESS

/** The axis of a chase off the wall's line: its bottom a third of the masonry deep at most; undefined when the pipe does not fit under the render. */
function chaseOffset(wall: DrainWall, bore: number): number | undefined {
  const offset = coreOf(thicknessOf(wall)) / 6 + bore / 2 + CHASE_CLEARANCE
  return offset + bore / 2 <= thicknessOf(wall) / 2 - 0.001 ? offset : undefined
}

/**
 * The boxing of a plumb shaft from `bottom` to `top`: storey by storey, up to the slab over each (the pipe goes through it in its own hole). Where the pipe turns
 * into a level run at its top, the boxing stops under the run's own, `elbow` below.
 */
function shaftOf(plan: DrainPlan, spot: Spot, bore: number, [bottom, top]: readonly [number, number], elbow = 0): DrainShaft {
  const alongU = spot.wall.axis === 'u'
  const line = alongU ? spot.wall.v0 : spot.wall.u0
  const storeys = plan.floors.flatMap((level, index) => {
    const low = Math.max(level.y0, bottom, 0)
    const under = (plan.parts ?? []).filter((p) => p.role === 'slab' && p.y0 > low + 1 && insideSolid([spot.u, low, spot.v], [spot.u, top + 1, spot.v], bore, p)).map((p) => p.y0)
    const high = Math.min(level.y0 + level.ceiling, plan.floors[index + 1]?.y0 ?? Infinity, top - elbow, ...under)
    return high - low > 0.05 ? [{ floor: index, y0: low, y1: high }] : []
  })
  return { u: spot.u, v: spot.v, axis: spot.wall.axis, face: line + spot.side * (thicknessOf(spot.wall) / 2), side: spot.side, storeys }
}

/**
 * The run of one fixture's drain: a basin, a tub or a machine of the ground floor from its outlet in a chase of the wall behind it, down through the ground beam in
 * a sleeve and under it to the riser of the buried branch under the fixture. From an upper storey, too wide for a chase, or where the beam leaves no room for the
 * sleeve, it goes down a shaft against the wall; where no wall stands over another, and for a toilet or a shower of an upper storey, it goes through the slab in a
 * sleeve and level under it to the shaft. On the ground floor a toilet or a shower drains straight into the riser.
 */
export function drainRunOf(plan: DrainPlan, point: PlumbingPoint): DrainRun | null {
  const floor = point.floor, bore = DRAIN_BORE[point.kind]
  if (floor < 0 || bore === undefined) return null
  const outlet = WALL_OUTLET_HEIGHT[point.kind]
  if (outlet === undefined && floor === 0) return null
  const parts = plan.parts ?? []
  const y0 = plan.floors[floor]?.y0 ?? 0
  const at: [number, number] = [point.u, point.v]
  // the underside of the storey's slab, where it is deepest; a run under it hangs in the ceiling of the storey below, its boxing round it
  const undersides = parts.filter((p) => p.role === 'slab' && Math.abs(p.y1 - y0) <= BUILT_SLACK).map((p) => p.y0)
  const underY = (undersides.length ? Math.min(...undersides) : y0 - PLAIN_SLAB) - bore / 2 - SHAFT_ROOM
  const elbow = bore / 2 + SHAFT_ROOM + SHAFT_BOARD
  const top = y0 + (outlet ?? 0)
  const cost = (from: readonly [number, number], spot: Spot): number => Math.hypot(spot.u - from[0], spot.v - from[1])
  /** The nearest spot that fits. */
  const pick = (from: readonly [number, number], spots: readonly Spot[], fits: (spot: Spot) => boolean): Spot | undefined =>
    spots.map((spot) => ({ spot, cost: cost(from, spot) })).sort((x, y) => x.cost - y.cost).find((candidate) => fits(candidate.spot))?.spot
  const shaftSpots = (storey: number, from: readonly [number, number]): Spot[] => {
    // a wall's reach reads every beam of the house: measured once per wall, not again for each of its spots (a spot every `STEP`)
    const reaches = new Map<DrainWall, number>()
    const offset = (wall: DrainWall, side: number): number => {
      const reach = reachOf(plan, wall, side)
      reaches.set(wall, reach)
      return Math.max(thicknessOf(wall) / 2 + SHAFT_CLEARANCE, reach + BEAM_GAP) + bore / 2
    }
    return spotsOf(plan, storey, from, offset, SHAFT_OPENING_CLEARANCE).map((spot) => ({ ...spot, reach: reaches.get(spot.wall)! }))
  }
  // off the furniture where that costs little: a boxing behind a cabinet beats a stack across the house
  const shaftAt = (storey: number, from: readonly [number, number], heights: readonly [number, number], reached: (spot: Spot) => boolean = () => true): Spot | undefined => {
    const fits = (s: Spot, obstacles?: DrainPlan['obstacles']): boolean => reached(s) && backed(plan, s, heights) && shaftFits(parts, s, bore, heights, obstacles)
    const free = pick(from, shaftSpots(storey, from), (s) => fits(s, plan.obstacles))
    const any = pick(from, shaftSpots(storey, from), (s) => fits(s))
    return free && any && cost(from, free) <= cost(from, any) + FURNITURE_DETOUR ? free : any
  }
  /** From `start` (at its height) down through the slab, level under it to a shaft of the storey below. */
  const through = (head: Vec3[], from: readonly [number, number]): { points: Vec3[]; spot: Spot } | undefined => {
    const legsTo = (spot: Spot): Vec3[] => {
      const legs = (['u', 'v'] as const).map((first) => [[from[0], underY, from[1]] as Vec3, ...square(from, [spot.u, spot.v], underY, first)])
      return hits(parts, legs[0]!, bore) <= hits(parts, legs[1]!, bore) ? legs[0]! : legs[1]!
    }
    // under the slab no wall nor beam is cut: the shaft it can be reached from level, by legs long enough for a fitting at each end
    const fittable = (route: readonly Vec3[]): boolean => route.every((p, i) => i === 0 || Math.hypot(p[0] - route[i - 1]![0], p[2] - route[i - 1]![2]) >= bore)
    const spot = shaftAt(floor - 1, from, [SUBFLOOR_Y, underY], (s) => fittable(legsTo(s)) && hits(parts, legsTo(s), bore) === 0)
    return spot ? { points: [...head, ...legsTo(spot)], spot } : undefined
  }
  const down = (head: Vec3[], spot: Spot, shafts: DrainShaft[]): DrainRun => {
    const points = [...head]
    const foot: [number, number] = [spot.u, spot.v]
    // the foot of the stack, then under the floor over to the riser of the buried branch under the fixture, stopping at its side (never along it)
    points.push([foot[0], SUBFLOOR_Y, foot[1]])
    const legs = square(foot, at, SUBFLOOR_Y)
    const last = legs.length > 1 ? legs[legs.length - 2]! : ([foot[0], SUBFLOOR_Y, foot[1]] as Vec3)
    const run = Math.hypot(at[0] - last[0], at[1] - last[2]), stop = run > 0 ? Math.max(0, run - (bore / 2 + RISER_CLEAR)) / run : 0
    legs[legs.length - 1] = [last[0] + (at[0] - last[0]) * stop, SUBFLOOR_Y, last[2] + (at[1] - last[2]) * stop]
    points.push(...legs)
    return { points: points.filter((p, i) => i === 0 || Math.hypot(p[0] - points[i - 1]![0], p[1] - points[i - 1]![1], p[2] - points[i - 1]![2]) > 1e-4), shafts }
  }
  if (outlet !== undefined && floor === 0) {
    const chase = pick(at, spotsOf(plan, floor, at, (wall) => chaseOffset(wall, bore)), (s) => chaseFits(parts, [s.u, top, s.v], [s.u, SUBFLOOR_Y, s.v], bore))
    if (chase) return down([[chase.u, top, chase.v]], chase, [])
    const spot = shaftAt(floor, at, [SUBFLOOR_Y, top])
    return spot ? down([[spot.u, top, spot.v]], spot, [shaftOf(plan, spot, bore, [SUBFLOOR_Y, top])]) : null
  }
  if (outlet !== undefined) {
    // one shaft straight down, where a wall of the storey has another under it; else down to the floor beside the fixture's wall and across in the slab
    const straight = shaftAt(floor, at, [SUBFLOOR_Y, top])
    const upper = shaftAt(floor, at, [y0, top])
    if (straight && (!upper || cost(at, straight) <= cost(at, upper) + 1)) return down([[straight.u, top, straight.v]], straight, [shaftOf(plan, straight, bore, [SUBFLOOR_Y, top])])
    if (!upper) return null
    const crossed = through([[upper.u, top, upper.v]], [upper.u, upper.v])
    return crossed ? down(crossed.points, crossed.spot, [shaftOf(plan, upper, bore, [y0, top]), shaftOf(plan, crossed.spot, bore, [SUBFLOOR_Y, underY], elbow)]) : null
  }
  const crossed = through([[at[0], y0 - FLOOR_OUTLET_DROP, at[1]]], at)
  return crossed ? down(crossed.points, crossed.spot, [shaftOf(plan, crossed.spot, bore, [SUBFLOOR_Y, underY], elbow)]) : null
}
