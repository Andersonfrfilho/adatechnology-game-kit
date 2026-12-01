import { createItems } from '@adatechnology/game-items'
import type { ItemDef, ItemPack, ItemsCatalog, ItemsOptions } from '@adatechnology/game-items'
import type { SealSpec } from '@adatechnology/game-contracts'

import { FLOORPLAN_POOL_ALIASES } from './floorplan'
import { createGoodsKinds } from './kinds'
import { GOODS_CATEGORIES, GOODS_CONTAINERS, GOODS_HOUSE_POOLS, GOODS_ITEMS, GOODS_PLACES, GOODS_RECIPES, GOODS_USE_EFFECTS } from './data'

const KINDS = createGoodsKinds()

type PartsOf = { readonly parts?: readonly { readonly id: string; readonly material: string; readonly thickness?: number }[] }

/**
 * The item with the seal and the parts of its kind underneath: a food tin opens with a can opener or a knife, a drink can by its tab; a plate of the `tableware` kind is
 * ceramic, a can of the `metal_can` kind steel. The item's own seal wins over the kind's, and its own parts replace the kind's. The parts are what the item breaks as
 * (`tagForDestruction` of game-items-three reads them), so a kind's material reaches every item drawn from the pack.
 */
const withKind = (item: ItemDef): ItemDef => {
  const kind = (item as ItemDef & { kind?: string }).kind
  if (!kind || !KINDS.has(kind)) return item
  const defaults = KINDS.defaults(kind)
  const seal = defaults.seal as SealSpec | undefined
  const parts = (defaults as PartsOf).parts
  const own = (item as ItemDef & PartsOf).parts
  return { ...item, ...(seal ? { seal: { ...seal, ...item.seal } } : {}), ...(!own && parts ? { parts } : {}) } as ItemDef
}

/** The pack for `createItems({ packs })`: items, the three categories the game adds, 24 places, 17 containers, house pools, use effects and recipes. */
export const goodsPack: ItemPack = {
  id: 'goods',
  items: GOODS_ITEMS.map(withKind),
  categories: GOODS_CATEGORIES,
  places: GOODS_PLACES,
  containers: GOODS_CONTAINERS,
  useEffects: GOODS_USE_EFFECTS,
  recipes: GOODS_RECIPES,
  pools: GOODS_HOUSE_POOLS.pools,
  poolAliases: { ...GOODS_HOUSE_POOLS.aliasOf, ...FLOORPLAN_POOL_ALIASES },
}

/** `createItems` with the goods pack first; the packs and options of the game come after and win. */
export const createGoodsItems = (options: ItemsOptions = {}): ItemsCatalog => createItems({ ...options, packs: [goodsPack, ...(options.packs ?? [])] })
