/**
 * The pieces of a bump shared by every place two bodies meet (owner, 2026-12-21: "somente na multidão que o esbarrão funciona; na sala normal, quando abre, não"): when a touch is a new one
 * (`createContactLatch`), the speed a body arrived at the contact with (`createImpactTracker`) and whether a body faces the other (`facesWithin`). The street's flow (`pedestrians.ts`) reads its
 * pairs with them and a host that has bodies of its own (the play mode of the mannequin area) reads the player against them the same way, so a bump is the same bump everywhere. Pure, no state
 * beyond what each one holds.
 */

/** The numbers of the latch: a pair that touched is touching until it is `releaseGap` metres beyond its reach again, and does not bump again within `pairCooldown` seconds of its last touch. */
export type ContactNumbers = { readonly pairCooldown: number; readonly releaseGap: number }

/** The contacts of a set of pairs (any key: `a:b`, `a:player`, a body's id). */
export type ContactLatch = {
  /**
   * A pair `d` metres apart whose touch is at `reach`, at `time` seconds: `fresh` when it is a new touch that bumps, else null. In reach it is touching (once) and its last touch is now; a touch
   * within `pairCooldown` s of the last one does not bump. Out of reach it stays touching until `releaseGap` beyond.
   */
  touch(key: string, d: number, reach: number, time: number): 'fresh' | null
  /** The pair is not touching any more (the two are far apart): its next touch is a new one. */
  release(key: string): void
  /** Forgets every pair `alive` does not keep (bodies gone, or not read this frame). */
  keep(alive: (key: string) => boolean): void
  clear(): void
}

export const createContactLatch = (numbers: ContactNumbers): ContactLatch => {
  /** The time each pair last touched. */
  const touched = new Map<string, number>()
  /** The pairs in contact (they touched and are not `releaseGap` apart yet). */
  const inContact = new Set<string>()
  return {
    touch(key, d, reach, time) {
      if (d >= reach) {
        if (d > reach + numbers.releaseGap) inContact.delete(key)
        return null
      }
      const last = touched.get(key)
      touched.set(key, time)
      const fresh = !inContact.has(key)
      inContact.add(key)
      if (!fresh || (last !== undefined && time - last < numbers.pairCooldown)) return null
      return 'fresh'
    },
    release(key) {
      inContact.delete(key)
    },
    keep(alive) {
      for (const key of [...touched.keys()]) if (!alive(key)) touched.delete(key)
      for (const key of [...inContact]) if (!alive(key)) inContact.delete(key)
    },
    clear() {
      touched.clear()
      inContact.clear()
    },
  }
}

/** How the speed read off a body follows its own (`follow`, 1/s), how fast the speed the bump reads falls once it slows (`fall`, 1/s), and the most it moves in a frame before it is a jump of its place (`teleport`, metres). */
export type ImpactNumbers = { readonly follow: number; readonly fall: number; readonly teleport: number }

/**
 * CHOSEN, 2026-12-21 ("quando corro e esbarro de costas não tem interação"): a runner that meets a body is stopped by its capsule in the same frame, so the speed it met it at would drop to a walk's
 * before the bump read it, and a run into someone's back bumped like a stroll. `fall` (a half second) keeps the speed the body arrived with through the contact. A move over `teleport` in a frame
 * is the host putting the body somewhere (a look, a reset), not a speed: both speeds go to rest.
 */
export const IMPACT_DEFAULTS: ImpactNumbers = Object.freeze({ follow: 10, fall: 2, teleport: 0.5 })

/** The speeds of one body read off where it is each frame: `velocity` (what the steering would read) and `impact` (what a bump reads), world x and z, m/s. */
export type ImpactTracker = {
  step(x: number, z: number, dt: number): void
  readonly velocity: readonly [number, number]
  readonly impact: readonly [number, number]
  reset(): void
}

export const createImpactTracker = (numbers: ImpactNumbers = IMPACT_DEFAULTS): ImpactTracker => {
  let last: { x: number; z: number } | null = null
  let velocity: [number, number] = [0, 0]
  let impact: [number, number] = [0, 0]
  return {
    step(x, z, dt) {
      if (last && dt > 0) {
        if (Math.hypot(x - last.x, z - last.z) > numbers.teleport) {
          velocity = [0, 0]
          impact = [0, 0]
        } else {
          const measured: [number, number] = [(x - last.x) / dt, (z - last.z) / dt]
          const k = 1 - Math.exp(-dt * numbers.follow)
          velocity = [velocity[0] + (measured[0] - velocity[0]) * k, velocity[1] + (measured[1] - velocity[1]) * k]
          const slowing = Math.hypot(velocity[0], velocity[1]) < Math.hypot(impact[0], impact[1])
          const ki = 1 - Math.exp(-dt * (slowing ? numbers.fall : numbers.follow))
          impact = [impact[0] + (velocity[0] - impact[0]) * ki, impact[1] + (velocity[1] - impact[1]) * ki]
        }
      }
      last = { x, z }
    },
    get velocity() {
      return velocity
    },
    get impact() {
      return impact
    },
    reset() {
      last = null
      velocity = [0, 0]
      impact = [0, 0]
    },
  }
}

/** Whether `to` (world x, z) is within `angle` (radians) of the front of a body at `from` facing `yaw` (its front (sin yaw, cos yaw)); a point on the body is. */
export const facesWithin = (yaw: number, from: readonly [number, number], to: readonly [number, number], angle: number): boolean => {
  const dx = to[0] - from[0]
  const dz = to[1] - from[1]
  const d = Math.hypot(dx, dz)
  return d < 1e-6 || (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d >= Math.cos(angle)
}
