import { describe, expect, it } from 'vitest'

import { LIQUIDS } from '@adatechnology/game-fluids'
import { itemFluid } from '@adatechnology/game-items'

import { GOODS_ITEMS, ITEM_CONTRACTS } from '../src'
import type { KindedItem } from '../src'

// A bulk liquid (gasoline, diesel, kerosene, motor oil) is never a floor item on its own: the catalogue item is the vessel filled, whose mass is the empty vessel plus the
// liquid at the density of `game-fluids` `LIQUIDS` (gasoline 740 kg/m3, inside the 720-775 of the Brazilian ANP gasoline spec; diesel 830, inside the 815-850 of ANP diesel S10/S500; motor oil 880, typical of mineral engine oils).
const items = GOODS_ITEMS as unknown as readonly KindedItem[]
const liquidContract = ITEM_CONTRACTS.find((contract) => contract.id === 'liquid_container')!
/** The context a checker is run with (this contract reads only the entry): the item's own kind, and its chain as the one-kind chain. */
const contextOf = (item: KindedItem): { kind: string; chain: readonly string[] } => ({ kind: item.kind, chain: [item.kind] })
const densityOf = (liquid: string): number | undefined => LIQUIDS.find((entry) => entry.id === liquid)?.density
const bulk = items.filter((item) => item.category === 'fuel' && itemFluid(item) && densityOf(itemFluid(item)!.liquid) !== undefined)

describe('a bulk liquid of the catalogue is its vessel filled', () => {
  it('finds the five (the jerrycan, the 1 L cans and the oil bottle)', () => {
    expect(bulk.map((item) => item.id).sort()).toEqual(['diesel', 'fuel_jerrycan', 'gasoline', 'kerosene', 'motor_oil'])
  })

  it.each(bulk.map((item) => [item.id, item] as const))('%s: weight is the empty vessel plus density x volume', (_id, item) => {
    const fluid = itemFluid(item)!
    expect(item.container?.capacityLiters ?? 0, 'the vessel holds its liquid').toBeGreaterThanOrEqual(fluid.liters)
    expect(item.container?.emptyKg ?? 0, 'the empty vessel has a mass').toBeGreaterThan(0)
    expect(item.weight).toBeCloseTo((item.container?.emptyKg ?? 0) + (densityOf(fluid.liquid)! * fluid.liters) / 1000, 2)
    expect(liquidContract.check(item, contextOf(item))).toEqual([])
  })

  it('a bulk liquid with no vessel, or with the weight of the liquid alone, fails the contract', () => {
    const bare = { ...items.find((item) => item.id === 'gasoline')!, container: undefined } as KindedItem
    expect(liquidContract.check(bare, contextOf(bare))).toContain('a bulk liquid needs a container whose capacityLiters holds fluid.liters')
    const liquidOnly = { ...items.find((item) => item.id === 'gasoline')!, weight: 0.74 } as KindedItem
    expect(liquidContract.check(liquidOnly, contextOf(liquidOnly)).join()).toMatch(/is not the empty container/)
  })
})
