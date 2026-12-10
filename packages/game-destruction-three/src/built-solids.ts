/**
 * One solid a mesh was built from (spec 019): its own box in the mesh's space, turned as it was drawn (`rotation`: x, y, z, w). The builder of the mesh lists them in
 * `userData.solids` (`ShapeSolid` of game-shapes, by the mesh api of game-interactables-three): the piece is then held by what was drawn, with no vertex read back.
 */
export interface BuiltSolid {
  readonly center: readonly [number, number, number]
  readonly half: readonly [number, number, number]
  readonly rotation: readonly [number, number, number, number]
  /** What drew it (`'box'`, `'cylinder'`...): a cylinder is held as a cylinder along its own y. */
  readonly kind?: string
}

const numbers = (value: unknown, count: number): value is readonly number[] => Array.isArray(value) && value.length === count && value.every((v) => typeof v === 'number' && Number.isFinite(v))

const isBuiltSolid = (value: unknown): value is BuiltSolid => {
  if (typeof value !== 'object' || value === null) return false
  const solid = value as { center?: unknown; half?: unknown; rotation?: unknown; kind?: unknown }
  return numbers(solid.center, 3) && numbers(solid.half, 3) && numbers(solid.rotation, 4) && (solid.kind === undefined || typeof solid.kind === 'string')
}

/**
 * The solids a mesh says it was built from, or null when it says none (a house, a vehicle, a mesh made by hand: those are measured from what is drawn). The list comes
 * from another package through `userData`, so it is read as data: one entry that is not a solid and the whole list is not used.
 */
export const builtSolidsOf = (mesh: { readonly userData: Record<string, unknown> }): readonly BuiltSolid[] | null => {
  const list = mesh.userData.solids
  if (!Array.isArray(list) || list.length === 0 || !list.every(isBuiltSolid)) return null
  return list
}

/**
 * Whether a body goes through what the mesh draws (`userData.destructionPassable`): the surface of water, a plant's leaves, flowers and spines. It is drawn and bound to its
 * part (it goes when the part breaks), rays still hit it, and it is never a solid: measured as one, a pool's water would be a floor at its surface and a crown a box of air.
 */
export const isPassable = (mesh: { readonly userData: Record<string, unknown> }): boolean => mesh.userData.destructionPassable === true

/**
 * Whether a mesh collides as the triangles it draws (`userData.collidesAsDrawn`), not as boxes: a brittle plate broken along its cracks (`cutPlateMesh`) has pieces of every
 * shape gone from it, and only its own triangles hold what is drawn and nothing else. Its `userData.solids` still say roughly where it stands, for what asks that.
 */
export const collidesAsDrawn = (mesh: { readonly userData: Record<string, unknown> }): boolean => mesh.userData.collidesAsDrawn === true

/** How far apart (a share of the larger) the two halves across a cylinder may be for it to be held as a round cylinder (an oval or a cone stays a box). */
const ROUND_SIDES = 0.05

/** Whether a solid is a straight round cylinder along its own y: drawn as one, with the two halves across it alike. */
export const isRoundSolid = (solid: { readonly half: readonly number[]; readonly kind?: string }): boolean =>
  solid.kind === 'cylinder' && Math.abs(solid.half[0]! - solid.half[2]!) <= ROUND_SIDES * Math.max(solid.half[0]!, solid.half[2]!)

/**
 * What another drawing that took a range of a mesh over collides as (`userData.drawnSolids`): the breach of a house wall collapses the wall's range (`userData.collapsedRanges`) and
 * draws it again with its gaps, and lists here, by the range it took (`v0` to `v1`, vertices of the mesh), the boxes of what still stands, in the mesh's space. `version`
 * (`userData.drawnSolidsVersion`) changes whenever a list does.
 */
export interface TakenOverSolids {
  readonly v0: number
  readonly v1: number
  readonly solids: readonly BuiltSolid[]
}

const isTakenOver = (value: unknown): value is TakenOverSolids => {
  if (typeof value !== 'object' || value === null) return false
  const entry = value as { v0?: unknown; v1?: unknown; solids?: unknown }
  return typeof entry.v0 === 'number' && typeof entry.v1 === 'number' && Array.isArray(entry.solids) && entry.solids.every(isBuiltSolid)
}

/**
 * The boxes another drawing says stand of the vertices `from` to `to` of the mesh it took over (`TakenOverSolids`), or null when no drawing took them over. An empty list is
 * a range taken over with nothing left standing. Read as data: a list with one entry that is not one is not used.
 */
export const takenOverSolidsOf = (mesh: { readonly userData: Record<string, unknown> }, from: number, to: number): readonly BuiltSolid[] | null => {
  const list = mesh.userData.drawnSolids
  if (!Array.isArray(list) || !list.every(isTakenOver)) return null
  const met = list.filter((entry) => entry.v0 < to && entry.v1 > from)
  return met.length > 0 ? met.flatMap((entry) => entry.solids) : null
}

/** The version of the lists of `takenOverSolidsOf` (0 when there are none). */
export const takenOverVersionOf = (mesh: { readonly userData: Record<string, unknown> }): number => {
  const version = mesh.userData.drawnSolidsVersion
  return typeof version === 'number' ? version : 0
}
