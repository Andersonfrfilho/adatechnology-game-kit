import { partShapeSize } from '@adatechnology/game-contracts'
import type { DestructibleSpec, JointSpec, MaterialId, PartSpec, PileSpec, SoilProfile, StructureRole } from '@adatechnology/game-contracts'
import { GRAVITY, MATERIALS, SOILS, assemblyPart, partMass, pileLength, profileOf, sizeRebar } from '@adatechnology/game-destruction'
import type { SoilDef } from '@adatechnology/game-destruction'
import { sizeCapacities } from './loads'
import type { LoadSharing } from '@adatechnology/game-load-path'
import { GROUND } from './types'
import { HOUSE_SHARING, resolveSlabPanels } from './slab-panels'
import type { SlabPanelOptions } from './slab-panels'
import { applySlabPanels, beamDepthFor, deepenBondBeams } from './slab-panels'
import { applyPanels, applyUnits } from './wall-detail'
import { withWindowApertures } from './wall-apertures'
import type { FoundationType, PartRole, PlanStructure, StructurePart, WallDetail } from './types'
import { frameRebarOf } from './lot-parts'

export interface DestructibleSpecOptions {
  /** Fraction of its capacity a pillar or bearing wall uses at rest (default 0.65). */
  safety?: number
  /** After losing any other pillar or bearing wall, the most of its capacity one of them uses (default 0.97: the house holds one loss and falls with two).
   * `Infinity`: sized for what it carries at rest alone; what a loss would take is not worked out (most of the time a building of many pillars takes to enter the world). */
  redundancy?: number
  /** Fraction of capacity beams, slabs, roofs, stairs and partitions use at rest (default 0.45). */
  safetyOthers?: number
  /** Bearing walls close but do not carry: a frame of pillars and beams carries the building. Default: for a framed building unless the detail is `coarse`. */
  portico?: boolean
  /** How finely the walls are split (default `panels`; `coarse` is one part per wall as the Visor de casas 3D builds it). */
  wallDetail?: WallDetail
  /**
   * Cuts the concrete slabs into panels with a beam under each edge, and adds the pillars those beams and the bond beams need (design T10 §12): `true` for
   * `SLAB_PANEL_DEFAULTS`, options to change them, `false` for the slab as one piece, as the Visor de casas 3D describes it. Default `true`.
   */
  slabPanels?: boolean | Partial<SlabPanelOptions>
  /** Name of the spec (default `house`). */
  name?: string
  /** Leaves parts out (and what rests on them is dropped from the joints). */
  filter?: (part: StructurePart) => boolean
  /** `false` keeps the capacity of the material instead of sizing it from the load. */
  sized?: boolean
  /** How the sizing shares a part's load among its supports (default `all`; `nearest` as the Visor de casas 3D sized its houses). */
  loadSharing?: LoadSharing
  /** Metres the anchored terrain slab reaches beyond the parts (default 6). */
  terrainMargin?: number
  /** In the `coarse` detail, the window gaps of each wall as its `apertures` (default true; false only to reproduce the Visor de casas 3D spec, which has none). */
  windowApertures?: boolean
  /**
   * Declares the tension steel of the concrete beams, slabs, roofs and stairs of a construction with rebar (`structure.rebar.ratio`), so the destruction
   * world bends them (`structure.flexure` of game-destruction): `true` for the default ratios (`REBAR_RATIOS`), or ratios per role. When the spec is
   * sized the steel is sized too (`sizeRebar`: at rest at `safetyOthers`, after the loss of any pillar or bearing wall under `redundancy`). On by
   * default (a house of concrete is reinforced concrete, with the slab in panels on real beams, `slabPanels`); `false` leaves the concrete plain, as the
   * Visor de casas 3D describes it.
   */
  rebar?: boolean | Partial<Record<'beam' | 'slab' | 'roof' | 'stair', number>>
  /**
   * The ground the house stands on (`DestructibleSpec.soil` of game-contracts: a soil class id such as `clay_stiff`, or a profile of layers). With it
   * the foundations bear on the soil (game-destruction `soil`): the house settles, and tips over where the soil cannot carry it. A raft foundation
   * (`raft`, `basement`, `building`) becomes a concrete raft under the footprint (`RAFT_THICKNESS`) instead of the anchored terrain; any other
   * foundation keeps the terrain and every wall and pillar on it bears on a footing at least `footingWidth` wide. Off by default.
   */
  soil?: string | SoilProfile
  /** Foundation used with `soil` (default the construction's `foundation.type`). */
  foundation?: FoundationType
  /**
   * Deep concrete piles under the raft (a piled raft; with `soil` only). `length` omitted: each pile goes down to where it carries its share of the
   * house with the NBR 6122 safety (`pileLength`). Defaults: diameter 0.4 m, one pile per `PILE_AREA` m² of raft, at least 4, bored.
   */
  piles?: true | Partial<PileSpec>
  /** Soil classes beyond `SOILS` that `soil` names (the same ones given to the destruction world in `soil.soils`). */
  soils?: readonly SoilDef[]
}

/** Thickness of the raft of a house on the soil, metres (usual 0.20 to 0.30 m). */
export const RAFT_THICKNESS = 0.25
/** Raft area per pile when the count is not given, m² (a 3 x 3 m grid). */
export const PILE_AREA = 9
/** Metres the raft reaches beyond the walls. */
const RAFT_MARGIN = 0.15
const RAFT_FOUNDATIONS: ReadonlySet<FoundationType> = new Set(['raft', 'basement', 'building'])

/**
 * Tension steel ratio a concrete member starts with before sizing, `As / (b d)`: beams 0.8%, slabs and roof slabs 0.25%, stairs 0.4% (inside the
 * usual ranges of NBR 6118; the minimum for C25 is 0.15%).
 */
export const REBAR_RATIOS: Readonly<Record<'beam' | 'slab' | 'roof' | 'stair', number>> = { beam: 0.008, slab: 0.0025, roof: 0.0025, stair: 0.004 }

const CONTRACT_ROLE: Record<PartRole, StructureRole> = { column: 'column', beam: 'beam', truss: 'truss', slab: 'slab', wall: 'wall', partition: 'partition', roof: 'roof', stair: 'stair', none: 'none' }

const TERRAIN_MARGIN = 6
const TERRAIN_THICKNESS = 0.5

/**
 * A patch of a pitched roof's covering (`StructurePart.slope`) as the slab it is: as wide as its bay, as long as its row measured along the slope, as thick as
 * the covering, and tilted with the slope, so a ray, a blast or a fragment meets it where its tiles are and never in the air over them.
 */
const slopeSpec = (part: StructurePart, slope: NonNullable<StructurePart['slope']>, capacity: number | undefined): PartSpec => {
  const [u0, v0, u1, v1] = part.aabb
  const radians = (slope.pitch * Math.PI) / 180
  const tan = Math.tan(radians), cos = Math.cos(radians), sin = Math.sin(radians)
  const alongV = slope.axis === 'v'
  const run = alongV ? v1 - v0 : u1 - u0
  const width = alongV ? u1 - u0 : v1 - v0
  const thickness = Math.max(0.005, (part.y1 - part.y0 - run * tan) * cos)
  // the middle of the row on the slope, then half the slab out along the slope's normal
  const y = part.y0 + (run * tan) / 2 + (thickness / 2) * cos
  const back = slope.sign * (thickness / 2) * sin
  const position: [number, number, number] = alongV ? [(u0 + u1) / 2, y, (v0 + v1) / 2 - back] : [(u0 + u1) / 2 - back, y, (v0 + v1) / 2]
  const size: [number, number, number] = alongV ? [width, thickness, run / cos] : [run / cos, thickness, width]
  return {
    id: part.id, material: part.material, shape: { kind: 'box', size }, position, rotation: alongV ? [-slope.sign * radians, 0, 0] : [0, 0, slope.sign * radians], mass: Math.max(0.1, part.mass || 1),
    structure: capacity === undefined ? { role: CONTRACT_ROLE[part.role] } : { role: CONTRACT_ROLE[part.role], capacity },
  }
}

const boxSpec = (part: StructurePart, capacity: number | undefined): PartSpec => {
  if (part.slope) return slopeSpec(part, part.slope, capacity)
  const [u0, v0, u1, v1] = part.aabb
  return {
    id: part.id, material: part.material, shape: { kind: 'box', size: [Math.max(0.01, u1 - u0), Math.max(0.01, part.y1 - part.y0), Math.max(0.01, v1 - v0)] },
    position: [(u0 + u1) / 2, (part.y0 + part.y1) / 2, (v0 + v1) / 2], mass: Math.max(0.1, part.mass || 1),
    structure: capacity === undefined ? { role: CONTRACT_ROLE[part.role] } : { role: CONTRACT_ROLE[part.role], capacity },
  }
}

/** A wall piece as its assembly builds it (layers, rebar, units, breach), with the mass the structure gave it. A brick or log is the unit itself, so it keeps no units or breach. */
const assemblySpec = (part: StructurePart, capacity: number | undefined): PartSpec => {
  const [u0, v0, u1, v1] = part.aabb
  const alongU = u1 - u0 >= v1 - v0
  const spec = assemblyPart(part.assembly!, {
    id: part.id, width: alongU ? u1 - u0 : v1 - v0, height: part.y1 - part.y0, position: [(u0 + u1) / 2, (part.y0 + part.y1) / 2, (v0 + v1) / 2], ...(alongU ? {} : { rotation: [0, Math.PI / 2, 0] }),
    structure: capacity === undefined ? { role: CONTRACT_ROLE[part.role] } : { role: CONTRACT_ROLE[part.role], capacity }, extra: { mass: Math.max(0.1, part.mass || 1) },
  })
  if (part.unit) {
    delete spec.units
    delete spec.breach
  }
  return spec
}

/** The cage of a concrete beam or pillar (four bars in a small section; NBR 6118 18.4.2.1 takes 10 mm as the thinnest longitudinal bar of a pillar) and the blocks a shot or a blow knocks out of its concrete. */
export const MEMBER_CAGE = { spacing: 0.1, diameter: 0.01, unit: 0.1 }
/**
 * The concrete members cast as blocks over their steel (`units` and `reinforcement`): a shot, a blow or a blast takes out the blocks it reaches and bares the bars
 * there. A slab is one: without blocks a blast could only wear its whole panel (a C4 charge under a floor took 2% of it and left no mark).
 */
export const CAGED_ROLES: ReadonlySet<PartRole> = new Set(['beam', 'column', 'slab'])
/** Concrete cover to the bars of a member, metres (NBR 6118, class I of aggressiveness: 2.5 cm, plus the stirrup). */
const CAGE_COVER = 0.03
/** Share of the bars' crushing load a bare cage keeps: without the concrete around them the bars buckle between the stirrups well before they yield. */
const CAGE_BUCKLING_SHARE = 0.5
const DEFAULT_RESIDUAL = 0.15

/**
 * What the bare cage of a concrete pillar still carries once its concrete is blown off, as the share of the pillar's `capacity` (kg) the destruction
 * world keeps for it (`reinforcement.residualCapacity`): its perimeter bars (at most `spacing` apart, at least two a face) by the steel's crushing
 * strength, halved for buckling between the stirrups. A pillar under a light bond beam keeps standing on its cage; a loaded one still gives way.
 */
export function cageResidualCapacity(size: readonly number[], reinforcement: { material: string; spacing: number; diameter: number }, capacity: number | undefined): number {
  const [a = 0, b = 0] = [...size].sort((x, y) => x - y)
  const perSide = (w: number): number => Math.max(2, Math.floor(Math.max(0, w - 2 * CAGE_COVER) / reinforcement.spacing) + 1)
  const bars = 2 * perSide(a) + 2 * perSide(b) - 4
  const steel = MATERIALS.find((m) => m.id === reinforcement.material)?.compressive ?? 0
  const carries = bars * Math.PI * (reinforcement.diameter / 2) ** 2 * steel * CAGE_BUCKLING_SHARE
  if (!capacity || capacity <= 0 || carries <= 0) return DEFAULT_RESIDUAL
  return Math.min(1, Math.max(DEFAULT_RESIDUAL, carries / capacity))
}

/**
 * A concrete beam or pillar of a frame with rebar, in detail: its steel cage (`reinforcement`) and its concrete as blocks (`units`), so shots and blows
 * take out the concrete where they land, the bars show there and the cage is what is left when the concrete is gone.
 */
const caged = (spec: PartSpec, part: StructurePart, rebar: MaterialId | null): PartSpec => {
  if (!rebar || part.material !== 'concrete' || !CAGED_ROLES.has(part.role) || spec.reinforcement) return spec
  const size = spec.shape.kind === 'box' ? spec.shape.size : null
  if (!size) return spec
  const thin = Math.min(...size)
  // a member with its own bars has them at the corners of its section: a spacing as wide as the section leaves two a face
  const reinforcement = part.bars
    ? { material: rebar, spacing: [...size].sort((x, y) => x - y)[1]!, diameter: part.bars.diameter }
    : { material: rebar, spacing: MEMBER_CAGE.spacing, diameter: MEMBER_CAGE.diameter }
  return {
    ...spec,
    reinforcement: part.role === 'column' ? { ...reinforcement, residualCapacity: cageResidualCapacity(size, reinforcement, spec.structure?.capacity) } : reinforcement,
    units: { size: [MEMBER_CAGE.unit, MEMBER_CAGE.unit, thin], bond: 'stack', mortar: 'concrete' },
  }
}

const partSpecOf = (part: StructurePart, capacity: number | undefined, detailed: boolean, rebar: MaterialId | null): PartSpec => {
  if (detailed && part.assembly) return assemblySpec(part, capacity)
  const spec = boxSpec(part, capacity)
  const out = detailed ? caged(spec, part, rebar) : spec
  // a ground beam or a bored pile is buried in the soil: part of the foundation, it holds what stands on it and never falls
  return part.beamKind === 'ground_beam' || part.pile ? { ...out, anchored: true, structure: { role: 'foundation' } } : out
}

/**
 * The structure as a `DestructibleSpec` in the space of the house (x = u, y = height, z = v; the ground is y = 0), one box per part and a terrain slab
 * that anchors it. Capacities are sized from the loads at rest, as a designer would: a house stands whole, holds the loss of one pillar or bearing wall
 * and falls with two.
 */
export function toDestructibleSpec(structure: PlanStructure, options: DestructibleSpecOptions = {}): DestructibleSpec {
  const { safety = 0.65, redundancy = 0.97, safetyOthers = 0.45 } = options
  const kept = structure.parts.filter((part) => !options.filter || options.filter(part))
  const portico = options.portico ?? (options.wallDetail !== 'coarse' && structure.framed)
  const roled = portico ? kept.map((part): StructurePart => (part.role === 'wall' ? { ...part, role: 'partition' } : part)) : kept
  const ids = new Set(roled.map((part) => part.id))
  const filtered = structure.supports.filter((support) => !options.filter || (ids.has(support.part) && (support.on === GROUND || ids.has(support.on))))
  const detail = options.wallDetail ?? 'panels'
  const resolved = resolveSlabPanels(options.slabPanels ?? true)
  const slabOptions = resolved && structure.levels.length <= resolved.maxStoreys ? resolved : undefined
  const slabbed = slabOptions ? applySlabPanels({ parts: roled, supports: filtered }, structure, slabOptions) : { parts: roled, supports: filtered }
  const walled = applyPanels(slabbed, structure, detail, slabOptions && structure.construction.frame.rebar ? (span) => beamDepthFor(span, slabOptions) : undefined)
  const panels = slabOptions && detail !== 'coarse' ? deepenBondBeams(walled, structure, slabOptions) : walled
  const sizing = { safety, redundancy, safetyOthers, sharing: options.loadSharing ?? 'all' }
  // a ground beam is foundation, as the anchored world sees it: what stands on it is as near the ground as what stands on the soil
  const foundation = new Set(panels.parts.filter((part) => part.beamKind === 'ground_beam').map((part) => part.id))
  const onFoundation = foundation.size ? panels.supports.filter((s) => !foundation.has(s.part)).map((s) => (foundation.has(s.on) ? { ...s, on: GROUND } : s)) : panels.supports
  const sized = { ...panels, capacities: options.sized === false ? new Map<string, number>() : sizeCapacities(panels.parts.filter((part) => !foundation.has(part.id)), onFoundation, sizing) }
  const { parts, supports, capacities } = detail === 'units' ? applyUnits(sized, structure) : sized
  const specs = parts.map((part) => partSpecOf(part, capacities.get(part.id), detail !== 'coarse', frameRebarOf(part, structure.construction)))
  const margin = options.terrainMargin ?? TERRAIN_MARGIN
  const x0 = Math.min(...parts.map((part) => part.aabb[0]))
  const z0 = Math.min(...parts.map((part) => part.aabb[1]))
  const x1 = Math.max(...parts.map((part) => part.aabb[2]))
  const z1 = Math.max(...parts.map((part) => part.aabb[3]))
  if (parts.length) specs.push({ id: GROUND, material: 'concrete', shape: { kind: 'box', size: [x1 - x0 + margin, TERRAIN_THICKNESS, z1 - z0 + margin] }, position: [(x0 + x1) / 2, -TERRAIN_THICKNESS / 2, (z0 + z1) / 2], hp: 1e12, structure: { role: 'foundation' }, anchored: true, tags: ['terrain'] })
  const present = new Set([...parts.map((part) => part.id), GROUND])
  // in a frame (`portico`) the walls only close: a beam rests on the pillars, not on the wall under it, and is sized for the span between pillars (a wall that is lost does not bring the beam down)
  const infill = new Set(portico && slabOptions ? kept.filter((part) => part.role === 'wall').map((part) => part.id) : [])
  const beams = new Set(parts.filter((part) => part.role === 'beam' && (part.beamKind === 'bond_beam' || part.slab !== undefined)).map((part) => part.id))
  const joints: JointSpec[] = supports.filter((s) => present.has(s.part) && present.has(s.on)).map((s) => ({ id: `${s.part}~${s.on}`, a: s.part, b: s.on, kind: s.joint, bears: s.bears === false || (beams.has(s.part) && infill.has(s.on)) ? false : 'a_on_b', ...(s.tears ? { tears: true } : {}), ...(s.strength !== undefined ? { strength: s.strength } : {}), ...(s.required ? { required: s.required } : {}) }))
  const built: DestructibleSpec = { name: options.name ?? 'house', parts: specs, joints, tags: ['structure', 'house'], loadSharing: options.loadSharing ?? HOUSE_SHARING }
  // one part per wall: the window gaps are apertures of it (the finer details cut the wall around them)
  const spec = detail === 'coarse' && options.windowApertures !== false ? withWindowApertures(built, structure.openings) : built
  return onSoil(withRebar(spec, structure, options, portico, slabOptions !== undefined), structure, options)
}

function withRebar(spec: DestructibleSpec, structure: PlanStructure, options: DestructibleSpecOptions, portico: boolean, panelled: boolean): DestructibleSpec {
  const { redundancy = 0.97, safetyOthers = 0.45 } = options
  const rebar = options.rebar ?? panelled
  if (!rebar || !structure.construction.frame.rebar) return spec
  const ratios = { ...REBAR_RATIOS, ...(rebar === true ? {} : rebar) }
  for (const part of spec.parts) {
    const role = part.structure?.role
    if (!role || !(role in ratios) || part.structure!.rebar || !MATERIALS.find((m) => m.id === part.material)?.strength?.tensileMPa) continue
    part.structure = { ...part.structure!, rebar: { ratio: ratios[role as keyof typeof ratios] } }
  }
  if (options.sized === false) return spec
  return sizeRebar(spec, { safety: safetyOthers, redundancy, redundancyRoles: portico ? ['column'] : ['column', 'wall'] })
}

/** Puts the house on its soil: the raft (with its piles) in place of the terrain, or the terrain with a footing under each part on it. */
function onSoil(spec: DestructibleSpec, structure: PlanStructure, options: DestructibleSpecOptions): DestructibleSpec {
  if (options.soil === undefined) return spec
  const out: DestructibleSpec = { ...spec, soil: options.soil }
  const type = options.foundation ?? structure.construction.foundation.type
  const ground = out.parts.findIndex((p) => p.id === GROUND)
  if (ground < 0 || (!RAFT_FOUNDATIONS.has(type) && !options.piles)) return out
  const house = out.parts.filter((p) => p.id !== GROUND)
  // the raft is under what stands on the ground (walls, pillars, the ground floor), not under the eaves
  const onGround = new Set((out.joints ?? []).filter((j) => j.b === GROUND).map((j) => j.a))
  const footprint = house.filter((p) => onGround.has(p.id))
  const half = (p: PartSpec, k: number) => partShapeSize(p.shape)[k]! / 2
  const under = footprint.length ? footprint : house
  const x0 = Math.min(...under.map((p) => p.position[0] - half(p, 0))) - RAFT_MARGIN, x1 = Math.max(...under.map((p) => p.position[0] + half(p, 0))) + RAFT_MARGIN
  const z0 = Math.min(...under.map((p) => p.position[2] - half(p, 2))) - RAFT_MARGIN, z1 = Math.max(...under.map((p) => p.position[2] + half(p, 2))) + RAFT_MARGIN
  const raft: PartSpec = {
    id: GROUND, material: 'concrete', shape: { kind: 'box', size: [x1 - x0, RAFT_THICKNESS, z1 - z0] }, position: [(x0 + x1) / 2, -RAFT_THICKNESS / 2, (z0 + z1) / 2],
    structure: { role: 'foundation' }, tags: ['raft'],
  }
  if (options.piles) {
    const given = options.piles === true ? {} : options.piles
    const count = given.count ?? Math.max(4, Math.ceil(((x1 - x0) * (z1 - z0)) / PILE_AREA))
    const diameter = given.diameter ?? 0.4
    const method = given.method ?? 'bored'
    const materials = new Map(MATERIALS.map((m) => [m.id, m]))
    const mass = [...house, raft].reduce((sum, p) => sum + (p.mass ?? partMass(p, materials.get(p.material)!)), 0)
    const soils = new Map(SOILS.map((d) => [d.id, d]))
    for (const d of options.soils ?? []) soils.set(d.id, d)
    const length = given.length ?? pileLength(profileOf(options.soil), { load: (mass * GRAVITY) / count, diameter, top: RAFT_THICKNESS, method, soils })
    raft.structure = { role: 'foundation', pile: { length, diameter, count, method } }
  }
  out.parts = out.parts.map((p, i) => (i === ground ? raft : p))
  return out
}
