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
   * A game tilt added to the vertical of the wave's unit direction (`blastDirection`): the direction is `(wave + (0, lift, 0))` normalised. Default 0: the wave alone, from the charge
   * to the body and off the ground, already lifts a body standing over a charge on the floor and pushes one level with the charge sideways. (Before `blastDirection` the push was the
   * horizontal away plus this lift, default 0.15.)
   */
  readonly lift?: number
  /**
   * The share of a charge's wave the ground sends back up, as the charge of its mirror image under the ground (default 0.8). A game model inspired by the image method of a
   * reflecting plane, with the factor of UFC 3-340-02, "Structures to Resist the Effects of Accidental Explosions" (2008), chapter 2, for a surface burst: 1.8 times the charge on
   * ordinary ground, 2.0 on a rigid surface, so the image holds 0.8 (1.0 rigid).
   */
  readonly groundReflection?: number
  /**
   * How much of the surface-burst gain the push takes, 0..1 (default 1; 0 is the free-air push, as before). `sideOnImpulse` is the free-air fit of Kinney and Graham; a charge
   * on the ground sends its wave into a hemisphere and a body in it takes what a charge of `1 + groundReflection` times (1.8 on ordinary ground) would give in free air
   * (UFC 3-340-02 (2008) chapter 2; Kingery-Bulmash surface curves sit 1.4 to 1.5 times the free-air side-on pressure at 5 m from 1 kg). It fades as the charge rises above the ground
   * (`groundBurstTnt`). The pressure that `blastBodySpeed` reads is then the surface burst's, not the free air's.
   */
  readonly groundBurst?: number
  /** Below this speed (m/s) the body does not move (default 0.3). */
  readonly minSpeed?: number
  /**
   * Kilograms of TNT per joule of the blast `energy`, for a blast that does not say its charge (`BlastSource.tnt`). Default 0.24 / 200000: the arsenal's energy scale, where the M67 (180 g
   * of Composition B, 0.24 kg of TNT) is 200 kJ. It is a game equivalence for blasts without a charge, not a physical constant.
   */
  readonly tntPerJoule?: number
}

export const DEFAULT_BLAST_IMPULSE: Readonly<Required<BlastImpulseOptions>> = { bodyArea: 0.7, lift: 0, groundReflection: 0.8, groundBurst: 1, minSpeed: 0.3, tntPerJoule: 0.24 / 200000 }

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

/** The charge as the ground takes it: a charge under the ground's surface (buried, or its point a hair into the floor) is read at the surface, for its ray and its distance alike. */
export function chargeOnGround(point: Vec3, ground?: number): Vec3 {
  return ground !== undefined && point[1] < ground ? [point[0], ground, point[2]] : point
}

/**
 * The charge, in kg of TNT, a body at `target` takes the push of when the ground is known: `tnt` times `1 + groundReflection * groundBurst * share`, where `share` is the length of
 * the direct ray over the length of the ray from the charge's image under the ground (1 for a charge on the ground, going to 0 as it rises far above it). 1.8 times the charge for a
 * surface burst on ordinary ground: the Kinney-Graham fit is free-air, the hemisphere of a surface burst is not (UFC 3-340-02 chapter 2). Without `ground` it is `tnt`.
 */
export function groundBurstTnt(tnt: number, point: Vec3, target: Vec3, ground?: number, groundReflection = DEFAULT_BLAST_IMPULSE.groundReflection, groundBurst = DEFAULT_BLAST_IMPULSE.groundBurst): number {
  if (ground === undefined || !(tnt > 0) || !(groundReflection > 0) || !(groundBurst > 0)) return tnt
  const charge = chargeOnGround(point, ground)
  const direct = Math.hypot(target[0] - charge[0], target[1] - charge[1], target[2] - charge[2])
  const image = Math.hypot(target[0] - charge[0], target[1] - (2 * ground - charge[1]), target[2] - charge[2])
  const share = image > 1e-9 ? Math.min(1, direct / image) : 1
  return tnt * (1 + groundReflection * groundBurst * share)
}

/**
 * The unit direction the wave of `tnt` kg at `point` pushes a body at `target` over the ground at height `ground` (undefined: no ground is known, the direct wave only, as before
 * the ground was read). A game model inspired by the image method of a reflecting plane: the summed impulse of two waves, each along its own ray and as strong as `bodyImpulse`
 * at its own length, the direct wave from the charge and the wave the ground reflects, from the charge's mirror image under the ground with `groundReflection` of its charge
 * (UFC 3-340-02, chapter 2: a surface burst is 1.8 times its charge on ordinary ground, 2.0 on a rigid one).
 *
 * A charge on the ground and its image are one point: the wave is a hemisphere and pushes along the ray from the charge, so a body standing over it is thrown up and one far
 * away is swept along the ground. A charge level with the chest pushes sideways, lifted only by the weaker wave the ground sends back. A charge above the target pushes it down
 * (a body that stands on something does not go into it: `restingVelocity`). A charge under the ground is read at its surface (`chargeOnGround`).
 *
 * Inside the contact distance (0.3 m, where the fit is held and the body is torn apart anyway) the charge is in the body, not on one side of it: the result goes from the two
 * waves' direction at that distance to the reflected wave's alone at the charge, and it is shorter than 1 there (down to nothing where the two cancel), so a charge passing
 * through the target changes the push with no jump instead of turning it over at once (a charge right in the chest pushes up). With a ground the result changes with no jump as
 * the charge rises or moves; everywhere else it is a unit vector. Callers multiply it by the speed (`knockOf`, `blastShove`).
 *
 * Limit: past the Mach reflection (far from a raised charge, UFC 3-340-02 chapter 2) the reflected wave merges with the direct one into a front that runs along the ground; the
 * model keeps the two rays apart there, so it overstates the lift far from a raised charge (about 10 degrees at 5 m from one at chest height, where the real push is nearer flat).
 * `lift` is a game tilt added on top. Straight on the charge with no ground there is no ray: the push goes up.
 */
export function blastDirection(tnt: number, point: Vec3, target: Vec3, ground?: number, lift = 0, groundReflection = DEFAULT_BLAST_IMPULSE.groundReflection): Vec3 {
  const charge = chargeOnGround(point, ground)
  const dx = target[0] - charge[0]
  const dy = target[1] - charge[1]
  const dz = target[2] - charge[2]
  const distance = Math.hypot(dx, dy, dz)
  if (ground !== undefined && groundReflection > 0 && tnt > 0) {
    // the image of a charge on (or read at) the ground is itself; the target is over the ground, so the reflected ray always has a length
    const iy = target[1] - (2 * ground - charge[1])
    const length = Math.max(Math.hypot(dx, iy, dz), 1e-6)
    const reflected = bodyImpulse(groundReflection * tnt, length) / length
    let x = dx * reflected
    let y = iy * reflected
    let z = dz * reflected
    if (distance > 1e-9) {
      const direct = bodyImpulse(tnt, distance) / distance
      x += dx * direct
      y += dy * direct
      z += dz * direct
    }
    const norm = Math.hypot(x, y, z)
    let wx = x / norm
    let wy = y / norm
    let wz = z / norm
    if (distance < NEAREST) {
      // in contact the charge is in the body: from the two waves' direction at the contact distance to the reflected wave's alone at the charge, so passing through the
      // target the push shrinks (to nothing where the two cancel) instead of turning over at once
      const share = distance / NEAREST
      wx = share * wx + ((1 - share) * dx) / length
      wy = share * wy + ((1 - share) * iy) / length
      wz = share * wz + ((1 - share) * dz) / length
    }
    const size = Math.hypot(wx, wy, wz)
    if (size <= 1e-9) return [0, 0, 0]
    const fx = wx / size
    const fy = wy / size + lift
    const fz = wz / size
    const tilted = Math.hypot(fx, fy, fz)
    if (tilted <= 1e-9) return [0, 0, 0]
    return [(fx / tilted) * size, (fy / tilted) * size, (fz / tilted) * size]
  }
  if (distance <= 1e-4) return [0, 1, 0]
  const ux = dx / distance
  const uy = dy / distance + lift
  const uz = dz / distance
  const total = Math.hypot(ux, uy, uz)
  return total > 1e-9 ? [ux / total, uy / total, uz / total] : [0, 1, 0]
}

/**
 * The velocity a push of `speed` along `direction` gives a body that rests on something (the ground, a floor, a table): what goes down goes into its support, which takes it,
 * and the body keeps the rest. A charge above a standing body floors it where it stands (`knockOf` reads `down` from the whole push) instead of driving it into the ground.
 */
export function restingVelocity(direction: Vec3, speed: number): [number, number, number] {
  return [direction[0] * speed, Math.max(0, direction[1]) * speed, direction[2] * speed]
}
