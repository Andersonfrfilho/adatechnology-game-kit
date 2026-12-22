/**
 * A body down on the street takes the floor it lies on (owner, 2026-12-21: "quando eles caem, pessoas atravessam parte deles"; "a maioria das pessoas deve desviar dela"): a capsule laid on the
 * floor from its feet to its head (`LyingFootprint`), not the ball of its shoulders the engine keeps where it stood. The walkers that see it step round it as they step round anyone (they look
 * ahead at points along it), the separation pushes them off its nearest point, and none walks into it (`keepOff`: the share of a velocity that would take a body inside is taken out, so it
 * slides along it). One that does not see it in time (a lapse of attention) comes up against it and may trip over it (the horde's trip rule, `TRIP_CHANCE` at `TRIP_REFERENCE_SPEED`).
 */

/** A body lying on the floor: its feet (`from`) and its head (`to`), world x and z, and the half thickness of the body there (metres). */
export type LyingFootprint = { readonly from: readonly [number, number]; readonly to: readonly [number, number]; readonly radius: number }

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

/** The point of the footprint's axis nearest (x, z) and how far it is (metres, from the axis: less the footprint's radius is the gap to its surface). */
export const nearestOnFootprint = (footprint: LyingFootprint, x: number, z: number): { readonly x: number; readonly z: number; readonly d: number } => {
  const [ax, az] = footprint.from
  const bx = footprint.to[0] - ax
  const bz = footprint.to[1] - az
  const length2 = bx * bx + bz * bz
  const t = length2 > 1e-12 ? Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / length2)) : 0
  const qx = ax + bx * t
  const qz = az + bz * t
  return { x: qx, z: qz, d: Math.hypot(x - qx, z - qz) }
}

/** How deep a body of `radius` at (x, z) is inside the footprint (metres, 0 outside). */
export const depthIn = (footprint: LyingFootprint, x: number, z: number, radius: number): number => Math.max(0, radius + footprint.radius - nearestOnFootprint(footprint, x, z).d)

/** Points along the footprint's axis at most `spacing` metres apart, ends included: what a walker looks ahead at (each a still body of the footprint's radius). */
export const footprintPoints = (footprint: LyingFootprint, spacing: number): (readonly [number, number])[] => {
  const length = Math.hypot(footprint.to[0] - footprint.from[0], footprint.to[1] - footprint.from[1])
  const count = Math.max(1, Math.ceil(length / spacing))
  const points: (readonly [number, number])[] = []
  for (let k = 0; k <= count; k++) {
    const t = k / count
    points.push([footprint.from[0] + (footprint.to[0] - footprint.from[0]) * t, footprint.from[1] + (footprint.to[1] - footprint.from[1]) * t])
  }
  return points
}

/**
 * The velocity (vx, vz) of a body of `radius` at (x, z) for the next `dt` seconds, kept off the footprint: the share toward it that would take the body inside is taken out (it slides along the
 * body down), and a body already inside is walked out at most `out` m/s. Answers whether it touched (its surface within `touch` metres of the footprint's).
 */
export const keepOff = (footprint: LyingFootprint, x: number, z: number, radius: number, velocity: [number, number], dt: number, touch: number, out = 1): boolean => {
  const near = nearestOnFootprint(footprint, x, z)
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
