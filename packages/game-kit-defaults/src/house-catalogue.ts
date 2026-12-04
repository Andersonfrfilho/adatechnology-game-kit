import { residentialItems } from '@adatechnology/game-floorplan-residential'
import { HOUSEHOLD_TYPES } from '@adatechnology/game-interactables-household'
import { GOODS_HOUSE_POOLS } from '@adatechnology/game-items-goods'

/** The content lists of what a house of the kit holds, as `houseCatalogueCases` of game-floorplan-three (./testing) takes them. */
export interface DefaultHouseCatalogueContent {
  readonly household: readonly string[]
  readonly furniture: typeof residentialItems
  readonly goods: typeof GOODS_HOUSE_POOLS
}

/**
 * The kit's house catalogue content: the household types, the residential furniture and the goods a house keeps. The whole-house room and the catalogue
 * guards of spec 024 both pass this to `houseCatalogueCases`, so they run the same list.
 */
export function defaultHouseCatalogueContent(): DefaultHouseCatalogueContent {
  return { household: HOUSEHOLD_TYPES, furniture: residentialItems, goods: GOODS_HOUSE_POOLS }
}
