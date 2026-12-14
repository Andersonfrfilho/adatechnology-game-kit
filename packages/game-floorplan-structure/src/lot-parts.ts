import type { MaterialId } from '@adatechnology/game-contracts'

import type { Construction, StructurePart } from './types'

/** The steel of the lot wall's concrete (the masonry frame's), whatever the house is built of. */
const LOT_REBAR: MaterialId = 'steel'

/** A part of the lot's wall (`structure/lot-walls`), not of the house. */
export const isLotPart = (part: Pick<StructurePart, 'id'>): boolean => part.id.startsWith('lot_')

/** The steel in a concrete part of the structure: the house's frame's, or the lot wall's own. */
export const frameRebarOf = (part: Pick<StructurePart, 'id'>, construction: Construction): MaterialId | null =>
  construction.frame.rebar ?? (isLotPart(part) ? LOT_REBAR : null)
