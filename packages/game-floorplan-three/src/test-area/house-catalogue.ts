// Every case of what a house of the kit holds, from the SDK's own lists: the one list the whole-house room (`?area=house_complete`) lays and the catalogue
// guards of spec 024 run (CLAUDE.md §17: one list, so a type added to the SDK reaches the room and the guards together). It only lists: building a case is
// the guard's, through the assembly its path names. The content lists come by option (an adapter imports no content); the kit's default is
// `defaultHouseCatalogueContent()` of game-kit-defaults, which the room and the guards both pass.
import { TYPE_MAP } from '@adatechnology/game-floorplan-interactables'

import { FURNITURE_ITEM_PREFIX } from './furniture-items.js'
import { houseVegetationMaps } from '../vegetation/house-species.js'

/** The content lists of a house catalogue, as their packages export them. */
export interface HouseCatalogueContent {
  /** `HOUSEHOLD_TYPES` of game-interactables-household. */
  readonly household: readonly string[]
  /** The residential furniture catalogue (`residentialItems` of game-floorplan-residential). */
  readonly furniture: readonly { readonly type: string; readonly category?: string }[]
  /** `GOODS_HOUSE_POOLS` of game-items-goods: the goods each piece of furniture of a house keeps. */
  readonly goods: { readonly pools: Readonly<Record<string, readonly { readonly item: string }[]>> }
}

/** Which SDK list a case comes from. */
export type HouseCatalogueSource = 'household' | 'furniture' | 'goods' | 'vegetation'

/**
 * How a case is assembled: the household assembly of game-interactables-household (`assembleHouseholdType`, the one `tools/kit-audit/assembly.json`
 * declares), `furnitureSpec` of this package (the plan's builder), the goods item of game-items-goods, the species of game-vegetation-species.
 */
export type HouseCataloguePath = 'household-assembly' | 'plan' | 'goods' | 'species'

export interface HouseCatalogueCase {
  /** Unique and stable, the key of the guards' ledgers: `<source>:<type>`, and `furniture:<type>@<path>` for every plan type (a second path can come or go). */
  readonly id: string
  readonly source: HouseCatalogueSource
  /** The type in its owner's catalogue: household type, plan furniture type, goods item id, species id. */
  readonly type: string
  readonly path: HouseCataloguePath
  /** The household type a plan type stands as in a house (`TYPE_MAP`), on its `household-assembly` case. */
  readonly householdType?: string
  /**
   * The whole-house room lays this case. A plan type the house draws as a household object is laid as that object only. A plan plant is laid by its plan
   * path still: the room's vegetation offers 18 plants, not the species the house draws (the guards run the species; the room moves to them with G1).
   */
  readonly inRoom: boolean
}

/**
 * Types of the residential catalogue that `furnitureSpec` (the public way to draw one piece of furniture) cannot draw on its own, with why. They are not
 * cases: a type added to the catalogue that does not draw fails the room's check until it draws or is declared here.
 */
export const PLAN_FURNITURE_WITHOUT_PIECE: Readonly<Record<string, string>> = {
  stairs: 'the stairs are part of the plan (the house draws them between its floors); furnitureSpec has no builder for a loose flight',
  bbq_grill: 'at the catalogue height (1.4 m) the builder draws the chimney 0 m tall, a part the destruction contract refuses; drawing it only when taller changes the houses\' bit-for-bit goldens',
}

/**
 * Categories of the residential catalogue that belong to another domain, by owner's decision (spec 024, 2026-12-04): a vehicle comes from the fleet and an
 * outbuilding is a room of the plan, never a piece of furniture. They are not cases and the room does not lay them; they stay in the residential catalogue
 * only while the houses still place them (G1 reports them), and a key that is no longer a category there is stale and fails the catalogue's test.
 */
export const OTHER_DOMAIN_FURNITURE: Readonly<Record<string, 'vehicles' | 'structure'>> = {
  car: 'vehicles',
  motorcycle: 'vehicles',
  bicycle: 'vehicles',
  outbuilding: 'structure',
}

export interface HouseCatalogueRoomOptions {
  /** The room's prefix of a goods item id (`ITEM_PREFIX` of game-items-three, which depends on this package and so is handed in). */
  readonly goodsPrefix: string
  readonly cases: readonly HouseCatalogueCase[]
}

export interface HouseCatalogueRoomIdParams {
  readonly entry: HouseCatalogueCase
  readonly goodsPrefix: string
}

/** Every type of a furniture catalogue, once, in its order. */
export const planCatalogueTypes = (furniture: HouseCatalogueContent['furniture']): string[] => [...new Set(furniture.map((entry) => entry.type))]

/** The plan types that are furniture of the house: the catalogue but what does not draw on its own and what belongs to another domain. */
export function planFurnitureTypes(furniture: HouseCatalogueContent['furniture']): string[] {
  const otherDomain = new Set(furniture.filter((entry) => Object.hasOwn(OTHER_DOMAIN_FURNITURE, entry.category ?? '')).map((entry) => entry.type))
  return planCatalogueTypes(furniture).filter((type) => !Object.hasOwn(PLAN_FURNITURE_WITHOUT_PIECE, type) && !otherDomain.has(type))
}

function householdTypeOf(type: string): string {
  const entry = TYPE_MAP[type]
  return entry?.type ?? entry?.compound ?? type
}

function furnitureCases(furniture: HouseCatalogueContent['furniture']): HouseCatalogueCase[] {
  return planFurnitureTypes(furniture).flatMap((type): HouseCatalogueCase[] => {
    const plan = { source: 'furniture', type, path: 'plan', id: `furniture:${type}@plan` } as const
    if (Object.hasOwn(TYPE_MAP, type)) {
      const assembled = { source: 'furniture', type, path: 'household-assembly', householdType: householdTypeOf(type), inRoom: false } as const
      return [{ ...plan, inRoom: false }, { ...assembled, id: `furniture:${type}@household-assembly` }]
    }
    return [{ ...plan, inRoom: true }]
  })
}

function vegetationCases(): HouseCatalogueCase[] {
  const { VEG_MAP, VEG_PLANTER } = houseVegetationMaps()
  const species = new Set([...Object.values(VEG_MAP), ...Object.values(VEG_PLANTER)].flat())
  return [...species].map((type) => ({ id: `vegetation:${type}`, source: 'vegetation', type, path: 'species', inRoom: false }))
}

function goodsCases(goods: HouseCatalogueContent['goods']): HouseCatalogueCase[] {
  const items = new Set(Object.values(goods.pools).flatMap((pool) => pool.map((entry) => entry.item)))
  return [...items].map((type) => ({ id: `goods:${type}`, source: 'goods', type, path: 'goods', inRoom: true }))
}

/**
 * Every case of the house catalogue: the household types, the furniture of the plans (a type the house draws as a household object or as plants has its
 * plan path too, both cases, §17), the species the house's vegetation draws and the goods the house keeps.
 */
export function houseCatalogueCases(content: HouseCatalogueContent): HouseCatalogueCase[] {
  const household = content.household.map((type): HouseCatalogueCase => ({ id: `household:${type}`, source: 'household', type, path: 'household-assembly', inRoom: true }))
  return [...household, ...furnitureCases(content.furniture), ...vegetationCases(), ...goodsCases(content.goods)]
}

/** The id the room lays a case under: the household type, `furniture_<type>`, the goods item behind the room's prefix, the species id. */
export function houseCatalogueRoomId(params: HouseCatalogueRoomIdParams): string {
  const { entry } = params
  if (entry.source === 'furniture') return `${FURNITURE_ITEM_PREFIX}${entry.type}`
  if (entry.source === 'goods') return `${params.goodsPrefix}${entry.type}`
  return entry.type
}

/** The ids the whole-house room lays, once each, in the catalogue's order. */
export function houseCatalogueRoomIds(options: HouseCatalogueRoomOptions): string[] {
  return [...new Set(options.cases.filter((entry) => entry.inRoom).map((entry) => houseCatalogueRoomId({ entry, goodsPrefix: options.goodsPrefix })))]
}
