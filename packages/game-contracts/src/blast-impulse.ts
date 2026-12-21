import type { Vec3 } from './destruction'

/**
 * The push a blast gives a standing body, from the physics of the blast wave and not from a game coupling: the impulse of the wave per square metre at a distance from a charge of
 * `tnt` kg of TNT equivalent (Kinney and Graham's fit of the side-on impulse, scaled by the cube root of the charge), reflected on the body, over the area the body shows the wave,
 * divided by its mass. A hand grenade at 3 m gives a person a few tenths of a metre per second; what floors that person is the fragments, not the wave. A big charge close throws.
 */

/** The numbers of the body a blast wave pushes. All have a default for a standing adult. */
export interface BlastImpulseOptions {
  /** Square metres of the body the wave meets: about 1.75 m tall by 0.4 m wide (default 0.7). */
  readonly bodyArea?: number
  /**
   * A game tilt added on top of the direction of the wave (`blastDirection`): the direction is `(wave + (0, lift, 0))` normalised (default 0: the wave alone, from the charge to the
   * body and off the ground, already lifts a body standing over a charge on the floor and pushes one level with the charge sideways).
   */
  readonly lift?: number
  /**
   * The share of a charge's wave the ground sends back up, as the charge of its mirror image under the ground (default 0.8). A charge on the ground is one hemispherical wave of 1.8
   * times its charge on ordinary ground (2 on a rigid one): UFC 3-340-02, "Structures to Resist the Effects of Accidental Explosions" (2008), chapter 2, surface burst.
   */
  readonly groundReflection?: number
  /** Below this speed (m/s) the body does not move (default 0.3). */
  readonly minSpeed?: number
  /**
   * Kilograms of TNT per joule of the blast `energy`, for a blast that does not say its charge (`BlastSource.tnt`). Default 0.24 / 200000: the arsenal's energy scale, where the M67 (180 g
   * of Composition B, 0.24 kg of TNT) is 200 kJ. It is a game equivalence for blasts without a charge, not a physical constant.
   */
  readonly tntPerJoule?: number
}

export const DEFAULT_BLAST_IMPULSE: Readonly<Required<BlastImpulseOptions>> = { bodyArea: 0.7, lift: 0, groundReflection: 0.8, minSpeed: 0.3, tntPerJoule: 0.24 / 200000 }

/** Closest distance (m) the fit is read at by default: inside it the charge is in contact and the body is torn apart anyway (a caller that loads a part next to the charge passes a smaller `nearest`). */
const NEAREST = 0.3

/**
 * Side-on (incident) specific impulse of the wave, in Pa·s, at `distance` metres from `tnt` kg of TNT in free air: Kinney and Graham, "Explosive Shocks in Air" (1985),
 * `I/W^(1/3) = 0.067 sqrt(1 + (Z/0.23)^4) / (Z^2 (1 + (Z/1.55)^3)^(1/3))` bar·ms per kg^(1/3), with the scaled distance `Z = R / W^(1/3)`.
 */
export function sideOnImpulse(tnt: number, distance: number, nearest = NEAREST): number {
  if (!(tnt > 0)) return 0
  const w3 = Math.cbrt(tnt)
  const z = Math.max(distance, nearest) / w3
  // products, not `**` past 2: V8 gives `x ** 3` a different last bit on Node 22 and 24, and the goldens must agree on both
  const near = (z / 0.23) * (z / 0.23)
  const far = z / 1.55
  const scaled = (0.067 * Math.sqrt(1 + near * near)) / (z * z * Math.cbrt(1 + far * far * far))
  return scaled * w3 * 100 // bar·ms to Pa·s
}

/** Sea-level atmospheric pressure, Pa. */
const ATMOSPHERE = 101325

/**
 * Peak side-on (incident) overpressure of the wave, in Pa, at `distance` metres from `tnt` kg of TNT in free air: Kinney and Graham, "Explosive Shocks in Air" (1985),
 * `Ps/Pa = 808 (1 + (Z/4.5)^2) / (sqrt(1 + (Z/0.048)^2) sqrt(1 + (Z/0.32)^2) sqrt(1 + (Z/1.35)^2))`, with the scaled distance `Z = R / W^(1/3)` (m/kg^(1/3)).
 * What a wall takes from a blast is read against it: about 7 kPa cracks plaster and breaks windows, 14 to 20 kPa knocks parts of a brick wall out, 35 kPa and over brings an
 * unreinforced brick wall down (Glasstone and Dolan, "The Effects of Nuclear Weapons", 1977, table 5.139; UFC 3-340-02).
 */
export function sideOnOverpressure(tnt: number, distance: number, nearest = NEAREST): number {
  if (!(tnt > 0)) return 0
  const z = Math.max(distance, nearest) / Math.cbrt(tnt)
  const ratio = (808 * (1 + (z / 4.5) ** 2)) / (Math.sqrt(1 + (z / 0.048) ** 2) * Math.sqrt(1 + (z / 0.32) ** 2) * Math.sqrt(1 + (z / 1.35) ** 2))
  return ratio * ATMOSPHERE
}

/**
 * The impulse per square metre a body facing the wave takes, Pa·s: the side-on impulse reflected. The reflection doubles a weak wave and grows up to about six times close to the charge,
 * where the wave is strong (the ratio of reflected to side-on impulse of the Kingery-Bulmash charts, fitted as `2 + 4 / (1 + Z^2)`).
 */
export function bodyImpulse(tnt: number, distance: number): number {
  if (!(tnt > 0)) return 0
  const z = Math.max(distance, NEAREST) / Math.cbrt(tnt)
  return sideOnImpulse(tnt, distance) * (2 + 4 / (1 + z * z))
}

/** The speed (m/s) a blast wave gives a free body of `mass` kg at `distance` metres from `tnt` kg of TNT, `reach` (0..1) of it getting through what stands in the way. */
export function blastBodySpeed(tnt: number, distance: number, mass: number, reach = 1, options: BlastImpulseOptions = {}): number {
  const area = options.bodyArea ?? DEFAULT_BLAST_IMPULSE.bodyArea
  return (bodyImpulse(tnt, distance) * area * Math.max(0, reach)) / Math.max(mass, 1)
}

/**
 * The unit direction the wave of `tnt` kg at `point` pushes a body at `target`, standing over the ground at height `ground` (undefined: no ground is known, the direct wave only). It is the
 * direction of the summed impulse of two waves, each along its own ray and as strong as `bodyImpulse` at its own length: the direct wave from the charge, and the wave the ground
 * reflects, which comes from the charge's mirror image under the ground with `groundReflection` of its charge (the image method of a reflecting plane; UFC 3-340-02, chapter 2).
 * A charge on the ground and its image are one point: the wave is a hemisphere and pushes along the ray from the charge, so a body standing over it is thrown up and one far
 * away is swept along the ground. A charge level with the chest pushes sideways, lifted only by the weaker wave the ground sends back. It changes with no jump as the charge rises.
 * `lift` is a game tilt added on top. Straight on the charge there is no ray: the push goes up.
 */
export function blastDirection(tnt: number, point: Vec3, target: Vec3, ground?: number, lift = 0, groundReflection = DEFAULT_BLAST_IMPULSE.groundReflection): Vec3 {
  const dx = target[0] - point[0]
  const dy = target[1] - point[1]
  const dz = target[2] - point[2]
  const distance = Math.hypot(dx, dy, dz)
  if (distance <= 1e-4) return [0, 1, 0]
  let ux = dx / distance
  let uy = dy / distance
  let uz = dz / distance
  const image = ground === undefined ? 0 : ground - Math.max(0, point[1] - ground)
  const iy = target[1] - image
  const length = Math.hypot(dx, iy, dz)
  // a charge under the ground's surface is taken at it: its image is itself
  if (ground !== undefined && groundReflection > 0 && tnt > 0 && length > 1e-4) {
    const direct = bodyImpulse(tnt, distance)
    const reflected = bodyImpulse(groundReflection * tnt, length)
    const x = ux * direct + (dx / length) * reflected
    const y = uy * direct + (iy / length) * reflected
    const z = uz * direct + (dz / length) * reflected
    const norm = Math.hypot(x, y, z)
    if (norm > 1e-9) {
      ux = x / norm
      uy = y / norm
      uz = z / norm
    }
  }
  uy += lift
  const total = Math.hypot(ux, uy, uz)
  return total > 1e-9 ? [ux / total, uy / total, uz / total] : [0, 1, 0]
}
