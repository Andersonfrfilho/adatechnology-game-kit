import type * as THREE_NS from 'three'
import { kitOriginOf } from '@adatechnology/game-contracts'
import type { ModuleScenario } from '@adatechnology/game-contracts'
import {
  composeModularLuminaire,
  createPlantProvider,
  createUrban,
  createVehicleProvider,
  DEFAULT_CATEGORY_POLES,
  LUMINAIRE_HEAD_IDS,
  POLE_CATEGORIES,
  TRANSMISSION_TOWERS,
  castInStretches,
} from '@adatechnology/game-urban'
import type { CityPlanInput, PlacementPart, TerrainOptions, UrbanOptions, UrbanPart } from '@adatechnology/game-urban'
import { composeCityNetworks, createPowerNetworkRuntime } from '@adatechnology/game-urban/networks'
import type { NetworkContextId, NetworkLot } from '@adatechnology/game-urban/networks'

import { buildModularPoleObject } from '../networks/pole-assembly'
import { fill } from './text'
import type { UrbanText } from './text'
import type { UrbanContext } from './types'

type Three = typeof THREE_NS

/** The heights of the five poles of the Galeria (m), the tops measured on the page's scenes. A game's own poles are not checked. */
export const POLE_TOPS: Readonly<Record<string, number>> = { led_double: 9, concrete_arm: 8, cast_iron: 4.8, wood_crossarm: 7, flood_tower: 12.55 }

// the scenario checks the mechanics of the providers, so it hands them its own small fleet and species instead of a content pack
const STAND_IN_VEHICLE_IDS: readonly string[] = ['stand_in_car_a', 'stand_in_car_b', 'stand_in_van']
const standInSpecies = (context: string, key: string): string => `stand_in_${context}_${key.length % 3}`

export type ScenarioDeps = {
  readonly text: UrbanText
  readonly urban: UrbanOptions | undefined
  readonly terrain: TerrainOptions
}

const topOf = (parts: readonly UrbanPart[]): number => Math.max(...parts.map((part) => ('height' in part && 'y' in part ? part.y + part.height / 2 : 0)))
const placements = (parts: readonly UrbanPart[], kind: PlacementPart['kind']): PlacementPart[] => parts.filter((part): part is PlacementPart => part.shape === 'placement' && part.kind === kind)
const round = (value: number, digits = 3): number => Math.round(value * 10 ** digits) / 10 ** digits

/**
 * The scenarios of the urban area: checks on the numbers the kit promises (the poles' heights, the light budget, the dashes of a road,
 * the heights of a block, the determinism of a neighbourhood, burnt-out lamps, the terrain, the providers). They need no object of the
 * room, so a game that patches the catalogues sees at once what it changed.
 */
export const createScenarios = (deps: ScenarioDeps): ModuleScenario<UrbanContext>[] => {
  const { text } = deps
  const say = (id: string, ...values: unknown[]): string => fill(text.checks[id] as string, ...values)
  const scenario = (id: string, run: ModuleScenario<UrbanContext>['run']): ModuleScenario<UrbanContext> => ({ id, name: text.scenarios[id] ?? id, run })
  const kit = () => createUrban(deps.urban)

  return [
    scenario('urban_pole_heights', ({ expect }) => {
      const urban = kit()
      for (const id of urban.poles.ids()) {
        const expected = POLE_TOPS[id]
        if (expected === undefined) continue
        const b = urban.builder()
        urban.poles.get(id).build(b, { x: 0, z: 0 })
        const top = topOf(b.parts)
        expect(Math.abs(top - expected) < 1e-6, say('pole_top', id, round(top)), { pole: id, top })
      }
    }),
    scenario('urban_light_budget', ({ expect }) => {
      const urban = kit()
      const budget = 4
      const b = urban.builder({ budget })
      for (let index = 0; index < 8; index++) urban.poles.get('led_double').build(b, { x: index * 8, z: 0 })
      const real = b.parts.filter((part) => part.shape === 'light').length
      expect(real === budget, say('budget_real', 8, real, budget), { real, budget })
      expect(b.lights.left < 0, say('budget_left', b.lights.left), { left: b.lights.left })
    }),
    scenario('urban_road_dashes', ({ expect }) => {
      const urban = kit()
      const b = urban.builder()
      urban.streets.road(b, 0, 0, 7, 60, 'x')
      expect(b.items.length === 12 && b.items[0]?.x === -28 && b.items[1]?.x === -23, say('dashes', b.items.length, b.items[0]?.x), { dashes: b.items.length })
    }),
    scenario('urban_block_heights', ({ expect }) => {
      const urban = kit()
      const b = urban.builder({ seed: 3 })
      const placed = urban.block.fill(b, { cx: 0, cz: 0, size: 200, minHeight: 10, maxHeight: 50, k: 20, gap: 0.01 })
      const heights = placed.map((building) => building.height).sort((a, c) => a - c)
      const median = heights[Math.floor(heights.length / 2)] as number
      expect(heights.length > 0 && (heights[0] as number) >= 10 && (heights[heights.length - 1] as number) <= 50, say('heights_in_range', 10, 50), { count: heights.length })
      expect(median < 30, say('heights_median', round(median, 1), 30), { median })
    }),
    scenario('urban_neighbourhood_seed', ({ expect }) => {
      const urban = kit()
      const draw = (seed: number): string => {
        const b = urban.builder({ seed })
        urban.neighbourhoods.get(urban.neighbourhoods.ids()[1] as string).compose(b, { x: 0, z: 0 })
        return JSON.stringify(b.scene())
      }
      expect(draw(7) === draw(7), say('same_seed', 7))
      expect(draw(7) !== draw(8), say('other_seed', 8))
    }),
    scenario('urban_lamps_burnt', ({ expect }) => {
      const dark = createUrban({ ...deps.urban, patch: { ...deps.urban?.patch, neighbourhoods: { ...deps.urban?.patch?.neighbourhoods, suburb: { lit: 0 } } } })
      const suburb = dark.neighbourhoods.get('suburb').compose(dark.builder(), { x: 0, z: 0 })
      expect(suburb.poles.length > 0 && !suburb.poles.some((pole) => pole.on), say('lamps_none', suburb.poles.length), { poles: suburb.poles.length })
      const lit = kit()
      const downtown = lit.neighbourhoods.get('downtown').compose(lit.builder(), { x: 0, z: 0 })
      expect(downtown.poles.length > 0 && downtown.poles.every((pole) => pole.on), say('lamps_all', downtown.poles.length), { poles: downtown.poles.length })
    }),
    scenario('urban_terrain', ({ expect }) => {
      const urban = kit()
      const terrain = urban.terrain(deps.terrain)
      const grid = terrain.grid()
      const mid = (grid.segments / 2) * (grid.segments + 1) + grid.segments / 2
      const world = terrain.fromWorld(grid.x[mid] as number, grid.z[mid] as number)
      const height = terrain.heightAt(world[0], world[1])
      expect(Math.abs(height - (grid.heights[mid] as number)) < 1e-3, say('vertex_height', round(height), round(grid.heights[mid] as number)), { height })
      for (const river of deps.terrain.rivers) {
        if (!('fixed' in river.bed)) continue
        const point = river.points[Math.floor(river.points.length / 2)] as readonly [number, number]
        const bed = terrain.heightAt(point[0], point[1])
        expect(Math.abs(bed - river.bed.fixed) < 1e-6, say('river_bed', round(river.bed.fixed < 0 ? -river.bed.fixed : river.bed.fixed)), { river: river.id, bed })
      }
      for (const lake of deps.terrain.lakes) {
        const level = terrain.heightAt(lake.center[0], lake.center[1])
        expect(Math.abs(level - lake.level) < 1e-6, say('lake_level', round(level)), { lake: lake.id, level })
      }
    }),
    scenario('urban_providers', ({ expect }) => {
      const urban = kit()
      const cars = urban.builder()
      const downtown = urban.neighbourhoods.get('downtown').compose(cars, { x: 0, z: 0 }, { providers: { vehicle: createVehicleProvider({ ids: STAND_IN_VEHICLE_IDS }) } })
      const spots = placements(cars.parts, 'vehicle')
      expect(spots.length === downtown.vehicles.length && spots.length > 0, say('vehicles_placed', downtown.vehicles.length, spots.length))
      expect(spots.every((spot) => STAND_IN_VEHICLE_IDS.includes(spot.id)), say('vehicle_ids', [...new Set(spots.map((spot) => spot.id))].join(', ')))
      const trees = urban.builder()
      const mountain = urban.neighbourhoods.get('mountain_resort').compose(trees, { x: 0, z: 0 }, { providers: { plant: createPlantProvider({ pickSpecies: standInSpecies }) } })
      const planted = placements(trees.parts, 'plant')
      expect(planted.length === mountain.plants.length && planted.length > 0, say('plants_placed', mountain.plants.length, planted.length))
    }),
  ]
}

/** Deterministic multi-corridor plan used by the modular bench showcase and corridor/power scenario. */
export const MODULAR_CORRIDOR_PLAN: CityPlanInput = {
  id: 'modular_showcase_corridor',
  scale: 'town',
  size: [360, 360],
  districts: [{ id: 'core', kind: 'mixed', rect: [-70, -70, 70, 70] }],
  lines: [
    { id: 'main_st', kind: 'street', width: 10, points: [[-60, 0], [60, 0]] },
    { id: 'hwy_corridor', kind: 'highway', width: 14, points: [[-100, -70], [100, -70]] },
    { id: 'rail_corridor', kind: 'rail', width: 8, points: [[-100, 70], [100, 70]] },
    { id: 'tx_corridor', kind: 'transmission', width: 12, points: [[-140, 120], [0, 140], [140, 120]] },
  ],
}

/** Lots flanking `MODULAR_CORRIDOR_PLAN`'s main street. */
export const MODULAR_CORRIDOR_LOTS: readonly NetworkLot[] = [
  { id: 'lot_n1', rect: [-36, -28, -24, -7.5] },
  { id: 'lot_s1', rect: [12, 7.5, 24, 28] },
]

const CORRIDOR_CONTEXTS: readonly NetworkContextId[] = ['village_rural', 'suburb_residential', 'urban_center', 'highway_corridor']
const GRID_EDGE_KINDS: ReadonlySet<string> = new Set(['mv_span', 'mv_duct', 'lv_span', 'lv_duct', 'service_drop'])

/**
 * Modular pole, 19-luminaire, and multi-context corridor/power scenarios for the urban test area
 * (enabled when `UrbanTestOptions.includeModularScenarios` is `true`).
 */
export const createModularScenarios = (text: UrbanText, getThree?: () => Three | null): ModuleScenario<UrbanContext>[] => {
  const say = (id: string, ...values: unknown[]): string => fill(text.checks[id] as string, ...values)
  const scenario = (id: string, run: ModuleScenario<UrbanContext>['run']): ModuleScenario<UrbanContext> => ({ id, name: text.scenarios[id] ?? id, run })
  const resolveThree = (ctx: UrbanContext): Three | null => (getThree?.() ?? ctx.THREE ?? null) as Three | null

  return [
    scenario('urban_modular_categories', (ctx) => {
      const THREE = resolveThree(ctx)
      if (!THREE) {
        ctx.expect(false, say('modular_three_missing'))
        return
      }
      const specs = [...DEFAULT_CATEGORY_POLES, ...TRANSMISSION_TOWERS]
      const required = POLE_CATEGORIES.filter((category) => category !== 'lighting')
      const covered = new Set(specs.map((spec) => spec.category))
      const allCovered = required.length === 11 && required.every((category) => covered.has(category))
      ctx.expect(allCovered, say('modular_categories_covered', required.length, specs.length), { required: required.length, specs: specs.length })
      for (const spec of specs) {
        const built = buildModularPoleObject(THREE, spec, { lit: true })
        const origin = kitOriginOf(built.root)
        // one mesh per part as it is cast: a concrete mast in its stretches (`castInStretches`)
        const cast = castInStretches(spec.parts).length
        const ok = built.meshes.size === cast && built.root.children.length === cast && origin?.owner === 'game-urban-three'
        ctx.expect(ok, say('modular_pole_built', spec.id, built.meshes.size, origin?.owner ?? 'none'), { spec: spec.id, meshes: built.meshes.size })
        built.dispose()
      }
    }),
    scenario('urban_19_luminaires', (ctx) => {
      const THREE = resolveThree(ctx)
      if (!THREE) {
        ctx.expect(false, say('modular_three_missing'))
        return
      }
      ctx.expect(LUMINAIRE_HEAD_IDS.length === 19, say('modular_luminaires_count', LUMINAIRE_HEAD_IDS.length, 19), { count: LUMINAIRE_HEAD_IDS.length })
      for (const head of LUMINAIRE_HEAD_IDS) {
        const spec = composeModularLuminaire(head)
        const built = buildModularPoleObject(THREE, spec, { lit: true })
        const origin = kitOriginOf(built.root)
        const ok = built.meshes.size === spec.parts.length && built.root.children.length === spec.parts.length && origin?.owner === 'game-urban-three' && origin.kind === 'modular-pole' && origin.id === spec.id
        ctx.expect(ok, say('modular_luminaire_built', head, `${origin?.owner ?? 'none'}:${origin?.id ?? ''}`, built.meshes.size), { head, id: spec.id })
        built.dispose()
      }
    }),
    scenario('urban_corridors_and_power', ({ expect }) => {
      for (const context of CORRIDOR_CONTEXTS) {
        const composed = composeCityNetworks({ plan: MODULAR_CORRIDOR_PLAN, lots: MODULAR_CORRIDOR_LOTS, context, voltage: '230kV', tracks: 1, seed: 7 })
        expect(composed.networks.nodes.length > 0 && composed.networks.edges.length > 0, say('modular_corridor_nodes', context, composed.networks.nodes.length, composed.networks.edges.length), { context })
        if (context !== 'village_rural' && context !== 'highway_corridor') continue
        const runtime = createPowerNetworkRuntime(composed.networks)
        const solarLights = composed.networks.nodes.filter((node) => node.kind === 'light' && node.offGrid === true)
        let severed = 0
        for (const edge of composed.networks.edges) {
          if (GRID_EDGE_KINDS.has(edge.kind) && runtime.severEdge(edge.id).changed) severed += 1
        }
        const solarStillLit = solarLights.length > 0 && solarLights.every((light) => runtime.isNodePowered(light.id))
        const poweredLots = MODULAR_CORRIDOR_LOTS.filter((lot) => runtime.isLotPowered(lot.id)).length
        expect(solarStillLit && poweredLots === 0 && severed > 0, say('modular_power_solar', context, solarLights.length, severed, poweredLots), { context, solarLights: solarLights.length, severed, poweredLots })
      }
    }),
  ]
}
