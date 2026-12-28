import type { Quat, Vec3 } from '@adatechnology/game-contracts'
import type { Piece } from '@adatechnology/game-destruction-three'

type Carried = {
  readonly root: { readonly position: { readonly x: number; readonly y: number; readonly z: number }; readonly quaternion: { readonly x: number; readonly y: number; readonly z: number; readonly w: number } }
  readonly piece: Piece | null
  /** On the body of someone else than the player: what the player fires meets it. */
  readonly isOthers?: boolean
}

const AWAY: Vec3 = [0, -5000, 0]
const UPRIGHT: Quat = [0, 0, 0, 1]

/**
 * What a module carries on a body (`ModuleHost.addObject`, `carried`). On the player's it stops the rounds and the blasts of others and never the player, nor what the player fires past it; on
 * another's (`other`) it stops the player's too.
 */
export function createCarriedScenery(world: { has(id: string): boolean; setTransform(id: string, position: Vec3, rotation: Quat): void }) {
  const carried = new Map<string, Carried>()
  /** What a hand let go of and may take up again. */
  const dropped = new Map<string, Carried>()
  const add = (id: string, entry: Carried): void => {
    carried.set(id, entry)
    // held as a piece in the hands is: no weight of its own, and nothing between it and who holds it
    if (entry.piece) Object.assign(entry.piece, { held: true, sleeping: false })
  }
  return {
    add,
    /** A hand has it again, from where it lies. */
    takeUp(id: string): void {
      const entry = dropped.get(id)
      dropped.delete(id)
      if (entry && world.has(id)) add(id, entry)
    },
    /** No hand holds it any more: it falls from where it was as any piece does. */
    letGo(id: string): void {
      const entry = carried.get(id)
      for (const other of dropped.keys()) if (!world.has(other)) dropped.delete(other)
      if (!entry) return
      if (entry.piece) Object.assign(entry.piece, { held: false, sleeping: false })
      dropped.set(id, entry)
      carried.delete(id)
    },
    /** Runs `fn` with all that is on the player out of the way. */
    without<TResult>(fn: () => TResult): TResult {
      if (carried.size === 0) return fn()
      for (const [id, { isOthers, root: { position: p, quaternion: q } }] of carried) {
        if (!world.has(id)) carried.delete(id)
        else if (isOthers) world.setTransform(id, [p.x, p.y, p.z], [q.x, q.y, q.z, q.w])
        else world.setTransform(id, AWAY, UPRIGHT)
      }
      try {
        return fn()
      } finally {
        for (const [id, { isOthers, root: { position: p, quaternion: q } }] of carried) if (!isOthers && world.has(id)) world.setTransform(id, [p.x, p.y, p.z], [q.x, q.y, q.z, q.w])
      }
    },
  }
}
