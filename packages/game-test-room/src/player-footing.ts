/** What stands under and in front of the walking body: the room's `footing` (`PlayerOptions.footing`), from what is drawn and, with nothing drawn under the feet, the world's own ray down. */
import type { DestructionWorld } from '@adatechnology/game-destruction'
import type { DestructionRenderer } from '@adatechnology/game-destruction-three'

import { BODY_HEIGHT, KICK_MASS, STEP_UP } from './walk-limits'

export type FootingOptions = {
  readonly renderer: Pick<DestructionRenderer, 'solidsNear'>
  /** The room's world, if any: what is not drawn as a box is found by a ray down. */
  world(): Pick<DestructionWorld, 'raycast'> | null
  /** A wall whose follower says where it stops a body (its breach, the piece of it that came loose and stands) is not measured by its whole box. */
  followerOwns(objectId: string): boolean
}

export type Footing = (x: number, z: number, radius: number, feet: number, bodiless?: boolean) => { floor: number; blocked: boolean }

/**
 * The footing of the player at (x, z) with the feet at `feet`: what is drawn there and not lighter than `KICK_MASS` (that is kicked) is stepped onto when its top is
 * within `STEP_UP` of the feet and stops the player when it is taller and reaches the body. `bodiless`: only what the physics world has no body for.
 */
export function createFooting({ renderer, world, followerOwns }: FootingOptions): Footing {
  return (x, z, radius, feet, bodiless = false) => {
    let floor = -Infinity
    let blocked = false
    for (const s of renderer.solidsNear(x, z, radius)) {
      if ((s.piece?.mass ?? s.loose?.mass ?? Infinity) < KICK_MASS || (bodiless && (s.piece || s.loose)) || followerOwns(s.objectId)) continue
      const dx = Math.max(s.min[0] - x, 0, x - s.max[0])
      const dz = Math.max(s.min[2] - z, 0, z - s.max[2])
      if (dx * dx + dz * dz > radius * radius) continue
      if (s.max[1] <= feet + STEP_UP) floor = Math.max(floor, s.max[1])
      else if (s.min[1] < feet + BODY_HEIGHT) blocked = true
    }
    const rays = world()
    if (floor === -Infinity && rays && Number.isFinite(feet)) {
      const downRay = rays.raycast([x, feet + STEP_UP, z], [0, -1, 0], STEP_UP + 2.5, { skipLoose: true })
      if (downRay && downRay.point && downRay.point[1] <= feet + STEP_UP) floor = Math.max(floor, downRay.point[1])
    }
    return { floor, blocked }
  }
}
