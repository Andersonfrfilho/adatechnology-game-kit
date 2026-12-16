import type { Vec3 } from './destruction'

/**
 * One drawn case of an action on an item of a catalogue (spec 025, "Sorteio por semente"): which item, which action, where on it, at what angle, how hard,
 * and the seed the case was drawn from. Nothing here knows what the item or the action is: the package that owns the action reads the case and applies it.
 */
export interface ActionCase {
  /** The catalogue the item comes from (`CatalogueSource.catalogue`). */
  readonly catalogue: string
  /** The item's id in that catalogue (`CatalogueSource.idOf`). */
  readonly id: string
  /** The action applied (an id the owning package knows: `reload`, `shoot`, `open`...). */
  readonly action: string
  /** Where on the item, each axis 0 to 1 across the item's bounding box (0.5 on each is the middle). */
  readonly point: Vec3
  /** The angle of incidence, degrees: 0 grazing along the surface to 90 square to it. */
  readonly angle: number
  /** How hard, 0 to 1 of what the action can do (the weakest to the strongest the SDK declares). */
  readonly intensity: number
  /** The seed of this case alone: drawing it again from the same seed gives the same case. */
  readonly seed: number
}

/**
 * A catalogue the fuzzer and the extremes draw from: the SDK's own list (`WEAPONS`, `GOODS_ITEMS`, a package's `catalog-cases.ts`), never a list of ids
 * written in a test, so an item added to the SDK is drawn without touching the test.
 */
export interface CatalogueSource<T> {
  /** The catalogue's name, written in every case drawn from it. */
  readonly catalogue: string
  /** Every item of the catalogue, in the SDK's order. */
  readonly items: readonly T[]
  /** The id of an item. */
  idOf(item: T): string
}
