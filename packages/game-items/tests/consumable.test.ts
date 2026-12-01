import { describe, expect, it } from 'vitest'

import { barScale, consumableMassKg, consumableProblems, fullConsumable, isSpent, remainingShare, takeDose } from '../src'
import type { ConsumableSpec, ConsumableState } from '../src'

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
