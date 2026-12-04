import type { BodyDesc } from '@adatechnology/game-physics'

import type { JoltWorldHost } from './world-host'

/** A body that sleeps by its own rule (`BodyDesc.sleep`): how slow and for how long, how far its farthest point is from its centre, and how long it has been slow. */
export interface EarlySleeper {
  readonly speed: number
  readonly after: number
  readonly reach: number
  still: number
}

/** The rule of a body that asked for one, with its reach from the shape's local bounds. */
export const earlySleeperOf = (desc: BodyDesc, reach: number): EarlySleeper | undefined =>
  desc.sleep && desc.motion === 'dynamic' ? { speed: desc.sleep.speed, after: desc.sleep.after, reach, still: 0 } : undefined

/**
 * After each fixed step: a body slower than its rule (the speed of its farthest point, linear plus spin times its reach) for its time is put to sleep, sooner than the
 * world's own rule would (a speck lies still after a blast and costs nothing from then on). A body moved again starts counting from nought.
 */
export const sleepEarly = (w: JoltWorldHost, h: number): void => {
  for (const [key, sleeper] of w.earlySleepers) {
    const e = w.bodies.get(key)
    if (!e || !e.body.IsActive()) {
      sleeper.still = 0
      continue
    }
    const v = e.body.GetLinearVelocity()
    const a = e.body.GetAngularVelocity()
    const fastest = Math.hypot(v.GetX(), v.GetY(), v.GetZ()) + Math.hypot(a.GetX(), a.GetY(), a.GetZ()) * sleeper.reach
    if (fastest >= sleeper.speed) {
      sleeper.still = 0
      continue
    }
    sleeper.still += h
    if (sleeper.still < sleeper.after) continue
    sleeper.still = 0
    w.bi.DeactivateBody(e.id)
  }
}
