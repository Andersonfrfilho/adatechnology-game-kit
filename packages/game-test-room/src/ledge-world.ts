/**
 * What the hands feel for an edge in the room: everything that stops the walking body. That is the physics world the walker walks in and, as well, the drawn pieces
 * the room stops the body at without a body in that world (a fixed piece stands as a box, `footing` of the room): a ray meets the nearer of the two, and a body
 * fits where neither has anything.
 */
import type { DestructionWorld } from '@adatechnology/game-destruction'
import type { DestructionRenderer } from '@adatechnology/game-destruction-three'
import type { LedgeWorld } from '@adatechnology/game-player'

import { KICK_MASS } from './walk-limits'

export type LedgeWorldOptions = {
  /** The physics world, or null in a room without one. */
  readonly physics: LedgeWorld | null
  readonly world: Pick<DestructionWorld, 'raycast'>
  readonly renderer: Pick<DestructionRenderer, 'solidsNear'>
}

export function ledgeWorldOf({ physics, world, renderer }: LedgeWorldOptions): LedgeWorld {
  return {
    rayFirst(from, direction, length, filter) {
      const engine = physics?.rayFirst(from, direction, length, filter) ?? null
      const drawn = world.raycast([from[0], from[1], from[2]], [direction[0], direction[1], direction[2]], length, { skipLoose: true })
      if (!drawn || (engine && engine.distance <= drawn.distance)) return engine
      return { distance: drawn.distance }
    },
    overlapShape(shape, position, rotation, out, filter) {
      const count = physics?.overlapShape(shape, position, rotation, out, filter) ?? 0
      if (count || shape.kind !== 'capsule') return count
      const bottom = position[1] - shape.halfHeight - shape.radius
      const top = position[1] + shape.halfHeight + shape.radius
      const reaches = (s: { readonly min: readonly number[]; readonly max: readonly number[] }): boolean =>
        Math.hypot(Math.max((s.min[0] as number) - position[0], 0, position[0] - (s.max[0] as number)), Math.max((s.min[2] as number) - position[2], 0, position[2] - (s.max[2] as number))) < shape.radius
      const met = renderer.solidsNear(position[0], position[2], shape.radius).some((s) => (s.piece?.mass ?? s.loose?.mass ?? Infinity) >= KICK_MASS && s.max[1] > bottom && s.min[1] < top && reaches(s))
      return met ? 1 : 0
    },
  }
}
