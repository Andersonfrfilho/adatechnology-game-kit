import type { Vec3 } from './types'

/**
 * What a blow that stops a whole body does to the bond of its laid joints (the mortar between the units of a masonry piece). Pure functions in SI units.
 *
 * The body of mass `M` with kinetic energy `W` is stopped from `v = sqrt(2 W / M)` while the stress wave crosses it and comes back, `2 L / c` with
 * `c = sqrt(E / rho)` the wave speed of its material and `L` its length along the blow (the duration of the impact of an elastic rod). Each unit is
 * stopped with it, held by the mortar to its neighbour: the joint takes the unit's inertia `m v c / 2L`, and its bond holds the tensile strength of
 * the masonry (`strength.tensileMPa`, the flexural bond of Eurocode 6) over the face the two units share.
 */

/** Seconds a blow lasts on a body `length` metres long along it, of a material with modulus `elasticGPa` and density `density` (kg/m3). */
export const impactDuration = (length: number, elasticGPa: number, density: number): number => (2 * length) / Math.sqrt((elasticGPa * 1e9) / density)

/** Deceleration (m/s2) of a body of `mass` kg whose kinetic energy `energy` J is taken in `duration` s. */
export const stopDeceleration = (energy: number, mass: number, duration: number): number => (mass > 0 && duration > 0 ? Math.sqrt((2 * Math.max(0, energy)) / mass) / duration : 0)

/** Area (m2) of the face two touching boxes share: the two longest sides of their overlap (the third is the joint's gap or a sliver). */
export const sharedFaceArea = (a: { readonly min: Vec3; readonly max: Vec3 }, b: { readonly min: Vec3; readonly max: Vec3 }): number => {
  const sides = [0, 1, 2].map((k) => Math.max(0, Math.min(a.max[k], b.max[k]) - Math.max(a.min[k], b.min[k]))).sort((x, y) => y - x)
  return sides[0] * sides[1]
}

/** Whether a joint of `area` m2 bonded at `tensileMPa` lets go of a unit of `mass` kg decelerated at `deceleration` m/s2. */
export const bondBreaks = (mass: number, deceleration: number, area: number, tensileMPa: number): boolean => mass * deceleration > tensileMPa * 1e6 * area
