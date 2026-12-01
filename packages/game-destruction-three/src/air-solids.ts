import type { DestructionWorld, RayHitInto, RaycastOptions } from '@adatechnology/game-destruction'
import type { VfxSolidQuery } from '@adatechnology/game-vfx'

/** A step that starts this close to a solid's surface starts inside it (smoke sunk into a slab): it is let out, not held. */
const INSIDE = 1e-4
/**
 * What stops the air: walls, floors, the ground and what stands (furniture, a car). A loose piece in flight or lying in the rubble (`skipLoose`: the pieces a blast or a
 * break cut off) does not: smoke goes round a falling brick, it is not held behind it.
 */
const AIR_RAY: RaycastOptions = { skipLoose: true }

/**
 * The destruction world as solids for the air (`VfxWorld.solid`): a step of smoke or dust stops where the world's ray meets a part. The world's ray
 * passes where units were taken out, so what the air carries goes through a hole a blast opened and nowhere else in the wall.
 */
export function worldAirSolids(world: DestructionWorld): VfxSolidQuery {
  const origin: [number, number, number] = [0, 0, 0]
  const direction: [number, number, number] = [0, 0, 0]
  // the hit of each step, written over (`raycastInto`): the air asks once per puff per frame, and a new hit object each time was most of the bytes a smoky frame allocated
  const met: RayHitInto = { object: '', part: '', point: [0, 0, 0], normal: [0, 0, 0], distance: 0, terrain: false }
  return (move, hit) => {
    const dx = move.x1 - move.x0
    const dy = move.y1 - move.y0
    const dz = move.z1 - move.z0
    const length = Math.hypot(dx, dy, dz)
    if (!(length > 0)) return false
    origin[0] = move.x0
    origin[1] = move.y0
    origin[2] = move.z0
    direction[0] = dx / length
    direction[1] = dy / length
    direction[2] = dz / length
    if (!world.raycastInto(origin, direction, length, met, AIR_RAY) || met.distance < INSIDE) return false
    hit.x = met.point[0]
    hit.y = met.point[1]
    hit.z = met.point[2]
    hit.nx = met.normal[0]
    hit.ny = met.normal[1]
    hit.nz = met.normal[2]
    return true
  }
}
