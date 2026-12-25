import type { AimRegion } from './aim-region'
import type { KickPlace } from './kick-fight'
import type { KickKind } from './kicks'

/**
 * Which regions of a body each kick takes (owner, 2026-12-22: "socos por região, chutes e todos golpes manuais"). Data only, as `punch-regions.ts`: `createRegionAim` picks the region, an aim at one a kick
 * does not take goes to the nearest it does, and one the leg does not get to from where the bodies stand gives way to the next nearest (`createPlantedKick` says it). From how each kick travels, against
 * the hip's own range (120 degrees up, 40 out):
 *
 * | kick  | goes to                                              | an aim elsewhere                                                    |
 * |-------|------------------------------------------------------|---------------------------------------------------------------------|
 * | front | chest, stomach, ribs, hips, thighs, shins            | head, neck, shoulders: the chest; a foot: its shin                  |
 * | side  | chest, stomach, ribs, hips, thighs, shins            | the same                                                            |
 * | round | chest, stomach, ribs, hips, thighs, shins, from its side | the same (the head is past the hip's range with the foot planted) |
 * | sweep | the shins, low, by the ankle                         | the shin on the side of the aim; the one across from the rear leg when the lead leg does not get to it (past 0.65 m) |
 *
 * From very near (about 0.6 m, place to place) there is no room for the foot before the trunk: a kick at the belly or higher lands on the hips or a thigh.
 */
const TRUNK: readonly AimRegion[] = ['chest', 'stomach', 'ribsL', 'ribsR', 'pelvis']
const LEGS: readonly AimRegion[] = ['thighL', 'thighR', 'shinL', 'shinR']
const STANDING = [...TRUNK, ...LEGS]
/** The regions of a standing body each kick takes; none for the kicks at a body on the floor (`ground-kick.ts`). */
export const KICK_REGIONS: Readonly<Record<KickKind, readonly AimRegion[]>> = {
  front: STANDING,
  side: STANDING,
  round: STANDING,
  sweep: ['shinL', 'shinR'],
  low: [],
  stomp: [],
}

/** Whether a kick comes in from the side of the leg it is thrown with: it lands on the flank of the region, not on its front. */
export const kickFromSide = (kind: KickKind): boolean => kind === 'round' || kind === 'sweep'

/**
 * The reaction a body has to a kick on `region` (`createKickReactionLayer`), of the ones there are: the chest and the hips answer as the trunk and a shin as the thigh of its leg, they have none of their own yet;
 * a leg swept answers as the foot taken from under the body.
 */
export const kickPlaceOnRegion = (kind: KickKind, region: AimRegion): KickPlace => {
  const side = region.endsWith('L') ? 'L' : 'R'
  if (kind === 'sweep') return `foot${side}`
  if (region === 'ribsL' || region === 'ribsR') return region
  return LEGS.includes(region) ? `thigh${side}` : 'trunk'
}
