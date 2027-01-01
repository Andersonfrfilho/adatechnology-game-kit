import type { FurnitureCatalogEntry } from '../furniture/spec.js'
import type { DestructionWorld } from '@adatechnology/game-destruction'
import type { DestructionRenderer } from '@adatechnology/game-destruction-three'
import type { FloorplanResult, WindowFrame } from '@adatechnology/game-floorplan'
import type { DestructibleSpecOptions } from '@adatechnology/game-floorplan-structure'
import type { HouseRendererOptions } from '../types.js'
import type { AreaSite } from './site.js'

/** The part of the floorplan engine (`engine` of `@adatechnology/game-floorplan`, with the content packs the page registered) the test area reads. */
export interface FloorplanEngineLike {
  generate(template: string, options?: { seed?: number; state?: string; floors?: number; street?: 'network' | 'own' }): FloorplanResult
  listTemplates(): Array<{ id: string; name?: string; floors?: number; floorRange?: number[] | null }>
  listStates(): string[]
  translate?(namespace: string, key: string, locale?: string, vars?: Record<string, string | number>): string
}

/** A pack of templates the bench lists together (residential, commercial, rural, post-apocalyptic). Ids the engine does not know are left out. */
export interface TemplateGroup {
  id: string
  /** Name by locale (`en`, `pt-BR`); the id when absent. */
  name?: Record<string, string>
  templates: readonly string[]
}

/** A small house the area lays out for the structural scenarios: the structure spec of a template, drawn as boxes named by part (the team's HouseArea items). */
export interface SpecimenDef {
  /** Item id (`house_casa_portico`): the scenarios and the golden name them. */
  id: string
  template: string
  seed?: number
  state?: string
  /** The bearing walls only close: a frame of pillars and beams carries the building. */
  portico?: boolean
  /**
   * How the structure is sized (`toDestructibleSpec`): `safety` is the share of its capacity a pillar uses at rest, `redundancy` the most it uses after one other pillar is lost.
   * A slab on four pillars is held by the sum of the four: with `safety` 0.72 and `redundancy` 0.97 it holds one loss (0.96) and falls with two.
   */
  sizing?: { safety?: number; redundancy?: number; safetyOthers?: number }
  /** Name by locale; the text of the area when absent. */
  name?: Record<string, string>
}

/** One building of a place laid out by its page: what it is, and where the corner of its plan stands and how it is turned (radians about the vertical; 0: the front looks at -z). */
export interface HousePlot {
  readonly template: string
  readonly seed?: number
  readonly state?: string
  readonly x: number
  readonly z: number
  readonly turn?: number
}

export interface FloorplanTestOptions {
  locale?: string
  /** The engine with the packs registered. Without it the module has no houses to build. */
  engine?: FloorplanEngineLike
  /** The packs the bench lists, in order. Default: every template of the engine in one group. */
  groups?: readonly TemplateGroup[]
  /** The states the bench offers (`normal`, `fortified`, `abandoned`). Default: the engine's. */
  states?: readonly string[]
  /** The room's destruction world and renderer (`room.world`, `room.renderer`): the houses built here register in them, so every shot, blast and fire of the room reaches the walls. */
  world?: DestructionWorld
  renderer?: DestructionRenderer
  /** Passed to the house renderer: `fleet`, `reflector`, `interactives`, `vegetation`, `props`, `textures`... */
  house?: Partial<HouseRendererOptions>
  /** How the houses built here enter the destruction world (`house.structure.spec`): `redundancy`, `soil`...; default the house's own. */
  structure?: DestructibleSpecOptions
  /** Template, seed and state the bench starts with (`floorplanAreaParams` reads them from the page address). */
  template?: string
  seed?: number
  state?: string
  /** The buildings of a place, each where it stands: `build()` lays these instead of the row of the bench's template. */
  plots?: readonly HousePlot[]
  /** Layers of the bench that start other than by default (`night`, `room_lights`, `lot`, `roof`, `water`). */
  layers?: Readonly<Record<string, boolean>>
  /** The frame of every window of the houses built (`BuildOptions.windowFrame`); default each window's own. */
  windowFrame?: WindowFrame
  /** `false`: each mesh of the houses casts its own shadow (`HouseRendererOptions.shadowBatches`), to compare with the batched shadow. */
  shadowBatches?: boolean
  /**
   * The works around the houses (the street of the lot with its networks), staged in the same sequence as the house's levels: its `before` stages come first, the house's nine levels follow, its `after` stages end
   * it. With a site the plans are generated for a street with a utility network (`street: 'network'`) and the lot layer is on by default.
   */
  site?: AreaSite
  /** Initial construction level (`0..8`, or along the whole sequence with a site) on the bench. */
  constructionLevel?: number
  /** Specimens of the structural scenarios; default the five of the team's house area, those whose template the engine has. */
  specimens?: readonly SpecimenDef[]
  /** Half size of the room's arena (`createTestRoom({ arenaSize })`), 14 by default: where the houses are laid. */
  arenaSize?: number
  /** Furniture of the plans offered in the area's catalogue (`furniture_<type>`), each with every leg and board a part; default `DEFAULT_AREA_FURNITURE`. */
  furniture?: readonly string[]
  /** Catalogue the furniture's sizes are read from (`defaultFurnitureCatalog()` of `game-kit-defaults`, or the game's own). */
  furnitureCatalog?: readonly FurnitureCatalogEntry[]
  /** Where the specimens stand for the scenarios (the team's page: `[-5, 0, -11]`). */
  specimenAt?: readonly [number, number, number]
}
