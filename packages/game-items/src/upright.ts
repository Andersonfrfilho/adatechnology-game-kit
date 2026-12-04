/**
 * Which items stand on their base and are carried that way, their own +y up (CLAUDE.md §5; docs/checklist-ajustes.md §0 grupo B): a cup, a glass, a bottle, a can, a jar,
 * a plate, anything that holds a liquid. A hand carries one of these with its +y along the thumb (up), whatever its proportions: a mug wider than tall is not carried on its
 * side. The rest (a book, a knife, a board) is held by its longest side.
 */

/** The simple shapes of the catalogue that stand on their base: what is in them spills, so they are never carried lying down. */
export const UPRIGHT_SHAPES: ReadonlySet<string> = new Set(['bottle', 'can', 'cup', 'jar', 'dish'])

/** What decides whether an item stands: its shape (`shape` of the goods catalogue) and whether it holds a liquid. */
export type UprightSubject = { readonly shape?: string; readonly fluid?: unknown }

/** True for an item that stands on its base and is carried upright. */
export const standsUpright = (item: UprightSubject): boolean => item.fluid !== undefined || UPRIGHT_SHAPES.has(item.shape ?? '')
