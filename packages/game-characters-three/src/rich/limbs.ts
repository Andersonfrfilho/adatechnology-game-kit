/**
 * One convention for the sides of a body (spec 027): the character looks to +z, its left is +x and its right is -x. A limb says which side it is on by where it hangs (`s`, the sign of
 * its x: +1 left, -1 right), never by its place in a list. The lists `arms` and `legs` are for going over every limb; the named fields `armL`, `armR`, `legL` and `legR` are for naming one.
 */
export type SideOfBody = 'L' | 'R'

export type LimbPair<Arm, Leg> = {
  readonly armL: Arm
  readonly armR: Arm
  readonly legL: Leg
  readonly legR: Leg
}

const pick = <T extends { readonly s: number }>(limbs: readonly T[], side: SideOfBody): T => {
  const found = limbs.find((limb) => (limb.s > 0 ? 'L' : 'R') === side)
  if (!found) throw new Error(`no limb on the ${side} side`)
  return found
}

/** Gives `target` the four named limbs, not enumerable: the rig is part of what the goldens hash, and the names are handles on limbs it already lists. */
export const withLimbs = <Target extends object, Arm extends { readonly s: number }, Leg extends { readonly s: number }>(target: Target, arms: readonly Arm[], legs: readonly Leg[]): Target & LimbPair<Arm, Leg> =>
  Object.defineProperties(target, {
    armL: { value: pick(arms, 'L') },
    armR: { value: pick(arms, 'R') },
    legL: { value: pick(legs, 'L') },
    legR: { value: pick(legs, 'R') },
  }) as Target & LimbPair<Arm, Leg>
