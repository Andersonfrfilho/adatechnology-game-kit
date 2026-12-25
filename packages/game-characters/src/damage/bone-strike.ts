import { energyAfterFlesh } from './bullet-wound'
import type { BulletRound } from './bullet-wound'

/** The long bones of the limbs, which a bullet can break in two. */
export type LongBone = 'femur' | 'tibia' | 'humerus' | 'forearm'

/** How thick each shaft is, metres of radius: about half the midshaft breadth of an adult's bone (the forearm: radius and ulna side by side, taken as one). */
export const BONE_RADIUS: Readonly<Record<LongBone, number>> = { femur: 0.0135, tibia: 0.0125, humerus: 0.011, forearm: 0.0145 }

/** `chipped`: grazed or drilled, the bone still carries. `broken`: in two, inside the limb. `open`: in pieces, and the ends come out through the exit wound. */
export type BoneBreak = 'chipped' | 'broken' | 'open'
export type BoneStrike = { readonly bone: LongBone; readonly grade: BoneBreak; /** What the bullet had when it met the bone, joules. */ readonly energy: number }

/**
 * Joules at the bone from which a femur breaks and from which its ends are driven out through the skin; a thinner shaft takes less, in proportion. The order is the one the wound
 * literature gives (service pistols break a long bone inside the limb; magnums, slugs and rifles shatter it and tear the exit open); the two limits themselves are our estimate.
 */
export const BONE_LIMITS = { breaks: 120, opens: 560 } as const

/** What a round does to the bone of a limb: `miss` is how far its line passes from the shaft's middle and `before` how much flesh it crosses first, metres. Null: it goes by the bone. */
export const boneStrikeOf = ({ bone, miss, before, round }: { readonly bone: LongBone; readonly miss: number; readonly before: number; readonly round: BulletRound }): BoneStrike | null => {
  const radius = BONE_RADIUS[bone]
  if (miss > radius + round.calibre / 2) return null
  const energy = energyAfterFlesh(round, before)
  // a round through the edge of the shaft leaves less in it than one through its middle
  const share = Math.sqrt(Math.max(0, 1 - (miss / (radius + round.calibre / 2)) ** 2))
  const scale = radius / BONE_RADIUS.femur
  const grade = energy * share >= BONE_LIMITS.opens * scale ? 'open' : energy * share >= BONE_LIMITS.breaks * scale ? 'broken' : 'chipped'
  return { bone, grade, energy }
}
