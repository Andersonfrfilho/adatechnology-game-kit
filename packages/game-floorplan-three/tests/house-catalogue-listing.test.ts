import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { residentialItems } from '@adatechnology/game-floorplan-residential'
import { createHousehold } from '@adatechnology/game-interactables-household'
import { GOODS_STRINGS } from '@adatechnology/game-items-goods'
import { defaultHouseCatalogueContent } from '@adatechnology/game-kit-defaults'
import { describe, expect, it } from 'vitest'

import { OTHER_DOMAIN_FURNITURE, PLAN_FURNITURE_WITHOUT_PIECE, houseCatalogueCases, planCatalogueTypes } from '../src/testing'
import { TEXT } from '../src/test-area/text'

/**
 * The house catalogue as data for tools/kit-audit/catalog.mjs (spec 024, G1): the audit reads no build, so this test writes every case of
 * `houseCatalogueCases()` with its pt-BR name and catalogue category, plus the residential types that are not cases and why, and fails while the file
 * is stale. UPDATE_CATALOGUE_LISTING=1 rewrites it.
 */
const LISTING = fileURLToPath(new URL('./fixtures/house-catalogue.json', import.meta.url))
const UPDATE_VARIABLE = 'UPDATE_CATALOGUE_LISTING'

interface ListingRow {
  readonly id: string
  readonly source: string
  readonly type: string
  readonly path: string
  readonly inRoom: boolean
  readonly name: string
  readonly category?: string
}

function listing(): { $comment: string; rows: ListingRow[] } {
  const content = defaultHouseCatalogueContent()
  const household = new Map(createHousehold({ locale: 'pt-BR' }).types.map((type) => [type.id, type.name]))
  const furnitureNames = TEXT['pt-BR']?.furniture ?? {}
  const categories = new Map(residentialItems.map((item) => [item.type, item.category]))
  const nameOf = (source: string, type: string): string => {
    if (source === 'household') return household.get(type) ?? type
    if (source === 'goods') return GOODS_STRINGS['pt-BR'][`item.${type}`] ?? type
    return furnitureNames[type] ?? type
  }
  const rows: ListingRow[] = houseCatalogueCases(content).map((entry) => {
    const category = entry.source === 'furniture' ? categories.get(entry.type) : undefined
    return { id: entry.id, source: entry.source, type: entry.type, path: entry.path, inRoom: entry.inRoom, name: nameOf(entry.source, entry.type), ...(category === undefined ? {} : { category }) }
  })
  const cased = new Set(rows.filter((row) => row.source === 'furniture').map((row) => row.type))
  for (const type of planCatalogueTypes(content.furniture).filter((type) => !cased.has(type))) {
    const category = categories.get(type)
    const path = Object.hasOwn(PLAN_FURNITURE_WITHOUT_PIECE, type) ? 'without-piece' : Object.hasOwn(OTHER_DOMAIN_FURNITURE, category ?? '') ? 'other-domain' : 'unknown'
    rows.push({ id: `furniture:${type}@${path}`, source: 'furniture', type, path, inRoom: false, name: nameOf('furniture', type), ...(category === undefined ? {} : { category }) })
  }
  return { $comment: `Written by packages/game-floorplan-three/tests/house-catalogue-listing.test.ts (${UPDATE_VARIABLE}=1); read by tools/kit-audit/catalog.mjs. Do not edit by hand.`, rows }
}

describe('house catalogue listing for the kit audit', () => {
  const fresh = `${JSON.stringify(listing(), null, 1)}\n`

  it('lists every residential type, and none of them for an unknown reason', () => {
    const rows = (JSON.parse(fresh) as { rows: ListingRow[] }).rows
    expect(rows.filter((row) => row.path === 'unknown').map((row) => row.type)).toEqual([])
    expect(new Set(rows.filter((row) => row.source === 'furniture').map((row) => row.type))).toEqual(new Set(planCatalogueTypes(residentialItems)))
  })

  it('is the file the audit reads', () => {
    if (process.env[UPDATE_VARIABLE] === '1') writeFileSync(LISTING, fresh)
    const committed = existsSync(LISTING) ? readFileSync(LISTING, 'utf8') : ''
    expect(committed === fresh, `${LISTING} is stale: run the test with ${UPDATE_VARIABLE}=1`).toBe(true)
  })
})
