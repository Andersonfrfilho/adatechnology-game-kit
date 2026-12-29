import { TORN_SIZE } from './store'
import type { CrowdStore } from './store'
import { MISSING } from './types'
import type { LimbHit, LimbSegment, Region } from './types'

/**
 * How a limb of the dead comes apart: whole, wounded, broken (it hangs, it holds nothing), shredded and off. Two sums run side by side, because two things happen to it: its bone gives
 * (`breaks`, against the points of the segment, `pack.segments`) and its flesh is torn away (`tears`, against `TORN_OFF`). An edge parts a limb without breaking it first, a club breaks it
 * and never parts it, a round does both, the bone long before the flesh.
 * Each limb wears in three pieces (`LimbSegment`), each on its own: rounds in a foot take the foot off and leave the thigh whole.
 *
 * Design values, fitted to the table of hits the owner of the kit approved (2026-12-26), for a body of some days: a .380 breaks an arm in 4 and takes it off in 10, a 9 mm in 3 and 8, a
 * .357 in 3 and 6, a .50 in 2 and 3, a 5.56 in 2 and 4; a leg takes one or two more.
 */
const ROUND = { breaks: 17, joules: 270, grows: 0.37, tearsFrom: 6, tearsPerJoule: 0.015 } as const
/** Past this speed (m/s) a round does not only bore: the bone near its way shatters too. */
const SHATTERS = { above: 600, times: 1.15 } as const
/** An edge under `from` joules (a knife) opens a limb and never parts it. */
const EDGE = { from: 55, tearsPerJoule: 0.325 } as const
/** A club of `joules` or more breaks as much as a club does. */
const CLUB = { breaks: 23, joules: 70 } as const
/** Torn flesh at which a limb is off where it starts, an arm and a leg. */
export const TORN_OFF = { arm: 100, leg: 130 } as const
/**
 * Torn flesh at which a whole side of the chest comes off with its arm. Design value: two shells of buckshot from close by, some twenty pistol rounds all on the same side, five blows of a
 * long blade.
 */
export const SIDE_TORN_OFF = 260
const SIDE_FIRST = 12
/** What the lower pieces of it take, of the whole limb's: a hand and a foot are small bones and little flesh. */
const PIECE = [1, 0.8, 0.5] as const
/** Share of it from which the limb is in shreds. */
export const SHREDDED_FROM = 0.5
/** Share of it from which a cut leg limps. */
const LIMPS_FROM = 0.35

/** `grams` the projectile's, for its speed; `times` how much more it tears than a single bullet of its energy (pellets that go in side by side share one wound). */
export const roundOnLimb = (joules: number, grams: number | undefined, times = 1): LimbHit => {
  const speed = grams ? Math.sqrt((2 * joules) / (grams / 1000)) : 0
  return {
    breaks: ROUND.breaks * (joules / ROUND.joules) ** ROUND.grows * (speed > SHATTERS.above ? SHATTERS.times : 1),
    tears: (ROUND.tearsFrom + ROUND.tearsPerJoule * joules) * times,
  }
}

/** `isHard`: false for a bare hand or a foot, which break no bone. */
export const blowOnLimb = (damage: string, joules: number, isHard = true): LimbHit => {
  if (damage === 'slash' || damage === 'chop') return { breaks: 0, tears: Math.max(0, joules - EDGE.from) * EDGE.tearsPerJoule }
  if (damage === 'blunt' && isHard) return { breaks: CLUB.breaks * Math.min(1, joules / CLUB.joules), tears: 0 }
  return { breaks: 0, tears: 0 }
}

/** What each limb loses, from the whole of it down (`LimbSegment`). */
export const LIMB_CUT_BITS = {
  2: [MISSING.ARM_L, MISSING.FOREARM_L, MISSING.HAND_L],
  3: [MISSING.ARM_R, MISSING.FOREARM_R, MISSING.HAND_R],
  4: [MISSING.LEG_L, MISSING.SHIN_L, MISSING.FOOT_L],
  5: [MISSING.LEG_R, MISSING.SHIN_R, MISSING.FOOT_R],
} as const
const BROKEN_BITS = { 2: MISSING.ARM_L_BROKEN, 3: MISSING.ARM_R_BROKEN, 4: MISSING.LEG_L_BROKEN, 5: MISSING.LEG_R_BROKEN } as const
type LimbRegion = keyof typeof LIMB_CUT_BITS
const isLimb = (region: Region): region is LimbRegion => region >= 2

/** The highest piece of a limb that is gone, with all below it; 3: none is. */
export const cutOfLimb = (missing: number, region: Region): LimbSegment | 3 => {
  if (!isLimb(region)) return 3
  const bits = LIMB_CUT_BITS[region]
  return missing & bits[0] ? 0 : missing & bits[1] ? 1 : missing & bits[2] ? 2 : 3
}

/** How much of the flesh of a piece of a limb of agent `i` is torn away, 0 to 1 (0 for the head and the middle of the trunk). */
export const tornShareOf = (store: CrowdStore, i: number, region: Region, segment: LimbSegment = 0): number =>
  region === 1 ? (segment ? Math.min(1, store.torn[i * TORN_SIZE + SIDE_FIRST + segment - 1]! / SIDE_TORN_OFF) : 0)
  : isLimb(region) ? Math.min(1, store.torn[i * TORN_SIZE + (region - 2) * 3 + segment]! / ((region >= 4 ? TORN_OFF.leg : TORN_OFF.arm) * PIECE[segment])) : 0

/**
 * What a hit on a piece of a limb made of it: nothing new, broken now, or off now with all below it (`null`, `'broken'`, `'off'`). `factor`: how rotten the body is, and what covers the limb.
 * What is off already takes no more: the hit is on what is left above it.
 */
export const hitLimb = (store: CrowdStore, i: number, region: Region, piece: LimbSegment, hit: LimbHit, factor: number): 'broken' | 'off' | null => {
  if (!isLimb(region)) return null
  const cut = cutOfLimb(store.missing[i]!, region)
  if (cut === 0) return null
  const segment = Math.min(piece, cut - 1) as LimbSegment
  const isLeg = region >= 4
  const points = isLeg ? store.legHp : store.armHp
  const at = i * 2 + (region & 1)
  const wasDisabled = points[at]! <= 0
  store.torn[i * TORN_SIZE + (region - 2) * 3 + segment]! += hit.tears * factor
  points[at]! -= hit.breaks * factor
  const share = tornShareOf(store, i, region, segment)
  if (share >= 1) {
    points[at] = Math.min(0, points[at]!)
    store.missing[i] = (store.missing[i]! & ~BROKEN_BITS[region]) | LIMB_CUT_BITS[region][segment]
    return 'off'
  }
  if (isLeg && share >= LIMPS_FROM) store.limp[i] = 1
  if (wasDisabled || points[at]! > 0) return null
  store.missing[i]! |= BROKEN_BITS[region]
  return 'broken'
}

/** What goes with a side of the chest: the side itself and its arm. */
export const CHEST_SIDE_BITS = [MISSING.SIDE_L | MISSING.ARM_L, MISSING.SIDE_R | MISSING.ARM_R] as const

/** Takes a side of the chest (0 left, 1 right) off agent `i`, with what is left of its arm. */
export const loseChestSide = (store: CrowdStore, i: number, side: 0 | 1): void => {
  store.armHp[i * 2 + side] = Math.min(0, store.armHp[i * 2 + side]!)
  store.missing[i] = (store.missing[i]! & ~(side ? MISSING.ARM_R_BROKEN : MISSING.ARM_L_BROKEN)) | CHEST_SIDE_BITS[side]
}

/** A hit on the trunk: true when it took the side it is on off (`piece`: 1 left, 2 right; the middle never comes off). */
export const hitChestSide = (store: CrowdStore, i: number, piece: LimbSegment, hit: LimbHit, factor: number): boolean => {
  if (piece === 0) return false
  const side = (piece - 1) as 0 | 1
  if (store.missing[i]! & (side ? MISSING.SIDE_R : MISSING.SIDE_L)) return false
  store.torn[i * TORN_SIZE + SIDE_FIRST + side]! += hit.tears * factor
  if (tornShareOf(store, i, 1, piece) < 1) return false
  loseChestSide(store, i, side)
  return true
}

/** Takes `amount` of the health of agent `i`: true when it is dead of it. One that only its head ends (`headOnly`, the `limbCombat` trait) is worn down and no more, whatever the harm comes from. */
export const wearDown = (store: CrowdStore, i: number, amount: number, headOnly: boolean): boolean => {
  store.hp[i]! -= amount
  if (headOnly) store.hp[i] = Math.max(1, store.hp[i]!)
  return store.hp[i]! <= 0
}

/** Both eyes: a body without them only hears. */
export const BLINDED = MISSING.EYE_L | MISSING.EYE_R
/** `eyes` as `CrowdHit` has them, as bits of `missing`. */
export const eyeBitsOf = (eyes: number): number => (eyes & 1 ? MISSING.EYE_L : 0) | (eyes & 2 ? MISSING.EYE_R : 0)
/**
 * A body that lost its eyes goes by its ears. Design values: how it seeks a sound (`CrowdTraits.soundSeeker`), how near it still smells whoever keeps quiet (m), and for one eye gone how far off
 * straight ahead it still sees on that side (cosine).
 */
export const EYELESS = { seeks: { arrive: 1, loseChase: 1.5, hitRadius2: 0 }, smells: 1.5, oneEyedCone: 0.94 } as const
/** Of the bodies whose age has already dimmed their sight, how many have lost an eye by now, and both (design values). */
const ROTTED_EYES = { one: 0.5, both: 0.08 } as const
/** The eyes a body comes without, from a draw of its own: the rotten ones lack one, seldom both. */
export const rottedEyes = (draw: number): number => {
  if (draw < ROTTED_EYES.both) return BLINDED
  if (draw >= ROTTED_EYES.both + ROTTED_EYES.one) return 0
  return draw < ROTTED_EYES.both + ROTTED_EYES.one / 2 ? MISSING.EYE_L : MISSING.EYE_R
}
/** Under these joules a round stops in the eye, and an edge opens the face and not the skull. */
export const SKULL_HOLDS = { round: 90, edge: 100 } as const
