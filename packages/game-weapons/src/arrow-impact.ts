import type { Vec3 } from '@adatechnology/game-contracts'

import shaftsJson from './data/arrow-shafts.json'

/**
 * What an arrow (or a bolt) that strikes something is left as, decided by the physics of the blow (owner, 2026-12-08: arrows that do not break are picked up again):
 *
 * - The stuff struck resists the point with a force (`arrowResistance`): the energy the round's own table says it spends per metre of that stuff. Soft stuff (wood, earth, flesh,
 *   foam) gives way under a small force and lets the point in; hard stuff (stone, concrete, metal) barely does.
 * - The shaft carries that force along its wall up to the stress its stuff gives at (`ArrowShaftDef.crushMPa` over the section). While the stuff gives way first the shaft is not
 *   hurt: the point goes in as deep as the energy across the face takes it (`E cos²θ` over the force) and the arrow is `lodged` when the point is seated, or `glanced` off intact.
 * - Stuff harder than the shaft stops the point dead and the shaft takes the blow across the face itself: a column this slender buckles at a few hundred newtons (Euler, π²EI/L²),
 *   so the blow goes into bending it into a bow. It stores up to `EI·ε²·L/D²` (the half-sine bow whose outer fibre reaches the stuff's failure strain ε = crush stress / E) and
 *   springs off `glanced`. Past that a brittle shaft (carbon, wood) is `broken`; a ductile one (aluminium) folds at a plastic hinge (the energy left over its plastic moment): a kink
 *   it can be straightened from is `bent`, past `foldDeg` it is `broken`.
 * - A broken shaft goes at its middle (the first buckling mode of a column held at both ends bows there), and the point comes off with the front when the force passed the bond of
 *   its glued insert.
 *
 * Engine-agnostic and allocation-light: one result per strike.
 */

/** How a shaft's stuff fails: a brittle one snaps, a ductile one bends first. */
export type ArrowShaftBehaviour = 'brittle' | 'ductile'

/** A shaft as its maker publishes it (`src/data/arrow-shafts.json`). */
export interface ArrowShaftDef {
  readonly id: string
  readonly label: string
  /** The calibres (`CaliberDef.id`) whose rounds are this shaft. */
  readonly calibers: readonly string[]
  readonly stuff: 'carbon' | 'aluminium' | 'wood'
  readonly behaviour: ArrowShaftBehaviour
  /** Outside diameter, mm. */
  readonly outerMm: number
  /** Inside diameter, mm (0 for a solid wooden shaft). */
  readonly innerMm: number
  /** Length of the shaft, metres. */
  readonly lengthM: number
  /** Static spine: inches of deflection under 1.94 lb at the middle of a 28 in span (ATA); absent for wood, sold by pounds. */
  readonly spineIn?: number
  /** Modulus of elasticity along the shaft, GPa. */
  readonly elasticGPa: number
  /** Axial stress the wall gives at, MPa (laminate compressive strength, alloy yield, wood crushing strength). */
  readonly crushMPa: number
  /** Length of the point, mm: the point is seated (it holds) once it is in this deep. */
  readonly pointLengthMm: number
  /** The point's glued seat: length (mm) and the shear strength of the glue (MPa). */
  readonly insert: { readonly lengthMm: number; readonly bondMPa: number }
  /** Ductile shafts: the kink (degrees) past which it cannot be straightened. */
  readonly foldDeg?: number
  /** Ductile shafts: share of the kink a bent arrow's flight is thrown off by. */
  readonly kinkSpread?: number
  readonly basis: 'published' | 'estimated'
  readonly sources: readonly string[]
}

export const ARROW_SHAFTS: readonly ArrowShaftDef[] = (shaftsJson as unknown as { shafts: ArrowShaftDef[] }).shafts

const SHAFT_BY_ID: ReadonlyMap<string, ArrowShaftDef> = new Map(ARROW_SHAFTS.map((shaft) => [shaft.id, shaft]))
const SHAFT_BY_CALIBER: ReadonlyMap<string, ArrowShaftDef> = new Map(ARROW_SHAFTS.flatMap((shaft) => shaft.calibers.map((caliber) => [caliber, shaft] as const)))

export const arrowShaft = (id: string): ArrowShaftDef | undefined => SHAFT_BY_ID.get(id)
/** The shaft of a calibre's rounds; undefined for a calibre that is no arrow or bolt. */
export const arrowShaftOfCaliber = (caliberId: string): ArrowShaftDef | undefined => SHAFT_BY_CALIBER.get(caliberId)

/** Section of the wall, m². */
export const shaftArea = (shaft: ArrowShaftDef): number => (Math.PI / 4) * (shaft.outerMm ** 2 - shaft.innerMm ** 2) * 1e-6
/** Second moment of the section, m⁴. */
export const shaftSecondMoment = (shaft: ArrowShaftDef): number => (Math.PI / 64) * (shaft.outerMm ** 4 - shaft.innerMm ** 4) * 1e-12
/** Plastic section modulus of the tube (or rod), m³: its plastic moment is this times the yield. */
const shaftPlasticModulus = (shaft: ArrowShaftDef): number => ((shaft.outerMm ** 3 - shaft.innerMm ** 3) / 6) * 1e-9

const SPINE_LOAD_N = 1.94 * 4.4482216
const SPINE_SPAN_M = 28 * 0.0254
/** The static spine (inches) a shaft of this section and modulus shows: δ = F L³ / 48 E I. */
export const spineOf = (shaft: ArrowShaftDef): number => (SPINE_LOAD_N * SPINE_SPAN_M ** 3) / (48 * shaft.elasticGPa * 1e9 * shaftSecondMoment(shaft)) / 0.0254

/** The struck stuff as the arrow needs it: `MaterialDef` of game-destruction fits it. */
export interface ArrowTargetMaterial {
  readonly id: string
  /** Joules a projectile spends per mm of it (`MaterialDef.penetration`). */
  readonly penetration: number
  readonly penetrationClass?: string | undefined
  readonly penetrationScale?: number | undefined
}

export interface ArrowResistanceInput {
  /** Mm of each reference stuff the round goes through at `energy` (`Shot.penetration`, the ammo table). */
  readonly table?: Readonly<Record<string, number>> | undefined
  /** The energy the table is measured at (`Shot.energy`, the muzzle), J. */
  readonly energy: number
  readonly material: ArrowTargetMaterial
  /**
   * The stuff the round's `wood` entry is measured on (the reference wood, `wood_hard`): stuff with no entry of its own in the table (earth, flesh, foam, plastic) is measured
   * against it by its `penetration`, as a point cutting soft stuff. Absent, such stuff resists with its `penetration` as a bullet meets it.
   */
  readonly softReference?: ArrowTargetMaterial | undefined
}

/** The force (N) the struck stuff resists the point with while it gives way: the energy the round spends per metre of it. */
export function arrowResistance(input: ArrowResistanceInput): number {
  const { table, energy, material } = input
  const mm = table?.[material.penetrationClass ?? material.id] ?? table?.[material.id]
  if (mm !== undefined && mm > 0) return energy / ((mm * (material.penetrationScale ?? 1)) / 1000)
  const reference = input.softReference
  const woodMm = table?.['wood']
  if (reference && woodMm !== undefined && woodMm > 0 && reference.penetration > 0) {
    const woodForce = energy / ((woodMm * (reference.penetrationScale ?? 1)) / 1000)
    return material.penetration * (woodForce / reference.penetration)
  }
  return material.penetration * 1000
}

export type ArrowOutcome = 'lodged' | 'glanced' | 'bent' | 'broken'

export interface ArrowImpactInput {
  readonly shaft: ArrowShaftDef
  /** The round's mass, kg. */
  readonly mass: number
  /** Speed at the strike, m/s. */
  readonly speed: number
  /** Unit direction of travel. */
  readonly direction: Vec3
  /** Unit normal of the struck face, outward (toward where the arrow came from). */
  readonly normal: Vec3
  /** What the stuff resists the point with (`arrowResistance`), N. */
  readonly resistance: number
}

export interface ArrowImpact {
  readonly outcome: ArrowOutcome
  /** How deep the point went (m): the lodged arrow's depth, 0 when it did not go in. */
  readonly depth: number
  /** Kink of a bent or folded shaft, radians (0 for the others). */
  readonly kink: number
  /** Extra half-angle (degrees) a bent arrow's flight is thrown off by. */
  readonly spreadDeg: number
  /** The point came off (a broken shaft, the blow past its glued seat). */
  readonly tipOff: boolean
  /** Where a broken shaft goes, as a share of its length from the point. */
  readonly breakAt: number
  /** The energy of the blow across the face, J. */
  readonly normalEnergy: number
  /** Velocity (m/s) it leaves the face with (glanced, bent and broken pieces); zeros for a lodged one. */
  readonly rebound: Vec3
}

/**
 * Restitution of a shaft off a face that does not give: the share of the speed across the face it springs back with (an arrow's vibration and the nock and fletching take the rest).
 * Estimated from the 0.2–0.4 a fletched arrow bounces off a steel plate with.
 */
const ARROW_RESTITUTION = 0.3
/** Sliding friction of a shaft on the face it glances along (wood or carbon on stone, ~0.3). */
const ARROW_FRICTION = 0.3

/** How a strike leaves the arrow: lodged, glanced off intact, bent or broken, with the depth, the kink and the speed it leaves the face with. */
export function arrowImpact(input: ArrowImpactInput): ArrowImpact {
  const { shaft, mass, speed, direction: d, normal: n, resistance } = input
  const energy = 0.5 * mass * speed * speed
  const cos = Math.max(0, -(d[0] * n[0] + d[1] * n[1] + d[2] * n[2]))
  const normalEnergy = energy * cos * cos
  const area = shaftArea(shaft)
  const capacity = shaft.crushMPa * 1e6 * area
  // the bending energy of the buckled shaft when its outer fibre reaches the failure strain
  const strain = shaft.crushMPa / (shaft.elasticGPa * 1000)
  const elastic = (shaft.elasticGPa * 1e9 * shaftSecondMoment(shaft) * strain * strain * shaft.lengthM) / (shaft.outerMm / 1000) ** 2
  const vn = speed * cos
  const rebound = (e: number): Vec3 => {
    // the speed along the face, less what friction takes during the blow; across it, the spring back
    const tx = d[0] * speed + n[0] * vn
    const ty = d[1] * speed + n[1] * vn
    const tz = d[2] * speed + n[2] * vn
    const along = Math.hypot(tx, ty, tz)
    const keep = along > 1e-9 ? Math.max(0, along - ARROW_FRICTION * (1 + e) * vn) / along : 0
    return [tx * keep + n[0] * vn * e, ty * keep + n[1] * vn * e, tz * keep + n[2] * vn * e]
  }
  const result = (outcome: ArrowOutcome, extra: Partial<ArrowImpact>): ArrowImpact => ({ outcome, depth: 0, kink: 0, spreadDeg: 0, tipOff: false, breakAt: 0, normalEnergy, rebound: [0, 0, 0], ...extra })

  if (resistance < capacity) {
    // the stuff gives way first: the point goes in as far as the blow across the face takes it, the shaft unhurt
    const depth = normalEnergy / Math.max(1e-6, resistance)
    if (depth >= shaft.pointLengthMm / 1000) return result('lodged', { depth })
    return result('glanced', { depth, rebound: rebound(0) })
  }
  // the stuff is harder than the shaft: the shaft takes the blow itself
  if (normalEnergy <= elastic) return result('glanced', { rebound: rebound(ARROW_RESTITUTION) })
  const tipOff = resistance > shaft.insert.bondMPa * 1e6 * Math.PI * (Math.max(shaft.innerMm, shaft.outerMm * 0.6) / 1000) * (shaft.insert.lengthMm / 1000)
  if (shaft.behaviour === 'ductile' && shaft.foldDeg !== undefined) {
    const kink = (normalEnergy - elastic) / (shaft.crushMPa * 1e6 * shaftPlasticModulus(shaft))
    if (kink < (shaft.foldDeg * Math.PI) / 180) return result('bent', { kink, spreadDeg: (kink * (shaft.kinkSpread ?? 0.5) * 180) / Math.PI, rebound: rebound(0) })
    return result('broken', { kink, tipOff, breakAt: 0.5, rebound: rebound(0) })
  }
  return result('broken', { tipOff, breakAt: 0.5, rebound: rebound(0) })
}
