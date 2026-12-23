import type JoltNS from 'jolt-physics/wasm-compat'

import type { BodyEntry, TurnShape } from './entries'
import { castAgainstFixed } from './queries'
import type { JoltWorldHost } from './world-host'
import { vec3At } from './vec3'

/** Jolt's own share of a body's inner radius it must move in a step before it is swept (`PhysicsSettings.mLinearCastThreshold`, left at its default). */
const LINEAR_CAST_THRESHOLD = 0.75

/** What the step being settled looks at, kept here so that settling a step makes no closure (it runs every fixed step). */
const at = { w: null as JoltWorldHost | null, h: 0, vx: 0, vy: 0, vz: 0, reach: 0, carried: false }

/** One body the board touched: whether it is a moving body not swept that moves, at the board's centre (`w.r1`), within the board's reach of its speed. */
const touched = (_: number, other: number): void => {
  const w = at.w as JoltWorldHost
  if (at.carried) return
  const o = w.bodies.get(other)
  if (!o || o.invMass === 0 || w.sweepers.has(other)) return
  const heap = w.J.HEAPF32
  const v = vec3At(w.J, w.bi.GetPointVelocity(o.id, w.r1))
  const dx = at.vx - (heap[v] as number), dy = at.vy - (heap[v + 1] as number), dz = at.vz - (heap[v + 2] as number)
  if (dx * dx + dy * dy + dz * dz < at.reach * at.reach) at.carried = true
}

/**
 * Whether the body moves along with a moving body that is not swept and that it touched in the last step: what it touches there moves, at the body's centre, within
 * less of the body's step than Jolt would sweep it for.
 */
const movesWithUnswept = (w: JoltWorldHost, key: number, h: number): boolean => {
  const others = w.partners.get(key)
  const e = w.bodies.get(key)
  if (!others || !e) return false
  const J = w.J
  const heap = J.HEAPF32
  let p = vec3At(J, e.body.GetCenterOfMassPosition())
  w.r1.Set(heap[p] as number, heap[p + 1] as number, heap[p + 2] as number)
  p = vec3At(J, e.body.GetLinearVelocity())
  at.vx = heap[p] as number
  at.vy = heap[p + 1] as number
  at.vz = heap[p + 2] as number
  at.reach = (LINEAR_CAST_THRESHOLD * e.body.GetShape().GetInnerRadius()) / h
  at.carried = false
  others.forEach(touched)
  return at.carried
}

/** One body the kit asked to be swept: swept or not for the next step. */
const settle = (casting: boolean, key: number): void => {
  const w = at.w as JoltWorldHost
  const e = w.bodies.get(key)
  if (!e) return
  // asleep, it carries nothing and is carried by nothing: it is swept again, so that a fast blow that wakes it in the middle of a step finds it swept
  const cast = e.body.IsActive() ? !movesWithUnswept(w, key, at.h) : true
  if (cast === casting) return
  w.bi.SetMotionQuality(e.id, cast ? w.J.EMotionQuality_LinearCast : w.J.EMotionQuality_Discrete)
  w.sweepers.set(key, cast)
}

/**
 * The bodies the kit asked to be swept (`BodyDesc.continuous`, `setMotionQuality`) are not swept, before each fixed step, while they move along with a moving body
 * that is not swept and that they touch.
 *
 * Jolt sweeps a body (its linear cast) against the others where they stand at the END of the step: every body that is not swept has already moved
 * (`sCalculateBodyMotion`). A swept body that moves along with such a body it touches (the back of a bookcase torn off as the bookcase falls onto it) starts its
 * sweep already inside where that one ends, is stopped there, and the other comes on into it: a shelf went 14 cm into the 2 cm back at 30 frames a second. What moves
 * with what it touches is held by the contacts in the solver, which sees both move; the sweep is for what moves across the others (a book falling past the case
 * onto the back is still swept). Other swept bodies are swept with it, as Jolt meets two swept bodies on both their paths. By the last step's contacts (`partners`)
 * and speeds, so the result does not depend on how the caller cuts its time. Makes nothing per step (no closure, no iterator entry).
 */
export const settleSweeps = (w: JoltWorldHost, h: number): void => {
  at.w = w
  at.h = h
  // setting a key already in the map while it is walked is allowed and visits nothing twice
  w.sweepers.forEach(settle)
  at.w = null
}

/**
 * The shortest step (s) a fixed step is cut into while a body turns fast (`WorldDesc.shortestTurnStep`): what the cut costs at most, as time, so that it does not
 * depend on the fixed step (1/60 is cut into 16 at most, 1/120 into 8). A bookcase pushed over at 2000 N·s asks for 14 steps of 1/60 at its fastest.
 */
export const SHORTEST_TURN_STEP = 1 / 960

/** Farthest any corner of `[ax..bx]×[ay..by]×[az..bz]` stands from the line through the origin along the unit `(ux, uy, uz)`. */
const farthestFromAxis = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, ux: number, uy: number, uz: number): number => {
  let most = 0
  for (let k = 0; k < 8; k++) {
    const x = k & 1 ? bx : ax, y = k & 2 ? by : ay, z = k & 4 ? bz : az
    const along = x * ux + y * uy + z * uz
    const d2 = x * x + y * y + z * z - along * along
    if (d2 > most) most = d2
  }
  return Math.sqrt(most)
}

/** What `turnSteps` looks at while it walks a body's partners, kept here so that it makes no closure. */
const turning = { w: null as JoltWorldHost | null, moving: false }

/** One body the turning body touched: whether it moves (a fixed or a kinematic one is where it was). */
const movingPartner = (_: number, other: number): void => {
  if (turning.moving) return
  const o = (turning.w as JoltWorldHost).bodies.get(other)
  if (o && o.invMass > 0) turning.moving = true
}

/** Whether the body touched, in the last step, a body that moves. */
const touchesMoving = (w: JoltWorldHost, key: number): boolean => {
  const others = w.partners.get(key)
  if (!others) return false
  turning.w = w
  turning.moving = false
  others.forEach(movingPartner)
  turning.w = null
  return turning.moving
}

/**
 * What a body's turn sweeps, by its shape, kept on its entry until the shape changes (`BodyEntry.turn`): its inner radius and its bounds from its centre of mass. Read
 * from Jolt once per shape, not per step. Dropped by what changes the shape, never told by the shape's address: the heap gives a freed shape's address to the next one
 * of its size, and a broken piece then turned with the bounds of what it was, or not, by where the heap stood (the same bookcase settled in one checkout, not in another).
 */
const turnShapeOf = (w: JoltWorldHost, e: BodyEntry): TurnShape => {
  if (e.turn) return e.turn
  const J = w.J
  const shape = e.body.GetShape()
  const heap = J.HEAPF32
  let p = vec3At(J, shape.GetCenterOfMass())
  const cx = heap[p] as number, cy = heap[p + 1] as number, cz = heap[p + 2] as number
  const bounds = shape.GetLocalBounds()
  const box = new Float64Array(6)
  p = vec3At(J, bounds.mMin)
  box[0] = (heap[p] as number) - cx
  box[1] = (heap[p + 1] as number) - cy
  box[2] = (heap[p + 2] as number) - cz
  p = vec3At(J, bounds.mMax)
  box[3] = (heap[p] as number) - cx
  box[4] = (heap[p + 1] as number) - cy
  box[5] = (heap[p + 2] as number) - cz
  const made: TurnShape = { thin: shape.GetInnerRadius(), box }
  e.turn = made
  return made
}

/**
 * How many steps the next fixed step needs so that no awake body's turn carries its surface past Jolt's cast share of its thinnest part in one, none shorter
 * than `shortest` (s). Jolt sweeps a body along a straight line only, and solves a contact where it stood at the start of the step: a body that turns fast (a
 * bookcase going over at 8 m/s, its shelves 1.8 cm thick) had its far boards go 12 cm in a step, through the books they turned into. Cut into collision steps, the
 * boards meet the books as they turn. What a turn sweeps is what lies outside the body's inner sphere, at its distance from the axis it turns about: a casing that
 * rolls on its own axis or a ball that spins sweeps nothing new and cuts nothing, a board that turns end over end does. Only against a body that moves too: a
 * contact with a fixed body is solved against a surface that stays where it was, and the turning body is pushed back out of it the way it came (a grenade rolling on
 * its spoon stays on the floor); a moving body the turn carries along (a book on the shelf) is solved where the shelf stood and is held there, inside it. Reads the
 * heap in place: nothing is made.
 */
export const turnSteps = (w: JoltWorldHost, h: number, shortest: number): number => {
  const most = Math.max(1, Math.floor(h / shortest + 1e-9))
  if (most <= 1) return 1
  const J = w.J
  const ids = w.activeIds
  w.system.GetActiveBodies(J.EBodyType_RigidBody, ids)
  const heap = J.HEAPF32
  let need = 1
  for (let i = 0, n = ids.size(); i < n; i++) {
    const key = ids.at(i).GetIndexAndSequenceNumber()
    const e = w.bodies.get(key)
    if (!e || e.invMass === 0) continue
    let p = vec3At(J, e.body.GetAngularVelocity())
    const wx = heap[p] as number, wy = heap[p + 1] as number, wz = heap[p + 2] as number
    const spin = Math.sqrt(wx * wx + wy * wy + wz * wz)
    if (spin === 0 || !touchesMoving(w, key)) continue
    const { thin, box } = turnShapeOf(w, e)
    if (!(thin > 0)) continue
    // the axis in the body's own frame: the conjugate of its rotation turns the world axis back
    p = vec3At(J, e.body.GetRotation())
    const qx = -(heap[p] as number), qy = -(heap[p + 1] as number), qz = -(heap[p + 2] as number), qw = heap[p + 3] as number
    const vx = wx / spin, vy = wy / spin, vz = wz / spin
    const tx = 2 * (qy * vz - qz * vy), ty = 2 * (qz * vx - qx * vz), tz = 2 * (qx * vy - qy * vx)
    const ux = vx + qw * tx + (qy * tz - qz * ty), uy = vy + qw * ty + (qz * tx - qx * tz), uz = vz + qw * tz + (qx * ty - qy * tx)
    const reach = farthestFromAxis(box[0] as number, box[1] as number, box[2] as number, box[3] as number, box[4] as number, box[5] as number, ux, uy, uz)
    const sweep = spin * (reach - thin) * h
    if (sweep <= LINEAR_CAST_THRESHOLD * thin) continue
    need = Math.max(need, Math.ceil(sweep / (LINEAR_CAST_THRESHOLD * thin)))
    if (need >= most) return most
  }
  return need
}

/** How deep (m) a hull may be found in what stands fixed at the end of the step it reaches it in. */
const CRASH_DEPTH = 0.05
/** The share of its way a hull must go against a surface to hit it: what it drives along (the ground, a kerb's top) turns it by less. */
const HEAD_ON = 0.5

/** What `crashSteps` looks for: the way (unit) of the hull being cast and whether it meets something head on. */
const crash = { x: 0, y: 0, z: 0, met: false }
const headOn = (hit: JoltNS.ShapeCastResult): void => {
  const a = hit.mPenetrationAxis
  const x = a.GetX(), y = a.GetY(), z = a.GetZ()
  if (Math.abs(x * crash.x + y * crash.y + z * crash.z) >= HEAD_ON * Math.hypot(x, y, z)) crash.met = true
}

/**
 * How many steps the next fixed step needs so that a hull (a body of layer `vehicle`) that reaches something fixed in it is found at most `CRASH_DEPTH` inside, none
 * shorter than `shortest` (s). Jolt meets a contact 2 cm ahead at most and sweeps a body only past 0.75 of its inner radius (half a metre for a car), so a car at 19 m/s
 * went from 5 cm before a wall to 11 cm in it, or stopped at its face, by where its last step began. Only the hulls faster than that, and only the step of the crash is cut.
 * Looked for from `CRASH_DEPTH` over where the hull stands: the edges of the ground's tiles it drives over are no wall.
 * Walks the awake bodies and asks `hulls` which are hulls: a parked car asleep is not looked at.
 */
export const crashSteps = (w: JoltWorldHost, hulls: { has(key: number): boolean }, h: number, shortest: number): number => {
  const most = Math.max(1, Math.floor(h / shortest + 1e-9))
  if (most <= 1) return 1
  const ids = w.activeIds
  w.system.GetActiveBodies(w.J.EBodyType_RigidBody, ids)
  let need = 1
  for (let i = 0, n = ids.size(); i < n; i++) {
    const key = ids.at(i).GetIndexAndSequenceNumber()
    if (!hulls.has(key)) continue
    const e = w.bodies.get(key)
    if (!e || e.invMass === 0) continue
    const heap = w.J.HEAPF32
    const p = vec3At(w.J, e.body.GetLinearVelocity())
    const vx = heap[p] as number, vy = heap[p + 1] as number, vz = heap[p + 2] as number
    const speed = Math.hypot(vx, vy, vz)
    const steps = Math.min(most, Math.ceil((speed * h) / CRASH_DEPTH))
    if (steps <= need) continue
    crash.x = vx / speed
    crash.y = vy / speed
    crash.z = vz / speed
    crash.met = false
    castAgainstFixed(w, e, CRASH_DEPTH, vx * h, vy * h, vz * h, headOn)
    if (crash.met) need = steps
  }
  return need
}
