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

/**
 * Wall of a spun (centrifuged) round concrete pole, metres. The concrete flung against the mould leaves a tube whose bore stays open at the base (Neoenergia DIS-ETE-011
 * rev. 06, 4.2.2.3, after ABNT NBR 8451-1), with at least 15 mm of concrete over any bar (4.3.5.1) and a tolerance of +10/-5 mm on the wall (4.3.7 e). Neither the
 * specification nor the makers' sheets found give the wall itself: it is laid as the least that holds the cage with its cover on both faces (15 + 5 mm of spiral +
 * 10 mm bar + 15 mm), 45 mm, taken up to 50 mm. A choice of drawing within that range, not a figure of the norm.
 */
export const SPUN_POLE_WALL = 0.05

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
  /** The column this part is a stretch of (`castInStretches`): it is laid already, and is not laid in stretches again. */
  readonly stretchOf?: string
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

/** Whether a cylinder primitive stands upright (turned only about its own height): the only way a mast or a stretch of it is laid. */
const isUpright = (part: ModularPrimitive): boolean => Math.abs(part.rotation?.[0] ?? 0) < 1e-9 && Math.abs(part.rotation?.[2] ?? 0) < 1e-9

/**
 * A cylinder drawn with four sides is a square prism: its corners on the radius, its faces `radius·√2` wide (a concrete pole's square section). Upright, it is
 * that box turned an eighth of a turn from the drawing's own axes, its side the mean of its two ends (a stretch of a tapered mast is barely tapered).
 */
const isSquareSection = (part: ModularPrimitive): boolean => part.kind === 'cylinder' && part.segments === 4 && isUpright(part)

const squareSide = (part: ModularPrimitive): number => (((part.radiusTop ?? 0.05) + (part.radiusBottom ?? 0.05)) / 2) * Math.SQRT2

/** A cast column laid as a tube (`thickness` under its radius: a spun pole, `SPUN_POLE_WALL`): the world wears and cuts its wall, its bore open (game-destruction `ringSectionOf`). */
export const isCastTube = (part: ModularPrimitive): boolean =>
  isCastColumn(part) && part.segments !== 4 && part.thickness !== undefined && part.thickness < Math.min(part.radiusTop ?? 0.05, part.radiusBottom ?? 0.05)

/** Share of a tube's round its wall fills (the mass of the concrete, not of a solid round). */
const tubeFill = (part: ModularPrimitive, radius: number): number => 1 - ((radius - part.thickness!) / radius) ** 2

function shapeOf(part: ModularPrimitive): PartShape {
  if (part.kind === 'box') {
    const [w, h, d] = part.size ?? [0.1, 0.1, 0.1]
    return { kind: 'box', size: [w, h, d] }
  }
  // the world meets what is drawn: a four-sided mast is a box of its faces, not the round of its corners (that stood 6 cm in front of the face of a pole)
  if (isSquareSection(part)) {
    const side = squareSide(part)
    return { kind: 'box', size: [side, part.height ?? 0.1, side] }
  }
  // a tube meets the world on its drawn wall: a stretch of a tapered pole barely tapers, its round is the mean of its two ends
  if (isCastTube(part)) return { kind: 'cylinder', radius: ((part.radiusTop ?? 0.05) + (part.radiusBottom ?? 0.05)) / 2, height: part.height ?? 0.1 }
  const radius = Math.max(part.radiusTop ?? 0.05, part.radiusBottom ?? 0.05)
  return { kind: 'cylinder', radius, height: part.height ?? 0.1 }
}

/** The part's turn in the world: a square section's box is turned an eighth of a turn more than the drawing (`isSquareSection`). */
function rotationOf(part: ModularPrimitive): Vec3 | undefined {
  if (!isSquareSection(part)) return part.rotation ? [part.rotation[0], part.rotation[1], part.rotation[2]] : undefined
  // a square turned a quarter turn is the same square
  const turn = ((((part.rotation?.[1] ?? 0) + Math.PI / 4) % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2)
  return Math.min(turn, Math.PI / 2 - turn) < 1e-9 ? undefined : [0, turn, 0]
}

/**
 * A long upright reinforced concrete column of a support is cast in stretches at least this many sides long: one cast, the bars running through them all, so a cut at
 * one height brings down what stands above it whole and leaves the stub (`game-destruction` cuts a member band by band; what stands above a cut is the next part). A
 * stretch is at least three times as long as its side, as a linear element is (NBR 6118 14.4.1), and keeps its own bands; the pole of the houses is laid the same
 * way (`STRETCH_DIAMETERS` of game-interactables-household).
 */
export const CAST_STRETCH_SIDES = 3

/** The width of a column's section at its widest: the face of a square one, the diameter of a round one. */
const widestSide = (part: ModularPrimitive): number => {
  const radius = Math.max(part.radiusTop ?? 0.05, part.radiusBottom ?? 0.05)
  return part.segments === 4 ? radius * Math.SQRT2 : 2 * radius
}

/** A reinforced concrete column standing upright: cast in stretches (`castInStretches`). */
const isCastColumn = (part: ModularPrimitive): boolean =>
  part.kind === 'cylinder' && part.role === 'column' && part.material === 'concrete' && !!part.reinforcement && isUpright(part)

/**
 * The parts of a support as they are cast: each reinforced concrete column (`isCastColumn`) laid in stretches of `CAST_STRETCH_SIDES` sides of its widest section,
 * drawn as the column was (each stretch tapers on from the one under it), the first keeping the column's id and footing, each next one on the one under it by its bars
 * (`rebar`). What hung on the column hangs on the stretch at its height. Parts already laid are left as they are, so laying twice lays once.
 */
export function castInStretches(parts: readonly ModularPrimitive[]): ModularPrimitive[] {
  const holders = new Map<string, Array<{ readonly id: string; readonly y0: number; readonly y1: number }>>()
  const out: ModularPrimitive[] = []
  for (const part of parts) {
    const height = part.height ?? 0.1
    const count = isCastColumn(part) && part.stretchOf === undefined ? Math.floor(height / (CAST_STRETCH_SIDES * widestSide(part))) : 0
    if (count < 2) {
      out.push(part)
      continue
    }
    const bottom = part.center[1] - height / 2
    const rb = part.radiusBottom ?? 0.05
    const rt = part.radiusTop ?? 0.05
    const radiusAt = (y: number): number => rb + ((rt - rb) * (y - bottom)) / height
    const stretches: Array<{ readonly id: string; readonly y0: number; readonly y1: number }> = []
    for (let k = 0; k < count; k++) {
      const y0 = bottom + (height * k) / count
      const y1 = bottom + (height * (k + 1)) / count
      const id = k === 0 ? part.id : `${part.id}_${k}`
      const { anchored, parentId, mass, ...rest } = part
      out.push({
        ...rest,
        id,
        center: [part.center[0], (y0 + y1) / 2, part.center[2]],
        radiusBottom: radiusAt(y0),
        radiusTop: radiusAt(y1),
        height: y1 - y0,
        stretchOf: part.id,
        ...(mass !== undefined ? { mass: mass / count } : {}),
        ...(k === 0 ? { ...(anchored ? { anchored } : {}), ...(parentId ? { parentId } : {}) } : { parentId: stretches[k - 1]!.id, jointKind: 'rebar' as const }),
      })
      stretches.push({ id, y0, y1 })
    }
    holders.set(part.id, stretches)
  }
  return out.map((part) => {
    const stretches = part.parentId ? holders.get(part.parentId) : undefined
    if (!stretches || stretches.some((s) => s.id === part.id)) return part
    const y = part.center[1]
    const held = stretches.find((s) => y < s.y1) ?? stretches[stretches.length - 1]!
    return { ...part, parentId: held.id }
  })
}

/**
 * The concrete of a cast column as blocks one bay of its cage across and as deep (`Reinforcement.spacing`): a round wears the member where it lands, the block of cover
 * it wears breaks off and bares the bars there, the next round goes on into the block behind, and the member is cut when a band has none left (`game-destruction`'s
 * `wearMember`). Blocks as deep as the whole section would open a tunnel through the mast at the first one that came off. The pillars of the houses are laid the same
 * way (`MEMBER_CAGE` of game-floorplan-structure); without it a pole only lost hit points to every round and never came down.
 */
function castUnits(part: ModularPrimitive, shape: PartShape): PartSpec['units'] | undefined {
  if (!isCastColumn(part) || !part.reinforcement) return undefined
  // a tube's blocks are as deep as its wall and as wide and high: a round breaks out the wall where it lands and shows the bore behind it
  if (isCastTube(part)) return { size: [part.thickness!, part.thickness!, part.thickness!], bond: 'stack', mortar: part.material }
  // the world wears a member block by block when it is a box (a square mast: `isSquareSection`) or a tube
  if (shape.kind !== 'box') return undefined
  return { size: [part.reinforcement.spacing, part.reinforcement.spacing, part.reinforcement.spacing], bond: 'stack', mortar: part.material }
}

/**
 * The part of the support that holds the point `local` (the support's own frame): the stretch of its column at that height (`castInStretches`), else the column
 * itself. A wire tied there goes where that part goes: on the stub when the cut is above it, with the top when the top comes down.
 */
export function partHolding(spec: ModularSupportSpec, local: readonly [number, number, number]): string {
  const columns = castInStretches(spec.parts).filter((p) => p.role === 'column' || p.role === 'truss')
  const at = columns.find((p) => {
    const half = (p.height ?? (p.size?.[1] ?? 0)) / 2
    return local[1] >= p.center[1] - half && local[1] <= p.center[1] + half
  })
  return (at ?? columns[columns.length - 1] ?? spec.parts[0]!).id
}

/** Converts a modular pole/tower specification into a canonical `PoleAssemblySpec` (Tier 0 + Tier 1 share the same parts and solids). */
export function toPoleAssemblySpec(spec: ModularSupportSpec, poleId = spec.id): PoleAssemblySpec {
  const parts: PartSpec[] = []
  const meta: PoleAssemblyPartMeta[] = []
  const joints: JointSpec[] = []

  for (const prim of castInStretches(spec.parts)) {
    const shape = shapeOf(prim)
    const rotation = rotationOf(prim)
    const units = castUnits(prim, shape)
    const thickness = prim.thickness ?? (prim.role === 'insulator' ? 0.01 : undefined)
    const fill = prim.role === 'insulator' ? 0.25 : isCastTube(prim) && shape.kind === 'cylinder' ? tubeFill(prim, shape.radius) : undefined
    const part: PartSpec = {
      id: prim.id,
      material: prim.material,
      shape,
      position: [prim.center[0], prim.center[1], prim.center[2]],
      ...(rotation ? { rotation } : {}),
      ...(prim.anchored ? { anchored: true } : {}),
      ...(thickness !== undefined ? { thickness } : {}),
      ...(fill !== undefined ? { fill } : {}),
      ...(prim.grain ? { grain: prim.grain } : {}),
      ...(prim.mass !== undefined ? { mass: prim.mass } : {}),
      ...(prim.reinforcement ? { reinforcement: prim.reinforcement } : {}),
      ...(units ? { units } : {}),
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
