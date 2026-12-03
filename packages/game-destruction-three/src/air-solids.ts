import type { DestructionWorld, RaycastOptions } from '@adatechnology/game-destruction'
import type { VfxSolidQuery } from '@adatechnology/game-vfx'

/**
 * The air goes round the world's parts, not round what a blow tore loose and is flying or lying about (the pieces `splitGroup` made): those are many after a
 * blast, and every ray would try each of them. One object for every ray.
 */
const AIR_RAY: RaycastOptions = { skipLoose: true }

/** A step that starts this close to a solid's surface starts inside it (smoke sunk into a slab): it is let out, not held. */
const INSIDE = 1e-4

/**
 * The destruction world as solids for the air (`VfxWorld.solid`): a step of smoke or dust stops where the world's ray meets a part. The world's ray
 * passes where units were taken out, so what the air carries goes through a hole a blast opened and nowhere else in the wall.
 */
export function worldAirSolids(world: DestructionWorld): VfxSolidQuery {
  const origin: [number, number, number] = [0, 0, 0]
  const direction: [number, number, number] = [0, 0, 0]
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
    const r = world.raycast(origin, direction, length, AIR_RAY)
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
