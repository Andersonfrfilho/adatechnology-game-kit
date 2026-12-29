import defaults from './data/defaults.json'
import { rollOf } from './fall-side'
import type { Corpse } from './types'

/** Design value, no source: the friction of a clothed body sliding on a street. */
const SLIDE_FRICTION = 0.6
const GRAVITY = 9.81
/** How fast the head of a rolling body goes round as it is turned to the way it is thrown, m/s (design value), and how far it is from the middle it turns about: half a body, m. */
const ROLL_TIP_SPEED = 5.1
const HALF_BODY = 0.85
/** What is left of that turn goes at this rate, 1/s. */
export const ROLL_SPIN = ROLL_TIP_SPEED / HALF_BODY
/** How often a body's way is looked at for something in it (m): a fifth of the grid's cell, so the body stops within that of the obstacle. */
const WAY_PROBE = 0.1

const slideDistance = (speed: number, landing: number, age: number): number => {
  const brake = SLIDE_FRICTION * GRAVITY
  const sliding = Math.min(Math.max(0, age - landing), speed / brake)
  return speed * Math.min(age, landing) + speed * sliding - 0.5 * brake * sliding * sliding
}

/**
 * How far a body that died moving at `speed` m/s has gone `age` seconds later: at its speed until its trunk lands (`landing` s), then sliding to a stop under `SLIDE_FRICTION`; and whether it
 * still moves.
 */
export const deathSlideOf = (speed: number, landing: number, age: number): { readonly distance: number; readonly moving: boolean } => ({
  distance: slideDistance(speed, landing, age),
  moving: age < landing + speed / (SLIDE_FRICTION * GRAVITY),
})

/**
 * Where the body of a corpse is `age` seconds after it died, written into `out`: it starts where it died (`slid` back from `x`, `z` along its velocity) and goes to where it lies.
 * Whoever shows the body or puts it in a world reads this; `x`, `z` alone are only where it ends. Nothing is allocated.
 */
export const corpsePlaceAt = <TPlace extends { x: number; z: number }>(body: Pick<Corpse, 'x' | 'z' | 'vx' | 'vz' | 'slid' | 'yaw' | 'roll'>, age: number, out: TPlace): TPlace => {
  if (body.roll) {
    const way = rollOf(body.roll.rolling, body.roll.side)
    const left = (way.alongAt(way.seconds) - way.alongAt(Math.min(way.seconds, body.roll.from + age))) * way.ahead
    out.x = body.x - Math.sin(body.yaw - way.turn) * left
    out.z = body.z - Math.cos(body.yaw - way.turn) * left
    return out
  }
  const vx = body.vx ?? 0
  const vz = body.vz ?? 0
  const speed = Math.hypot(vx, vz)
  // the slide may have stopped short against an obstacle: nobody passes where the ledger says the body lies
  const left = speed > 0 ? Math.max(0, (body.slid ?? 0) - slideDistance(speed, defaults.numbers.corpseLandingSeconds, age)) / speed : 0
  out.x = body.x - vx * left
  out.z = body.z - vz * left
  return out
}

/** The way the body of a corpse is turned `age` seconds after it died: as the ledger says, but for one that rolls on, whose frames turn it themselves (`skeleton.undeadRollFramesOf`). */
export const corpseYawAt = (body: Pick<Corpse, 'yaw' | 'roll'>, age: number): number => (body.roll ? body.yaw - rollOf(body.roll.rolling, body.roll.side).turn - body.roll.spin * Math.exp(-age * ROLL_SPIN) : body.yaw)

/** How much of `way` metres from `(x, z)` along the unit direction `(dirX, dirZ)` a body goes before the first cell `blocked` to a walker. */
export const clearWayOf = (x: number, z: number, dirX: number, dirZ: number, way: number, blocked: (x: number, z: number) => boolean): number => {
  let gone = 0
  while (gone < way) {
    const next = Math.min(way, gone + WAY_PROBE)
    if (blocked(x + dirX * next, z + dirZ * next)) break
    gone = next
  }
  return gone
}

/**
 * Where the body of an agent that died at `body` (moving at its `vx`, `vz`) comes to lie: the one place of the corpse, worked out once as it enters the ledger, on the crowd's grid. It slides the
 * way `deathSlideOf` says and stops short of the first cell `blocked` to a walker (a wall, a barricade, a vehicle, a closed door). The host's view, the mound and whoever eats it read this place;
 * `slid` is the way back to where it died (`corpsePlaceAt`).
 */
export const restingCorpse = (body: Corpse, blocked: (x: number, z: number) => boolean): Corpse => {
  const vx = body.vx ?? 0
  const vz = body.vz ?? 0
  const speed = Math.hypot(vx, vz)
  if (speed === 0) return body
  const way = deathSlideOf(speed, defaults.numbers.corpseLandingSeconds, Number.POSITIVE_INFINITY).distance
  const dirX = vx / speed
  const dirZ = vz / speed
  const slid = clearWayOf(body.x, body.z, dirX, dirZ, way, blocked)
  return { ...body, x: body.x + dirX * slid, z: body.z + dirZ * slid, slid }
}
