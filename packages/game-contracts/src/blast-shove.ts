import { blastDirection, bodyImpulse, chargeOnGround, DEFAULT_BLAST_IMPULSE, groundBurstTnt, restingVelocity } from './blast-impulse'
import type { Vec3 } from './destruction'

/**
 * The numbers of the shove a blast gives to a body that moves (a loose item, a piece of furniture, a person): all of them a game value, with a default that reads well in a room,
 * not a physical table. A host reads them once and lends them to the modules that move their own bodies (`ModuleHost.blastShove`).
 */
export interface BlastShoveOptions {
  /**
   * The share of the blast energy that reaches a body as motion: the speed at the centre is `sqrt(2 * energy * coupling / mass)`, before the falloff (default 0.02).
   */
  readonly coupling?: number
  /** Fastest a body is thrown, in m/s, at the centre of the blast (default 20). */
  readonly maxSpeed?: number
  /** How much of the push goes up: the direction is `(wave, lift)` normalised from the direction of the wave (`blastDirection`) (default 0.3). */
  readonly lift?: number
  /** The share of the wave the ground under a target sends back up (`BlastImpulseOptions.groundReflection`, default the same 0.8). */
  readonly groundReflection?: number
  /** How much of the surface-burst gain a target with a `ground` takes (`BlastImpulseOptions.groundBurst`, default the same 1; 0 is the free-air push). */
  readonly groundBurst?: number
  /** Below this speed (m/s) nothing moves: a heavy thing far from a small blast stays where it is (default 0.3). */
  readonly minSpeed?: number
  /** Exponent of the falloff `(1 - distance / radius) ^ power`, the same as the damage of the destruction world (default 2). */
  readonly falloffPower?: number
}

/** The defaults of `BlastShoveOptions`. */
export const DEFAULT_BLAST_SHOVE: Readonly<Required<BlastShoveOptions>> = {
  coupling: 0.02,
  maxSpeed: 20,
  lift: 0.3,
  groundReflection: DEFAULT_BLAST_IMPULSE.groundReflection,
  groundBurst: DEFAULT_BLAST_IMPULSE.groundBurst,
  minSpeed: 0.3,
  falloffPower: 2,
}

/** A blast as the shove reads it: where, how much energy (J) and how far it reaches (m). `reach` (0..1) is the share that got through what stood in the way. */
export interface BlastSource {
  readonly point: Vec3
  readonly energy: number
  readonly radius: number
  readonly reach?: number
  /**
   * Kilograms of TNT equivalent of the charge. With it a body is pushed by the blast wave itself (`blast-impulse`), and the shove of loose items keeps this module's rule; without it the body
   * takes the charge from `energy` by `BlastImpulseOptions.tntPerJoule`.
   */
  readonly tnt?: number
  /** Inside this radius (metres) the blast is lethal: a body there that the blast reaches (not behind cover) goes down, wounded, wherever the wave pushed it. */
  readonly lethalRadius?: number
}

/** What a blast does to one body: how fast it leaves (m/s), the unit direction it leaves in, and how far from the centre it was. */
export interface BlastShove {
  readonly speed: number
  readonly direction: Vec3
  readonly distance: number
  /** The falloff applied, 0..1. */
  readonly falloff: number
}

const clampShare = (share: number): number => Math.min(1, Math.max(0, share))

/**
 * The shove a blast gives to a body of `mass` kg whose centre is at `position`: away from the centre, lifted a little, with the speed
 * `sqrt(reach) * min(maxSpeed, sqrt(2 * energy * coupling / mass)) * (1 - distance / radius) ^ 2`. Undefined when the body is outside the radius or the speed is under `minSpeed`.
 * A target that says its `area` (m2 it shows the wave) is pushed by the blast wave itself instead (`bodyImpulse`: Kinney-Graham impulse of the charge `blast.tnt`, or of `energy` by
 * `tntPerJoule`, reflected on that area, divided by the mass): a 2 kg shovel 0.8 m from a hand grenade gets a few m/s, not the cap. `maxSpeed` still caps it (a light thing next to the charge would otherwise tunnel through what stands in its way); `coupling` and `falloffPower` do not apply.
 * The direction is the wave's (`blastDirection`). A target that rests on something says its `ground`, the height of the surface under it (the terrain, a floor, a table top): that
 * surface's reflected wave joins the direct one, a charge under it is read at its surface (`chargeOnGround`), and what of the push goes down the surface takes
 * (`restingVelocity`), as for a body (`knockOf`); `speed` and `direction` are then those of what is left. Without `ground` (a thing in the air, or a host that does not know) the
 * direction is the direct ray, as it was before the ground was read.
 * The same rule moves the loose items and furniture of the test room and the people of the characters module, so a game that tunes the options tunes all of them.
 */
export function blastShove(
  blast: BlastSource,
  target: { readonly position: Vec3; readonly mass: number; readonly area?: number; readonly ground?: number },
  options: BlastShoveOptions = {},
): BlastShove | undefined {
  const o = { ...DEFAULT_BLAST_SHOVE, ...options }
  const point = chargeOnGround(blast.point, target.ground)
  const dx = target.position[0] - point[0]
  const dy = target.position[1] - point[1]
  const dz = target.position[2] - point[2]
  const distance = Math.hypot(dx, dy, dz)
  if (!(blast.radius > 0) || distance > blast.radius) return undefined
  const falloff = (1 - distance / blast.radius) ** o.falloffPower
  const mass = Math.max(target.mass, 0.05)
  // cover takes its share off the push itself, past the cap too: a light thing behind a cupboard is not thrown as fast as one in the open
  const reach = clampShare(blast.reach ?? 1)
  const speed =
    target.area !== undefined
      ? Math.min(o.maxSpeed, (bodyImpulse(groundBurstTnt(blast.tnt ?? blast.energy * DEFAULT_BLAST_IMPULSE.tntPerJoule, point, target.position, target.ground, o.groundReflection, o.groundBurst), distance) * target.area * reach) / mass)
      : Math.sqrt(reach) * Math.min(o.maxSpeed, Math.sqrt((2 * blast.energy * o.coupling) / mass)) * falloff
  if (!(speed >= o.minSpeed)) return undefined
  const direction = blastDirection(blast.tnt ?? blast.energy * DEFAULT_BLAST_IMPULSE.tntPerJoule, point, target.position, target.ground, o.lift, o.groundReflection)
  if (target.ground === undefined) return { speed, direction, distance, falloff }
  // resting on its ground: the share that goes down goes into it (and in contact the wave's direction is shorter than 1: `blastDirection`)
  const kept = restingVelocity(direction, speed)
  const left = Math.hypot(kept[0], kept[1], kept[2])
  if (!(left >= o.minSpeed)) return undefined
  return { speed: left, direction: [kept[0] / left, kept[1] / left, kept[2] / left], distance, falloff }
}
