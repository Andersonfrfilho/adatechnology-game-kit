import type { HostSolid } from '@adatechnology/game-contracts'

/**
 * Whether a body of `radius` cannot stand at (x, z). `from` is where the walker stands as it asks for a step (absent when nobody walks: a thing put down, a place looked at): a blocker that reads it may
 * let a walker already inside it go, as long as the step takes it no deeper; one that does not read it answers for the place alone.
 */
export type Blocked = (x: number, z: number, radius: number, from?: readonly [number, number]) => boolean

export interface ModuleBlockers {
  /** The modules' blockers that came with their bodies in the engine's world: the body stops the player, not the veto. */
  readonly bodied: Set<Blocked>
  /** `ModuleHost.addBlocker`: the blocker stops the walking player and keeps carried things out; with `solids` and an engine, the same obstacle is a body of the world. */
  add(blocked: Blocked, solids?: () => readonly HostSolid[]): () => void
}

/** What the host needs of the destruction renderer to hold a module's boxes as fixed bodies. */
export interface SolidsHolder {
  setHostSolids(id: string, source: (() => readonly HostSolid[]) | null): void
}

/** The blockers modules ask the room for (a house's walls, a car): `all` is what stops the player and the carried things, `modules` only the modules' own (what a carried thing stays out of too). */
export function createModuleBlockers(sets: { readonly all: Set<Blocked>; readonly modules: Set<Blocked> }, holder: SolidsHolder, hasEngine: boolean): ModuleBlockers {
  const bodied = new Set<Blocked>()
  let bodies = 0
  return {
    bodied,
    add(blocked, solids) {
      sets.all.add(blocked)
      sets.modules.add(blocked)
      const bodyId = solids && hasEngine ? `module-blocker:${++bodies}` : null
      if (solids && bodyId) {
        bodied.add(blocked)
        holder.setHostSolids(bodyId, solids)
      }
      return () => {
        sets.all.delete(blocked)
        sets.modules.delete(blocked)
        bodied.delete(blocked)
        if (bodyId) holder.setHostSolids(bodyId, null)
      }
    },
  }
}
