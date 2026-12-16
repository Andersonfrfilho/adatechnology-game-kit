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
  // a piece the house adds (a gate leaf, what is fixed to a pillar) that is no part of the house any more fell off it: it collides as its own body now
  if (!state && (house.structure.byId.get(piece) as { extra?: boolean }).extra) return 'gone'
  return house.destruction.breach.standing(piece) ?? 'whole'
}
