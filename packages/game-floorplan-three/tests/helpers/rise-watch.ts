/**
 * The rise guard of the catalogue (CLAUDE.md §12, decided by the owner on 2026-12-05): what goes up higher than its own motion could carry it took energy the engine made.
 * A thing's reach is where it was first seen plus v²/2g of the fastest it has moved since (the speed taken from its move over a step): a stave thrown at 13 m/s that trips
 * on another and flips up 0.47 m stays far under it; a fragment that creeps up step by step never moves fast enough to own its climb.
 */
import * as THREE from 'three'

const GRAVITY = 9.81

export type RiseWatch = {
  /** Where `key` is now (its centre); call once per step for everything watched, then `endStep`. */
  look(key: object, what: string, now: THREE.Vector3): void
  /** Forgets what was not looked at this step (a fragment that left the scene). */
  endStep(): void
  /** The worst rise above its own reach past `limit`, or null. */
  worst(): { readonly by: number; readonly what: string } | null
}

export function createRiseWatch(params: { readonly limit: number; readonly step: number }): RiseWatch {
  const known = new Map<object, { readonly at: THREE.Vector3; readonly from: number; reach: number }>()
  const seen = new Set<object>()
  let rose = { by: params.limit, what: '' }
  return {
    look(key, what, now) {
      seen.add(key)
      const was = known.get(key)
      if (!was) {
        known.set(key, { at: now.clone(), from: now.y, reach: now.y })
        return
      }
      if (now.y - was.reach > rose.by) rose = { by: now.y - was.reach, what: `${what} up to ${was.reach.toFixed(2)} m by its own motion` }
      const speed = now.distanceTo(was.at) / params.step
      was.reach = Math.max(was.reach, was.from + (speed * speed) / (2 * GRAVITY))
      was.at.copy(now)
    },
    endStep() {
      for (const key of known.keys()) if (!seen.has(key)) known.delete(key)
      seen.clear()
    },
    worst: () => (rose.what ? rose : null),
  }
}
