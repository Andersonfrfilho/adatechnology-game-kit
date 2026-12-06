/**
 * Which items stand on their base and are carried that way, their own +y up (CLAUDE.md §5; docs/checklist-ajustes.md §0 grupo B): a cup, a glass, a bottle, a can, a jar,
 * a plate, anything that holds a liquid. A hand carries one of these with its +y along the thumb (up), whatever its proportions: a mug wider than tall is not carried on its
 * side. The rest (a book, a knife, a board) is held by its longest side.
 */

/** The simple shapes of the catalogue that stand on their base: what is in them spills, so they are never carried lying down. */
export const UPRIGHT_SHAPES: ReadonlySet<string> = new Set(['bottle', 'can', 'cup', 'jar', 'dish'])

/** What decides whether an item stands: its shape (`shape` of the goods catalogue), whether it holds a liquid, and its size (width, height, depth, metres). */
export type UprightSubject = { readonly shape?: string; readonly fluid?: unknown; readonly size?: readonly number[] }

/**
 * How many times longer than tall a dry thing drawn with a standing shape is when it lies on its side instead: the catalogue draws a cassava root, a fish, a slab of meat or a
 * bar as a can, and carried upright such a thing goes into the hand by its short height (its end at the mouth is its side). A mug wider than tall is under this and still stands.
 */
export const LIES_WHEN_LONGER_THAN = 2
/** A dish rests on its flat face whatever its proportions: a plate is carried flat. */
const RESTS_ON_ITS_FACE: ReadonlySet<string> = new Set(['dish'])

/** True for an item that stands on its base and is carried upright. */
export const standsUpright = (item: UprightSubject): boolean => {
  if (item.fluid !== undefined) return true
  if (!UPRIGHT_SHAPES.has(item.shape ?? '')) return false
  if (RESTS_ON_ITS_FACE.has(item.shape ?? '') || !item.size) return true
  const [width = 0, height = 0, depth = 0] = item.size
  return Math.max(width, depth) <= LIES_WHEN_LONGER_THAN * height
}
