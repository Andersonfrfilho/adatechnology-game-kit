import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { TYPE_MAP } from '@adatechnology/game-floorplan-interactables'
import { residentialItems } from '@adatechnology/game-floorplan-residential'
import { HOUSEHOLD_TYPES } from '@adatechnology/game-interactables-household'
import { GOODS_HOUSE_POOLS } from '@adatechnology/game-items-goods'
import { defaultHouseCatalogueContent } from '@adatechnology/game-kit-defaults'
import { getSpecies } from '@adatechnology/game-vegetation-species'
import { describe, expect, it } from 'vitest'

import {
  OTHER_DOMAIN_FURNITURE,
  PLAN_FURNITURE_WITHOUT_PIECE,
  houseCatalogueCases,
  houseCatalogueRoomIds,
  houseVegetationMaps,
  planCatalogueTypes,
  planFurnitureTypes,
} from '../src/testing'
import type { HouseCatalogueCase } from '../src/testing'

/** The whole-house room of the furniture area: it must lay the SDK's list, never one of its own (spec 024, G0). */
const ROOM = fileURLToPath(new URL('../../../examples/interactables-test-area/src', import.meta.url))
const ROOM_FILES = ['house-complete-layout.ts', 'house-complete.ts', 'entry.js']
/** The SDK lists a room with a catalogue of its own would read. */
const RAW_LISTS = ['HOUSEHOLD_TYPES', 'defaultFurnitureCatalog', 'residentialItems', 'TYPE_MAP']
const GOODS_PREFIX = 'goods/'

const content = defaultHouseCatalogueContent()
const cases = houseCatalogueCases(content)
const furnitureTypes = (): string[] => planFurnitureTypes(content.furniture)
const bySource = (source: HouseCatalogueCase['source']): HouseCatalogueCase[] => cases.filter((entry) => entry.source === source)
const plantTypes = (): Set<string> => {
  const { VEG_MAP, VEG_PLANTER } = houseVegetationMaps()
  return new Set([...Object.keys(VEG_MAP), ...Object.keys(VEG_PLANTER)])
}

describe('houseCatalogueCases', () => {
  it('has one case per id', () => {
    expect(new Set(cases.map((entry) => entry.id)).size).toBe(cases.length)
  })

  it('runs on the kit\'s default content: the SDK lists themselves', () => {
    expect(content.household).toBe(HOUSEHOLD_TYPES)
    expect(content.furniture).toBe(residentialItems)
    expect(content.goods).toBe(GOODS_HOUSE_POOLS)
  })

  it('takes every household type, by the household assembly, and lays each object once: a size of another type is run by the guards, not laid again', () => {
    const household = bySource('household')
    expect(household.map((entry) => entry.type)).toEqual(HOUSEHOLD_TYPES)
    expect(household.every((entry) => entry.path === 'household-assembly')).toBe(true)
    const sizes = household.filter((entry) => entry.variantOf !== undefined)
    expect(sizes.map((entry) => entry.type)).toEqual(['gourmet_counter_small'])
    expect(sizes.every((entry) => !entry.inRoom && household.some((other) => other.type === entry.variantOf && other.inRoom))).toBe(true)
    expect(household.filter((entry) => entry.variantOf === undefined).every((entry) => entry.inRoom)).toBe(true)
  })

  it('takes every goods item a house keeps, once', () => {
    const items = new Set(Object.values(GOODS_HOUSE_POOLS.pools).flatMap((pool) => pool.map((entry) => entry.item)))
    expect(new Set(bySource('goods').map((entry) => entry.type))).toEqual(items)
    expect(bySource('goods')).toHaveLength(items.size)
  })

  it('takes every species the house draws for a plant of its plan, and each one is a species of game-vegetation-species', () => {
    const { VEG_MAP, VEG_PLANTER } = houseVegetationMaps()
    const species = new Set([...Object.values(VEG_MAP), ...Object.values(VEG_PLANTER)].flat())
    expect(new Set(bySource('vegetation').map((entry) => entry.type))).toEqual(species)
    expect([...species].filter((id) => getSpecies(id) === undefined)).toEqual([])
  })

  it('takes every furniture type of the plans but the declared ones by its plan path, and by the household assembly too where the house draws it so (§17)', () => {
    const furniture = bySource('furniture')
    expect(new Set(furniture.map((entry) => entry.type))).toEqual(new Set(furnitureTypes()))
    for (const type of furnitureTypes()) {
      const ids = furniture.filter((entry) => entry.type === type).map((entry) => entry.id)
      if (type in TYPE_MAP) expect(ids, type).toEqual([`furniture:${type}@plan`, `furniture:${type}@household-assembly`])
      else expect(ids, type).toEqual([`furniture:${type}@plan`])
    }
  })

  it('lays a plan type the house draws as a household object only as that object, a size variant as its base object, and no plan plant (its species are laid)', () => {
    const laid = bySource('furniture').filter((entry) => entry.inRoom).map((entry) => entry.type)
    expect(laid.filter((type) => type in TYPE_MAP)).toEqual([])
    expect(laid.filter((type) => plantTypes().has(type))).toEqual([])
    expect(laid).not.toContain('hanging_plant')
    expect(bySource('vegetation').every((entry) => entry.inRoom)).toBe(true)
    expect(bySource('furniture').filter((entry) => entry.path === 'household-assembly').every((entry) => typeof entry.householdType === 'string')).toBe(true)
  })

  it('turns a size of the same object into one room case: the base when the catalogue has it, else the first size, and every size keeps its guard case', () => {
    const plan = bySource('furniture').filter((entry) => entry.path === 'plan')
    const variantOf = (type: string): string | undefined => plan.find((entry) => entry.type === type)?.variantOf
    expect(variantOf('office_desk_large')).toBe('office_desk')
    expect(variantOf('pool_large')).toBe('pool')
    expect(variantOf('dining_table_round')).toBe('dining_table')
    expect(variantOf('picture_large')).toBe('picture_small')
    expect(variantOf('picture_small')).toBeUndefined()
    expect(plan.filter((entry) => entry.variantOf !== undefined).every((entry) => !entry.inRoom)).toBe(true)
    expect(plan.filter((entry) => entry.variantOf !== undefined)).not.toHaveLength(0)
  })

  it('leaves out the vehicles and the outbuilding (owner, 2026-12-04), and each declared category still exists in the residential catalogue', () => {
    const categories = new Set(residentialItems.map((entry) => entry.category))
    expect(Object.keys(OTHER_DOMAIN_FURNITURE).filter((category) => !categories.has(category))).toEqual([])
    const out = residentialItems.filter((entry) => (entry.category ?? '') in OTHER_DOMAIN_FURNITURE).map((entry) => entry.type)
    expect(out.sort()).toEqual(['bicycle', 'car', 'car_small', 'motorcycle', 'outbuilding'])
    expect(cases.filter((entry) => out.includes(entry.type))).toEqual([])
  })

  it('declares only types that are still in the catalogue as not drawing on their own', () => {
    expect(Object.keys(PLAN_FURNITURE_WITHOUT_PIECE).filter((type) => !planCatalogueTypes(content.furniture).includes(type))).toEqual([])
    expect(cases.filter((entry) => entry.type in PLAN_FURNITURE_WITHOUT_PIECE && entry.source === 'furniture')).toEqual([])
  })

  it('follows the SDK list: a household type taken out drops one case', () => {
    const removed = HOUSEHOLD_TYPES.pop() as string
    try {
      expect(houseCatalogueCases(content)).toHaveLength(cases.length - 1)
      expect(houseCatalogueCases(content).some((entry) => entry.id === `household:${removed}`)).toBe(false)
    } finally {
      HOUSEHOLD_TYPES.push(removed)
    }
  })
})

describe('the whole-house room lays the SDK list', () => {
  it('gives each laid case one room id', () => {
    const ids = houseCatalogueRoomIds({ goodsPrefix: GOODS_PREFIX, cases })
    expect(ids).toHaveLength(cases.filter((entry) => entry.inRoom).length)
    expect(ids.filter((id) => id.startsWith(GOODS_PREFIX))).toHaveLength(bySource('goods').length)
  })

  it('builds its catalogue from houseCatalogueCases on the kit\'s default content and reads no SDK list of its own', () => {
    const layout = readFileSync(join(ROOM, 'house-complete-layout.ts'), 'utf8')
    expect(layout).toMatch(/import \{[^}]*\bhouseCatalogueCases\b[^}]*\} from '@adatechnology\/game-floorplan-three\/testing'/)
    expect(layout).toMatch(/import \{[^}]*\bdefaultHouseCatalogueContent\b[^}]*\} from '@adatechnology\/game-kit-defaults'/)
    expect(layout).toMatch(/houseCatalogueCases\(defaultHouseCatalogueContent\(\)\)/)
    const raw = ROOM_FILES.flatMap((file) => {
      const source = readFileSync(join(ROOM, file), 'utf8')
      return RAW_LISTS.filter((name) => new RegExp(`\\b${name}\\b`).test(source)).map((name) => `${file}: ${name}`)
    })
    expect(raw).toEqual([])
  })
})
