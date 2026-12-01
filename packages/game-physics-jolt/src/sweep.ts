import type { JoltWorldHost } from './world-host'
import { vec3At } from './vec3'

/** Jolt's own share of a body's inner radius it must move in a step before it is swept (`PhysicsSettings.mLinearCastThreshold`, left at its default). */
const LINEAR_CAST_THRESHOLD = 0.75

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
  let at = vec3At(J, e.body.GetCenterOfMassPosition())
  w.r1.Set(heap[at] as number, heap[at + 1] as number, heap[at + 2] as number)
  at = vec3At(J, e.body.GetLinearVelocity())
  const vx = heap[at] as number, vy = heap[at + 1] as number, vz = heap[at + 2] as number
  const reach = (LINEAR_CAST_THRESHOLD * e.body.GetShape().GetInnerRadius()) / h
  for (const other of others.keys()) {
    const o = w.bodies.get(other)
    if (!o || o.invMass === 0 || w.sweepers.has(other)) continue
    at = vec3At(J, w.bi.GetPointVelocity(o.id, w.r1))
    const dx = vx - (heap[at] as number), dy = vy - (heap[at + 1] as number), dz = vz - (heap[at + 2] as number)
    if (dx * dx + dy * dy + dz * dz < reach * reach) return true
  }
  return false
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
 * and speeds, so the result does not depend on how the caller cuts its time.
 */
export const settleSweeps = (w: JoltWorldHost, h: number): void => {
  for (const [key, casting] of w.sweepers) {
    const e = w.bodies.get(key)
    if (!e || !e.body.IsActive()) continue
    const cast = !movesWithUnswept(w, key, h)
    if (cast === casting) continue
    w.bi.SetMotionQuality(e.id, cast ? w.J.EMotionQuality_LinearCast : w.J.EMotionQuality_Discrete)
    w.sweepers.set(key, cast)
  }
}
