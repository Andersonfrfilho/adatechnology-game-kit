import type { BurnerSpec } from './types'

/** Where a burner is on its object, in the object's frame seen from the front (+z is the front, +x the right of someone standing there). */
export type BurnerPlace = { readonly row?: 'front' | 'back' | 'middle'; readonly side?: 'left' | 'right' | 'center'; readonly lower?: true; readonly height?: 'upper' | 'middle' | 'lower'; readonly ordinal?: string }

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
  const words: string[] = place.lower ? ['lower'] : [place.ordinal, place.height, place.row, place.side].flatMap((word) => (word === undefined ? [] : [word]))
  return words.map((word) => t(`burner.${word}`)).join(' ')
}

/**
 * The place of each of several same-kind uses of one object (the doors of a cabinet, the drawers of a dresser, the seats of a sofa), from where each stands: height (upper,
 * lower), row (front, back) and column (left, right) wherever the points differ, so no two menu entries read alike. Fewer than two points have no names.
 */
export function instancePlaces(points: ReadonlyMap<string, readonly [number, number, number]>): Map<string, BurnerPlace> {
  const places = new Map<string, BurnerPlace>()
  if (points.size < 2) return places
  const all = [...points.values()]
  const heights = clustersOf(all.map((point) => point[1]))
  const rows = clustersOf(all.map((point) => point[2]))
  const columns = clustersOf(all.map((point) => point[0]))
  for (const [id, point] of points) {
    const height = rankName(point[1], heights, ['lower', 'middle', 'upper'])
    const row = rankName(point[2], rows, ['back', 'middle', 'front'])
    const side = rankName(point[0], columns, ['left', 'center', 'right'])
    if (height || row || side) places.set(id, { ...(height ? { height } : {}), ...(row ? { row } : {}), ...(side ? { side } : {}) })
  }
  return distinctOrOrdinal(points, places)
}

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'] as const

/** Places that still read alike (four drawers in a column, letters in one box) are told apart by their order from the top, then the left, then the front. */
function distinctOrOrdinal(points: ReadonlyMap<string, readonly [number, number, number]>, places: Map<string, BurnerPlace>): Map<string, BurnerPlace> {
  const texts = [...points.keys()].map((id) => JSON.stringify(places.get(id) ?? {}))
  if (new Set(texts).size === texts.length && texts.every((text) => text !== '{}')) return places
  const ordered = [...points.entries()].sort(([, a], [, b]) => b[1] - a[1] || a[0] - b[0] || b[2] - a[2])
  const ranked = new Map<string, BurnerPlace>()
  ordered.forEach(([id], index) => ranked.set(id, { ordinal: ORDINALS[Math.min(index, ORDINALS.length - 1)] as string }))
  return ranked
}
