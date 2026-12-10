import type { DestructionWorld } from '@adatechnology/game-destruction'
import { createImpactReader } from '@adatechnology/game-physics'
import type { BodyId, PhysicsLoop } from '@adatechnology/game-physics'

/** Blows under this impulse (N s) stop nothing worth telling the world: a brick of 3.6 kg landing at 8 m/s, or a slab barely rocking. */
const MIN_IMPULSE = 30
/** Blows closing slower than this (m/s) are a pile settling, not a landing. */
const MIN_APPROACH = 1.5
/** Most loose pieces told in a frame. */
const PIECES_MAX = 32

/**
 * The blow that stops a loose piece where it meets something (the ground, a fixed part, another piece), as the engine measured it at the contact: the world is told the
 * piece's own motion was stopped (`DestructionWorld.stopMotion`) with the work of the blow, `impulse x approach / 2`, along the way it was going. Read at the contact, so a
 * slab that topples is told when its edge lands, not only a piece that drops flat and bounces at its middle. `pieceOf` gives the object of a loose piece's body, undefined
 * for anything else and for debris (what is left of a part that broke). Returns the way to stop it.
 */
export const createEngineLandings = (loop: PhysicsLoop, destruction: DestructionWorld, pieceOf: (body: BodyId) => string | undefined): (() => void) =>
  createImpactReader(loop, {
    minImpulse: MIN_IMPULSE,
    bodiesMax: PIECES_MAX,
    accepts: (body) => pieceOf(body) !== undefined,
    onImpact: (impact) => {
      if (impact.approach < MIN_APPROACH) return
      const objectId = pieceOf(impact.body)
      if (objectId === undefined || !destruction.has(objectId)) return
      destruction.stopMotion(objectId, 0.5 * impact.impulse * impact.approach, [impact.normal[0], impact.normal[1], impact.normal[2]], 'landing')
    },
  })
