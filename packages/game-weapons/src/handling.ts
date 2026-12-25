import { DEFAULT_RULES } from './rules'
import type { WeaponDef } from './types'

/** The gun the motions of the hands were made with: a service 9 mm. */
const MEASURED_WITH = { massKg: 0.7, recoil: 1.63 } as const
/** The arm that carries it, kg: 5 % of a body of 75 kg (Winter, "Biomechanics and Motor Control of Human Movement", table 4.1). */
const ARM_KG = 3.75

/** How a gun handles for what it weighs and fires, 1 being a service 9 mm: `kick` how far a round throws it up and back, `slower` how many times longer the arm takes to bring it out and put it away. */
export type Handling = { readonly kick: number; readonly slower: number }

/**
 * `kick` is the rule's own recoil, so the hands rise as the aim does. `slower`: the same muscles moving the arm with a heavier thing in the hand take the square root of the mass longer over
 * the same way.
 */
export const handlingOf = ({ mass, action }: Pick<WeaponDef, 'mass' | 'action'>): Handling => ({
  kick: action.kind === 'firearm' ? action.recoil[0] / MEASURED_WITH.recoil : 1,
  slower: Math.sqrt((ARM_KG + mass) / (ARM_KG + MEASURED_WITH.massKg)),
})
/** How many times more a gun held by one hand alone climbs. */
export const ONE_HAND_KICK = DEFAULT_RULES.dualWield.recoil
