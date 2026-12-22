import defaults from './data/defaults.json'
import type { Corpse } from './types'

/** Design value, no source: the friction of a clothed body sliding on a street. */
const SLIDE_FRICTION = 0.6
const GRAVITY = 9.81
/** How often the slide's way is looked at for something in it (m): a fifth of the grid's cell, so the body stops within that of the obstacle. */
const SLIDE_PROBE = 0.1

/**
 * How far a body that died moving at `speed` m/s has gone `age` seconds later: at its speed until its trunk lands (`landing` s), then sliding to a stop under `SLIDE_FRICTION`; and whether it
 * still moves.
 */
export const deathSlideOf = (speed: number, landing: number, age: number): { readonly distance: number; readonly moving: boolean } => {
  const flight = Math.min(age, landing)
  const brake = SLIDE_FRICTION * GRAVITY
  const stop = speed / brake
  const sliding = Math.min(Math.max(0, age - landing), stop)
  return { distance: speed * flight + speed * sliding - 0.5 * brake * sliding * sliding, moving: age < landing + stop }
}

/**
 * Where the body of an agent that died at `body` (moving at its `vx`, `vz`) comes to lie: the one place of the corpse, worked out once as it enters the ledger, on the crowd's grid. It slides the
 * way `deathSlideOf` says and stops short of the first cell `blocked` to a walker (a wall, a barricade, a vehicle, a closed door). The drawing, the host's view and the mound all read this place;
 * `slid` is the way back to where it died, for the drawing to carry it there.
 */
export const restingCorpse = (body: Corpse, blocked: (x: number, z: number) => boolean): Corpse => {
  const vx = body.vx ?? 0
  const vz = body.vz ?? 0
  const speed = Math.hypot(vx, vz)
  if (speed === 0) return body
  const way = deathSlideOf(speed, defaults.numbers.corpseLandingSeconds, Number.POSITIVE_INFINITY).distance
  const dirX = vx / speed
  const dirZ = vz / speed
  let slid = 0
  while (slid < way) {
    const next = Math.min(way, slid + SLIDE_PROBE)
    if (blocked(body.x + dirX * next, body.z + dirZ * next)) break
    slid = next
  }
  return { ...body, x: body.x + dirX * slid, z: body.z + dirZ * slid, slid }
}
