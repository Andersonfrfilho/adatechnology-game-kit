import type { DestructionWorld } from '@adatechnology/game-destruction'
import type { VfxSolidQuery } from '@adatechnology/game-vfx'

/** A step that starts this close to a solid's surface starts inside it (smoke sunk into a slab): it is let out, not held. */
const INSIDE = 1e-4

/**
 * The destruction world as solids for the air (`VfxWorld.solid`): a step of smoke or dust stops where the world's ray meets a part. The world's ray
 * passes where units were taken out, so what the air carries goes through a hole a blast opened and nowhere else in the wall.
 */
export function worldAirSolids(world: DestructionWorld): VfxSolidQuery {
  const origin: [number, number, number] = [0.5, 0.5, 0.5]
  const direction: [number, number, number] = [0.5, 0.5, 0.5]
  return (move, hit) => {
    const dx = move.x1 - move.x0
    const dy = move.y1 - move.y0
    const dz = move.z1 - move.z0
    // the square root of the sum, not `Math.hypot`: asked per particle per frame, hypot boxes its three numbers on the heap
    const length = Math.sqrt(dx * dx + dy * dy + dz * dz)
    if (!(length > 0)) return false
    origin[0] = move.x0
    origin[1] = move.y0
    origin[2] = move.z0
    direction[0] = dx / length
    direction[1] = dy / length
    direction[2] = dz / length
    const r = world.raycast(origin, direction, length)
    if (!r || r.distance < INSIDE) return false
    hit.x = r.point[0]
    hit.y = r.point[1]
    hit.z = r.point[2]
    hit.nx = r.normal[0]
    hit.ny = r.normal[1]
    hit.nz = r.normal[2]
    return true
  }
}
