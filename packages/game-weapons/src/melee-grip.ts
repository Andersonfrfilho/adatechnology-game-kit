/**
 * How a melee weapon is held (owner, 2026-12-08) and what the grip does to its blow. Data in `data/melee-grips.json`: `two` hands (the left low at the base of the handle, the right higher up
 * it), `either` (one by default, both by the player's choice), `one` only; `throwable` blades are thrown end over end. A game passes its own table where it takes this one.
 *
 * The blow of a grip comes from the body that swings it, not from a multiplier: in one hand the weapon turns about the elbow and the wrist (a short lever, a fast joint) with the
 * forearm and the hand behind it; in two hands it turns about the shoulders and the trunk (the arm's whole length added to the lever, a slower joint) with both arms locked behind it.
 * The head meets the target at `topSpeed × (lever + the weapon's centre of percussion)`, carrying the weapon's mass and the share of the arm mass coupled to it at the impact; the
 * swing takes its arc at half that speed on average (it starts from rest). The data's energy (`WeaponAction.energy`) and rate are the weapon's in its default grip: the other grip scales them
 * by the ratio of the two swings, so the data stays the calibration.
 */
import gripsJson from './data/melee-grips.json'
import type { WeaponDef } from './types'

/** `two`: both hands always; `either`: one by default, both by choice; `one`: one hand only. */
export type MeleeHands = 'two' | 'either' | 'one'

export interface MeleeGrip {
  readonly hands: MeleeHands
  /** Thrown end over end (G); it can bite into what it meets (`thrownBladeBites`). */
  readonly throwable?: boolean
  /**
   * What of a throwable blade meets the stuff first, and its size: a knife's point (`thicknessMm` of blade, its edges at `angleDeg`), an axe's edge (`lengthMm` of it meeting the
   * stuff, its bevel at `angleDeg`). How deep it goes is the stuff's (`contactDepthMm` of game-destruction): the energy on that small a face is what sinks it.
   */
  readonly contact?: BladeContact
}

export type BladeContact = { readonly lead: 'point'; readonly thicknessMm: number; readonly angleDeg: number } | { readonly lead: 'edge'; readonly lengthMm: number; readonly angleDeg: number }

export type MeleeGrips = Readonly<Record<string, MeleeGrip>>

export const MELEE_GRIPS: MeleeGrips = (gripsJson as { readonly weapons: MeleeGrips }).weapons

/** The grip of a weapon, or undefined for one the table does not hold (a gun, a tool, the bare hand). */
export const meleeGripOf = (weaponId: string, grips: MeleeGrips = MELEE_GRIPS): MeleeGrip | undefined => grips[weaponId]

/** The hands a weapon is held in unless the player chooses otherwise: 2 for `two`, 1 for `either`, `one` and a weapon not in the table. */
export const defaultMeleeHands = (weaponId: string, grips: MeleeGrips = MELEE_GRIPS): 1 | 2 => (grips[weaponId]?.hands === 'two' ? 2 : 1)

/** Whether the player may hold it in the other number of hands: `two` may be swung in one hand (weaker, faster), `either` in two; `one` never. */
export const canChangeMeleeHands = (weaponId: string, grips: MeleeGrips = MELEE_GRIPS): boolean => {
  const hands = grips[weaponId]?.hands
  return hands === 'two' || hands === 'either'
}

/** One way of swinging: the lever from the joint that turns to the grip (m), that joint's top angular speed (rad/s) and peak torque (N·m), the arm mass coupled behind the weapon (kg) and the arc (rad). */
export interface SwingBody {
  readonly lever: number
  readonly topSpeed: number
  readonly torque: number
  readonly armMassKg: number
  readonly arc: number
}

/**
 * The body that swings, a grown man of 75 kg (Winter, "Biomechanics and Motor Control of Human Movement", table 4.1: forearm 1.6 %, hand 0.6 %, upper arm 2.8 % of the body's mass; forearm
 * and hand 0.36 m to the grip, whole arm 0.62 m). One hand: the elbow and the wrist turn it (elbow extension and wrist flexion top out near 18 rad/s in a chop, about 50 N·m at the elbow),
 * the forearm and the hand behind it, a 90° chop. Two hands: the trunk and both shoulders turn it (trunk rotation tops out near 12 rad/s in a batter's swing; trunk rotation and both
 * shoulders together about 200 N·m), both arms behind it, a 140° swing from over the shoulder. A heavy head does not reach the joint's top speed: the torque over the arc only brings it to
 * `√(2 τ θ / I)`, with I the weapon and the coupled arm at the head's radius.
 * `coupling`: the share of the arm mass that rides behind the head at the impact (a stiff grip; about a fifth for a firm one).
 */
export const SWING_BODY = {
  one: { lever: 0.36, topSpeed: 18, torque: 50, armMassKg: 1.65, arc: Math.PI / 2 },
  two: { lever: 0.62, topSpeed: 12, torque: 200, armMassKg: 7.5, arc: (140 * Math.PI) / 180 },
  coupling: 0.2,
} as const satisfies { readonly one: SwingBody; readonly two: SwingBody; readonly coupling: number }

/** A swing of a weapon in `hands`: the speed of its head at the impact (m/s), the energy it delivers (J) and how long the swing takes (s). */
export interface MeleeSwing {
  readonly headSpeed: number
  readonly energy: number
  readonly seconds: number
}

type SwungDef = Pick<WeaponDef, 'mass' | 'action'>

/** The weapon's reach past the hand (m): the melee action's own, 0.5 m for anything else. */
const reachOf = (def: SwungDef): number => (def.action.kind === 'melee' ? def.action.reach : 0.5)

/** The swing of `def` in one hand or two, from the body that swings it (`SWING_BODY`): the head at the centre of percussion, two thirds of the reach past the hand, as fast as the joint turns or its torque brings it. */
export const meleeSwingOf = (def: SwungDef, hands: 1 | 2, body: typeof SWING_BODY = SWING_BODY): MeleeSwing => {
  const way = hands === 2 ? body.two : body.one
  const radius = way.lever + (2 / 3) * reachOf(def)
  const mass = def.mass + body.coupling * way.armMassKg
  const turn = Math.min(way.topSpeed, Math.sqrt((2 * way.torque * way.arc) / (mass * radius * radius)))
  const headSpeed = turn * radius
  const energy = 0.5 * mass * headSpeed * headSpeed
  return { headSpeed, energy, seconds: (way.arc * radius) / (headSpeed / 2) }
}

/** What holding a weapon in `hands` does to the blow of its data (made for its default grip): the factor on its energy and on the time between blows; 1 and 1 in its own grip. */
export const meleeHandsScale = (def: SwungDef & Pick<WeaponDef, 'id'>, hands: 1 | 2, grips: MeleeGrips = MELEE_GRIPS): { readonly energy: number; readonly seconds: number } => {
  const own = defaultMeleeHands(def.id, grips)
  if (hands === own) return { energy: 1, seconds: 1 }
  const asked = meleeSwingOf(def, hands)
  const base = meleeSwingOf(def, own)
  return { energy: asked.energy / base.energy, seconds: asked.seconds / base.seconds }
}
