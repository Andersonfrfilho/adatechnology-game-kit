import type { EffectSink, Enclosure } from '@adatechnology/game-contracts'
import { trackBayEnclosure, trackCabinEnclosure } from '@adatechnology/game-vehicles'
import type { CabinSource, TrackedCabin } from '@adatechnology/game-vehicles'

/** One vehicle whose cabin holds out the host's smoke: its destructible and the object the host placed it in. */
interface Tracked {
  /** The cabin, worked out again only when the vehicle moved, a door swung or a part changed. */
  readonly cabin: TrackedCabin
  /** The engine bay under the hood, the same way: the engine's own smoke stays under a shut hood. */
  readonly bay: TrackedCabin
  bayDeclared: boolean
  readonly frame: { readonly parent: unknown | null }
  declared: boolean
  /** It has been in the scene: leaving it now means it was taken away. */
  placed: boolean
}

/**
 * Keeps the host's effects told where the cabins of the vehicles are and how open they are (`EffectSink.enclose`), so the smoke, dust and steam
 * do not pass through a shut car: they go round it and get in only through an open door, a broken window or a bullet hole. `sync` every frame;
 * a vehicle whose object left the scene is forgotten and its cabin ended.
 */
export interface CabinSmoke {
  /** Follows the cabin of a vehicle by its object id; `frame` is the object the host placed it in (the destructible's `frame`). */
  track(id: string, source: CabinSource, frame: { readonly parent: unknown | null }): void
  /** Ends the cabin of one vehicle now. */
  untrack(id: string, effects: EffectSink | undefined): void
  /** Tells `effects` where every cabin is now. A host without `enclose` lets the smoke through, as before. */
  sync(effects: EffectSink | undefined): void
  /** Ends every cabin (the module leaves). */
  clear(effects: EffectSink | undefined): void
  /** The ids followed now. */
  ids(): string[]
}

/** The id a vehicle's engine bay is declared by, next to its cabin's (the vehicle's own id). */
const bayId = (id: string): string => `${id}/bay`

export function createCabinSmoke(): CabinSmoke {
  const tracked = new Map<string, Tracked>()
  const end = (id: string, entry: Tracked, effects: EffectSink | undefined): void => {
    if (entry.declared) effects?.enclose?.(id, null)
    if (entry.bayDeclared) effects?.enclose?.(bayId(id), null)
    tracked.delete(id)
  }
  // one function for every frame's walk (written inside `sync`, each frame made a new one and the map's iterator a list per vehicle)
  let syncing: EffectSink | undefined
  const syncOne = (entry: Tracked, id: string): void => {
    const effects = syncing
    if (!effects?.enclose) return
    if (!entry.frame.parent) {
      // not placed yet (built, not added): wait; taken out of the scene: forget it
      if (entry.placed) end(id, entry, effects)
      return
    }
    entry.placed = true
    const bay: Enclosure | null = entry.bay.current()
    if (entry.bay.changed || entry.bayDeclared !== (bay !== null)) {
      if (bay || entry.bayDeclared) effects.enclose(bayId(id), bay)
      entry.bayDeclared = bay !== null
    }
    const enclosure: Enclosure | null = entry.cabin.current()
    // a cabin that did not change is the one the host already has: a parked car tells it nothing
    if (!entry.cabin.changed && entry.declared === (enclosure !== null)) return
    if (enclosure || entry.declared) effects.enclose(id, enclosure)
    entry.declared = enclosure !== null
  }
  return {
    track(id, source, frame) {
      tracked.set(id, { cabin: trackCabinEnclosure(source, { frame }), bay: trackBayEnclosure(source, { frame }), frame, declared: false, bayDeclared: false, placed: false })
    },
    untrack(id, effects) {
      const entry = tracked.get(id)
      if (entry) end(id, entry, effects)
    },
    sync(effects) {
      if (!effects?.enclose) return
      syncing = effects
      tracked.forEach(syncOne)
      syncing = undefined
    },
    clear(effects) {
      for (const [id, entry] of [...tracked]) end(id, entry, effects)
    },
    ids: () => [...tracked.keys()],
  }
}
