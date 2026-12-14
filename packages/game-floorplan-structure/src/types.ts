import type { JointKind, MaterialId, StructureRole } from '@adatechnology/game-contracts'
import type { MasonrySystem } from './masonry-units'

/** Axis-aligned rectangle `[u0, v0, u1, v1]` in the plan (metres). */
export type Rect = [number, number, number, number]

export type ConstructionSystem = 'masonry' | 'wood_frame' | 'log' | 'improvised' | 'canvas'
export type WallDetail = 'coarse' | 'panels' | 'units'
/** What a structural part is called in a plan: a column is a pillar, `wall` is a bearing wall, `partition` a wall that only closes. */
export type PartRole = Exclude<StructureRole, 'foundation'>

export const GROUND = 'ground'

/** A piece of the structure with its box in the plan, its height range and the mass it weighs. `y` is absolute: the ground floor sits at `foundation.elevation`. */
export interface StructurePart {
  id: string
  role: PartRole
  material: MaterialId
  aabb: Rect
  y0: number
  y1: number
  floor: number
  mass: number
  /** Part this one is cut out of (a pier of a wall in `panels` detail). */
  host?: string
  /** Wall assembly of `game-destruction` the part is built from in the destructible spec (layers, units, rebar, breach). */
  assembly?: string
  /** A brick, block or log: the unit of a wall (`units` detail, log courses), not a piece of it. */
  unit?: true
  /** Distance between repeated members (joists, ceiling joists); on a wall, the most it runs between two of its pillars. */
  spacing?: number
  /** `plate` (timber top plate), `bond_beam` (masonry bond beam) or `ground_beam` (the masonry ground beam, viga baldrame, buried under a ground-floor wall). */
  beamKind?: 'plate' | 'bond_beam' | 'ground_beam'
  /** A bored pile (broca) buried under a pillar of the lot's wall; `diameter` in metres (its box is the square round it). */
  pile?: { diameter: number }
  /** Longitudinal bars of a concrete member whose steel is set part by part (`diameter` in metres). */
  bars?: { count: number; diameter: number }
  /** An exterior wall (it carries the bond beam and the pillars of confined masonry). */
  exterior?: true
  steps?: number
  door?: string
  /** Slab that is the roof (flat roof). */
  cover?: boolean
  /** Litres a tank holds. */
  liters?: number
  studs?: { spacing: number; section: string }
  pitch?: number
  /**
   * A patch of a pitched roof's covering: the plan axis its slope rises along, the way it rises (`1` towards growing u or v) and the pitch in degrees. The
   * patch is then a slab of the covering laid on its row of the slope (its `y0`..`y1` span only that row), not a box from the eave to the ridge.
   */
  slope?: { axis: 'u' | 'v'; sign: 1 | -1; pitch: number }
  tent?: string
  form?: string
  /** Rooms a concrete slab covers (the rectangles of the storey it carries); the slab itself is their bounding box. `toDestructibleSpec` cuts the slab into panels over it. */
  footprint?: Rect[]
  /** Slab the panel, beam or column was made for (`toDestructibleSpec` with `slabPanels`; a `StructurePart` of `buildStructure` never has it). */
  slab?: string
}

/** `part` rests on `on` (`GROUND` or another part) through `joint`. `bears: false` ties the two without carrying load. */
export interface Support {
  part: string
  on: string
  joint: JointKind
  bears?: false
  /** The joint lets go of a part whose other end is loose (`JointSpec.tears`): a wire on a falling pole comes down alone. */
  tears?: true
  /** Hit points of the joint (`JointSpec.strength`; default the kind's): a part set in the ground holds as its buried base does (`embedmentStrength`). */
  strength?: number
  /** The part needs this support (`JointSpec.required`): it stands only while one support with each of its keys carries it (a rafter's `foot` and `head`). */
  required?: string
}

export interface RoofPane {
  id: string
  aabb: Rect
  y0: number
  y1: number
  flat?: true
}

export type RoofShape = 'gable' | 'slab' | 'tent'

export interface Roof {
  shape: RoofShape
  covering: string
  material: MaterialId
  pitch: number
  /** Floor the roof rests on. */
  bearingFloor: number
  panes: (RoofPane | string)[]
  trusses: number
  axis?: 'u' | 'v'
  ridge?: number
  eave?: number
  y0?: number
  aabb?: Rect
}

/** A window in a wall (the doors are gaps between walls: a lintel part bridges them). Heights are absolute. */
export interface Opening {
  id: string
  kind: 'window' | 'door'
  wall: string
  /** Along the wall (u for a wall along u, v for one along v). */
  from: number
  to: number
  y0: number
  y1: number
}

export interface Structure {
  parts: StructurePart[]
  supports: Support[]
  openings: Opening[]
  /** Absolute height of the floor level of each storey. */
  levels: number[]
  elevation: number
  roof: Roof
  construction: Construction
  /** A reinforced concrete frame carries the building (apartments, commercial buildings, three storeys or more); the walls are infill. */
  framed: boolean
}

/** The structure as a `generate` result carries it: the roof goes out apart, in `result.roof`. */
export type PlanStructure = Omit<Structure, 'roof'>

export interface WallMaterials {
  material: MaterialId
  interior?: MaterialId
  cladding?: MaterialId | null
  finish?: string
  /** Wall assembly of `game-destruction` (default by system, and by finish in masonry). */
  assembly?: string
  thickness: number
  /** The masonry unit the walls are laid of (`MASONRY_UNITS`): their thickness, the pillars, bond beams and lintels follow from it. */
  unit?: string
  /** How the masonry stands (default `confined`). */
  masonrySystem?: MasonrySystem
  studs?: string
  /** Materials drawn per wall by a hash of its legacy key (the improvised shack). */
  mixed?: MaterialId[]
  [extra: string]: unknown
}

export interface Construction {
  system: ConstructionSystem
  walls: WallMaterials
  floor: { material: MaterialId; finish: string }
  roof: {
    material: MaterialId
    covering: string
    shape: RoofShape
    pitch: number
    timber: MaterialId
    eave?: number
    axis?: 'u' | 'v'
    bearingFloor?: number
    profile?: string
    gables?: string[]
    fastening?: string
  }
  frame: { material: MaterialId; pillars: MaterialId; beams: MaterialId; slabs: MaterialId; timber: MaterialId; rebar: MaterialId | null }
  foundation: { type: FoundationType; material: MaterialId; elevation: number; depth?: number }
  guard?: MaterialId
  stairs?: MaterialId
}

export type FoundationType = 'strip_footing' | 'building' | 'raft' | 'crawl_space' | 'piles' | 'basement' | 'ground'

export interface Chimney {
  kind: 'fireplace' | 'flue'
  material: MaterialId
  aabb: Rect
  flue?: boolean
  top?: number
  height?: number
}

export interface Tent {
  id: string
  kind: string
  height: number
  aabb: Rect
}

/** What a construction needs besides walls and roof, from the template: a chimney, a well, an attic floor, tents. */
export interface StructureExtras {
  chimney?: Chimney
  well?: { aabb: Rect; height?: number }
  attic?: boolean
  tents?: Tent[]
  [extra: string]: unknown
}

export interface TankPlatform {
  aabb: Rect
  baseY: number
  height: number
  thickness: number
  topY: number
  pillars: { u: number; v: number; side: number }[]
  ladder: boolean
}

/**
 * The tank's own raised roof (castelo da caixa d'água) where the house's roof is too low for it: four confined-masonry walls on the platform's pillars, a
 * bond beam on them at `eaveY` and a roof of its own over them, the lid 35 cm under the tiles.
 */
export interface TankCastle {
  /** The castle's wall lines (the pillars' centres): [u0, v0, u1, v1]. */
  aabb: Rect
  /** Where its walls start: the top of the ceiling slab. */
  baseY: number
  /** The top of its bond beam, where its roof's eave sits. */
  eaveY: number
  /** Wall thickness. */
  thickness: number
}

export interface WaterTank {
  id: 'water_tank'
  kind: 'water_tank'
  itemType: string
  place: 'slab' | 'attic' | 'raised_slab' | 'trestle' | string
  floor: number
  room: string
  u: number
  v: number
  y: number
  w: number
  d: number
  h: number
  capacity: number
  material?: MaterialId
  aabb: Rect
  platform?: TankPlatform
  /** The tank's raised roof where the house's roof is too low for it. */
  castle?: TankCastle
  /** Trestle tank (a stand of its own: rural water). */
  stand?: { pillars: { u: number; v: number; side: number }[]; material: MaterialId; height: number; baseJoint?: JointKind; joint?: JointKind; tie?: JointKind; braces?: boolean }
}

/** The fields of a generated plan the structure reads. */
export interface StructureSource {
  floors: { y0: number; ceiling: number }[]
  rooms: { id: string; type: string; floor: number; parts: Rect[]; ceiling?: number | null }[]
  walls: SourceWall[]
  doors: SourceDoor[]
  windows?: SourceWindow[]
  items: { id?: string; type: string; category?: string; floor: number; aabb?: Rect; link?: { from: number; to: number } | string | null }[]
  facade: { roof?: string; finish?: string; [extra: string]: unknown }
  style?: string
  template?: string
  lot?: unknown
  w: number
  d: number
  floorNumber?: number
  waterTank?: WaterTank | null
  construction?: Construction
  structureExtras?: StructureExtras
  [extra: string]: unknown
}

export interface SourceWall {
  floor: number
  axis: 'u' | 'v'
  u0: number
  v0: number
  u1: number
  v1: number
  thickness?: number
  sides: string[]
  exterior: boolean
  type: string
  h?: number
  /** Gable wall: the plate does not sit on top of it. */
  gable?: boolean
  structureHeight?: number
}

export interface SourceWindow {
  id: string
  floor: number
  axis: 'u' | 'v'
  /** Coordinate of the wall line across its axis. */
  pos: number
  /** Centre along the wall. */
  at: number
  width: number
  y0: number
  y1: number
}

export interface SourceDoor {
  id: string
  floor: number
  a: string
  b: string
  exterior?: boolean
  model?: string
  type?: string
  u: number
  v: number
  width: number
  side?: string | null
  axis: 'u' | 'v'
  steps?: number
}

export interface StructureOptions {
  construction?: Construction
  extras?: StructureExtras
  tank?: WaterTank | null
  /** The porch roof is carried by its posts alone (the tie to the house wall carries nothing). Default: when the detail is not `coarse`. */
  porchRoofOnPostsOnly?: boolean
  /** Gable roofs as rafters of each side and a ridge beam (a side falls with the wall it rests on) instead of whole trusses. Default: when the detail is not `coarse`. */
  rafterRoof?: boolean
  /**
   * Each roof pane cut into bays between consecutive trusses and each bay into patches of tiles (`ROOF_PATCH`), so a blast takes only the tiles it reaches and a fallen
   * truss the patches on it. Default: when the detail is not `coarse`.
   */
  roofBays?: boolean
  wallDetail?: WallDetail
  /** `false`: no roof (a free-standing wall, a garden wall). Default `true`. */
  roof?: boolean
  /**
   * Concrete pillars along the exterior masonry walls besides the corner ones (at the free ends and door jambs, beside the windows, where walls meet and at
   * most every `spacing` metres, default `WALL_PILLAR_SPACING`). `false`: only the corner pillars. Default `true`.
   */
  wallPillars?: boolean | { spacing?: number }
  /** The lot's masonry wall (and the base of its railing) as confined masonry, parts `lot_*`. Default `true`; the plans of the engine only with the option (`register`). */
  lotWalls?: boolean
  /** A reinforced concrete ground beam (viga baldrame) under each ground-floor wall of a masonry house on strip footings (`GROUND_BEAM_DEPTH` deep). Default `true`. */
  groundBeams?: boolean
  /** The sections the Visor de casas 3D drew below the NBR 6118 minimum (16 cm balcony pillars), for the team's golden only. Default `false`. */
  visorSections?: boolean
}

/** What a construction builder and the tank get to see: the generated plan, its seed and the template. */
export interface PlanContext {
  result: StructureSource
  seed: number | string
  /** The template definition (`TemplateDef`) when known: it may carry `tank` and `tankLocation` hooks. */
  template?: Record<string, unknown>
  options?: { floors?: number; [extra: string]: unknown }
}
