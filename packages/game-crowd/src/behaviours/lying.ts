/**
 * A body down on the street takes the floor it lies on (owner, 2026-12-21: "quando eles caem, pessoas atravessam parte deles"; "a maioria das pessoas deve desviar dela"): a capsule laid on the
 * floor from its feet to its head (`LyingFootprint`), not the ball of its shoulders the engine keeps where it stood. The walkers that see it step round it as they step round anyone (they look
 * ahead at points along it), the separation pushes them off its nearest point, and none walks into it (`keepOff`: the share of a velocity that would take a body inside is taken out, so it
 * slides along it). One that does not see it in time (a lapse of attention) comes up against it and may trip over it (the horde's trip rule, `TRIP_CHANCE` at `TRIP_REFERENCE_SPEED`).
 */

/**
 * A body lying on the floor: its feet (`from`) and its head (`to`), world x and z, and the half thickness of the body there (metres). `height` is how high it still is (metres, its highest point:
 * it goes down as the body falls and up as it gets up); left out, the flow's own by the time of its fall (`downHeightAt`).
 */
export type LyingFootprint = { readonly from: readonly [number, number]; readonly to: readonly [number, number]; readonly radius: number; readonly height?: number }

/** Seconds a body takes to go down and to get up when its host draws none (CHOSEN: the shove's fall and rise clips, about 0.5 and 3 s; `PedestrianNumbers.downSeconds` is their sum and the lie). */
export const FALL_SECONDS = 0.5
export const RISE_SECONDS = 3

/**
 * How high a body of height `standing` is `held` seconds into a fall that ends at `ends` (metres): it drops as a falling thing does, slowly at first (it is upright as it goes off its balance),
 * lies `lying` high, and comes up evenly over its last `RISE_SECONDS` (at most three quarters of what is left after the fall: a short one still lies). Never a step: what bars the way of the ones who jump comes down with the body (owner, 2026-12-22: "pulando na multidão
 * espremida eu atravessei os personagens": the bodies were half a metre high from the frame their fall began).
 */
export const downHeightAt = (held: number, ends: number, standing: number, lying: number): number => {
  const fallen = Math.min(1, Math.max(0, held / FALL_SECONDS)) ** 2
  const up = Math.min(1, Math.max(0, 1 - (ends - held) / Math.max(1e-6, Math.min(RISE_SECONDS, 0.75 * (ends - FALL_SECONDS)))))
  return lying + (standing - lying) * Math.max(1 - fallen, up)
}

/**
 * The chance a walker that comes up against a body down trips over it at `TRIP_REFERENCE_SPEED`, more the faster it goes. CHOSEN: the horde's trip (`CrowdBalanceTraits.trip`) is 0.04 for each cell
 * of a mound a body enters, a walker reaching a body is rolled once for the whole contact; 0.25 a contact (measured over six seeds of the street: about one in thirty of the walkers that come near a
 * body down trips, 3 %, `tests/pedestrian-lying.test.ts`).
 */
export const TRIP_CHANCE = 0.25
export const TRIP_REFERENCE_SPEED = 1.4
/** A body slower than this (m/s) does not trip: it steps over or stops (the horde's `TRIP_MIN_SPEED`). */
export const TRIP_MIN_SPEED = 0.5

/** The chance one contact with a body down trips a walker going `speed` m/s (`TRIP_CHANCE` scaled by the speed, none under `TRIP_MIN_SPEED`). */
export const tripChanceOf = (speed: number, chance = TRIP_CHANCE): number => (speed <= TRIP_MIN_SPEED ? 0 : Math.min(1, chance * (speed / TRIP_REFERENCE_SPEED)))

/**
 * Where a body thrown `way` (world, unit) lies when its host does not say (`PedestrianFlow.lieAt`): from `back` metres behind where it stood to `ahead` metres past it along the way it was thrown
 * (a body falls along its push: the head goes the way it was thrown, forward or back), as thick as `radius`.
 */
export const lyingAlong = (x: number, z: number, way: readonly [number, number], back: number, ahead: number, radius: number): LyingFootprint => ({
  from: [x - way[0] * back, z - way[1] * back],
  to: [x + way[0] * ahead, z + way[1] * ahead],
  radius,
})

/** `nearestOnFootprint` written into `out` (a walker's step reads it for every body down: nothing made). */
export const nearestOnFootprintInto = (footprint: LyingFootprint, x: number, z: number, out: { x: number; z: number; d: number }): void => {
  const ax = footprint.from[0]
  const az = footprint.from[1]
  const bx = footprint.to[0] - ax
  const bz = footprint.to[1] - az
  const length2 = bx * bx + bz * bz
  const t = length2 > 1e-12 ? Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / length2)) : 0
  out.x = ax + bx * t
  out.z = az + bz * t
  out.d = Math.hypot(x - out.x, z - out.z)
}

/** The point of the footprint's axis nearest (x, z) and how far it is (metres, from the axis: less the footprint's radius is the gap to its surface). */
export const nearestOnFootprint = (footprint: LyingFootprint, x: number, z: number): { readonly x: number; readonly z: number; readonly d: number } => {
  const out = { x: 0, z: 0, d: 0 }
  nearestOnFootprintInto(footprint, x, z, out)
  return out
}

/** How deep a body of `radius` at (x, z) is inside the footprint (metres, 0 outside). */
export const depthIn = (footprint: LyingFootprint, x: number, z: number, radius: number): number => Math.max(0, radius + footprint.radius - nearestOnFootprint(footprint, x, z).d)

/** `footprintPoints` written into `out` as x z pairs (its length set to them): the flow makes them once a step for each body down. */
export const footprintPointsInto = (footprint: LyingFootprint, spacing: number, out: number[]): void => {
  const length = Math.hypot(footprint.to[0] - footprint.from[0], footprint.to[1] - footprint.from[1])
  const count = Math.max(1, Math.ceil(length / spacing))
  out.length = (count + 1) * 2
  for (let k = 0; k <= count; k++) {
    const t = k / count
    out[k * 2] = footprint.from[0] + (footprint.to[0] - footprint.from[0]) * t
    out[k * 2 + 1] = footprint.from[1] + (footprint.to[1] - footprint.from[1]) * t
  }
}

/** Points along the footprint's axis at most `spacing` metres apart, ends included: what a walker looks ahead at (each a still body of the footprint's radius). */
export const footprintPoints = (footprint: LyingFootprint, spacing: number): (readonly [number, number])[] => {
  const flat: number[] = []
  footprintPointsInto(footprint, spacing, flat)
  const points: (readonly [number, number])[] = []
  for (let k = 0; k < flat.length; k += 2) points.push([flat[k]!, flat[k + 1]!])
  return points
}

/** `keepOff`'s nearest point, kept (a walker's step asks it for every body down). */
const keepNear = { x: 0, z: 0, d: 0 }

/**
 * The velocity (vx, vz) of a body of `radius` at (x, z) for the next `dt` seconds, kept off the footprint: the share toward it that would take the body inside is taken out (it slides along the
 * body down), and a body already inside is walked out at most `out` m/s. Answers whether it touched (its surface within `touch` metres of the footprint's).
 */
export const keepOff = (footprint: LyingFootprint, x: number, z: number, radius: number, velocity: [number, number], dt: number, touch: number, out = 1): boolean => {
  const near = keepNear
  nearestOnFootprintInto(footprint, x, z, near)
  const reach = radius + footprint.radius
  const gap = near.d - reach
  if (near.d < 1e-6) return true
  const nx = (x - near.x) / near.d
  const nz = (z - near.z) / near.d
  const toward = -(velocity[0] * nx + velocity[1] * nz)
  if (gap < 0) {
    // inside: whatever it wanted, it goes out along the normal at least as fast as it is deep (capped)
    const outward = Math.min(out, -gap / Math.max(dt, 1e-6))
    const along = velocity[0] * nx + velocity[1] * nz
    if (along < outward) {
      velocity[0] += nx * (outward - along)
      velocity[1] += nz * (outward - along)
    }
    return true
  }
  if (toward > 0 && toward * dt > gap) {
    const keep = gap / Math.max(dt, 1e-6)
    velocity[0] += nx * (toward - keep)
    velocity[1] += nz * (toward - keep)
  }
  return gap < touch || (toward > 0 && toward * dt >= gap)
}
