import { describe, expect, it } from 'vitest'

import { barScale, checkItems, consumableLiters, consumableMassKg, consumableProblems, fullConsumable, isSpent, itemFluid, remainingShare, takeDose } from '../src'
import type { CategoryDef, ConsumableSpec, ConsumableState, ItemDef } from '../src'
import { DEFAULT_RULES } from '../src/rules'

const SOAP: ConsumableSpec = { form: 'bar', unit: 'g', amount: 100, dose: 1.5, emptyKg: 0 }
const SHAMPOO: ConsumableSpec = { form: 'liquid', unit: 'ml', amount: 300, dose: 8, emptyKg: 0.044, density: 1.02 }

const useUntilEmpty = (spec: ConsumableSpec, dose?: number): { uses: number; last: ConsumableState } => {
  let state = fullConsumable(spec)
  let uses = 0
  for (;;) {
    const result = takeDose(spec, state, dose)
    if (result.empty) return { uses, last: state }
    state = result.state
    uses++
  }
}

describe('consumable items', () => {
  it('starts full and spends one dose a use', () => {
    const first = takeDose(SHAMPOO, fullConsumable(SHAMPOO))
    expect(first.taken).toBe(8)
    expect(first.state.remaining).toBe(292)
    expect(first.short).toBe(false)
    expect(first.empty).toBe(false)
    expect(first.spent).toBe(false)
    expect(remainingShare(SHAMPOO, first.state)).toBeCloseTo(292 / 300)
  })

  it('takes the dose the action asks for (washing the hands spends less soap than the whole body)', () => {
    const hands = takeDose(SOAP, fullConsumable(SOAP), 0.4)
    expect(hands.taken).toBe(0.4)
    expect(hands.state.remaining).toBeCloseTo(99.6)
  })

  it('gives the last of it short and then refuses: the item is empty', () => {
    const almost = takeDose(SHAMPOO, { remaining: 3 })
    expect(almost.taken).toBe(3)
    expect(almost.short).toBe(true)
    expect(almost.spent).toBe(true)
    expect(isSpent(almost.state)).toBe(true)
    const none = takeDose(SHAMPOO, almost.state)
    expect(none.empty).toBe(true)
    expect(none.taken).toBe(0)
    expect(none.state).toBe(almost.state)
  })

  it('lasts as many uses as it holds doses', () => {
    expect(useUntilEmpty(SHAMPOO).uses).toBe(Math.ceil(300 / 8))
    expect(useUntilEmpty(SOAP).uses).toBe(Math.ceil(100 / 1.5))
    expect(isSpent(useUntilEmpty(SOAP).last)).toBe(true)
  })

  it('wears a bar down on every face, with the volume of the soap left', () => {
    expect(barScale(SOAP, fullConsumable(SOAP))).toBe(1)
    const half = barScale(SOAP, { remaining: 50 })
    expect(half ** 3).toBeCloseTo(0.5)
    expect(barScale(SOAP, { remaining: 0 })).toBe(0)
    expect(barScale(SHAMPOO, { remaining: 10 })).toBe(1)
  })

  it('weighs the packaging plus what is left', () => {
    expect(consumableMassKg(SOAP, fullConsumable(SOAP))).toBeCloseTo(0.1)
    expect(consumableMassKg(SHAMPOO, fullConsumable(SHAMPOO))).toBeCloseTo(0.044 + 0.306)
    expect(consumableMassKg(SHAMPOO, { remaining: 0 })).toBeCloseTo(0.044)
  })

  it('reports a spec that cannot be used', () => {
    expect(consumableProblems(SOAP)).toEqual([])
    expect(consumableProblems({ ...SOAP, dose: 0 })).toHaveLength(1)
    expect(consumableProblems({ ...SOAP, dose: 200 })).toHaveLength(1)
    expect(consumableProblems({ ...SOAP, unit: 'ml' })).toHaveLength(1)
    expect(consumableProblems({ ...SHAMPOO, density: 0 })).toHaveLength(1)
    expect(consumableProblems({ ...SHAMPOO, emptyKg: -1, amount: 0 })).toHaveLength(3)
  })
})

describe('one volume per item that spends its liquid (itemFluid)', () => {
  const DETERGENT = { form: 'liquid', unit: 'ml', amount: 450, dose: 5, emptyKg: 0.03, density: 1.03 } as const satisfies ConsumableSpec

  it('the litres come from the consumable: a bottle of detergent of 450 ml holds 0.45 l', () => {
    expect(itemFluid({ fluid: { liquid: 'detergent' }, consumable: DETERGENT })).toEqual({ liquid: 'detergent', liters: 0.45 })
    expect(consumableLiters(DETERGENT)).toBeCloseTo(0.45)
    expect(consumableLiters(SOAP)).toBeUndefined()
  })

  it('an item that spends nothing keeps the litres of its fluid (a can of soda)', () => {
    expect(itemFluid({ fluid: { liquid: 'soda', liters: 0.35 } })).toEqual({ liquid: 'soda', liters: 0.35 })
    expect(itemFluid({})).toBeUndefined()
  })

  it('the catalog refuses an item that says its volume twice, or a liquid with none', () => {
    const items = new Map<string, ItemDef>([
      ['twice', { id: 'twice', name: 'Twice', category: 'hygiene', rarity: 'common', size: [0.06, 0.2, 0.06], weight: 0.5, fluid: { liquid: 'detergent', liters: 0.5 }, consumable: DETERGENT } as ItemDef],
      ['none', { id: 'none', name: 'None', category: 'hygiene', rarity: 'common', size: [0.06, 0.2, 0.06], weight: 0.5, fluid: { liquid: 'water' } } as ItemDef],
      ['once', { id: 'once', name: 'Once', category: 'hygiene', rarity: 'common', size: [0.06, 0.2, 0.06], weight: 0.5, fluid: { liquid: 'detergent' }, consumable: DETERGENT } as ItemDef],
    ])
    const problems = checkItems({ items, categories: new Map([['hygiene', { id: 'hygiene' } as CategoryDef]]), places: new Map(), containers: new Map(), rules: DEFAULT_RULES })
    expect(problems.filter((problem) => problem.includes('volume'))).toEqual([
      'item "twice" says its volume twice (fluid.liters and the liquid consumable): leave fluid.liters out',
      'item "none" holds a liquid with no volume (fluid.liters, or a liquid consumable)',
    ])
  })
})
