import type { House } from '../types.js'

/** The part states the destruction still draws standing (what `follow.blocks` answers for too). */
const STANDING_STATUS = new Set(['intact', 'damaged', 'collapsed'])

export type WallCut = NonNullable<ReturnType<House['destruction']['breach']['standing']>>

export type StandingWallParams = { readonly house: House; readonly piece: string | null | undefined }

/**
 * What stands of the wall of a collider now, by the destruction world: `whole` (no world, no part, or nothing cut), `gone` (the part broke or fell) or the units left
 * (`breach.standing`). The one answer the walking body and the horde's grid take (CLAUDE.md §12: nothing invisible collides).
 */
export function standingWall({ house, piece }: StandingWallParams): 'whole' | 'gone' | WallCut {
  if (!piece || !house.structure.byId.has(piece) || !house.destruction.active) return 'whole'
  const state = house.destruction.piece(piece)
  if (state && !STANDING_STATUS.has(state.status)) return 'gone'
  return house.destruction.breach.standing(piece) ?? 'whole'
}
