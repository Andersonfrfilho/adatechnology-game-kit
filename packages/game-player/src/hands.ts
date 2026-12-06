/**
 * The hands and the weapon (decision of the owner, 2026-11-24): an interaction of one hand (a small thing picked up, a door, a switch) takes the free hand, the one that does not
 * hold the weapon, and the weapon stays in its hand; one of both hands (a big thing carried, a push, a climb) first puts the weapon away in a slot of the body that takes it
 * (a holster at the hip, a sling or back slot for a long gun) and, with none, lets it fall to the ground. A two-handed weapon (a rifle, a shotgun) leaves no hand free, so any
 * interaction puts it away or drops it. When the interaction ends, what was put away comes back to its hand; what fell stays on the ground.
 * A long gun on its sling (decision of the owner, 2026-11-25) is not put away: it swings onto the sling and hangs on the body (`sling`), and stays there after the interaction until
 * the player brings it back to the hands; with the sling's place taken it goes to the next slot that takes it (`SLOT_FALLBACKS`: the back). It hangs by the sling fitted on it
 * (`HandWeapon.sling`, spec 025 A4): a long gun with no sling has nothing to hang by and drops. Put away on purpose (`planStow`) it is slung across the back.
 * A second weapon of the belt (a pistol or a knife in the other hand, decision of the owner 2026-11-27) is not thrown away when the holster is taken: it is tucked in the
 * belt (`SLOT_FALLBACKS`: hip, then belt) and comes back after, as the holstered one does. Picking something up never drops a weapon the body has a place for.
 * Engine-agnostic: the host says what is in each hand and which slots the body wears; this says which hand acts and what happens to each weapon.
 */

/** `R` the weapon hand, `L` the other one. */
export type BodyHand = 'R' | 'L'

/** A weapon in a hand: `hands` it takes (0 the bare hand, 1, 2) and the slot of the body that takes it (`hip`, `back`...), null when none does. */
export interface HandWeapon {
  readonly id: string
  readonly hands: 0 | 1 | 2
  readonly slot: string | null
  /** A sling is fitted on it: a weapon whose slot is `SLING_SLOT` hangs by it, and with none goes to no place of the body. */
  readonly sling?: boolean
}

export interface HandsRules {
  /** A thing up to `maxKg` whose longest side is up to `maxLength` metres goes in one hand; anything bigger or heavier takes both. */
  readonly oneHand: { readonly maxKg: number; readonly maxLength: number }
  /**
   * A thing with a carry handle (a bucket of water, a jerrycan, a toolbox) hangs from one hand by it up to `maxKg`, whatever its size. Optional, so rules written
   * before it keep working: without it the default (`HANDS_BY_HANDLE`) holds.
   */
  readonly byHandle?: { readonly maxKg: number }
}

/** How much a hand carries by a handle when the rules say nothing of it: a 20 L jerrycan full, a bucket of water. */
export const HANDS_BY_HANDLE = { maxKg: 25 } as const

export const HANDS_DEFAULTS: HandsRules = { oneHand: { maxKg: 4, maxLength: 0.7 }, byHandle: HANDS_BY_HANDLE }

/** The slot a weapon goes to when the body wears none of its own (or it is taken): a long gun with no sling goes across the back, a second handgun or knife into the belt. */
export const SLOT_FALLBACKS: Readonly<Record<string, readonly string[]>> = { sling: ['back'], hip: ['belt'] }

/** The belt: where a one-handed weapon is tucked when its own place on the body is taken. */
export const BELT_SLOT = 'belt'

/** The slot of a long gun that hangs on its sling. */
export const SLING_SLOT = 'sling'

/** Across the back: where a long gun put away on purpose is slung (`planStow`). */
export const BACK_SLOT = 'back'

/**
 * What a weapon does when the hands are wanted: `holster` goes to `slot` and comes back after; `sling` hangs on the body by its sling and stays there until it is brought back;
 * `drop` falls to the ground and stays there.
 */
export type HandsMoveKind = 'holster' | 'sling' | 'drop'

export interface HandsMove {
  readonly hand: BodyHand
  readonly weapon: string
  readonly move: HandsMoveKind
  readonly slot?: string
}

export interface HandsPlan {
  /** The hand the interaction takes, or `both`. */
  readonly hand: BodyHand | 'both'
  /** What happens to each weapon that is in the way, the weapon hand first. */
  readonly moves: readonly HandsMove[]
}

export interface PlanHandsParams {
  /** The hands the interaction takes (`interactionHandsFor` for a thing picked up). */
  readonly hands: 1 | 2
  /** What each hand holds; absent or null is an empty hand. */
  readonly weapons: { readonly R?: HandWeapon | null; readonly L?: HandWeapon | null }
  /** The slots the body wears and that are empty (a holster, a sling); one weapon each. */
  readonly slots: readonly string[]
  /** The slots tried when a weapon's own is not worn; default `SLOT_FALLBACKS`. */
  readonly fallbacks?: Readonly<Record<string, readonly string[]>>
  /** The player's working hand (their choice: right- or left-handed): the empty hand that takes a thing first is this one. Default 'R'. */
  readonly dominant?: BodyHand
}

/** How many hands it takes to carry a thing of `massKg` and `size` (metres, any order); by its carry handle (`handle`), one up to `byHandle.maxKg`. */
export function interactionHandsFor(thing: { readonly massKg: number; readonly size?: readonly number[]; readonly handle?: boolean }, rules: HandsRules = HANDS_DEFAULTS): 1 | 2 {
  if (thing.handle) return thing.massKg > (rules.byHandle ?? HANDS_BY_HANDLE).maxKg ? 2 : 1
  const longest = Math.max(0, ...(thing.size ?? []))
  return thing.massKg > rules.oneHand.maxKg || longest > rules.oneHand.maxLength ? 2 : 1
}

const holds = (weapon: HandWeapon | null | undefined): weapon is HandWeapon => !!weapon && weapon.hands > 0

/** The places of the body a weapon goes to, in order: a long gun hangs by its sling (none fitted, none), across the back first when it is put away on purpose (`stowing`). */
const placesOf = (weapon: HandWeapon, fallbacks: Readonly<Record<string, readonly string[]>>, stowing: boolean): readonly string[] => {
  if (weapon.slot === null) return []
  if (weapon.slot === SLING_SLOT && weapon.sling !== true) return []
  if (weapon.slot === SLING_SLOT && stowing) return [BACK_SLOT, SLING_SLOT]
  return [weapon.slot, ...(fallbacks[weapon.slot] ?? [])]
}

/** Which hand acts and what happens to each weapon in the way. */
export function planHands(params: PlanHandsParams): HandsPlan {
  return planFor(params, false)
}

function planFor(params: PlanHandsParams, stowing: boolean): HandsPlan {
  const { R, L } = params.weapons
  const free = [...params.slots]
  const fallbacks = params.fallbacks ?? SLOT_FALLBACKS
  const stow = (hand: BodyHand, weapon: HandWeapon): HandsMove => {
    const own = placesOf(weapon, fallbacks, stowing)
    // a one-handed weapon (a second handgun, a compact SMG, a hatchet) is tucked in the belt when its own places are taken, never thrown away
    const tried = weapon.hands === 1 && !own.includes(BELT_SLOT) ? [...own, BELT_SLOT] : own
    const slot = tried.find((name) => free.includes(name))
    if (slot === undefined) return { hand, weapon: weapon.id, move: 'drop' }
    free.splice(free.indexOf(slot), 1)
    // slung across the back on purpose it hangs by its sling as on the chest: it stays until it is drawn
    const slung = slot === SLING_SLOT || (stowing && weapon.slot === SLING_SLOT)
    return { hand, weapon: weapon.id, move: slung ? 'sling' : 'holster', slot }
  }
  // the working hand takes a thing when it is free; the other one takes it beside a one-handed weapon in the working hand; a two-handed weapon is put away
  const work: BodyHand = params.dominant ?? 'R'
  const other: BodyHand = work === 'R' ? 'L' : 'R'
  const inWork = work === 'R' ? R : L
  const inOther = work === 'R' ? L : R
  if (params.hands === 2) {
    // the weapon hand first: its weapon takes the first place free on the body
    const moves = [...(holds(inWork) ? [stow(work, inWork)] : []), ...(holds(inOther) ? [stow(other, inOther)] : [])]
    return { hand: 'both', moves }
  }
  if (holds(inOther)) return { hand: other, moves: [stow(other, inOther)] }
  if (!holds(inWork)) return { hand: work, moves: [] }
  return { hand: other, moves: inWork.hands === 2 ? [stow(work, inWork)] : [] }
}

/**
 * Putting the weapons away on purpose (the player's stow button), for every weapon: each one in hand goes to the place its rule gives it (`holster` for a pistol, a long gun with a sling
 * fitted slung across the back by it, spec 025 A4) and stays there until it is drawn; a weapon with no place the body wears, or a long gun with no sling, is dropped. Nothing comes back
 * by itself (`drawBackOf` is for the hands of an interaction).
 */
export function planStow(params: Pick<PlanHandsParams, 'weapons' | 'slots' | 'fallbacks'>): HandsPlan {
  return planFor({ ...params, hands: 2 }, true)
}

/** What comes back to the hands once the interaction ends: the weapons that were put away, each to its hand; the slung ones stay on the sling and the dropped ones on the ground. */
export function drawBackOf(plan: HandsPlan): readonly { readonly hand: BodyHand; readonly weapon: string }[] {
  return plan.moves.filter((move) => move.move === 'holster').map((move) => ({ hand: move.hand, weapon: move.weapon }))
}
