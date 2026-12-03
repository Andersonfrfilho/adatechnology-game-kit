import type { DestructionWorld, RayHitInto } from '@adatechnology/game-destruction'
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
  // the hit of each step, written over (`raycastInto`): the air asks once per puff per frame, and a new hit object each time was most of the bytes a smoky frame allocated
  const met: RayHitInto = { object: '', part: '', point: [0, 0, 0], normal: [0, 0, 0], distance: 0, terrain: false }
  // the options of a step inside a pass, written over: the steps of one update ask the world's hosted bodies once for what they read, not once per step
  const inPass: { pass: number } = { pass: 1 }
  return (move, hit, pass) => {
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
    inPass.pass = pass
    if (!world.raycastInto(origin, direction, length, met, pass > 0 ? inPass : undefined) || met.distance < INSIDE) return false
    hit.x = met.point[0]
    hit.y = met.point[1]
    hit.z = met.point[2]
    hit.nx = met.normal[0]
    hit.ny = met.normal[1]
    hit.nz = met.normal[2]
    return true
  }
}
