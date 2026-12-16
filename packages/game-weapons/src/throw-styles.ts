/**
 * How a hand-thrown weapon leaves the hand (CLAUDE.md §19, owner decisions of 2026-12-11 in specs/025-matriz-de-acoes/design/TA5-arremesso.md). Data in `data/throw-styles.json`: the style of
 * the body (overhand, underhand, two hands over the head), the alternative the player may choose, the hands that hold it and what must be done before the release (the pin pulled, the fuse
 * or rag lit). The body animation of each style (§18) and the release the room turns into a body come from this contract, not from numbers in the room.
 */
import stylesJson from './data/throw-styles.json'

/** The body's way of throwing: the arm over the shoulder, the arm swung low like a pendulum, both arms over the head. */
export type ThrowStyleId = 'overhand' | 'underhand' | 'overhead_two_hand'

/** What must be done before the weapon may leave the hand: the pin pulled (`pin`), the fuse or the rag burning (`lit`). */
export type ThrowRequirement = 'pin' | 'lit'

export interface ThrowSpec {
  readonly style: ThrowStyleId
  /** The other style the player may choose for the same weapon. */
  readonly alt?: ThrowStyleId
  /** The hands that hold it as it is thrown: `one` (the throwing hand) or `two` (both, over the head). */
  readonly grip: 'one' | 'two'
  readonly requires?: readonly ThrowRequirement[]
}

export type ThrowSpecs = Readonly<Record<string, ThrowSpec>>

export const THROW_STYLES: ThrowSpecs = (stylesJson as { readonly weapons: ThrowSpecs }).weapons

/** The throw contract of a weapon, or undefined for one that is not thrown by hand (a gun, a placed charge, a club). */
export const throwSpecOf = (weaponId: string, specs: ThrowSpecs = THROW_STYLES): ThrowSpec | undefined => specs[weaponId]

/** The styles a weapon may be thrown in: its own first, then the alternative. */
export const throwStylesOf = (weaponId: string, specs: ThrowSpecs = THROW_STYLES): readonly ThrowStyleId[] => {
  const spec = specs[weaponId]
  return spec ? (spec.alt ? [spec.style, spec.alt] : [spec.style]) : []
}
