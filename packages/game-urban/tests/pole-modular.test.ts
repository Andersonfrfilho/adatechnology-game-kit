import { describe, expect, it } from 'vitest'
import { MODULAR_GAP, flangedGussetBaseParts, toPoleAssemblySpec, validateModularSupport } from '../src/pole-modular'
import type { ModularSupportSpec } from '../src/pole-modular'

describe('pole-modular specification and conversion', () => {
  it('builds a valid flanged steel pole assembly with rebar/shell metadata and zero warnings', () => {
    const baseParts = flangedGussetBaseParts({ mastId: 'mast', baseRadius: 0.11, color: 0x45494e })
    const spec: ModularSupportSpec = {
      id: 'lighting_shoebox_test',
      category: 'lighting',
      base: 'flanged_gusset',
      mast: 'steel_tapered',
      bracket: 'l_cantilever',
      luminaireHead: 'shoebox_led',
      height: 8.5,
      embedment: 0,
      parts: [
        ...baseParts,
        {
          id: 'mast',
          kind: 'cylinder',
          center: [0, 0.02 + MODULAR_GAP + 4.24, 0],
          radiusTop: 0.07,
          radiusBottom: 0.11,
          height: 8.48,
          segments: 12,
          color: 0x45494e,
          role: 'column',
          material: 'steel',
          jointKind: 'weld',
          parentId: 'base_flange',
          thickness: 0.004,
        },
        {
          id: 'arm',
          kind: 'box',
          center: [0.45, 8.55, 0],
          size: [0.9, 0.08, 0.08],
          color: 0x45494e,
          role: 'beam',
          material: 'steel',
          jointKind: 'bolt',
          parentId: 'mast',
        },
        {
          id: 'lens',
          kind: 'box',
          center: [0.9, 8.49 - MODULAR_GAP, 0],
          size: [0.48, 0.03, 0.24],
          color: 0xeef4ff,
          emissive: true,
          role: 'lens',
          material: 'tempered_glass',
          jointKind: 'clip',
          parentId: 'arm',
          tag: 'lens_lit',
        },
      ],
      attachments: {},
      light: { color: 0xeef4ff, intensity: 1.4, distance: 26, y: 8.2, reach: 0.9 },
    }

    const validation = validateModularSupport(spec)
    expect(validation).toEqual({ ok: true, errors: [] })
    const assembly = toPoleAssemblySpec(spec)
    expect(assembly.parts.find((p) => p.id === 'mast')?.thickness).toBe(0.004)
    expect(assembly.destructible.joints).toHaveLength(7)
  })

  it('sets thin brittle porcelain shell defaults (thickness 0.01, fill 0.25) on ceramic insulators when omitted', () => {
    const spec: ModularSupportSpec = {
      id: 'dist_insulator_test',
      category: 'concrete_distribution',
      base: 'buried_embedment',
      mast: 'concrete_circular',
      height: 10,
      embedment: 1.5,
      parts: [
        {
          id: 'pole',
          kind: 'cylinder',
          center: [0, 5, 0],
          radiusTop: 0.1,
          radiusBottom: 0.16,
          height: 10,
          color: 0x888888,
          role: 'column',
          material: 'concrete',
          jointKind: 'weld',
          anchored: true,
        },
        {
          id: 'insulator_default',
          kind: 'cylinder',
          center: [0.3, 9.5, 0],
          radiusTop: 0.08,
          radiusBottom: 0.08,
          height: 0.14,
          color: 0xd8d4c8,
          role: 'insulator',
          material: 'ceramic',
          jointKind: 'bolt',
          parentId: 'pole',
          tears: true,
        },
        {
          id: 'insulator_explicit',
          kind: 'cylinder',
          center: [-0.3, 9.5, 0],
          radiusTop: 0.08,
          radiusBottom: 0.08,
          height: 0.14,
          color: 0xd8d4c8,
          role: 'insulator',
          material: 'ceramic',
          jointKind: 'bolt',
          parentId: 'pole',
          thickness: 0.015,
          tears: true,
        },
      ],
      attachments: {},
    }

    const assembly = toPoleAssemblySpec(spec)
    const defPart = assembly.destructible.parts.find((p) => p.id === 'insulator_default')
    const expPart = assembly.destructible.parts.find((p) => p.id === 'insulator_explicit')
    const polePart = assembly.destructible.parts.find((p) => p.id === 'pole')

    expect(defPart?.thickness).toBe(0.01)
    expect(defPart?.fill).toBe(0.25)
    expect(expPart?.thickness).toBe(0.015)
    expect(expPart?.fill).toBe(0.25)
    expect(polePart?.fill).toBeUndefined()
    expect(assembly.parts.find((p) => p.id === 'insulator_default')?.thickness).toBe(0.01)
  })
})
