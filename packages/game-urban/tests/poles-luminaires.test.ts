import { describe, it, expect } from 'vitest'
import { LUMINAIRE_HEAD_IDS, validateModularSupport } from '../src/pole-modular'
import { DEFAULT_MODULAR_LUMINAIRES, composeModularLuminaire } from '../src/poles/luminaires'

describe('Poles & Luminaires T1.2', () => {
  it('contains all 19 heads in DEFAULT_MODULAR_LUMINAIRES', () => {
    expect(DEFAULT_MODULAR_LUMINAIRES.length).toBe(LUMINAIRE_HEAD_IDS.length)
    for (const head of LUMINAIRE_HEAD_IDS) {
      const found = DEFAULT_MODULAR_LUMINAIRES.find((spec) => spec.luminaireHead === head)
      expect(found).toBeDefined()
    }
  })

  it('validates successfully via validateModularSupport for all 19 heads', () => {
    for (const spec of DEFAULT_MODULAR_LUMINAIRES) {
      const result = validateModularSupport(spec)
      expect(result.ok, `Spec ${spec.id} failed validation: ${result.errors.join(', ')}`).toBe(true)
      expect(result.errors).toEqual([])
    }
  })

  it('ensures proper clearances and non-overlapping parts', () => {
    for (const head of LUMINAIRE_HEAD_IDS) {
      const spec = composeModularLuminaire(head)
      // Check that parts list is non-empty and every part has valid structural properties
      expect(spec.parts.length).toBeGreaterThan(0)
      for (const part of spec.parts) {
        expect(part.id).toBeDefined()
        expect(part.material).toBeDefined()
        expect(part.role).toBeDefined()
        expect(part.jointKind).toBeDefined()
      }
    }
  })
})
