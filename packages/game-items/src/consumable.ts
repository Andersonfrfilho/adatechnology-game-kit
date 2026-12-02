/**
 * What an item spends a little of at each use (a bar of soap, a bottle of shampoo, a tube of toothpaste, a bottle of dish soap): how much it holds when new, how much
 * one use takes and what the packaging weighs. Engine-agnostic and pure: a host keeps a `ConsumableState` per item, asks `takeDose` at each use, and reads back the
 * share left, the mass and, for a bar, the size the bar has worn down to. The last use takes what is left; with nothing left the use is refused (`empty`).
 */
import type { ConsumableSpec, ConsumableState, ItemDef } from './types'

/** Kilograms per unit of what is spent: a gram is a gram, a millilitre weighs its density (kg per litre) over a thousand. */
const KG_PER_GRAM = 0.001
const WATER_DENSITY = 1

/** The consumable spec of an item, or undefined when using it spends nothing. */
export const consumableOf = (item: Pick<ItemDef, 'consumable'>): ConsumableSpec | undefined => item.consumable

/** A new item: full. */
export const fullConsumable = (spec: ConsumableSpec): ConsumableState => ({ remaining: spec.amount })

/** Nothing left to use. */
export const isSpent = (state: ConsumableState): boolean => state.remaining <= 0

/** Share of the new amount still there, 0..1. */
export const remainingShare = (spec: ConsumableSpec, state: ConsumableState): number => Math.min(1, Math.max(0, state.remaining / spec.amount))

/** What one use took: the state after it, the amount taken, whether it was short of a full dose and whether the item is now empty. */
export interface DoseResult {
  readonly state: ConsumableState
  readonly taken: number
  /** The use got less than it asked for (the last of the bar, the last squeeze of the tube). */
  readonly short: boolean
  /** Nothing was left: the use got nothing and must not play. */
  readonly empty: boolean
  /** The item has nothing left after this use. */
  readonly spent: boolean
}

/** Takes one dose (`dose`, or the spec's own) out of `state`. */
export const takeDose = (spec: ConsumableSpec, state: ConsumableState, dose: number = spec.dose): DoseResult => {
  if (isSpent(state)) return { state, taken: 0, short: true, empty: true, spent: true }
  const asked = Math.max(0, dose)
  const taken = Math.min(asked, state.remaining)
  const remaining = state.remaining - taken
  return { state: { remaining }, taken, short: taken < asked, empty: false, spent: remaining <= 0 }
}

/** Kilograms of one unit of what the item spends. */
const unitKg = (spec: ConsumableSpec): number => (spec.unit === 'g' ? KG_PER_GRAM : (spec.density ?? WATER_DENSITY) * KG_PER_GRAM)

/** Mass of the item now: the packaging plus what is left in it. */
export const consumableMassKg = (spec: ConsumableSpec, state: ConsumableState): number => spec.emptyKg + Math.max(0, state.remaining) * unitKg(spec)

/**
 * The size a bar has worn down to, as a scale of its new size: soap wears off every face, so the volume goes with the mass left and each side with its cube root.
 * Anything that is not a bar keeps its size (the bottle and the tube stay; what is inside drops).
 */
export const barScale = (spec: ConsumableSpec, state: ConsumableState): number => (spec.form === 'bar' ? Math.cbrt(remainingShare(spec, state)) : 1)

/** Litres a liquid consumable holds when new (`ml` over a thousand); undefined for one that is not a liquid. */
export const consumableLiters = (spec: ConsumableSpec | undefined): number | undefined => (spec?.form === 'liquid' && spec.unit === 'ml' ? spec.amount / 1000 : undefined)

/**
 * The liquid an item holds and its litres, from one source: the consumable for an item that spends its liquid (the bottle of detergent), `fluid.liters` for the rest
 * (a can of soda); undefined for an item that holds none.
 */
export const itemFluid = (item: Pick<ItemDef, 'fluid' | 'consumable'>): { readonly liquid: string; readonly liters: number } | undefined => {
  if (!item.fluid) return undefined
  return { liquid: item.fluid.liquid, liters: consumableLiters(item.consumable) ?? item.fluid.liters ?? 0 }
}

/** Problems with a consumable spec, for `checkItems`. */
export const consumableProblems = (spec: ConsumableSpec): string[] => {
  const problems: string[] = []
  if (!(spec.amount > 0) || !Number.isFinite(spec.amount)) problems.push(`holds ${spec.amount} ${spec.unit} when new`)
  if (!(spec.dose > 0) || !(spec.dose <= spec.amount)) problems.push(`spends ${spec.dose} ${spec.unit} a use (above 0, at most what it holds)`)
  if (!(spec.emptyKg >= 0) || !Number.isFinite(spec.emptyKg)) problems.push(`has packaging of ${spec.emptyKg} kg`)
  if (spec.density !== undefined && !(spec.density > 0)) problems.push(`has a density of ${spec.density} kg/L`)
  if (spec.form === 'bar' && spec.unit !== 'g') problems.push('is a bar measured in millilitres')
  return problems
}
