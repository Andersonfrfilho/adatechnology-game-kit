/**
 * The one vocabulary of washing the body: where a hand use leaves foam or rinses it (`HandUseSurface` of game-items), the part of the body an object's use washes
 * (`ItemControlsHost.lather`, `rinse`) and the places the body draws foam on. `body` is the whole of what soap goes over in the shower (the forearms, the chest and
 * the belly), so a use that washes the body reaches the avatar's `arms` and `torso`.
 */

/** The places the body draws foam on. */
export const BODY_FOAM_SURFACES = ['hands', 'arms', 'torso', 'hair', 'mouth'] as const
export type BodyFoamSurface = (typeof BODY_FOAM_SURFACES)[number]

/** Where washing leaves foam or rinses it: a place on the body, or the item itself (a toothbrush). */
export const WASH_SURFACES = [...BODY_FOAM_SURFACES, 'brush'] as const
export type WashSurface = (typeof WASH_SURFACES)[number]

/** The part of the body an object's use washes: one place, or the whole `body` the soap goes over in the shower. */
export const BODY_WASH_TARGETS = ['hands', 'hair', 'mouth', 'body'] as const
export type BodyWashTarget = (typeof BODY_WASH_TARGETS)[number]

/** The places each target puts foam on, and rinses it off. */
const REACH: Readonly<Record<BodyWashTarget, readonly BodyFoamSurface[]>> = {
  hands: ['hands'],
  hair: ['hair'],
  mouth: ['mouth'],
  body: ['arms', 'torso'],
}

export const isBodyWashTarget = (target: string): target is BodyWashTarget => (BODY_WASH_TARGETS as readonly string[]).includes(target)

/** The places of the body a wash target reaches. */
export const surfacesOfWashTarget = (target: BodyWashTarget): readonly BodyFoamSurface[] => REACH[target]

/** How much foam each place of the body has, 0..1. */
export type BodyFoamAmounts = Readonly<Record<BodyFoamSurface, number>>

/** The foam each place of the body draws, from the foam on each wash target (the most of the targets that reach it). */
export function bodyFoamOf(foamOn: (target: BodyWashTarget) => number): BodyFoamAmounts {
  const out: Record<BodyFoamSurface, number> = { hands: 0, arms: 0, torso: 0, hair: 0, mouth: 0 }
  for (const target of BODY_WASH_TARGETS) {
    const foam = foamOn(target)
    for (const surface of REACH[target]) out[surface] = Math.max(out[surface], foam)
  }
  return out
}
