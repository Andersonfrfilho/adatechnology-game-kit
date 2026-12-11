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
})
