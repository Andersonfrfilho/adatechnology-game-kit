import { ITEM_USES, LIQUIDS } from '@adatechnology/game-fluids'
import { HAND_USES, itemFluid } from '@adatechnology/game-items'
import { describe, expect, it } from 'vitest'

import { GOODS_ITEMS, GOODS_KINDS } from '../src'
import type { KindedItem } from '../src'

/**
 * What a house keeps in a bottle, a jug or a pot and runs out of a hole shot in it (criterion 5: liquid leaks), with the volume it is sold in. The leak comes from
 * `fluid` (game-items-three sizes the container the shell holds from it): an item without one keeps its contents however it is holed.
 */
const BOTTLED: Readonly<Record<string, { liquid: string; liters: number }>> = {
  detergent: { liquid: 'detergent', liters: 0.45 },
  bleach: { liquid: 'bleach', liters: 1 },
  fabric_softener: { liquid: 'fabric_softener', liters: 2 },
  disinfectant: { liquid: 'disinfectant', liters: 0.5 },
  shampoo: { liquid: 'shampoo', liters: 0.3 },
  yogurt: { liquid: 'yogurt', liters: 0.17 },
  paint_can: { liquid: 'paint', liters: 3.6 },
}

describe('the household products hold what they are sold with, and it runs out of a hole (CLAUDE.md §6, criterion 5)', () => {
  for (const [id, want] of Object.entries(BOTTLED)) {
    it(`${id} holds ${want.liters} L of ${want.liquid}, a liquid the fluids know`, () => {
      const item = GOODS_ITEMS.find((one) => one.id === id)
      expect(item, id).toBeDefined()
      expect(itemFluid(item!)).toEqual(want)
      expect(LIQUIDS.some((liquid) => liquid.id === want.liquid)).toBe(true)
    })
  }

  it('a box of washing powder holds its powder, which puffs out of a hole as flour and sugar do', () => {
    const box = GOODS_ITEMS.find((one) => one.id === 'laundry_powder') as KindedItem | undefined
    expect(box?.powder?.color).toBeTypeOf('number')
  })

  it('the new liquids are as thick and as heavy as the real ones: soap and shampoo run slowly, softener and disinfectant like water', () => {
    const of = (id: string) => LIQUIDS.find((liquid) => liquid.id === id)!
    const water = of('water')
    expect(of('shampoo').viscosity).toBeGreaterThan(of('detergent').viscosity)
    expect(of('detergent').viscosity).toBeGreaterThan(of('fabric_softener').viscosity)
    expect(of('disinfectant').viscosity).toBeLessThan(5 * water.viscosity)
    expect(of('yogurt').viscosity).toBeGreaterThan(of('milk').viscosity * 100)
    for (const id of ['detergent', 'shampoo', 'fabric_softener', 'disinfectant', 'yogurt']) expect(of(id).density).toBeGreaterThanOrEqual(water.density)
    for (const id of ['detergent', 'shampoo', 'fabric_softener', 'disinfectant']) expect(of(id).drink?.effects).toContain('poison')
  })
})

describe('every use a kind of item names is a use the body knows how to play (CLAUDE.md §18)', () => {
  it('the clip of each kind is a use in the hand or a use of a liquid: a can is opened by its seal, then eaten from or drunk from', () => {
    const known = new Set([...HAND_USES.map((use) => use.id), ...ITEM_USES.map((use) => use.id)])
    const kinds = GOODS_KINDS as readonly { readonly id: string; readonly defaults?: { readonly use?: { readonly clip?: string } } }[]
    const unknown = kinds.filter((kind) => kind.defaults?.use?.clip !== undefined && !known.has(kind.defaults.use.clip)).map((kind) => `${kind.id}: ${kind.defaults?.use?.clip}`)
    expect(unknown).toEqual([])
  })
})
