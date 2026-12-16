import type {
  LuminaireHeadId,
  ModularPrimitive,
  ModularSupportSpec,
} from '../pole-modular'
import {
  LUMINAIRE_HEAD_IDS,
  MODULAR_GAP,
  flangedGussetBaseParts,
} from '../pole-modular'

export type LuminaireComposeOptions = {
  readonly id?: string
  readonly height?: number
  readonly mastColor?: number
  readonly lensColor?: number
  readonly base?: 'flanged_gusset' | 'buried_embedment' | 'pedestal_concrete'
  readonly offGrid?: boolean
}

const DEFAULT_HEIGHT = 6.0
const DEFAULT_MAST_COLOR = 0x3b4252
const DEFAULT_LENS_COLOR = 0xebdbb2
const STEEL_MATERIAL = 'steel' as const
const ALUMINIUM_MATERIAL = 'aluminium' as const
const CAST_IRON_MATERIAL = 'cast_iron' as const
const GLASS_MATERIAL = 'glass' as const
const TEMPERED_GLASS_MATERIAL = 'tempered_glass' as const

export function composeModularLuminaire(
  head: LuminaireHeadId,
  options?: LuminaireComposeOptions
): ModularSupportSpec {
  const poleId = options?.id ?? `luminaire_${head}`
  const height = options?.height ?? DEFAULT_HEIGHT
  const mastColor = options?.mastColor ?? DEFAULT_MAST_COLOR
  const lensColor = options?.lensColor ?? DEFAULT_LENS_COLOR
  const baseKind = options?.base ?? 'flanged_gusset'

  const parts: ModularPrimitive[] = []

  // Base setup
  if (baseKind === 'flanged_gusset') {
    parts.push(...flangedGussetBaseParts({ mastId: 'mast_shaft', baseRadius: 0.12, color: mastColor, material: STEEL_MATERIAL }))
  } else if (baseKind === 'pedestal_concrete') {
    parts.push(
      {
        id: 'base_pedestal',
        kind: 'box',
        center: [0, 0.25, 0],
        size: [0.5, 0.5, 0.5],
        color: 0xd8dee9,
        role: 'foundation',
        material: 'concrete',
        jointKind: 'bolt',
        anchored: true,
      },
      {
        id: 'base_flange',
        kind: 'box',
        center: [0, 0.5 + MODULAR_GAP + 0.015, 0],
        size: [0.35, 0.03, 0.35],
        color: mastColor,
        role: 'foundation',
        material: STEEL_MATERIAL,
        jointKind: 'bolt',
        parentId: 'base_pedestal',
        thickness: 0.03,
      }
    )
  } else {
    // buried_embedment
    parts.push({
      id: 'base_flange',
      kind: 'cylinder',
      center: [0, 0.5, 0],
      radiusTop: 0.12,
      radiusBottom: 0.14,
      height: 1.0,
      color: 0xd8dee9,
      role: 'foundation',
      material: 'concrete',
      jointKind: 'weld',
      anchored: true,
    })
  }

  const baseTopY = baseKind === 'flanged_gusset' ? 0.02 : baseKind === 'pedestal_concrete' ? 0.53 : 1.0
  const mastHeight = height - baseTopY - 0.4

  // Tapered steel shaft
  parts.push({
    id: 'mast_shaft',
    kind: 'cylinder',
    center: [0, baseTopY + MODULAR_GAP + mastHeight / 2, 0],
    radiusTop: 0.07,
    radiusBottom: 0.11,
    height: mastHeight,
    color: mastColor,
    role: 'column',
    material: STEEL_MATERIAL,
    jointKind: 'weld',
    parentId: 'base_flange',
    thickness: 0.004,
  })

  const topY = baseTopY + mastHeight + MODULAR_GAP * 2

  // Distinct geometry for each of the 19 heads
  switch (head) {
    case 'flood_asymmetric':
      parts.push(
        {
          id: 'bracket_tenon',
          kind: 'box',
          center: [0, topY + 0.15, 0],
          size: [0.08, 0.3, 0.08],
          color: mastColor,
          role: 'beam',
          material: ALUMINIUM_MATERIAL,
          jointKind: 'weld',
          parentId: 'mast_shaft',
        },
        {
          id: 'flood_body',
          kind: 'box',
          center: [0.2, topY + 0.25, 0],
          size: [0.35, 0.25, 0.2],
          color: mastColor,
          role: 'equipment',
          material: ALUMINIUM_MATERIAL,
          jointKind: 'bolt',
          parentId: 'bracket_tenon',
        },
        {
          id: 'flood_lens',
          kind: 'box',
          center: [0.38 + MODULAR_GAP, topY + 0.25, 0],
          size: [0.02, 0.21, 0.16],
          color: lensColor,
          emissive: true,
          role: 'lens',
          material: TEMPERED_GLASS_MATERIAL,
          jointKind: 'glue',
          parentId: 'flood_body',
          tag: 'lens_lit',
        }
      )
      break

    case 'shoebox_led':
      parts.push(
        {
          id: 'bracket_arm',
          kind: 'cylinder',
          center: [0.2, topY + 0.05, 0],
          radiusTop: 0.03,
          radiusBottom: 0.03,
          height: 0.4,
          rotation: [0, 0, Math.PI / 2],
          color: mastColor,
          role: 'beam',
          material: ALUMINIUM_MATERIAL,
          jointKind: 'weld',
          parentId: 'mast_shaft',
        },
        {
          id: 'shoebox_housing',
          kind: 'box',
          center: [0.45, topY + 0.05, 0],
          size: [0.5, 0.12, 0.3],
          color: mastColor,
          role: 'equipment',
          material: ALUMINIUM_MATERIAL,
          jointKind: 'bolt',
          parentId: 'bracket_arm',
        },
        {
          id: 'shoebox_panel',
          kind: 'box',
          center: [0.45, topY - 0.06 - MODULAR_GAP, 0],
          size: [0.44, 0.02, 0.24],
          color: lensColor,
          emissive: true,
          role: 'lens',
          material: TEMPERED_GLASS_MATERIAL,
          jointKind: 'glue',
          parentId: 'shoebox_housing',
          tag: 'lens_lit',
        }
      )
      break

    case 'slim_bar_cantilever':
      parts.push(
        {
          id: 'cantilever_arm',
          kind: 'box',
          center: [0.25, topY + 0.2, 0],
          size: [0.5, 0.05, 0.05],
          color: mastColor,
          role: 'beam',
          material: ALUMINIUM_MATERIAL,
          jointKind: 'weld',
          parentId: 'mast_shaft',
        },
        {
          id: 'slim_bar_housing',
          kind: 'box',
          center: [0.45, topY + 0.12, 0],
          size: [0.12, 0.1, 0.35],
          color: mastColor,
          role: 'equipment',
          material: ALUMINIUM_MATERIAL,
          jointKind: 'weld',
          parentId: 'cantilever_arm',
        },
        {
          id: 'slim_bar_strip',
          kind: 'box',
          center: [0.45, topY + 0.06 - MODULAR_GAP, 0],
          size: [0.08, 0.02, 0.3],
          color: lensColor,
          emissive: true,
          role: 'lens',
          material: TEMPERED_GLASS_MATERIAL,
          jointKind: 'glue',
          parentId: 'slim_bar_housing',
          tag: 'lens_lit',
        }
      )
      break

    case 'heritage_hex_lantern':
      parts.push(
        {
          id: 'lantern_base',
          kind: 'cylinder',
          center: [0, topY + 0.08, 0],
          radiusTop: 0.12,
          radiusBottom: 0.15,
          height: 0.16,
          segments: 6,
          color: mastColor,
          role: 'equipment',
          material: CAST_IRON_MATERIAL,
          jointKind: 'bolt',
          parentId: 'mast_shaft',
        },
        {
          id: 'lantern_glass',
          kind: 'cylinder',
          center: [0, topY + 0.28 + MODULAR_GAP, 0],
          radiusTop: 0.14,
          radiusBottom: 0.12,
          height: 0.24,
          segments: 6,
          color: lensColor,
          emissive: true,
          role: 'lens',
          material: GLASS_MATERIAL,
          jointKind: 'glue',
          parentId: 'lantern_base',
          tag: 'lens_lit',
        },
        {
          id: 'lantern_cap',
          kind: 'cone',
          center: [0, topY + 0.45 + MODULAR_GAP * 2, 0],
          radiusTop: 0.02,
          radiusBottom: 0.16,
          height: 0.16,
          segments: 6,
          color: mastColor,
          role: 'equipment',
          material: CAST_IRON_MATERIAL,
          jointKind: 'bolt',
          parentId: 'lantern_glass',
        }
      )
      break

    case 'bell_pendant':
      parts.push(
        {
          id: 'pendant_bracket',
          kind: 'box',
          center: [0.15, topY + 0.2, 0],
          size: [0.3, 0.06, 0.06],
          color: mastColor,
          role: 'beam',
          material: ALUMINIUM_MATERIAL,
          jointKind: 'weld',
          parentId: 'mast_shaft',
        },
        {
          id: 'bell_dome',
          kind: 'cone',
          center: [0.3, topY + 0.05, 0],
          radiusTop: 0.04,
          radiusBottom: 0.22,
          height: 0.2,
          color: mastColor,
          role: 'equipment',
          material: ALUMINIUM_MATERIAL,
          jointKind: 'bolt',
          parentId: 'pendant_bracket',
        },
        {
          id: 'bell_lens',
          kind: 'cylinder',
          center: [0.3, topY - 0.06 - MODULAR_GAP, 0],
          radiusTop: 0.18,
          radiusBottom: 0.18,
          height: 0.04,
          color: lensColor,
          emissive: true,
          role: 'lens',
          material: GLASS_MATERIAL,
          jointKind: 'glue',
          parentId: 'bell_dome',
          tag: 'lens_lit',
        }
      )
      break

    case 'heritage_double_gooseneck':
      parts.push(
        {
          id: 'cross_bar',
          kind: 'cylinder',
          center: [0, topY + 0.15, 0],
          radiusTop: 0.03,
          radiusBottom: 0.03,
          height: 0.8,
          rotation: [0, 0, Math.PI / 2],
          color: mastColor,
          role: 'beam',
          material: STEEL_MATERIAL,
          jointKind: 'weld',
          parentId: 'mast_shaft',
        },
        {
          id: 'shade_left',
          kind: 'cone',
          center: [-0.4, topY, 0],
          radiusTop: 0.04,
          radiusBottom: 0.18,
          height: 0.18,
          color: mastColor,
          role: 'equipment',
          material: CAST_IRON_MATERIAL,
          jointKind: 'bolt',
          parentId: 'cross_bar',
        },
        {
          id: 'lens_left',
          kind: 'cylinder',
          center: [-0.4, topY - 0.1 - MODULAR_GAP, 0],
          radiusTop: 0.14,
          radiusBottom: 0.14,
          height: 0.04,
          color: lensColor,
          emissive: true,
          role: 'lens',
          material: GLASS_MATERIAL,
          jointKind: 'glue',
          parentId: 'shade_left',
          tag: 'lens_lit',
        },
        {
          id: 'shade_right',
          kind: 'cone',
          center: [0.4, topY, 0],
          radiusTop: 0.04,
          radiusBottom: 0.18,
          height: 0.18,
          color: mastColor,
          role: 'equipment',
          material: CAST_IRON_MATERIAL,
          jointKind: 'bolt',
          parentId: 'cross_bar',
        },
        {
          id: 'lens_right',
          kind: 'cylinder',
          center: [0.4, topY - 0.1 - MODULAR_GAP, 0],
          radiusTop: 0.14,
          radiusBottom: 0.14,
          height: 0.04,
          color: lensColor,
          emissive: true,
          role: 'lens',
          material: GLASS_MATERIAL,
          jointKind: 'glue',
          parentId: 'shade_right',
          tag: 'lens_lit',
        }
      )
      break

    case 'bollard_column':
      parts.push(
        {
          id: 'bollard_shaft',
          kind: 'cylinder',
          center: [0, baseTopY + mastHeight / 2, 0],
          radiusTop: 0.15,
          radiusBottom: 0.15,
          height: mastHeight,
          color: mastColor,
          role: 'column',
          material: ALUMINIUM_MATERIAL,
          jointKind: 'bolt',
          parentId: 'base_flange',
        },
        {
          id: 'recessed_strip',
          kind: 'box',
          center: [0.12, baseTopY + mastHeight - 0.5, 0],
          size: [0.04, 0.8, 0.08],
          color: lensColor,
          emissive: true,
          role: 'lens',
          material: TEMPERED_GLASS_MATERIAL,
          jointKind: 'glue',
          parentId: 'bollard_shaft',
          tag: 'lens_lit',
        }
      )
      break

    case 't_bar_linear':
      parts.push(
        {
          id: 't_bar_stem',
          kind: 'box',
          center: [0, topY + 0.1, 0],
          size: [0.06, 0.2, 0.06],
          color: mastColor,
          role: 'beam',
          material: ALUMINIUM_MATERIAL,
          jointKind: 'weld',
          parentId: 'mast_shaft',
        },
        {
          id: 't_bar_cross',
          kind: 'box',
          center: [0, topY + 0.22, 0],
          size: [1.0, 0.08, 0.15],
          color: mastColor,
          role: 'equipment',
          material: ALUMINIUM_MATERIAL,
          jointKind: 'bolt',
          parentId: 't_bar_stem',
        },
        {
          id: 't_bar_strip_1',
          kind: 'box',
          center: [-0.3, topY + 0.17 - MODULAR_GAP, 0],
          size: [0.3, 0.02, 0.1],
          color: lensColor,
          emissive: true,
          role: 'lens',
          material: TEMPERED_GLASS_MATERIAL,
          jointKind: 'glue',
          parentId: 't_bar_cross',
          tag: 'lens_lit',
        },
        {
          id: 't_bar_strip_2',
          kind: 'box',
          center: [0.3, topY + 0.17 - MODULAR_GAP, 0],
          size: [0.3, 0.02, 0.1],
          color: lensColor,
          emissive: true,
          role: 'lens',
          material: TEMPERED_GLASS_MATERIAL,
          jointKind: 'glue',
          parentId: 't_bar_cross',
          tag: 'lens_lit',
        }
      )
      break

    case 'twin_globe_horizontal':
      parts.push(
        {
          id: 'cross_bar_h',
          kind: 'cylinder',
          center: [0, topY + 0.1, 0],
          radiusTop: 0.03,
          radiusBottom: 0.03,
          height: 0.7,
          rotation: [0, 0, Math.PI / 2],
          color: mastColor,
          role: 'beam',
          material: ALUMINIUM_MATERIAL,
          jointKind: 'weld',
          parentId: 'mast_shaft',
        },
        {
          id: 'globe_left',
          kind: 'cylinder',
          center: [-0.35, topY + 0.25, 0],
          radiusTop: 0.15,
          radiusBottom: 0.15,
          height: 0.3,
          color: lensColor,
          emissive: true,
          role: 'lens',
          material: GLASS_MATERIAL,
          jointKind: 'glue',
          parentId: 'cross_bar_h',
          tag: 'lens_lit',
        },
        {
          id: 'globe_right',
          kind: 'cylinder',
          center: [0.35, topY + 0.25, 0],
          radiusTop: 0.15,
          radiusBottom: 0.15,
          height: 0.3,
          color: lensColor,
          emissive: true,
          role: 'lens',
          material: GLASS_MATERIAL,
          jointKind: 'glue',
          parentId: 'cross_bar_h',
          tag: 'lens_lit',
        }
      )
      break

    case 'ufo_conical_diffuser':
      parts.push(
        {
          id: 'ufo_cap',
          kind: 'cone',
          center: [0, topY + 0.2, 0],
          radiusTop: 0.05,
          radiusBottom: 0.35,
          height: 0.15,
          color: mastColor,
          role: 'equipment',
          material: ALUMINIUM_MATERIAL,
          jointKind: 'bolt',
          parentId: 'mast_shaft',
        },
        {
          id: 'ufo_diffuser',
          kind: 'cylinder',
          center: [0, topY + 0.05, 0],
          radiusTop: 0.3,
          radiusBottom: 0.25,
          height: 0.15,
          color: lensColor,
          emissive: true,
          role: 'lens',
          material: TEMPERED_GLASS_MATERIAL,
          jointKind: 'glue',
          parentId: 'ufo_cap',
          tag: 'lens_lit',
        }
      )
      break

    case 'twin_globe_vertical':
      parts.push(
        {
          id: 'short_cross',
          kind: 'box',
          center: [0, topY + 0.08, 0],
          size: [0.4, 0.06, 0.06],
          color: mastColor,
          role: 'beam',
          material: ALUMINIUM_MATERIAL,
          jointKind: 'weld',
          parentId: 'mast_shaft',
        },
        {
          id: 'stem_globe_left',
          kind: 'cylinder',
          center: [-0.2, topY + 0.28, 0],
          radiusTop: 0.12,
          radiusBottom: 0.12,
          height: 0.3,
          color: lensColor,
          emissive: true,
          role: 'lens',
          material: GLASS_MATERIAL,
          jointKind: 'glue',
          parentId: 'short_cross',
          tag: 'lens_lit',
        },
        {
          id: 'stem_globe_right',
          kind: 'cylinder',
          center: [0.2, topY + 0.28, 0],
          radiusTop: 0.12,
          radiusBottom: 0.12,
          height: 0.3,
          color: lensColor,
          emissive: true,
          role: 'lens',
          material: GLASS_MATERIAL,
          jointKind: 'glue',
          parentId: 'short_cross',
          tag: 'lens_lit',
        }
      )
      break

    case 'trapezoid_angled_led':
      parts.push(
        {
          id: 'trapezoid_head',
          kind: 'box',
          center: [0, topY + 0.2, 0],
          size: [0.4, 0.25, 0.3],
          color: mastColor,
          role: 'equipment',
          material: ALUMINIUM_MATERIAL,
          jointKind: 'bolt',
          parentId: 'mast_shaft',
        },
        {
          id: 'trapezoid_lens',
          kind: 'box',
          center: [0, topY + 0.06 - MODULAR_GAP, 0],
          size: [0.34, 0.02, 0.24],
          color: lensColor,
          emissive: true,
          role: 'lens',
          material: TEMPERED_GLASS_MATERIAL,
          jointKind: 'glue',
          parentId: 'trapezoid_head',
          tag: 'lens_lit',
        }
      )
      break

    case 'v_twin_shoebox':
      parts.push(
        {
          id: 'v_fork',
          kind: 'box',
          center: [0, topY + 0.12, 0],
          size: [0.5, 0.08, 0.08],
          color: mastColor,
          role: 'beam',
          material: ALUMINIUM_MATERIAL,
          jointKind: 'weld',
          parentId: 'mast_shaft',
        },
        {
          id: 'shoebox_v_left',
          kind: 'box',
          center: [-0.3, topY + 0.25, 0],
          size: [0.3, 0.1, 0.2],
          color: mastColor,
          role: 'equipment',
          material: ALUMINIUM_MATERIAL,
          jointKind: 'bolt',
          parentId: 'v_fork',
        },
        {
          id: 'shoebox_v_right',
          kind: 'box',
          center: [0.3, topY + 0.25, 0],
          size: [0.3, 0.1, 0.2],
          color: mastColor,
          role: 'equipment',
          material: ALUMINIUM_MATERIAL,
          jointKind: 'bolt',
          parentId: 'v_fork',
        }
      )
      break

    case 'acorn_post_top':
      parts.push(
        {
          id: 'acorn_base',
          kind: 'cylinder',
          center: [0, topY + 0.08, 0],
          radiusTop: 0.12,
          radiusBottom: 0.14,
          height: 0.12,
          color: mastColor,
          role: 'equipment',
          material: CAST_IRON_MATERIAL,
          jointKind: 'bolt',
          parentId: 'mast_shaft',
        },
        {
          id: 'acorn_globe',
          kind: 'cylinder',
          center: [0, topY + 0.32 + MODULAR_GAP, 0],
          radiusTop: 0.18,
          radiusBottom: 0.14,
          height: 0.36,
          color: lensColor,
          emissive: true,
          role: 'lens',
          material: GLASS_MATERIAL,
          jointKind: 'glue',
          parentId: 'acorn_base',
          tag: 'lens_lit',
        },
        {
          id: 'acorn_finial',
          kind: 'cone',
          center: [0, topY + 0.54 + MODULAR_GAP * 2, 0],
          radiusTop: 0.01,
          radiusBottom: 0.06,
          height: 0.08,
          color: mastColor,
          role: 'equipment',
          material: CAST_IRON_MATERIAL,
          jointKind: 'bolt',
          parentId: 'acorn_globe',
        }
      )
      break

    case 'twin_round_pods':
      parts.push(
        {
          id: 'pods_cross',
          kind: 'box',
          center: [0, topY + 0.1, 0],
          size: [0.6, 0.06, 0.06],
          color: mastColor,
          role: 'beam',
          material: ALUMINIUM_MATERIAL,
          jointKind: 'weld',
          parentId: 'mast_shaft',
        },
        {
          id: 'pod_left',
          kind: 'cylinder',
          center: [-0.25, topY + 0.02, 0],
          radiusTop: 0.12,
          radiusBottom: 0.12,
          height: 0.1,
          color: mastColor,
          role: 'equipment',
          material: ALUMINIUM_MATERIAL,
          jointKind: 'bolt',
          parentId: 'pods_cross',
        },
        {
          id: 'pod_right',
          kind: 'cylinder',
          center: [0.25, topY + 0.02, 0],
          radiusTop: 0.12,
          radiusBottom: 0.12,
          height: 0.1,
          color: mastColor,
          role: 'equipment',
          material: ALUMINIUM_MATERIAL,
          jointKind: 'bolt',
          parentId: 'pods_cross',
        }
      )
      break

    case 'victorian_twin_lantern':
      parts.push(
        {
          id: 'victorian_cross',
          kind: 'cylinder',
          center: [0, topY + 0.1, 0],
          radiusTop: 0.04,
          radiusBottom: 0.04,
          height: 0.8,
          rotation: [0, 0, Math.PI / 2],
          color: mastColor,
          role: 'beam',
          material: CAST_IRON_MATERIAL,
          jointKind: 'weld',
          parentId: 'mast_shaft',
        },
        {
          id: 'v_lantern_left',
          kind: 'cylinder',
          center: [-0.35, topY + 0.28, 0],
          radiusTop: 0.14,
          radiusBottom: 0.12,
          height: 0.3,
          color: lensColor,
          emissive: true,
          role: 'lens',
          material: GLASS_MATERIAL,
          jointKind: 'bolt',
          parentId: 'victorian_cross',
          tag: 'lens_lit',
        },
        {
          id: 'v_lantern_right',
          kind: 'cylinder',
          center: [0.35, topY + 0.28, 0],
          radiusTop: 0.14,
          radiusBottom: 0.12,
          height: 0.3,
          color: lensColor,
          emissive: true,
          role: 'lens',
          material: GLASS_MATERIAL,
          jointKind: 'bolt',
          parentId: 'victorian_cross',
          tag: 'lens_lit',
        }
      )
      break

    case 'modern_disc_ufo':
      parts.push(
        {
          id: 'disc_stem',
          kind: 'cylinder',
          center: [0, topY + 0.1, 0],
          radiusTop: 0.03,
          radiusBottom: 0.03,
          height: 0.2,
          color: mastColor,
          role: 'beam',
          material: ALUMINIUM_MATERIAL,
          jointKind: 'weld',
          parentId: 'mast_shaft',
        },
        {
          id: 'disc_housing',
          kind: 'cylinder',
          center: [0, topY + 0.22, 0],
          radiusTop: 0.35,
          radiusBottom: 0.35,
          height: 0.08,
          color: mastColor,
          role: 'equipment',
          material: ALUMINIUM_MATERIAL,
          jointKind: 'bolt',
          parentId: 'disc_stem',
        },
        {
          id: 'disc_lens',
          kind: 'cylinder',
          center: [0, topY + 0.17 - MODULAR_GAP, 0],
          radiusTop: 0.32,
          radiusBottom: 0.32,
          height: 0.02,
          color: lensColor,
          emissive: true,
          role: 'lens',
          material: TEMPERED_GLASS_MATERIAL,
          jointKind: 'glue',
          parentId: 'disc_housing',
          tag: 'lens_lit',
        }
      )
      break

    case 'glass_skirt_pendant':
      parts.push(
        {
          id: 'skirt_arm',
          kind: 'box',
          center: [0.2, topY + 0.2, 0],
          size: [0.4, 0.06, 0.06],
          color: mastColor,
          role: 'beam',
          material: ALUMINIUM_MATERIAL,
          jointKind: 'weld',
          parentId: 'mast_shaft',
        },
        {
          id: 'skirt_cap',
          kind: 'box',
          center: [0.4, topY + 0.12, 0],
          size: [0.2, 0.08, 0.2],
          color: mastColor,
          role: 'equipment',
          material: ALUMINIUM_MATERIAL,
          jointKind: 'bolt',
          parentId: 'skirt_arm',
        },
        {
          id: 'glass_skirt',
          kind: 'cylinder',
          center: [0.4, topY - 0.06 - MODULAR_GAP, 0],
          radiusTop: 0.16,
          radiusBottom: 0.22,
          height: 0.25,
          color: lensColor,
          emissive: true,
          role: 'lens',
          material: GLASS_MATERIAL,
          jointKind: 'glue',
          parentId: 'skirt_cap',
          tag: 'lens_lit',
        }
      )
      break

    case 'crook_hanging_globe':
      parts.push(
        {
          id: 'crook_arm',
          kind: 'box',
          center: [0.25, topY + 0.3, 0],
          size: [0.5, 0.06, 0.06],
          color: mastColor,
          role: 'beam',
          material: STEEL_MATERIAL,
          jointKind: 'weld',
          parentId: 'mast_shaft',
        },
        {
          id: 'hanging_globe',
          kind: 'cylinder',
          center: [0.45, topY + 0.12, 0],
          radiusTop: 0.15,
          radiusBottom: 0.15,
          height: 0.3,
          color: lensColor,
          emissive: true,
          role: 'lens',
          material: GLASS_MATERIAL,
          jointKind: 'glue',
          parentId: 'crook_arm',
          tag: 'lens_lit',
        }
      )
      break
  }

  const category = 'lighting'
  const baseKindMapped = baseKind === 'flanged_gusset' ? 'flanged_gusset' : baseKind === 'pedestal_concrete' ? 'pedestal_concrete' : 'buried_embedment'

  return {
    id: poleId,
    category,
    base: baseKindMapped,
    mast: 'steel_tapered',
    luminaireHead: head,
    height,
    embedment: baseKind === 'buried_embedment' ? 1.2 : 0.0,
    offGrid: options?.offGrid ?? false,
    parts,
    attachments: {
      lv: [0, height - 0.5, 0],
    },
  }
}

export const DEFAULT_MODULAR_LUMINAIRES: readonly ModularSupportSpec[] = LUMINAIRE_HEAD_IDS.map((head) =>
  composeModularLuminaire(head)
)
