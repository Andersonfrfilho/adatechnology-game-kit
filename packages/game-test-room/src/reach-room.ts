/**
 * What is solid round a body that reaches in the room (`ReachRoom` of game-player): what stops the walking body, the same as the hands feel for an edge (`ledge-world.ts`). That
 * is what the physics world holds fixed (walls and floors of a house, a car) and the drawn solids that never move (a wall's bricks, a fixed post): a piece that can move (a cart,
 * a table) is the thing the hands take or what they shove, and the walk already stops short of one in the way.
 */
import type { BodyId, Layer, PhysicsWorld } from '@adatechnology/game-physics'
import type { DestructionRenderer } from '@adatechnology/game-destruction-three'
import type { ReachRoom } from '@adatechnology/game-player'

export type ReachRoomOptions = {
  /** The physics world, or null in a room without one. */
  readonly physics: Pick<PhysicsWorld, 'overlapShape'> | null
  readonly renderer: Pick<DestructionRenderer, 'solidsNear'>
  /** The body's own bodies in the physics world (its shadow, the float body while it swims). */
  readonly own: readonly BodyId[]
}

/** What a body leaning in a squat cannot put itself into: what does not move. */
const SOLID_LAYERS: readonly Layer[] = ['static', 'vehicle', 'vehiclePiece']
const NO_ROTATION: readonly [number, number, number, number] = [0, 0, 0, 1]

export function reachRoomOf({ physics, renderer, own }: ReachRoomOptions): ReachRoom {
  const met: BodyId[] = []
  const filter = { layers: SOLID_LAYERS, ignore: own }
  return {
    solidAt(at, radius) {
      if (physics && physics.overlapShape({ kind: 'sphere', radius }, [at[0], at[1], at[2]], NO_ROTATION, met, filter) > 0) return true
      return renderer.solidsNear(at[0], at[2], radius).some((solid) => {
        if (solid.piece || solid.loose) return false
        const dx = Math.max(solid.min[0] - at[0], 0, at[0] - solid.max[0])
        const dy = Math.max(solid.min[1] - at[1], 0, at[1] - solid.max[1])
        const dz = Math.max(solid.min[2] - at[2], 0, at[2] - solid.max[2])
        return Math.hypot(dx, dy, dz) < radius
      })
    },
  }
}
