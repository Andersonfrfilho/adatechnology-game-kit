import type { BurnerSpec } from './types'

/** Where a burner is on its object, in the object's frame seen from the front (+z is the front, +x the right of someone standing there). */
export type BurnerPlace = { readonly row?: 'front' | 'back' | 'middle'; readonly side?: 'left' | 'right' | 'center'; readonly lower?: true }

/** Burners whose points differ by less than this (m) are in the same row or column. */
const SAME_LINE = 0.04
/** Burners more than this (m) under the highest one are not on the same top (an oven below the hobs). */
const SAME_TOP = 0.15

const clustersOf = (values: readonly number[]): number[] => {
  const sorted = [...values].sort((a, b) => a - b)
  const clusters: number[] = []
  for (const value of sorted) if (clusters.length === 0 || value - (clusters[clusters.length - 1] as number) > SAME_LINE) clusters.push(value)
  return clusters
}

const rankName = <TName extends string>(value: number, clusters: readonly number[], names: readonly [TName, TName, TName]): TName | undefined => {
  if (clusters.length < 2) return undefined
  const rank = clusters.findIndex((cluster) => Math.abs(cluster - value) <= SAME_LINE)
  if (rank === 0) return names[0]
  return rank === clusters.length - 1 ? names[2] : names[1]
}

/**
 * The place of each burner among its object's, from where it stands: front or back row, left or right column (a row or a column of one has no name), and `lower` for
 * one under the top the others share (an oven). A burner alone on its object has none, so a camp stove keeps its plain name.
 */
export function burnerPlaces(burners: readonly BurnerSpec[]): Map<string, BurnerPlace> {
  const places = new Map<string, BurnerPlace>()
  if (burners.length < 2) return places
  const topY = Math.max(...burners.map((burner) => burner.pos[1]))
  const top = burners.filter((burner) => topY - burner.pos[1] <= SAME_TOP)
  const rows = clustersOf(top.map((burner) => burner.pos[2]))
  const columns = clustersOf(top.map((burner) => burner.pos[0]))
  for (const burner of burners) {
    if (topY - burner.pos[1] > SAME_TOP) {
      places.set(burner.id, { lower: true })
      continue
    }
    const row = rankName(burner.pos[2], rows, ['back', 'middle', 'front'])
    const side = rankName(burner.pos[0], columns, ['left', 'center', 'right'])
    if (row || side) places.set(burner.id, { ...(row ? { row } : {}), ...(side ? { side } : {}) })
  }
  return places
}

/** The words for a place, in the order a player says them ("front left"), from the locale's `burner.<word>` entries. */
export function burnerPlaceText(place: BurnerPlace | undefined, t: (key: string) => string): string {
  if (!place) return ''
  const words: string[] = place.lower ? ['lower'] : [place.row, place.side].flatMap((word) => (word === undefined ? [] : [word]))
  return words.map((word) => t(`burner.${word}`)).join(' ')
}
