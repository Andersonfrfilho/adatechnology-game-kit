import { describe, it, expect } from 'vitest'
import { checkTrussStability } from '@adatechnology/game-load-path'
import { POLE_CATEGORIES, validateModularSupport } from '../src/pole-modular'
import { DEFAULT_CATEGORY_POLES } from '../src/poles/categories'
import { TRANSMISSION_TOWERS, toTrussStabilityInput } from '../src/poles/transmission'

describe('Poles Categories & Transmission Towers', () => {
  it('validates every entry in DEFAULT_CATEGORY_POLES with zero errors', () => {
    expect(DEFAULT_CATEGORY_POLES.length).toBeGreaterThanOrEqual(11)
    for (const spec of DEFAULT_CATEGORY_POLES) {
      const res = validateModularSupport(spec)
      expect(res.errors, `Spec ${spec.id} had errors: ${res.errors.join(', ')}`).toEqual([])
      expect(res.ok, `Spec ${spec.id} failed validation`).toBe(true)
    }
  })

  it('validates every entry in TRANSMISSION_TOWERS with zero errors', () => {
    expect(TRANSMISSION_TOWERS).toHaveLength(9)
    for (const spec of TRANSMISSION_TOWERS) {
      const res = validateModularSupport(spec)
      expect(res.errors, `Tower ${spec.id} had errors: ${res.errors.join(', ')}`).toEqual([])
      expect(res.ok, `Tower ${spec.id} failed validation`).toBe(true)
    }
  })

  it('covers all 11 non-lighting categories in POLE_CATEGORIES', () => {
    const coveredCategories = new Set([
      ...DEFAULT_CATEGORY_POLES.map((p) => p.category),
      ...TRANSMISSION_TOWERS.map((p) => p.category),
    ])

    const requiredCategories = POLE_CATEGORIES.filter((c) => c !== 'lighting')
    expect(requiredCategories).toHaveLength(11)
    for (const cat of requiredCategories) {
      expect(coveredCategories.has(cat), `Category ${cat} is missing coverage`).toBe(true)
    }
  })

  it('differentiates all 9 transmission tower topologies with insulators and phase/shield attachments', () => {
    const byId = new Map(TRANSMISSION_TOWERS.map((t) => [t.id, t]))

    const doubleCircuitIds = [
      'tx_69kv_double',
      'tx_138kv_double',
      'tx_230kv_double',
      'tx_500kv_double_suspension',
      'tx_500kv_double_strain',
      'tx_400kv_monopole_double',
      'tx_400kv_cathead_double',
    ]
    for (const id of doubleCircuitIds) {
      const tower = byId.get(id)
      expect(tower, `Missing ${id}`).toBeDefined()
      expect(tower?.attachments.mv).toHaveLength(6)
    }

    for (const id of ['tx_400kv_portal_guyed', 'tx_400kv_y_delta']) {
      const tower = byId.get(id)
      expect(tower, `Missing ${id}`).toBeDefined()
      expect(tower?.attachments.mv).toHaveLength(3)
    }

    for (const id of ['tx_69kv_double', 'tx_138kv_double', 'tx_230kv_double']) {
      expect(byId.get(id)?.attachments.shield).toHaveLength(1)
    }

    for (const id of [
      'tx_500kv_double_suspension',
      'tx_500kv_double_strain',
      'tx_400kv_portal_guyed',
      'tx_400kv_y_delta',
      'tx_400kv_monopole_double',
      'tx_400kv_cathead_double',
    ]) {
      expect(byId.get(id)?.attachments.shield).toHaveLength(2)
    }

    const monopole = byId.get('tx_400kv_monopole_double')
    expect(monopole?.mast).toBe('steel_tapered')
    expect(monopole?.parts.find((p) => p.id === 'tx_400kv_monopole_double_mast')?.thickness).toBe(0.008)

    for (const tower of TRANSMISSION_TOWERS) {
      const insulators = tower.parts.filter((p) => p.role === 'insulator')
      expect(insulators.length, `${tower.id} needs ceramic insulators`).toBeGreaterThanOrEqual(3)
      for (const ins of insulators) {
        expect(ins.tears).toBe(true)
        expect(ins.material).toBe('ceramic')
      }
    }
  })

  it('checks truss stability and same-side leg overturning for lattice/portal towers and monopole', () => {
    for (const tower of TRANSMISSION_TOWERS) {
      const input = toTrussStabilityInput(tower)
      const stability = checkTrussStability(input)
      expect(stability.stable, `Tower ${tower.id} should be stable`).toBe(true)

      if (tower.truss) {
        expect(input.bays).toHaveLength(tower.truss.bays)
        for (const bay of input.bays) {
          expect(bay.diagonals.length).toBeGreaterThanOrEqual(tower.truss.minDiagonals ?? 1)
          expect(bay.upperParts.length).toBeGreaterThan(0)
        }
        expect(input.minSupportLegs).toBe(tower.mast === 'h_frame_portal' ? 2 : 3)

        // Deactivate 2 same-side legs (indices 0..1) -> must overturn
        const modifiedInput = {
          ...input,
          legs: input.legs.map((l, idx) => (idx < 2 ? { ...l, active: false } : l)),
        }
        const unstableResult = checkTrussStability(modifiedInput)
        expect(unstableResult.stable, `Tower ${tower.id} should fail when 2 same-side legs are inactive`).toBe(false)
        expect(unstableResult.overturning).toBe(true)
      } else {
        // Monopole stability: minSupportLegs = 1
        expect(input.minSupportLegs).toBe(1)
        const modifiedInput = {
          ...input,
          legs: input.legs.map((l) => ({ ...l, active: false })),
        }
        const unstableResult = checkTrussStability(modifiedInput)
        expect(unstableResult.stable).toBe(false)
        expect(unstableResult.overturning).toBe(true)
      }
    }
  })
})
