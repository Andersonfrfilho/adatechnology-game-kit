import type { AimRegion } from './aim-region'
import type { BodyBlowPlace } from './body-blows'

/**
 * Which regions of a body each punch takes, and what a body that takes one there answers with (owner, 2026-12-22: the blows go to the region the aim points at, "é por região mesmo"). Data only: the
 * region is picked by `createRegionAim`, which gives an aim at a region a blow does not take to the nearest one it does. All CHOSEN, from how each punch travels:
 * - the jab and the cross go straight ahead: anything in front between the head and the belly, either side;
 * - the hook comes round from its own side: the jaw, the neck, the shoulder and the ribs on the side that faces the fist, never the middle of the chest or the far side;
 * - the uppercut rises: the chin, the belly, and the ribs on the fist's side (a shovel hook); a chest or a shoulder is not met from below.
 * No punch thrown standing goes under the belly: the hips and the legs ask the body to stoop first (`PUNCH_STOOP_REGIONS`; the owner: "mirei em baixo e não abaixamos para acertar lá").
 * The forearms and the hands are no target either: they are the guard, which stops a blow on its own (`strikeGuardPointOf`, `lowBlockPointOf`).
 */

/** A region as a fist finds it: `near` is the side of the body that faces the fist. */
export type PunchPlace = 'head' | 'neck' | 'chest' | 'stomach' | 'nearRibs' | 'farRibs' | 'nearArm' | 'farArm'

const STRAIGHT: readonly PunchPlace[] = ['head', 'neck', 'chest', 'stomach', 'nearRibs', 'farRibs', 'nearArm', 'farArm']
export const PUNCH_PLACES: Readonly<Record<string, readonly PunchPlace[]>> = {
  jab: STRAIGHT,
  punch_right: STRAIGHT,
  hook: ['head', 'neck', 'nearRibs', 'nearArm'],
  uppercut: ['head', 'stomach', 'nearRibs'],
}

/** The regions a punch only gets to with the body stooped (the knee is the top of the shin). A body that cannot get that low from where it stands takes the nearest region of `PUNCH_PLACES`. */
export const PUNCH_STOOP_REGIONS: readonly AimRegion[] = ['pelvis', 'thighL', 'thighR', 'shinL', 'shinR']

const regionOf = (place: PunchPlace, side: number): AimRegion => {
  const near = side >= 0 ? 'L' : 'R'
  const far = side >= 0 ? 'R' : 'L'
  if (place === 'nearRibs') return `ribs${near}`
  if (place === 'farRibs') return `ribs${far}`
  if (place === 'nearArm') return `upperArm${near}`
  if (place === 'farArm') return `upperArm${far}`
  return place
}

/** The regions punch `strike` takes on a body whose side `side` (+1 its left, -1 its right) faces the fist; null for a blow that is not a punch (the shove, a kick). */
export const punchRegionsOf = (strike: string, side: number): readonly AimRegion[] | null => PUNCH_PLACES[strike]?.map((place) => regionOf(place, side)) ?? null

/**
 * What a body answers a punch to each region with, of the reactions there are: the head's (`head`: the duel's staging), the chest's flinch, or the fold of a body blow. A neck answers as the head, a
 * shoulder as the chest and the hips as the belly: they have no reaction of their own yet. A thigh or a shin gives as under a kick (`leg`).
 */
export type PunchAnswer = 'head' | 'chest' | 'leg' | BodyBlowPlace
export const punchAnswerOf = (region: AimRegion): PunchAnswer => {
  if (region === 'head' || region === 'neck') return 'head'
  if (region === 'ribsL' || region === 'ribsR' || region === 'stomach') return region
  if (region.startsWith('thigh') || region.startsWith('shin')) return 'leg'
  return region === 'chest' || region.startsWith('upperArm') ? 'chest' : 'stomach'
}
