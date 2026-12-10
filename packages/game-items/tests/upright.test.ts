import { describe, expect, it } from 'vitest'

import { standsUpright } from '../src'

describe('o que fica de pé na mão', () => {
  it('lata, copo mais largo que alto e prato ficam de pé; o que tem líquido também', () => {
    expect(standsUpright({ shape: 'can', size: [0.08, 0.068, 0.079] })).toBe(true)
    expect(standsUpright({ shape: 'cup', size: [0.12, 0.08, 0.12] })).toBe(true)
    expect(standsUpright({ shape: 'dish', size: [0.25, 0.03, 0.25] })).toBe(true)
    expect(standsUpright({ shape: 'box', fluid: { liters: 1 }, size: [0.07, 0.2, 0.04] })).toBe(true)
  })

  it('a raiz, o peixe e a barra que o catálogo desenha como lata ficam deitados: segurados de pé, a ponta que vai à boca seria o lado deles', () => {
    expect(standsUpright({ shape: 'can', size: [0.4, 0.07, 0.07] })).toBe(false)
    expect(standsUpright({ shape: 'can', size: [0.3, 0.06, 0.1] })).toBe(false)
    expect(standsUpright({ shape: 'can', size: [0.15, 0.07, 0.01] })).toBe(false)
  })
})
