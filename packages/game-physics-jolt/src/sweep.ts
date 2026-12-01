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
