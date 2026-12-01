// What a body flying through the room meets (a thrown piece, a grenade, a rocket): the world's ray for a body (`RaycastOptions.body`), which strikes the core behind the
// cover a pillar lost and the bars standing across its cut, where a ray of sight or aim goes on through the gap. Every flight in the room asks through here.
import type { DestructionWorld, RayHit, Vec3 } from '@adatechnology/game-destruction'

/** The first thing a flying body meets along `direction` (unit) within `length` metres from `origin`, or null. */
export function flyingBodyHit(world: Pick<DestructionWorld, 'raycast'>, origin: Vec3, direction: Vec3, length: number): RayHit | null {
  return world.raycast(origin, direction, length, { body: true })
}
