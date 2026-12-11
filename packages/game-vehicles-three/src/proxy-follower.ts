import type { ProxyBox } from '@adatechnology/game-contracts'
import type { BodyId, PhysicsLoop, SeamWorld } from '@adatechnology/game-physics'

/**
 * A vehicle's own stand-in boxes (`DestructibleImpl.proxy`) handed to the engine for its hull (`PhysicsWorld.setStandIns`): the engine gives every hull stand-in boxes
 * that follow it (its bounding box until told otherwise); this names the vehicle's nose, cabin and tail in their place, again whenever they change.
 */
export interface ProxyFollower {
  /** The body of the boxes, once there is one. */
  id(): BodyId | undefined
  /** Stops following the loop; the hull keeps its bounding box. */
  dispose(): void
}

export interface ProxyFollowerOptions {
  readonly world: SeamWorld
  readonly loop: PhysicsLoop
  /** The hull the boxes stand in for: its frame is the one the boxes are in. */
  readonly chassis: BodyId
  /** The boxes in the hull's frame: the same array while they stand as before in it (`DestructibleImpl.proxy`). */
  readonly boxes: () => readonly ProxyBox[] | undefined
}

const NONE: readonly ProxyBox[] = []

export const createProxyFollower = ({ world, loop, chassis, boxes }: ProxyFollowerOptions): ProxyFollower => {
  let named: readonly ProxyBox[] | undefined
  const stop = loop.add({
    beforeStep: () => {
      const now = boxes()
      if (now === named || !world.has(chassis)) return
      named = now
      world.setStandIns?.(chassis, now ?? NONE)
    },
  }, 'actors')
  return {
    id: () => world.standInOf?.(chassis),
    dispose: () => {
      stop()
      if (world.has(chassis)) world.setStandIns?.(chassis, NONE)
    },
  }
}
