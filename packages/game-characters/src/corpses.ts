import type { CorpseOptions } from './types'

/** How far under the ground a corpse is when it has finished sinking (m): more than its thickness, so it is gone from sight. Every drawing of a corpse lowers it by `sink` times this. */
export const CORPSE_SINK_DEPTH = 0.6

/** How long a corpse takes to sink out of sight (s). */
const DEFAULT_SINK_SECONDS = 4

export type CorpseEntry<TData> = {
  /** Stable while it lasts, never reused (a counter): the ledger swaps the removed for the last and overwrites the oldest when full, so an index names no corpse for long. */
  readonly id: number
  /** Seconds since it fell. */
  age: number
  /** How far it has sunk into the ground, 0 (standing on it) to 1 (gone): the drawing lowers the body by it. It only moves while the player does not see the corpse. */
  sink: number
  /** The ledger's own: the corpse is going (over the cap or past its life): `sink` runs while it is out of view and holds while it is in view. A sinking corpse is not counted against the cap. */
  sinking: boolean
  /** The ledger's own: what `visible` said in the last step that needed it. */
  seen: boolean
  readonly data: TData
}

/** Why a corpse left the ledger: it finished sinking into the ground (over the cap or past its life), was taken away (eaten, dragged off), or the ledger was cleared. */
export type CorpseRemoval = 'sunk' | 'taken' | 'cleared'

/** What follows the ledger: the body a corpse has in the physics world is made and removed by these. Called as it happens, in the ledger's order. */
export type CorpseListener<TData> = {
  readonly added?: (entry: CorpseEntry<TData>) => void
  readonly removed?: (entry: CorpseEntry<TData>, reason: CorpseRemoval) => void
}

export type CorpseLedger<TData> = {
  readonly entries: readonly CorpseEntry<TData>[]
  readonly count: number
  /** Adds a corpse. Over the cap nothing is replaced here: `update` sinks the oldest one the player does not see. */
  add(data: TData): void
  /**
   * Ages every corpse by `dt` seconds and moves the sinking ones down. Over the cap, and past their life, the OLDEST corpses for which `visible(data)` is false start to sink (a few
   * seconds, `sink` 0..1) and leave the ledger when done (swap with the last, like the game); a corpse in view is never taken away, not even one that was already sinking (its `sink` holds
   * where it is until it is out of view again): with all of them in view the ledger waits and overflows.
   * Without `visible` nothing is in view. Returns the data of the corpses that left, in a list reused by the next call (no allocation per step).
   */
  update(dt: number, visible?: (data: TData) => boolean): TData[]
  /** Takes one corpse away (eaten, searched and dragged off): the last one moves into its place, like the game's `CP`. Returns its data. */
  remove(index: number): TData | undefined
  clear(): void
  /** Puts new data on the corpse `id` (it was pushed and lies elsewhere): same id, same age, same place in the list. False when no corpse has that id. */
  replace(id: number, data: TData): boolean
  /** `listener` hears every add and removal from now on; returns the call that stops it. */
  subscribe(listener: CorpseListener<TData>): () => void
}

/** The bodies left on the ground: capped (400, over it the oldest unseen sinks), gone after a lifetime (900 s) the same way; generic over what each one carries. */
export const createCorpseLedger = <TData>(options: CorpseOptions): CorpseLedger<TData> => {
  const entries: CorpseEntry<TData>[] = []
  const removed: TData[] = []
  const sinkSeconds = options.sinkSeconds ?? DEFAULT_SINK_SECONDS
  const listeners = new Set<CorpseListener<TData>>()
  let nextId = 1
  const announceAdded = (entry: CorpseEntry<TData>): void => {
    for (const listener of listeners) listener.added?.(entry)
  }
  const announceRemoved = (entry: CorpseEntry<TData>, reason: CorpseRemoval): void => {
    for (const listener of listeners) listener.removed?.(entry, reason)
  }
  return {
    entries,
    get count() {
      return entries.length
    },
    add(data) {
      const added: CorpseEntry<TData> = { id: nextId++, age: 0, sink: 0, sinking: false, seen: false, data }
      entries.push(added)
      announceAdded(added)
    },
    update(dt, visible) {
      removed.length = 0
      let sinking = 0
      let expired = false
      for (let index = 0; index < entries.length; index++) {
        const entry = entries[index] as CorpseEntry<TData>
        entry.age += dt
        if (!entry.sinking) {
          if (entry.age > options.seconds) expired = true
          continue
        }
        entry.seen = visible ? visible(entry.data) : false
        if (!entry.seen) entry.sink = sinkSeconds > 0 ? Math.min(1, entry.sink + dt / sinkSeconds) : 1
        if (entry.seen || entry.sink < 1) {
          sinking++
          continue
        }
        removed.push(entry.data)
        entries[index] = entries[entries.length - 1] as CorpseEntry<TData>
        entries.pop()
        announceRemoved(entry, 'sunk')
        index--
      }
      let standing = entries.length - sinking
      if (standing <= options.max && !expired) return removed
      for (const entry of entries) if (!entry.sinking) entry.seen = visible ? visible(entry.data) : false
      for (const entry of entries)
        if (!entry.sinking && !entry.seen && entry.age > options.seconds) {
          entry.sinking = true
          standing--
        }
      while (standing > options.max) {
        let oldest: CorpseEntry<TData> | null = null
        for (const entry of entries) if (!entry.sinking && !entry.seen && (oldest === null || entry.age > oldest.age)) oldest = entry
        if (!oldest) break
        oldest.sinking = true
        standing--
      }
      return removed
    },
    remove(index) {
      const entry = entries[index]
      if (!entry) return undefined
      entries[index] = entries[entries.length - 1] as CorpseEntry<TData>
      entries.pop()
      announceRemoved(entry, 'taken')
      return entry.data
    },
    clear() {
      const gone = entries.splice(0)
      for (const entry of gone) announceRemoved(entry, 'cleared')
    },
    replace(id, data) {
      const index = entries.findIndex((entry) => entry.id === id)
      if (index < 0) return false
      entries[index] = { ...(entries[index] as CorpseEntry<TData>), data }
      return true
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
  }
}
