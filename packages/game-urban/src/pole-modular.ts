import { checkSpec } from '@adatechnology/game-contracts'
import type {
  DestructibleSpec,
  JointKind,
  JointSpec,
  MaterialId,
  PartShape,
  PartSpec,
  PoleAssemblyPartMeta,
  PoleAssemblySpec,
  PoleStructuralKind,
  Reinforcement,
  StructureRole,
  Vec3,
} from '@adatechnology/game-contracts'

import type { LampLightSpec } from './pole-specs'

/** Minimum gap between touching modular parts so no coplanar faces cause z-fighting (CLAUDE.md §13). */
export const MODULAR_GAP = 0.002

export const POLE_CATEGORIES = [
  'concrete_distribution',
  'steel_distribution',
  'wood_distribution',
  'lighting',
  'flagpole',
  'cctv',
  'traffic_signal',
  'telecom',
  'solar_lighting',
  'rail_catenary',
  'high_mast',
  'transmission',
] as const

export type PoleCategory = (typeof POLE_CATEGORIES)[number]

export type BaseMountKind = 'buried_embedment' | 'flanged_gusset' | 'pedestal_concrete' | 'pad_footing'

export type MastProfileKind =
  | 'concrete_double_t'
  | 'concrete_circular'
  | 'steel_tapered'
  | 'steel_tubular'
  | 'steel_octagonal'
  | 'steel_h_beam'
  | 'wood_round'
  | 'lattice_column'
  | 'lattice_tower'
  | 'h_frame_portal'

export type BracketKind =
  | 'top_tenon'
  | 'single_arm'
  | 'double_arm'
  | 'v_twin_arm'
  | 'l_cantilever'
  | 'gooseneck_single'
  | 'gooseneck_double'
  | 'shepherd_crook'
  | 't_bar'
  | 'ring_headframe'
  | 'cctv_cluster'
  | 'signal_cantilever'
  | 'rail_cantilever'
  | 'crossarm_single'
  | 'crossarm_double'
  | 'h_portal_beam'

export const LUMINAIRE_HEAD_IDS = [
  'flood_asymmetric',
  'shoebox_led',
  'slim_bar_cantilever',
  'heritage_hex_lantern',
  'bell_pendant',
  'heritage_double_gooseneck',
  'bollard_column',
  't_bar_linear',
  'twin_globe_horizontal',
  'ufo_conical_diffuser',
  'twin_globe_vertical',
  'trapezoid_angled_led',
  'v_twin_shoebox',
  'acorn_post_top',
  'twin_round_pods',
  'victorian_twin_lantern',
  'modern_disc_ufo',
  'glass_skirt_pendant',
  'crook_hanging_globe',
] as const

export type LuminaireHeadId = (typeof LUMINAIRE_HEAD_IDS)[number]

export type VoltageClass = 'lv' | 'mv' | '69kV' | '138kV' | '230kV' | '400kV' | '500kV'

export type ModularPartTag =
  | 'lens_lit'
  | 'signal_red'
  | 'signal_amber'
  | 'signal_green'
  | 'solar_panel'
  | 'solar_battery'
  | 'flag_cloth'
  | 'cctv_lens'
  | 'riser_conduit'
  | 'insulator'
  | 'guy_anchor'

export type ModularPrimitive = {
  readonly id: string
  readonly kind: 'box' | 'cylinder' | 'cone'
  /** Local center relative to pole base `[0, 0, 0]` (`+x` toward road, `+y` up, `+z` along line). */
  readonly center: readonly [number, number, number]
  readonly size?: readonly [number, number, number]
  readonly radiusTop?: number
  readonly radiusBottom?: number
  readonly height?: number
  readonly segments?: number
  readonly rotation?: readonly [number, number, number]
  readonly color: number
  readonly emissive?: boolean
  readonly role: PoleStructuralKind
  readonly material: MaterialId
  readonly jointKind: JointKind
  readonly parentId?: string
  readonly anchored?: boolean
  readonly tears?: boolean
  readonly reinforcement?: Reinforcement
  readonly thickness?: number
  readonly grain?: 'x' | 'y' | 'z'
  readonly mass?: number
  readonly tag?: ModularPartTag
}

export type ModularAttachments = {
  readonly mv?: readonly (readonly [number, number, number])[]
  readonly lv?: readonly [number, number, number]
  readonly telecom?: readonly (readonly [number, number, number])[]
  readonly guy?: readonly [number, number, number]
  readonly shield?: readonly (readonly [number, number, number])[]
  readonly railMessenger?: readonly [number, number, number]
  readonly railContact?: readonly [number, number, number]
}

export type ModularTrussMeta = {
  readonly bays: number
  readonly baseSpread: number
  readonly topSpread: number
  readonly minDiagonals?: number
}

export type ModularSupportSpec = {
  readonly id: string
  readonly category: PoleCategory
  readonly base: BaseMountKind
  readonly mast: MastProfileKind
  readonly bracket?: BracketKind
  readonly luminaireHead?: LuminaireHeadId
  readonly height: number
  readonly embedment: number
  readonly voltage?: VoltageClass
  readonly offGrid?: boolean
  readonly truss?: ModularTrussMeta
  readonly parts: readonly ModularPrimitive[]
  readonly attachments: ModularAttachments
  readonly light?: LampLightSpec
}

export const KIT_POLE_MATERIALS: ReadonlySet<string> = new Set([
  'concrete',
  'steel',
  'spring_steel',
  'cast_iron',
  'wood_hard',
  'wood_soft',
  'aluminium',
  'copper',
  'ceramic',
  'glass',
  'tempered_glass',
  'fabric',
  'plastic',
])

const STRUCTURAL_ROLE_MAP: Readonly<Record<PoleStructuralKind, StructureRole>> = {
  foundation: 'foundation',
  column: 'column',
  beam: 'beam',
  truss: 'truss',
  equipment: 'none',
  insulator: 'none',
  lens: 'none',
  fabric: 'none',
}

function shapeOf(part: ModularPrimitive): PartShape {
  if (part.kind === 'box') {
    const [w, h, d] = part.size ?? [0.1, 0.1, 0.1]
    return { kind: 'box', size: [w, h, d] }
  }
  const radius = Math.max(part.radiusTop ?? 0.05, part.radiusBottom ?? 0.05)
  return { kind: 'cylinder', radius, height: part.height ?? 0.1 }
}

/** Converts a modular pole/tower specification into a canonical `PoleAssemblySpec` (Tier 0 + Tier 1 share the same parts and solids). */
export function toPoleAssemblySpec(spec: ModularSupportSpec, poleId = spec.id): PoleAssemblySpec {
  const parts: PartSpec[] = []
  const meta: PoleAssemblyPartMeta[] = []
  const joints: JointSpec[] = []

  for (const prim of spec.parts) {
    const shape = shapeOf(prim)
    const thickness = prim.thickness ?? (prim.role === 'insulator' ? 0.01 : undefined)
    const fill = prim.role === 'insulator' ? 0.25 : undefined
    const part: PartSpec = {
      id: prim.id,
      material: prim.material,
      shape,
      position: [prim.center[0], prim.center[1], prim.center[2]],
      ...(prim.rotation ? { rotation: [prim.rotation[0], prim.rotation[1], prim.rotation[2]] as Vec3 } : {}),
      ...(prim.anchored ? { anchored: true } : {}),
      ...(thickness !== undefined ? { thickness } : {}),
      ...(fill !== undefined ? { fill } : {}),
      ...(prim.grain ? { grain: prim.grain } : {}),
      ...(prim.mass !== undefined ? { mass: prim.mass } : {}),
      ...(prim.reinforcement ? { reinforcement: prim.reinforcement } : {}),
      structure: { role: STRUCTURAL_ROLE_MAP[prim.role] },
    }
    parts.push(part)
    meta.push({
      id: prim.id,
      material: prim.material,
      structuralKind: prim.role,
      jointKind: prim.jointKind,
      ...(prim.parentId ? { parentId: prim.parentId } : {}),
      ...(prim.tears ? { tears: prim.tears } : {}),
      ...(prim.reinforcement ? { reinforcement: prim.reinforcement } : {}),
      ...(thickness !== undefined ? { thickness } : {}),
      ...(prim.grain ? { grain: prim.grain } : {}),
    })
    if (prim.parentId) {
      joints.push({
        id: `${prim.id}~${prim.parentId}`,
        a: prim.id,
        b: prim.parentId,
        kind: prim.jointKind,
        ...(prim.tears ? { tears: true } : {}),
      })
    }
  }

  const destructible: DestructibleSpec = {
    name: spec.id,
    fixed: true,
    parts,
    ...(joints.length > 0 ? { joints } : {}),
  }

  return { poleId, specId: spec.id, parts: meta, destructible }
}

/** Builds a standardized 4-bolt gusseted flanged steel base plate (`flanged_gusset`) + triangular gusset ribs with `MODULAR_GAP`. */
export function flangedGussetBaseParts(options: {
  readonly mastId: string
  readonly baseRadius: number
  readonly color: number
  readonly material?: MaterialId
}): ModularPrimitive[] {
  const mat = options.material ?? 'steel'
  const plateThickness = 0.02
  const plateWidth = Math.max(0.28, options.baseRadius * 3.2)
  const ribHeight = 0.16
  const ribDepth = 0.016
  const ribReach = options.baseRadius + (plateWidth / 2 - options.baseRadius) * 0.5
  const ribWidth = Math.max(0.05, plateWidth / 2 - options.baseRadius - MODULAR_GAP)
  const parts: ModularPrimitive[] = [
    {
      id: 'base_flange',
      kind: 'box',
      center: [0, plateThickness / 2, 0],
      size: [plateWidth, plateThickness, plateWidth],
      color: options.color,
      role: 'foundation',
      material: mat,
      jointKind: 'bolt',
      anchored: true,
      thickness: plateThickness,
    },
  ]
  const ribY = plateThickness + MODULAR_GAP + ribHeight / 2
  const sides: readonly [string, number, number, number][] = [
    ['px', ribReach, 0, 0],
    ['nx', -ribReach, 0, 0],
    ['pz', 0, ribReach, Math.PI / 2],
    ['nz', 0, -ribReach, Math.PI / 2],
  ]
  for (const [tag, x, z, ry] of sides) {
    parts.push({
      id: `base_gusset_${tag}`,
      kind: 'box',
      center: [x, ribY, z],
      size: [ribWidth, ribHeight, ribDepth],
      rotation: [0, ry, 0],
      color: options.color,
      role: 'foundation',
      material: mat,
      jointKind: 'weld',
      parentId: 'base_flange',
      thickness: ribDepth,
    })
  }
  return parts
}

export type ModularValidationResult = {
  readonly ok: boolean
  readonly errors: readonly string[]
}

/** Validates a modular pole/tower specification: material IDs, structural reachability (`checkSpec`), and zero duplicate IDs. */
export function validateModularSupport(spec: ModularSupportSpec): ModularValidationResult {
  const errors: string[] = []
  if (spec.height <= 0) errors.push(`${spec.id}: height must be positive`)
  if (spec.embedment < 0 || spec.embedment >= spec.height) errors.push(`${spec.id}: invalid embedment ${spec.embedment}`)
  for (const part of spec.parts) {
    if (!KIT_POLE_MATERIALS.has(part.material)) errors.push(`${spec.id}/${part.id}: unknown material "${part.material}"`)
  }
  const assembly = toPoleAssemblySpec(spec)
  const report = checkSpec(assembly.destructible, { materials: KIT_POLE_MATERIALS })
  if (!report.ok) errors.push(...report.problems)
  if (report.warnings.length > 0) errors.push(...report.warnings)
  return { ok: errors.length === 0, errors }
}
