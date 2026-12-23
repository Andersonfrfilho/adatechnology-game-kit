import type { Quat, Vec3 } from '@adatechnology/game-contracts'
import type { Piece } from '@adatechnology/game-destruction-three'

type Carried = { readonly root: { readonly position: { readonly x: number; readonly y: number; readonly z: number }; readonly quaternion: { readonly x: number; readonly y: number; readonly z: number; readonly w: number } }; readonly piece: Piece | null }

const AWAY: Vec3 = [0, -5000, 0]
const UPRIGHT: Quat = [0, 0, 0, 1]

/** What a module carries on the player's body (`ModuleHost.addObject`, `carried`): it stops the rounds and the blasts of others and never the player, nor what the player fires past it. */
export function createCarriedScenery(world: { has(id: string): boolean; setTransform(id: string, position: Vec3, rotation: Quat): void }) {
  const carried = new Map<string, Carried>()
  return {
    add(id: string, entry: Carried): void {
      carried.set(id, entry)
      // held as a piece in the hands is: no weight of its own, and nothing between it and who holds it
      if (entry.piece) Object.assign(entry.piece, { held: true, sleeping: false })
    },
    remove: (id: string): void => void carried.delete(id),
    /** Runs `fn` with all of it out of the way. */
    without<TResult>(fn: () => TResult): TResult {
      if (carried.size === 0) return fn()
      for (const id of carried.keys()) if (world.has(id)) world.setTransform(id, AWAY, UPRIGHT)
      try {
        return fn()
      } finally {
        for (const [id, { root: { position: p, quaternion: q } }] of carried) if (world.has(id)) world.setTransform(id, [p.x, p.y, p.z], [q.x, q.y, q.z, q.w])
      }
    },
  }
}
