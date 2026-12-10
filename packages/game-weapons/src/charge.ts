/**
 * Hold to charge (owner, 2026-12-08): the longer a throw or a bow is held, the stronger and farther it goes, up to a cap, and release lets it go.
 *
 * The muscles that wind up a throw or draw a bow give about a steady power: the work they put in grows with the time held until the arm is all the way back (a throw's wind-up) or the
 * string at full draw (a bow), then stops growing. A tap is a flick of the wrist and the forearm (`flickShare` of the full work). A throw's work goes into the thing thrown and the hand
 * and forearm that move with it (`throwSpeedOf`); a bow's into the string, whose stored energy the arrow takes (its share of the calibre's full-draw energy).
 *
 * A blade thrown end over end turns with the hand that let it go: its spin is its speed over the arm's length, so the turns it makes before it meets something depend on the distance alone,
 * as a thrower knows (one turn of a throwing axe at about 4 m). It bites into what it meets when its edge or point leads and it has the energy to sink deep enough to hold its weight.
 */

import type { BowDraw } from './bow-types'

/** A wind-up: seconds to the full charge, the work at full charge (J) and the share a tap gives. */
export interface ChargeRule {
  readonly fullSeconds: number
  readonly flickShare: number
}

/**
 * A throw. An adult's overarm throw puts about 200 J into the thing and the moving hand and forearm (a 145 g ball at about 25 m/s with the hand behind it); the wind-up from the hip
 * to behind the shoulder takes about 0.9 s held at a steady push; the forearm and hand (2.2 % of 75 kg, about 1.6 kg) move with what they throw; the arm is 0.65 m long to the hand.
 */
export const THROW_CHARGE = { fullSeconds: 0.9, flickShare: 0.2, workJ: 200, handMassKg: 1.6, armLength: 0.65 } as const satisfies ChargeRule & Record<string, number>

/** A bow drawn by hand: about a second to full draw at a steady pull; loosed at once it carries a tenth of the full draw's energy. */
export const BOW_CHARGE = { fullSeconds: 1, flickShare: 0.1 } as const satisfies ChargeRule

/** The force (N) the arm holds back at full draw: the draw weight less what the cams let off; 0 for a weapon without a bow's draw. */
export const bowHoldingN = (draw: BowDraw | undefined): number => (draw ? draw.peakN * (1 - draw.letOff) : 0)

/** The speed (m/s) a round of `grams` leaves `draw` with at full draw: the energy the draw stored that the round takes (`BowDraw.storage`, `BowDraw.efficiency`). */
export const bowLaunchSpeed = (draw: BowDraw, grams: number): number => Math.sqrt((2 * draw.peakN * draw.strokeM * draw.storage * draw.efficiency) / (grams / 1000))

/** The share of the full charge (0..1) after holding for `heldSeconds`: `flickShare` at once, growing with the time held, capped at 1. */
export const chargeShareOf = (heldSeconds: number, rule: ChargeRule): number => {
  const k = Math.max(0, Math.min(1, heldSeconds / rule.fullSeconds))
  return rule.flickShare + (1 - rule.flickShare) * k
}

/** The speed (m/s) a thing of `massKg` leaves the hand with after a wind-up held `heldSeconds`: the work of the charge shared with the hand and forearm that move with it. */
export const throwSpeedOf = (massKg: number, heldSeconds: number, rule: typeof THROW_CHARGE = THROW_CHARGE): number =>
  Math.sqrt((2 * rule.workJ * chargeShareOf(heldSeconds, rule)) / (Math.max(0, massKg) + rule.handMassKg))

/**
 * A bow loosed after drawing `heldSeconds`: the share of the full draw's energy the arrow takes and the share of its speed (the square root: the arrow's mass does not change).
 * The string stores the work of the pull, so the energy grows with the time held up to full draw. A tired arm that let the string creep forward to `kept` of the full draw
 * loses the energy of the draw it gave back: a limb is a spring, its energy goes with the square of the draw.
 */
export const bowShotOf = (heldSeconds: number, rule: ChargeRule = BOW_CHARGE, kept = 1): { readonly energy: number; readonly speed: number } => {
  const energy = chargeShareOf(heldSeconds, rule) * Math.max(0, Math.min(1, kept)) ** 2
  return { energy, speed: Math.sqrt(energy) }
}

/** The spin (rad/s) of a blade thrown at `speed`: it turns with the hand that let it go, about the shoulder. */
export const thrownSpinOf = (speed: number, rule: typeof THROW_CHARGE = THROW_CHARGE): number => speed / rule.armLength

/**
 * How a thrown blade bites: it leads with its edge or point within `leadCone` (rad) of the way it goes (it left the hand edge first), it meets something a blade cuts (the material's
 * `damageScale.slash` at least `cutFrom`: wood, cloth, leather, flesh; never steel, stone or concrete) and it sinks at least `holdDepthMm` into it (the energy over the material's
 * `penetration`, times how readily it is cut): half a centimetre of a blade in wood holds its weight.
 */
export const BLADE_BITE = { leadCone: Math.PI / 3, holdDepthMm: 5, cutFrom: 1 } as const

export interface BladeBiteParams {
  /** Metres flown from the hand: the blade has turned `distance / armLength` radians since it left edge first. */
  readonly distance: number
  /** Millimetres its leading point or edge goes into the stuff with the energy it meets it with (`contactDepthMm` of game-destruction, by its `MeleeGrip.contact`). */
  readonly depthMm: number
  /** How readily a blade cuts it (`MaterialDef.damageScale.slash`); absent: a blade does not cut it. */
  readonly slash?: number | undefined
}

/** Whether a blade thrown end over end bites into what it meets (it lodges there) or turns away from it (it bounces): its edge leads, the stuff is cut by a blade and it sinks deep enough. */
export const thrownBladeBites = (params: BladeBiteParams, rule: typeof THROW_CHARGE = THROW_CHARGE, bite: typeof BLADE_BITE = BLADE_BITE): boolean => {
  const turned = params.distance / rule.armLength
  const off = Math.abs(Math.atan2(Math.sin(turned), Math.cos(turned)))
  const slash = params.slash ?? 0
  if (off > bite.leadCone || slash < bite.cutFrom) return false
  return params.depthMm >= bite.holdDepthMm
}
