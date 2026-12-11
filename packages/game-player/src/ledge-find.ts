/**
 * Finds the edge in front of a body in the physics world, by rays as the hands would feel it: the face in front, how high it goes, its top, how wide the top is where
 * the hands go and where the body would stand once up (on the top, or past a thin wall on the other side). The verdict is `climbVerdict`'s.
 */
import type { Vec3 } from '@adatechnology/game-contracts'
import type { BodyId, PhysicsWorld, Quat, QueryFilter } from '@adatechnology/game-physics'

import { CLIMB_BODY, climbReachOf } from './climb-body'
import type { ClimbBody, Ledge, LedgeSupport } from './climb-body'

type Flat = readonly [number, number]
/** What the hands feel: the first thing along a ray (its distance), and whether a body's shape put somewhere meets anything (`PhysicsWorld` is one). */
export type LedgeWorld = {
  rayFirst(from: Vec3, direction: Vec3, length: number, filter?: QueryFilter): { readonly distance: number } | null
  overlapShape: PhysicsWorld['overlapShape']
}
type Hit = { readonly distance: number }

/** How far past the body (m) the hands feel for a face. */
const FEEL = 0.5
/** The height step (m) of the rays that go up the face. */
const RISE_STEP = 0.1
/** Over its reach a face is still followed this high (m) to tell an edge too high (found) from a face with no edge at all. */
const LOOK_ABOVE = 2.5
/** How far over the top (m) the feet are put to test the body there, and the room under a landing past a thin wall (m). */
const LIFT = 0.04
const DROP_PAST = 3.5
/** Along the edge, the places tried for the body (m from the middle): a post taken to get onto the wall beside it. */
const SIDE_TRIES = [0, 0.4, -0.4, 0.8, -0.8] as const
/** Across the body's width and a little past it (m from the middle): where the hands feel for the face and the top, so a frame open in front (a shelf unit) is found by its sides. */
const FEEL_SIDES = [0, 0.1, -0.1, 0.2, -0.2, 0.3, -0.3, 0.4, -0.4, 0.5, -0.5] as const
const NO_ROTATION: Quat = [0, 0, 0, 1]
const SOLID: QueryFilter = { layers: ['static', 'debris', 'prop', 'vehicle', 'vehiclePiece'] }

export interface FindLedgeParams {
  readonly world: LedgeWorld
  readonly feet: Vec3
  /** The way the body faces, on the floor. */
  readonly facing: Flat
  readonly body?: ClimbBody
  /** Bodies left out (the body's own). */
  readonly ignore?: readonly BodyId[]
  /** What the face under the edge belongs to, when it is a piece: the face is at `point`, the body faces it along `direction`. Null for the ground and the house. */
  readonly supportOf?: (point: Vec3, direction: Vec3) => LedgeSupport | null
}

/** The edge in front of the body, or null when nothing taller than a step stands within its reach in front of it. */
export function findLedge({ world, feet, facing, body = CLIMB_BODY, ignore, supportOf }: FindLedgeParams): Ledge | null {
  const filter: QueryFilter = ignore ? { ...SOLID, ignore } : SOLID
  const [fx, fz] = facing
  const along: Vec3 = [fx, 0, fz]
  const reach = body.radius + FEEL
  const ray = (from: Vec3, direction: Vec3, length: number): Hit | null => world.rayFirst(from, direction, length, filter)
  // the nearest thing across the body's width at a height
  const ahead = (height: number): (Hit & { readonly side: number }) | null => {
    let nearest: (Hit & { readonly side: number }) | null = null
    for (const side of FEEL_SIDES) {
      const hit = ray([feet[0] - fz * side, feet[1] + height, feet[2] + fx * side], along, reach)
      if (hit && (!nearest || hit.distance < nearest.distance)) nearest = { distance: hit.distance, side }
    }
    return nearest
  }
  // the lowest face over a step, within the jump and reach (a wall from the ground, or an overhead beam/eaves like a pergola)
  let face: ReturnType<typeof ahead> = null
  let low = body.stepUp + RISE_STEP / 2
  const searchTop = climbReachOf(body)
  for (; low <= searchTop && !face; low += RISE_STEP) face = ahead(low)
  if (!face) return null
  low -= RISE_STEP
  const depth = face.distance
  const base: Omit<Ledge, 'edge' | 'landing' | 'width'> = { feet, facing, support: supportOf?.([feet[0] - fz * face.side + fx * depth, feet[1] + low, feet[2] + fx * face.side + fz * depth], along) ?? null }
  // up the face to where it stops: the edge; a gap in the face with no room behind it (a shelf in a cupboard) is passed for the next one
  const blocked = (height: number): boolean => (ahead(height)?.distance ?? Infinity) < depth + 0.3
  const highest = climbReachOf(body) + LOOK_ABOVE
  const reached = { world, filter, feet, facing, depth, body }
  let first: Ledge | null = null
  for (let open = low + RISE_STEP; open <= highest; ) {
    while (open <= highest && blocked(open)) open += RISE_STEP
    if (open > highest) break
    const ledge: Ledge = { ...base, ...edgeAt(reached, open) }
    if (ledge.landing) return ledge
    first ??= ledge
    while (open <= highest && !blocked(open)) open += RISE_STEP
  }
  return first ?? { ...base, edge: null, landing: null, width: 0 }
}

type EdgeProbe = { readonly world: LedgeWorld; readonly filter: QueryFilter; readonly feet: Vec3; readonly facing: Flat; readonly depth: number; readonly body: ClimbBody }

/** The edge where the face opens at `open` over the feet: its top, how wide it is and where the body lands (none when the body cannot rise in front of the face to it: a ceiling). */
function edgeAt({ world, filter, feet, facing, depth, body }: EdgeProbe, open: number): Pick<Ledge, 'edge' | 'landing' | 'width'> {
  const [fx, fz] = facing
  const ray = (from: Vec3, direction: Vec3, length: number): Hit | null => world.rayFirst(from, direction, length, filter)
  const inside = depth + 0.08
  const over: Vec3 = [feet[0] + fx * inside, feet[1] + open, feet[2] + fz * inside]
  // the highest top under the rays across the body's width (not only its middle line, which can pass between the shelves of an open frame)
  let top = over[1] - RISE_STEP / 2
  let found = false
  for (const side of FEEL_SIDES) {
    const down = ray([over[0] - fz * side, over[1], over[2] + fx * side], [0, -1, 0], RISE_STEP + 0.05)
    if (down && (!found || over[1] - down.distance > top)) {
      top = over[1] - down.distance
      found = true
    }
  }
  // the body goes up in front of the face, its head over the top as it pulls: nothing over it on the way
  const from = feet[1] + body.height * 0.55
  const headroom = !ray([feet[0], from, feet[2]], [0, 1, 0], Math.max(0, top + body.crouchedHeight - from))
  const edge: Vec3 = [feet[0] + fx * depth, top, feet[2] + fz * depth]
  // the top where the hands go: as wide as the rays under the edge still meet it
  const ahead = (side: number): Hit | null => ray([feet[0] - fz * side, top - 0.05, feet[2] + fx * side], [fx, 0, fz], depth + 0.1)
  let width = 0
  for (const side of [0.1, 0.2, 0.3]) if (ahead(side) && ahead(-side)) width = side * 2
  return { edge, landing: headroom ? landingOf(world, filter, edge, facing, body) : null, width }
}

type LandingProbe = { readonly world: LedgeWorld; readonly filter: QueryFilter; readonly edge: Vec3; readonly facing: Flat; readonly radius: number; readonly fits: (feet: Vec3) => boolean }

/** Where the body stands once up: the first place along the edge where a crouched body fits on the top, or past a thin top on the ground behind it. */
function landingOf(world: LedgeWorld, filter: QueryFilter, edge: Vec3, facing: Flat, body: ClimbBody): Vec3 | null {
  const halfHeight = (body.crouchedHeight - 2 * body.radius) / 2
  const fits = (feet: Vec3): boolean =>
    world.overlapShape({ kind: 'capsule', halfHeight, radius: body.radius }, [feet[0], feet[1] + LIFT + halfHeight + body.radius, feet[2]], NO_ROTATION, [], filter) === 0
  const probe: LandingProbe = { world, filter, edge, facing, radius: body.radius, fits }
  let drop: Vec3 | null = null
  for (const into of [body.radius + 0.1, body.radius + 0.4])
    for (const side of SIDE_TRIES) {
      const feet = landingAt(probe, into, side)
      if (!feet) continue
      if (feet[1] >= edge[1] - 0.1) return feet
      drop ??= feet
    }
  return drop
}

/** The body `into` metres past the face and `side` along the edge: on the top (probed across the body's width so slatted tops support it), or (a thin wall) down on the other side, fitting there and over the top on its way. */
function landingAt({ world, filter, edge, facing, radius, fits }: LandingProbe, into: number, side: number): Vec3 | null {
  const [fx, fz] = facing
  const x = edge[0] + fx * into - fz * side
  const z = edge[2] + fz * into + fx * side
  let y = -Infinity
  for (const span of [0, radius * 0.4, -radius * 0.4, radius * 0.75, -radius * 0.75]) {
    const under = world.rayFirst([x - fz * span, edge[1] + 0.3, z + fx * span], [0, -1, 0], 0.3 + DROP_PAST, filter)
    if (!under) continue
    const hitY = edge[1] + 0.3 - under.distance
    if (hitY <= edge[1] + 0.05 && hitY > y) y = hitY
  }
  if (!Number.isFinite(y)) return null
  const feet: Vec3 = [x, y, z]
  if (!fits(feet)) return null
  if (y < edge[1] - 0.1 && !fits([edge[0] + fx * 0.1, edge[1], edge[2] + fz * 0.1])) return null
  return feet
}
