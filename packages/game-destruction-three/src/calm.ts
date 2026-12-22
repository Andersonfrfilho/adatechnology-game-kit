import type { PieceBody } from './internal'

/** A piece on the ground that stays within `CALM_MOVE` (m) and `CALM_TURN` (rad) of where it began to stay for `CALM_SECONDS` is at rest, whatever the engine's contacts say: a heavy slab on two light pillows rocks a millimetre for good (§12: all that breaks settles). */
const CALM_MOVE = 0.02
const CALM_TURN = 0.03
const CALM_SECONDS = 2
/** Seconds a piece held up at an angle must have kept its tilt before it can be calm (`PieceBody.steady`; the kit pushes it until then). */
const STEADY_SECONDS = 1.5
/** How far (m) beyond its reach a piece is taken to touch another. */
const CALM_NEIGHBOUR = 0.05

/**
 * Counts `dt` more of calm for `b` (its centre `c`) and says whether it has been calm for `CALM_SECONDS`. Not a piece that is asleep, held, debris, hanging on a hinge, tipping, starting to fall
 * (`gaining`), off the ground, or one the kit is still balancing.
 */
function isCalm(b: PieceBody, c: { readonly x: number; readonly y: number; readonly z: number }, dt: number): boolean {
  if (b.sleeping || b.held || b.debris || b.hinge || b.tipping || b.gaining || !b.onGround || (b.balancing && (b.steady?.seconds ?? 0) < STEADY_SECONDS)) {
    b.calmAt = null
    return false
  }
  const q = b.root.quaternion
  const at = b.calmAt
  if (!at || Math.hypot(c.x - at.center[0], c.y - at.center[1], c.z - at.center[2]) > CALM_MOVE || Math.abs(at.quaternion[0] * q.x + at.quaternion[1] * q.y + at.quaternion[2] * q.z + at.quaternion[3] * q.w) < Math.cos(CALM_TURN / 2)) {
    b.calmAt = { center: [c.x, c.y, c.z], quaternion: [q.x, q.y, q.z, q.w] }
    b.calm = 0
    return false
  }
  b.calm += dt
  return b.calm >= CALM_SECONDS
}

type Point = { readonly x: number; readonly y: number; readonly z: number }

/**
 * The pieces that sleep now: each calm one (`isCalm`) not on a slope it would slide down (`steep`) and with every piece awake around it calm too. The engine wakes a sleeper that touches an
 * awake body at every step, so they sleep together (a pool's chip still sliding kept waking the wall it lay against, and the shock moved the rest). `centre` may return one point it rewrites.
 */
export function calmSleepers(list: readonly PieceBody[], dt: number, centre: (b: PieceBody) => Point, steep: (b: PieceBody) => boolean): PieceBody[] {
  const ready: Array<{ b: PieceBody; at: [number, number, number] }> = []
  for (const b of list) {
    const c = centre(b)
    if (isCalm(b, c, dt) && !steep(b)) ready.push({ b, at: [c.x, c.y, c.z] })
  }
  if (ready.length === 0) return ready.map((r) => r.b)
  return ready.filter(({ b, at }) => {
    const reach = Math.hypot(...b.halfExtents) + CALM_NEIGHBOUR
    return list.every((o) => {
      if (o === b || o.sleeping || o.debris || ready.some((r) => r.b === o)) return true
      const c = centre(o)
      return Math.hypot(c.x - at[0], c.y - at[1], c.z - at[2]) > reach + Math.hypot(...o.halfExtents)
    })
  }).map((r) => r.b)
}
