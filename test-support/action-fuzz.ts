/**
 * The seeded draw of action cases over a catalogue (spec 025, "Sorteio por semente"): each owning package hands it its SDK list and the actions it
 * knows how to apply, and runs its invariants on every case. Pure: the same seed gives the same cases in any process. The contract types come in as
 * type-only imports, so this file pulls in nothing at run time (a package's own dependencies do not resolve from the repository's root).
 */
import type { ActionCase, CatalogueSource } from '../packages/game-contracts/src/action-case'

/** mulberry32: a 32-bit seeded generator, uniform in [0, 1). */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let mixed = state
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

export interface ActionFuzzOptions<T> {
  readonly source: CatalogueSource<T>
  /** The actions the calling package knows how to apply. */
  readonly actions: readonly string[]
  readonly seed: number
  /** How many cases to draw. */
  readonly samples: number
}

const pick = <T>(list: readonly T[], random: () => number): T => list[Math.floor(random() * list.length)] as T

/** Draws `samples` cases: an item of the source, one of the actions, a point on the item, an angle and an intensity, each case with its own seed. */
export function actionFuzz<T>({ source, actions, seed, samples }: ActionFuzzOptions<T>): readonly ActionCase[] {
  if (source.items.length === 0 || actions.length === 0) return []
  const random = mulberry32(seed)
  const cases: ActionCase[] = []
  for (let index = 0; index < samples; index++) {
    const caseSeed = Math.floor(random() * 4294967296) >>> 0
    const draw = mulberry32(caseSeed)
    const item = pick(source.items, draw)
    cases.push({
      catalogue: source.catalogue,
      id: source.idOf(item),
      action: pick(actions, draw),
      point: [draw(), draw(), draw()],
      angle: draw() * 90,
      intensity: draw(),
      seed: caseSeed,
    })
  }
  return cases
}

/** The keys of `T` that hold a number (an item without it is left out of the extremes). */
export type NumericKey<T> = { [K in keyof T]-?: T[K] extends number | undefined ? K : never }[keyof T]

/**
 * The items with the smallest and the largest value of `key` in the source (the first one on a tie), computed from the SDK's list every run: an item
 * added with a larger value becomes the maximum by itself. Null when no item has the value.
 */
export function extremesOf<T>(source: CatalogueSource<T>, key: NumericKey<T>): { readonly min: T; readonly max: T } | null {
  let min: T | null = null
  let max: T | null = null
  const valueOf = (item: T): number | undefined => item[key] as number | undefined
  for (const item of source.items) {
    const value = valueOf(item)
    if (value === undefined || !Number.isFinite(value)) continue
    if (min === null || value < (valueOf(min) as number)) min = item
    if (max === null || value > (valueOf(max) as number)) max = item
  }
  return min === null || max === null ? null : { min, max }
}
