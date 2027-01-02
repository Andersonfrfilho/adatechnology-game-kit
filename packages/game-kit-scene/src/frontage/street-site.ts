// The street of the houses as the area's `site` (`?street=1`): the works in the order of a street built in Brazil, staged with the house's own construction levels (one control, one reveal): trenches and the buried networks,
// backfill and the road's base, asphalt with kerb, gutter, inlets and covers, sidewalk with the planting beds and their trees, poles with the overhead lines; then the house (its nine levels, the lot walls at the last);
// then the house's connections (the drops, the inspection box, the water meter, the downspout's mouth). Every piece comes from the SDK: networks from game-urban, their drawing from game-urban-three, the ground from
// game-terrain's layered profiles (a crater digs through asphalt, base and soil down to the pipes).
import type * as THREE_NS from 'three'
import type { GroundExcavation, GroundZone, HostSolid, PartState } from '@adatechnology/game-contracts'
import type { KitWorld } from '@adatechnology/game-kit-defaults/world'
import type { VehicleKit } from '@adatechnology/game-vehicles'
import type { AreaSite, AreaSiteGround, AreaSiteStage } from '@adatechnology/game-floorplan-three/testing'
import { parkedMixOf } from '@adatechnology/game-vehicles-fleet'
import { drivewayOf, streetSection } from '@adatechnology/game-urban'
import type { Driveway } from '@adatechnology/game-urban'
import type { PlacedTree, TreeSite, TreeViolation } from '@adatechnology/game-urban/networks'
import type { KerbObstacles, LeakState, NetworkLeak, ParkedCar, ParkingBay, ParkingViolation, RunoffState } from '@adatechnology/game-urban/networks'
import { buriedSewerOf } from '@adatechnology/game-floorplan-three'
import { TERRAIN_SKY, TERRAIN_WET } from '@adatechnology/game-terrain-three'
import { createWetness } from '@adatechnology/game-weather'
import { KERB_HEIGHT, createStreetLeaks, createStreetParking, createStreetRunoff, createStreetSewers, createStreetTrees, createUrbanThree, drawKerbs, kerbRunsOf } from '@adatechnology/game-urban-three'
import type { GroundBlow, ParkedVehicles, StreetFrame, StreetLeaks, StreetParking, StreetRunoff, StreetSewers, StreetTrees, StreetVegetation } from '@adatechnology/game-urban-three'
import type { DrawnBuried, DrawnKerbs, DrawnNetworks, DrawnSurface } from '@adatechnology/game-urban-three'

import type { StandingVehicle } from '../parked-vehicle'
import { attachPowerNetworks } from '../power-networks'
import type { PowerNetworksPack } from '../power-networks'
import { standTrees } from '../standing-trees'
import type { StandingTrees } from '../standing-trees'
import { STREET_TREE_SPECIES, standParking } from '../street'
import { ROAD_LEVEL, STREET, planStreet, streetGroundAt } from './street-plan'
import type { StreetPlan } from './street-plan'

type Vegetation = { buildLot(placements: unknown[], resolve: (id: string) => unknown, options: object): unknown; createLotObject(THREE: unknown, lot: unknown): THREE_NS.Object3D }
type Species = { readonly toSpec: (id: string) => unknown; readonly getSpecies: (id: string) => { readonly params: Readonly<Record<string, unknown>> } | undefined }

export const STREET_STAGES = {
  before: [
    { title: { 'pt-BR': 'Valas e redes enterradas', en: 'Trenches and buried networks' }, description: { 'pt-BR': 'Valas abertas na rua: esgoto na cota mais funda, depois a galeria de drenagem, a rede de água e os dutos de energia e telecom, cada uma com suas caixas e poços de visita.', en: 'Trenches open in the street: sewer deepest, then the drainage gallery, the water main and the power and telecom ducts, each with its boxes and manholes.' } },
    { title: { 'pt-BR': 'Reaterro e base da rua', en: 'Backfill and street base' }, description: { 'pt-BR': 'As valas são fechadas em camadas e a rua recebe o subleito e a base de brita compactada.', en: 'The trenches are closed in layers and the street gets its subgrade and compacted gravel base.' } },
    { title: { 'pt-BR': 'Asfalto, meio-fio, sarjeta, bocas de lobo e tampas', en: 'Asphalt, kerb, gutter, inlets and covers' }, description: { 'pt-BR': 'Capa de asfalto, meio-fio e sarjeta, as bocas de lobo ligadas à galeria e as tampas dos poços de visita no nível da pista.', en: 'Asphalt wearing course, kerb and gutter, the storm inlets joined to the gallery and the manhole covers flush with the road.' } },
    { title: { 'pt-BR': 'Calçada e canteiros', en: 'Sidewalk and planting beds' }, description: { 'pt-BR': 'Calçada de concreto sobre brita e os canteiros com meio-fio e árvore, fora de postes, bocas de lobo e entradas.', en: 'Concrete sidewalk on its gravel bed and the planting beds with kerb and tree, clear of poles, inlets and entrances.' } },
    { title: { 'pt-BR': 'Postes e rede aérea', en: 'Poles and overhead lines' }, description: { 'pt-BR': 'Postes de distribuição, rede de média e baixa tensão, telecom e luminárias.', en: 'Distribution poles, medium and low voltage lines, telecom and street lamps.' } },
  ],
  after: [
    { title: { 'pt-BR': 'Ligações da casa à rede', en: 'The house connected to the networks' }, description: { 'pt-BR': 'Ramais de energia e telecom até o padrão, hidrômetro, caixa de inspeção do esgoto com o ramal até o coletor da rua e a boca do condutor de águas pluviais.', en: 'Power and telecom drops to the service post, water meter, the sewer inspection box with its lateral to the street collector, and the downspout mouth.' } },
  ],
} as const satisfies { readonly before: readonly AreaSiteStage[]; readonly after: readonly AreaSiteStage[] }

const BEFORE = STREET_STAGES.before.length
const HOUSE_LEVELS = 9
/** The house's own level of the rough-in (water, sewer, power): its collector is dug into the inspection box, and the lateral to the street collector is dug with it. */
const HOUSE_ROUGH_IN = 4
const CONNECTED = BEFORE + HOUSE_LEVELS
const TRENCH = { margin: 0.45, bed: 0.1 } as const
const HOUSE_PIECES = new Set(['meter_box', 'inspection_cover', 'downspout_mouth'])
/** Within this many metres of the camera the trench list covers the street. */
const SUBGRADE = 'dirt'
const BASE = 'gravel_bed'
const ASPHALT = 'road'
const SIDEWALK = 'sidewalk'
const BED_SURFACE = 'lawn'
/** The level of the whole sequence each thing of the street is on the ground from: nothing not drawn yet stands in the world. */
const TREES_FROM = 3
const POLES_FROM = 4
const CARS_FROM = 4
/** The share of night past which the photocells light the street's lamps, the same the headlights turn on at. */
const NIGHT_FROM = 0.3

const SECTION = streetSection()
/**
 * The most the terrain's cell may measure for the street to be laid on it (an arena of 100 m: `max(0.1, extent / 1000)` is 0.2 m). The terrain is a grid of vertices: the 12 cm step of the kerb and the wings of
 * a driveway's ramp (0.5 m) can only be drawn to the size of a cell. Up to this the step falls under the kerb stone (its 0.15 m) or in the one cell beside it, and a wing is two cells or more; past it a ramp
 * would be a few steps, so the street refuses (`ground` throws) instead of laying them.
 */
export const STREET_MAX_CELL = 0.2
/** The grid the street's levels are set on when the host's terrain does not say (the kit's finest cell, `game-kit-defaults`). */
const DEFAULT_GRID = { x: 0, z: 0, cell: 0.1 } as const
/** A kerb stone stands this far over the sidewalk it is flush with: no face of it shares the plane of the ground beside it (rule 13). */
const KERB_TOP_LIFT = 0.002
/** Half the length of an inlet's grate along the kerb (1.0 m, `game-urban-three` surface parts) and a little more: the gutter leaves it room. */
const GRATE_HALF = 0.55

/** What the site watches: the room's terrain (every hit that digs it comes through `applyHit`, a thrown piece's blow through `strike`) and its fluids (a severed pipe opens a tap). */
export type StreetWorld = {
  readonly terrain: {
    applyHit: (...args: never[]) => unknown
    strike: (...args: never[]) => unknown
    open?(opening: GroundExcavation): void
    /** The grid of the terrain's vertices (`Terrain`): the street lays its levels on it, and refuses a cell over `STREET_MAX_CELL`. */
    readonly bounds?: readonly [number, number, number, number]
    readonly cellSize?: number
  }
  /** The room's destruction world and renderer: a cover thrown by a blast is a loose piece of cast iron in them. */
  /** The room's weather (`EnvironmentBus`): the rain in mm/h and the wet of the ground, 0..1. */
  readonly environment?: { get(): { readonly rain: number; readonly wetness: number; readonly nightFactor?: number } }
  readonly destruction?: {
    readonly world: KitWorld['destruction']['world']
    readonly renderer: Pick<KitWorld['destruction']['renderer'], 'bind' | 'unbind' | 'release' | 'piece' | 'impulse' | 'makePiece'>
  }
  readonly fluids: { addTap(spec: { id: string; position: [number, number, number]; direction: [number, number, number]; liquid: string; rate: number }): string; removeTap(id: string): void; setTap(id: string, on: boolean, rate: number): void }
}


/** Builds the parked cars (`game-vehicles-three`): a model of the fleet by id, with its size. Absent, the bays stay empty. */
export type VehicleMaker = (THREE: typeof THREE_NS) => ParkedVehicles & {
  /** The kit the cars were built with (`defaultParkedVehicles`): with it each one stands in the world; without it they are scenery. */
  readonly kit?: VehicleKit
}

/** The kind of district the street stands in: the mix of cars parked in it (`game-vehicles-fleet`). */
const DISTRICT_KIND = 'residential_popular'

export type StreetSite = AreaSite & {
  /** The parking along the kerbs: the bays, what the rules say of them (none broken), the lowered kerbs and the cars standing in them. */
  /** The trees planted in the beds, the site they were planned against and what the rules say of them (none broken). */
  trees(): { readonly placed: readonly PlacedTree[]; readonly bare: readonly number[]; readonly site: TreeSite; readonly violations: readonly TreeViolation[] } | undefined
  parking(): { readonly bays: readonly ParkingBay[]; readonly violations: readonly ParkingViolation[]; readonly obstacles: KerbObstacles; readonly cars: readonly ParkedCar[]; readonly drawn: StreetParking['drawn'] } | undefined
  /** Watches the room's ground: a blow that reaches a pipe or a cover breaks it and opens a leak. Returns what undoes it. */
  watch(world: StreetWorld): () => void
  /** Digs the street open along the house's sewer (the collector into the inspection box, the lateral out of it to the street collector) to see the pipes; the host refreshes the ground (set the level again). */
  setCut(on: boolean): void
  /** The rain on the street: where it falls, runs and goes (`createRunoff`), and what draws it. */
  runoff(): { readonly state: RunoffState; readonly drawn: StreetRunoff['drawn'] } | undefined
  /** The lots whose water is cut (a main broke upstream), the ids of the covers thrown as loose pieces. */
  outages(): { readonly dryLots: ReadonlySet<string>; readonly lids: readonly string[] }
  /** Every leak opened so far and what still runs. */
  leaks(): { readonly opened: readonly NetworkLeak[]; readonly running: readonly LeakState[] }
  /** The plan of the last build: lots, networks, violations. */
  plan(): StreetPlan | undefined
  /** What was drawn at the last build. */
  drawn(): { readonly networks: DrawnNetworks; readonly surface: DrawnSurface; readonly buried: DrawnBuried; readonly roots: readonly THREE_NS.Object3D[]; readonly furniture: readonly THREE_NS.Object3D[]; readonly trees: number } | undefined
}

/** A box standing on the street: its middle, half sizes and height. */
type Obstacle = { readonly id: string; readonly x: number; readonly z: number; readonly halfX: number; readonly halfZ: number; readonly height: number }

/** An obstacle and, when it can come down, the part of its world object that holds it up. */
type Candidate = Obstacle & { readonly part?: string }

/**
 * Still where it was built: in its own object (a part split off into a loose piece is gone from it), in the group that keeps the object's place, and whole.
 * Broken, collapsed, melted or burned is a way through.
 */
const isStanding = (part: PartState | null): boolean => part !== null && part.group === 0 && (part.status === 'intact' || part.status === 'damaged')

const NO_SOLIDS: readonly HostSolid[] = []

export function createStreetSite({ vegetation, vehicles, daylight }: { readonly daylight?: { update(): void }; readonly vehicles?: VehicleMaker; readonly vegetation?: { readonly GameVegetation: Vegetation; readonly GameVegetationSpecies: Species } } = {}): StreetSite {
  let planned: StreetPlan | undefined
  let drawn: ReturnType<StreetSite['drawn']>
  let threeOf: typeof THREE_NS | undefined
  let bedRoot: THREE_NS.Object3D | undefined
  let kerbRoot: THREE_NS.Object3D | undefined
  let kerbs: DrawnKerbs | undefined
  let treeRoot: THREE_NS.Object3D | undefined
  const lotPieces = new Set<string>()
  let sewers: StreetSewers | undefined
  let leaks: StreetLeaks | undefined
  const blowHandlers = new Set<(blow: GroundBlow) => void>()
  let worldOf: StreetWorld | undefined
  let sceneOf: THREE_NS.Object3D | undefined
  let isCut = false
  let rain: StreetRunoff | undefined
  let parked: ReturnType<StreetSite['parking']>
  let treed: ReturnType<StreetSite['trees']>
  let carsRoot: THREE_NS.Object3D | undefined
  let vehicleKit: VehicleKit | undefined
  let plantedTrees: StreetTrees | undefined
  // what stands in the world, mounted and taken down with the stage that draws it
  let cars: readonly StandingVehicle[] | undefined
  let trees: StandingTrees | undefined
  let power: PowerNetworksPack | undefined
  const powerSteps = new Set<Parameters<KitWorld['frame']['add']>[0]>()
  let isNightLayer = false
  let isNight = false
  const wetness = createWetness()
  let groups: readonly THREE_NS.Object3D[] = []
  const waterOf = new Map<string, NonNullable<Parameters<AreaSite['build']>[0]['houses'][number]['water']>>()
  let level = 0

  const takeDownCars = (): void => {
    for (const car of cars ?? []) car.dispose()
    cars = undefined
  }
  const takeDownTrees = (): void => {
    trees?.dispose()
    trees = undefined
  }
  const takeDownPower = (): void => {
    power?.dispose()
    power = undefined
  }

  /** Stands in the world what the stage draws, by the same assemblies `attachStreet` and a district use (CLAUDE.md §17). */
  const settle = (): void => {
    forgetObstacles()
    const destruction = worldOf?.destruction
    if (!drawn || !planned || !destruction || !sceneOf) return
    const scene = sceneOf
    const T = threeOf!
    if (level < CARS_FROM) takeDownCars()
    else if (!cars && parked && vehicleKit) cars = standParking({ destruction }, { THREE: T, scene, kit: vehicleKit, streetId: 'main_street', parking: parked })
    if (level < TREES_FROM) takeDownTrees()
    else if (!trees && plantedTrees) trees = standTrees({ destruction }, { THREE: T, scene, trees: plantedTrees, idPrefix: 'tree:main_street' })
    if (level < POLES_FROM) takeDownPower()
    else if (!power) {
      const host = {
        view: { scene },
        destruction,
        ground: { at: streetGroundAt(planned.axisZ) },
        frame: { add: (system: Parameters<KitWorld['frame']['add']>[0]) => (powerSteps.add(system), () => void powerSteps.delete(system)) },
      }
      power = attachPowerNetworks(host, { THREE: T, generated: planned.generated, drawn: drawn.networks, houses: { setLotGrid: () => true }, lamps: drawn.networks, standPoles: true })
    }
  }

  const clear = (): void => {
    if (!drawn) return
    forgetObstacles()
    takeDownCars()
    takeDownTrees()
    takeDownPower()
    plantedTrees?.dispose()
    plantedTrees = undefined
    for (const root of drawn.roots) root.removeFromParent()
    drawn.networks.dispose()
    for (const root of [bedRoot, kerbRoot]) root?.removeFromParent()
    kerbs?.dispose()
    kerbs = undefined
    bedRoot = kerbRoot = treeRoot = undefined
    drawn = undefined
    planned = undefined
    lotPieces.clear()
    leaks?.dispose()
    leaks = undefined
    sewers = undefined
    rain?.dispose()
    parked?.drawn.dispose()
    parked = undefined
    treed = undefined
    carsRoot?.traverse((object) => { const mesh = object as THREE_NS.Mesh; mesh.geometry?.dispose?.() })
    carsRoot?.removeFromParent()
    carsRoot = undefined
    rain = undefined
    waterOf.clear()
  }

  // what a walking body cannot cross, asked every step: the candidates change with the stage, which of them stand only with a world event of theirs
  let candidates: readonly Candidate[] | undefined
  const candidateIds = new Set<string>()
  let solidList: readonly HostSolid[] | undefined

  const forgetObstacles = (): void => {
    candidates = solidList = undefined
    candidateIds.clear()
  }

  /** The parked cars, the masts and the trunks the stage stood in the world. */
  const candidatesOf = (): readonly Candidate[] => {
    const parkedCars = (cars ?? []).map((car, index): Candidate => {
      const [x0, z0, x1, z1] = car.footprint
      return { id: `car:${index}`, x: (x0 + x1) / 2, z: (z0 + z1) / 2, halfX: (x1 - x0) / 2, halfZ: (z1 - z0) / 2, height: car.height }
    })
    const masts = power ? (planned?.generated.networks.nodes ?? []).flatMap((node): Candidate[] => {
      const pole = drawn!.networks.poleDrawing(node.id)
      if (!pole) return []
      const half = pole.spec.mast.radiusBottom * Math.SQRT1_2
      return [{ id: `net:${node.id}`, part: 'mast', x: pole.x, z: pole.z, halfX: half, halfZ: half, height: pole.spec.mast.height }]
    }) : []
    const trunks = (trees?.trunks() ?? []).map((trunk): Candidate => ({ id: trunk.id, part: trunk.part, x: trunk.x, z: trunk.z, halfX: trunk.radius, halfZ: trunk.radius, height: trunk.height }))
    return [...parkedCars, ...masts, ...trunks]
  }

  /** Whether the renderer draws and collides the object by its own parts now (a pole or a tree something touched). */
  const drawsItself = (id: string): boolean => (power?.port.isDrawn(id) ?? false) || (trees?.isDrawn(id) ?? false)

  const solidsOf = (): readonly HostSolid[] => {
    if (solidList) return solidList
    const world = worldOf?.destruction?.world
    if (!world || !drawn) return NO_SOLIDS
    if (!candidates) {
      candidates = candidatesOf()
      for (const candidate of candidates) if (candidate.part !== undefined) candidateIds.add(candidate.id)
    }
    // a mast or a trunk is a box here only while the instances or the merged lot draw it: once touched, the renderer draws it as an object of its own and collides it by its
    // drawn parts, and a box of the whole height kept beside them would be an invisible body the top cut off it is born inside (thrown up out of it, then held up on it)
    solidList = candidates
      .filter((entry) => entry.part === undefined || (world.has(entry.id) && isStanding(world.part(entry.id, entry.part)) && !drawsItself(entry.id)))
      .map((entry) => ({ center: [entry.x, entry.height / 2, entry.z], half: [entry.halfX, entry.height / 2, entry.halfZ], key: entry.id }))
    return solidList
  }

  /** Cuts or gives back one lot's water: drawing the whole tank through one of its points runs it dry. */
  const setWater = (lot: string, on: boolean): boolean => {
    const water = waterOf.get(lot)
    const point = water === undefined ? undefined : Object.keys(water.points)[0]
    if (water === undefined || point === undefined) return false
    if (on) water.fill(water.capacity - water.level())
    else water.consume(point, water.level())
    return true
  }

  /** The leaks, lids and outages (`createStreetLeaks`) on this page's world: the room's fluids, its terrain, its destruction world. Made once both the street and the world are there. */
  const ensureLeaks = (): void => {
    if (leaks || !sewers || !worldOf || !planned || !sceneOf) return
    const world = worldOf
    // a page with no destruction world has no loose lids: the covers still leave their shafts open
    const destruction = worldOf.destruction ?? { world: { add: () => undefined, remove: () => undefined }, renderer: { bind: () => undefined, unbind: () => undefined, makePiece: () => undefined } }
    leaks = createStreetLeaks({
      world: { fluids: world.fluids, openHole: (opening) => world.terrain.open?.(opening), destruction },
      scene: sceneOf,
      generated: planned.generated,
      sewers,
      isRaining: () => (world.environment?.get().rain ?? 0) > 0,
      houses: { setLotWater: setWater, setLotGrid: () => true },
    })
  }

  const setLevel = (next: number): void => {
    level = next
    // a cut lays the house's own ground and lot walls aside: the pipes are under them
    for (const group of groups) for (const child of group.children) if (child.name === 'lot' && isCut) child.visible = false
    if (!drawn) return
    const [networks, surface, buried] = drawn.roots
    const done = (stage: number): boolean => level >= stage
    if (buried) buried.visible = true
    if (surface) surface.visible = done(2)
    if (networks) networks.visible = done(4)
    // the wires to the houses are hung with the house's connections, the poles before
    networks?.traverse((object) => {
      if (object.name === 'network:drops') object.visible = level >= CONNECTED
    })
    if (rain) rain.drawn.root.visible = done(3)
    if (parked) parked.drawn.root.visible = done(2)
    if (carsRoot) carsRoot.visible = done(4)
    if (kerbRoot) kerbRoot.visible = done(2)
    if (bedRoot) bedRoot.visible = done(3)
    if (treeRoot) treeRoot.visible = done(3)
    for (const id of lotPieces) {
      if (level >= CONNECTED) drawn.surface.restore(id)
      else drawn.surface.remove(id)
    }
    settle()
  }

  /** The grid of the terrain's vertices the levels are laid on: the host's (`watch`), else the kit's finest. Throws for a cell the street cannot be laid on (`STREET_MAX_CELL`). */
  const gridOf = (): { readonly x: number; readonly z: number; readonly cell: number } => {
    const terrain = worldOf?.terrain
    if (terrain?.cellSize === undefined || terrain.bounds === undefined) return DEFAULT_GRID
    if (terrain.cellSize > STREET_MAX_CELL + 1e-9) throw new RangeError(`the street needs a terrain cell of ${STREET_MAX_CELL} m or less to lay the road 12 cm under the kerb and the ramps of the driveways, and this room's is ${terrain.cellSize} m (an arena over 100 m): use a smaller arena`)
    return { x: terrain.bounds[0], z: terrain.bounds[1], cell: terrain.cellSize }
  }

  /**
   * The ground zones of the driveways' ramps (`drivewayOf` of game-urban): the terrain sets the height of the vertices a zone covers and a zone falls linearly along one axis, so the ramp across the opening is one zone
   * and each wing, which falls along the street as well as across the kerb, is one zone per column of vertices (a zone as wide as a vertex, at the column). The stones' footprint under the lowered kerb is the road's level:
   * the lowered stone and its wings stand on it.
   */
  const rampsOf = (plan: StreetPlan, surface: string): GroundZone[] => {
    const grid = gridOf()
    const kerb = plan.axisZ - STREET.width / 2
    const { kerbWidth, flare } = SECTION.rules
    const { serviceWidth } = SECTION
    // the stone's inner face, on the grid: the first vertex row at or past it is the near end of the ramp (the footprint under the stones is the rows from the next one: the road's)
    const nearRow = grid.z + Math.ceil((kerb - kerbWidth - grid.z) / grid.cell - 1e-9) * grid.cell
    return drivewaysOf(plan).flatMap((way): GroundZone[] => {
      const across: readonly [number, number] = [kerb - serviceWidth, kerb - kerbWidth]
      const top = SECTION.levels.loweredTop
      const zones: GroundZone[] = [
        { rect: [way.x0 - flare, nearRow + grid.cell, way.x1 + flare, kerb], surface, level: ROAD_LEVEL },
        { rect: [way.x0, across[0], way.x1, across[1]], surface, level: 0, levelTo: top, along: 'z' },
      ]
      for (const [from, to] of [[way.x0 - flare, way.x0], [way.x1, way.x1 + flare]] as const) {
        for (let column = Math.ceil((from - grid.x) / grid.cell + 1e-9); grid.x + column * grid.cell < to - 1e-9; column++) {
          const x = grid.x + column * grid.cell
          zones.push({ rect: [x, across[0], x, across[1]], surface, level: 0, levelTo: way.levelAt(x, kerbWidth), along: 'z' })
        }
      }
      return zones
    })
  }

  const zonesAt = (at: number, plan: StreetPlan): GroundZone[] => {
    const half = STREET.width / 2
    const [x0, x1] = plan.xRange
    const kerb = plan.axisZ - half
    const road = [x0, kerb, x1, kerb + STREET.width] as const
    const walks: Array<readonly [number, number, number, number]> = [[x0, kerb - STREET.sidewalk, x1, kerb], [x0, kerb + STREET.width, x1, kerb + STREET.width + STREET.sidewalk]]
    const roadSurface = at >= 2 ? ASPHALT : at >= 1 ? BASE : SUBGRADE
    const walkSurface = at >= 3 ? SIDEWALK : at >= 1 ? BASE : SUBGRADE
    // the sidewalks stand at the terrain's own height and the road is laid after them, 12 cm under it (the street section): the road's first vertex row is the kerb's foot, the step falls in the cell under the stone
    return [
      ...walks.map((rect): GroundZone => ({ rect, surface: walkSurface })),
      { rect: road, surface: roadSurface, level: ROAD_LEVEL },
      ...(at >= 3 ? plan.beds.map((rect): GroundZone => ({ rect, surface: BED_SURFACE })) : []),
      ...rampsOf(plan, walkSurface),
    ]
  }

  const trenchesOf = (): GroundExcavation[] => {
    if (!drawn) return []
    return drawn.buried.pipes.flatMap((pipe): GroundExcavation[] => {
      const [fx, fy, fz] = pipe.from
      const [tx, ty, tz] = pipe.to
      const alongX = Math.abs(tx - fx) >= Math.abs(tz - fz)
      const reach = pipe.diameter / 2 + TRENCH.margin
      const rect: [number, number, number, number] = [Math.min(fx, tx) - reach, Math.min(fz, tz) - reach, Math.max(fx, tx) + reach, Math.max(fz, tz) + reach]
      const depthAt = (y: number, ground: number): number => Math.max(0.2, ground - (y - pipe.diameter / 2) + TRENCH.bed)
      const [near, far] = (alongX ? fx <= tx : fz <= tz) ? [depthAt(fy, pipe.ground[0]), depthAt(ty, pipe.ground[1])] : [depthAt(ty, pipe.ground[1]), depthAt(fy, pipe.ground[0])]
      return [{ rect, depth: near, toDepth: far, along: alongX ? 'x' : 'z' }]
    })
  }

  /** The cut: the house collector into its inspection box and the lateral out of it, dug open from the box to the street (world rects, the bed falling with the pipe). */
  const cutOf = (withHouse: boolean): GroundExcavation[] => {
    if (!drawn || !planned) return []
    const [lot] = planned.lots
    if (!lot) return []
    const plan = lot.house.plan as unknown as Parameters<typeof buriedSewerOf>[0]
    const half = 0.35
    const house = buriedSewerOf(plan).slice(-3).flatMap((run): GroundExcavation[] => {
      const [ax, ay, az] = [lot.house.x - run.a[0], run.a[1], lot.house.z - run.a[2]]
      const [bx, by, bz] = [lot.house.x - run.b[0], run.b[1], lot.house.z - run.b[2]]
      const alongX = Math.abs(bx - ax) >= Math.abs(bz - az)
      const ascending = alongX ? ax <= bx : az <= bz
      const [near, far] = ascending ? [-ay + half, -by + half] : [-by + half, -ay + half]
      return [{ rect: [Math.min(ax, bx) - half, Math.min(az, bz) - half, Math.max(ax, bx) + half, Math.max(az, bz) + half], depth: near, toDepth: far, along: alongX ? 'x' : 'z' }]
    })
    const lateral = drawn.buried.pipes.filter((pipe) => pipe.kind === 'sewer_lateral' && pipe.id.includes(lot.id)).flatMap((pipe): GroundExcavation[] => {
      const alongX = Math.abs(pipe.to[0] - pipe.from[0]) >= Math.abs(pipe.to[2] - pipe.from[2])
      const ascending = alongX ? pipe.from[0] <= pipe.to[0] : pipe.from[2] <= pipe.to[2]
      // the dig is measured from the ground it is in: the lateral leaves the lot's (0) and ends in the road's, 12 cm under it
      const depth = (y: number, ground: number): number => ground - (y - pipe.diameter / 2) + 0.1
      const [near, far] = ascending ? [depth(pipe.from[1], pipe.ground[0]), depth(pipe.to[1], pipe.ground[1])] : [depth(pipe.to[1], pipe.ground[1]), depth(pipe.from[1], pipe.ground[0])]
      return [{ rect: [Math.min(pipe.from[0], pipe.to[0]) - half, Math.min(pipe.from[2], pipe.to[2]) - half, Math.max(pipe.from[0], pipe.to[0]) + half, Math.max(pipe.from[2], pipe.to[2]) + half], depth: Math.max(0.2, near), toDepth: Math.max(0.2, far), along: alongX ? 'x' : 'z' }]
    })
    return withHouse ? [...house, ...lateral] : lateral
  }

  /** The street's rain (`createStreetRunoff`): fed with the inlets the networks drew and the downspouts the houses declare. */
  const runoffOf = (T: typeof THREE_NS, plan: StreetPlan, surface: DrawnSurface, parent: THREE_NS.Object3D): StreetRunoff =>
    createStreetRunoff({
      THREE: T,
      scene: parent,
      frame: frameOf(plan),
      inlets: surface.pieces.filter((piece) => piece.kind === 'inlet_grate').map((piece) => [piece.at[0], piece.at[2]] as const),
      downspouts: plan.lots.flatMap((lot) => lot.connections.filter((connection) => connection.network === 'storm').map((connection) => ({ at: [connection.at[0], connection.at[2]] as const, area: Math.max(20, (Number(lot.house.plan.w) || 10) * (Number(lot.house.plan.d) || 10)) }))),
      beds: plan.beds,
      wet: TERRAIN_WET,
      sky: TERRAIN_SKY,
    })

  const frameOf = (plan: StreetPlan): StreetFrame => ({ x0: plan.xRange[0], x1: plan.xRange[1], axisZ: plan.axisZ, halfRoad: STREET.width / 2, sidewalk: STREET.sidewalk, roadLevel: ROAD_LEVEL, gutter: SECTION.rules.gutter.width })

  /** Where a lot's vehicle gate (garage, cargo) opens on the street: its opening along the kerb. */
  const drivewaySpansOf = (plan: StreetPlan): { readonly x0: number; readonly x1: number }[] =>
    plan.lots.flatMap((lot) => (lot.house.plan.lot?.gates ?? []).filter((gate) => gate.type !== 'pedestrian' && gate.side === 'front').map((gate) => ({ x0: lot.house.x - gate.u - gate.width / 2, x1: lot.house.x - gate.u + gate.width / 2 })))

  /** The lowered kerbs and their access ramps (`drivewayOf` of game-urban): the stone lowered across each opening, the ramp in the service strip of the sidewalk, never in the lane. */
  const drivewaysOf = (plan: StreetPlan): Driveway[] => drivewaySpansOf(plan).map((span) => drivewayOf(span, SECTION))

  /** Marked bays on both kerbs where the rules allow, the lowered kerbs' ramps and cars of the fleet in some bays (`createStreetParking`). */
  const parkOf = (T: typeof THREE_NS, plan: StreetPlan, surface: DrawnSurface, parent: THREE_NS.Object3D): StreetParking => {
    const pointsOf = (kind: string): (readonly [number, number])[] => surface.pieces.filter((piece) => piece.kind === kind).map((piece) => [piece.at[0], piece.at[2]] as const)
    const made = vehicles?.(T)
    vehicleKit = made?.kit
    const parking = createStreetParking({
      THREE: T,
      scene: parent,
      frame: frameOf(plan),
      inlets: pointsOf('inlet_grate'),
      hydrants: pointsOf('hydrant'),
      driveways: drivewaySpansOf(plan).map((way) => ({ ...way, side: 0 as const })),
      ...(made ? { vehicles: made, mix: parkedMixOf(DISTRICT_KIND) } : {}),
      share: 0.55,
      seed: plan.lots.length * 1000 + Math.round(plan.xRange[0]),
    })
    carsRoot = parking.carsRoot
    return parking
  }

  const drawBeds = (THREE: typeof THREE_NS, plan: StreetPlan, surface: DrawnSurface, parent: THREE_NS.Object3D): void => {
    const [x0, x1] = plan.xRange
    const road = plan.axisZ - STREET.width / 2
    const { kerbWidth, flare, gutter } = SECTION.rules
    const ways = drivewaysOf(plan)
    // the kerb stone along the road's edge on both sides, its top flush with the sidewalk and its foot on the road; a lowered stone and its wings across each driveway
    const stones = kerbRunsOf({ x0, x1, z0: road - kerbWidth, z1: road, gaps: ways.map((way) => ({ x0: way.x0 - flare, x1: way.x1 + flare })) })
    const lowered = ways.map((way) => ({ rect: [way.kerb.x0, road - way.kerb.d1, way.kerb.x1, road - way.kerb.d0] as const, flare: way.kerb.flare }))
    // the gutter (sarjeta) runs the whole length of both kerbs, across the opening of a lowered kerb too, and leaves each inlet's grate its room
    const grates = surface.pieces.filter((piece) => piece.kind === 'inlet_grate').map((piece) => piece.at[0])
    const cuts = (z: number, kerbAt: 'z0' | 'z1', depth: number): { readonly rect: readonly [number, number, number, number]; readonly kerbAt: 'z0' | 'z1' }[] => {
      const rects: [number, number, number, number][] = []
      let cursor = x0
      for (const x of [...grates].sort((a, b) => a - b)) {
        if (x - GRATE_HALF > cursor) rects.push([cursor, z, x - GRATE_HALF, z + depth])
        cursor = Math.max(cursor, x + GRATE_HALF)
      }
      if (cursor < x1) rects.push([cursor, z, x1, z + depth])
      return rects.map((rect) => ({ rect, kerbAt }))
    }
    const gutters = [...cuts(road, 'z0', gutter.width), ...cuts(road + STREET.width - gutter.width, 'z1', gutter.width)]
    kerbs = drawKerbs(THREE, { kerbs: [...stones, [x0, road + STREET.width, x1, road + STREET.width + kerbWidth]], beds: plan.beds, height: KERB_HEIGHT + KERB_TOP_LIFT, lowered, gutters })
    kerbRoot = kerbs.kerb
    bedRoot = kerbs.beds
    // the kerb and its gutter are one work (the stage's "meio-fio e sarjeta") and one drawn group, standing on the road: the road is under the sidewalk, the beds' own stones stand on the sidewalk
    kerbRoot.add(...kerbs.gutter.children)
    kerbRoot.position.y = ROAD_LEVEL
    parent.add(kerbRoot, bedRoot)
  }

  /** What the trees must live with: the poles, luminaires, fixtures at the kerb, the conductors, the buried pipes, the driveways and the ends of the bays. */
  const treeSiteOf = (plan: StreetPlan, surface: DrawnSurface, buried: DrawnBuried, bays: readonly ParkingBay[]): TreeSite => {
    const { nodes, edges } = plan.generated.networks
    const at = new Map(nodes.map((node) => [node.id, node.at]))
    const runs = ([0, 1] as const).flatMap((side) => {
      const own = bays.filter((bay) => bay.side === side).sort((a, b) => a.x0 - b.x0)
      return own.flatMap((bay, index) => [...(index === 0 || own[index - 1]!.x1 < bay.x0 - 1e-6 ? [bay.x0] : []), ...(index === own.length - 1 || own[index + 1]!.x0 > bay.x1 + 1e-6 ? [bay.x1] : [])])
    })
    return {
      poles: nodes.filter((node) => node.kind === 'pole').map((node) => [node.at[0], node.at[2]] as const),
      lamps: nodes.filter((node) => node.kind === 'light').map((node) => ({ at: [node.at[0], node.at[2]] as const, height: node.at[1] })),
      fixtures: surface.pieces.filter((piece) => ['hydrant', 'inlet_grate', 'meter_box', 'inspection_cover'].includes(piece.kind)).map((piece) => [piece.at[0], piece.at[2]] as const),
      wires: edges.filter((edge) => /^(lv|mv|telecom)_span$/.test(edge.kind)).flatMap((edge) => {
        const [from, to] = [at.get(edge.from), at.get(edge.to)]
        const heights = (edge as { heights?: readonly number[] }).heights ?? []
        if (!from || !to || heights.length === 0) return []
        return [{ from: [from[0], from[2]] as const, to: [to[0], to[2]] as const, height: Math.min(...heights) - ((edge as { sag?: number }).sag ?? 0) }]
      }),
      buried: buried.pipes.map((pipe) => ({ from: [pipe.from[0], pipe.from[2]] as const, to: [pipe.to[0], pipe.to[2]] as const, diameter: pipe.diameter })),
      driveways: drivewaySpansOf(plan),
      bayEnds: runs,
    }
  }

  /** The trees of the beds (`createStreetTrees`, the street's own assembly). */
  const drawTrees = (T: typeof THREE_NS, plan: StreetPlan, parent: THREE_NS.Object3D, treeSite: TreeSite): number => {
    if (!vegetation || plan.beds.length === 0) return 0
    const kit = { vegetation: vegetation.GameVegetation as unknown as StreetVegetation['vegetation'], species: vegetation.GameVegetationSpecies }
    // the bed is a strip a metre wide: the tree is planned on its middle, with the rules of the poles and the networks
    plantedTrees = createStreetTrees({ THREE: T, scene: parent, beds: plan.beds, site: treeSite, speciesIds: STREET_TREE_SPECIES, kit, seed: plan.lots.length * 31 + Math.round(plan.xRange[0]) })
    treed = { placed: plantedTrees.placed, bare: plantedTrees.bare, site: treeSite, violations: plantedTrees.violations }
    treeRoot = plantedTrees.root
    return plantedTrees.placed.length
  }

  const site: StreetSite = {
    before: STREET_STAGES.before,
    after: STREET_STAGES.after,
    build({ THREE, scene: parent, houses, isNight: isNightAsked = false, lights }) {
      clear()
      const T = THREE as typeof THREE_NS
      threeOf = T
      isNightLayer = isNightAsked
      isNight = isNightLayer || (worldOf?.environment?.get().nightFactor ?? 0) > NIGHT_FROM
      planned = planStreet({ houses: houses.map((house) => ({ plan: house.plan, x: house.group.position.x, z: house.group.position.z })), seed: 3 })
      if (!planned) return
      // the street's lamps take their lights from the host's budget (a lit lamp at night, flickering by its state)
      const urban = createUrbanThree(T, lights ? { lights: lights as never, physicalLights: true } : {})
      sceneOf = parent
      groups = houses.map((house) => house.group)
      houses.forEach((house, index) => house.water && waterOf.set(`street_lot_${index}`, house.water))
      const { networks, surfaceAt } = planned.generated
      const net = urban.drawNetworks(networks, { surfaceAt, isNight })
      sewers = createStreetSewers({ THREE: T, generated: planned.generated, onBlow: (handler) => (blowHandlers.add(handler), () => void blowHandlers.delete(handler)) })
      const { surface, buried } = sewers
      parent.add(net.root, surface.root, buried.root)
      // a broken storm gallery stops every inlet from taking the rain
      sewers.onBreach((breach) => {
        if (rain && breach.pipes.some((pipe) => pipe.severed && /storm/.test(pipe.id))) rain.state.isGalleryBroken = true
      })
      for (const piece of surface.pieces) if (HOUSE_PIECES.has(piece.kind)) lotPieces.add(piece.id)
      drawBeds(T, planned, surface, parent)
      rain = runoffOf(T, planned, surface, parent)
      parked = parkOf(T, planned, surface, parent)
      const trees = drawTrees(T, planned, parent, treeSiteOf(planned, surface, buried, parked.bays))
      drawn = { networks: net, surface, buried, roots: [net.root, surface.root, buried.root], furniture: [kerbRoot, bedRoot, ...(treeRoot ? [treeRoot] : [])].filter((root): root is THREE_NS.Object3D => root !== undefined), trees }
      ensureLeaks()
      setLevel(level)
    },
    setLevel,
    ground(at: number): AreaSiteGround {
      if (!planned) return { zones: [], excavations: [] }
      return { zones: zonesAt(Math.min(at, 4), planned), excavations: at === 0 ? trenchesOf() : isCut ? cutOf(true) : at === BEFORE + HOUSE_ROUGH_IN ? cutOf(false) : [] }
    },
    update(dt, focus) {
      daylight?.update()
      drawn?.networks.setFocus(focus.x, focus.z)
      // the hour of the room's weather turns the lamps on, not only the bench's night layer
      const night = isNightLayer || (worldOf?.environment?.get().nightFactor ?? 0) > NIGHT_FROM
      if (drawn && night !== isNight) {
        isNight = night
        drawn.networks.setNight(night)
        power?.promotion.relight()
      }
      if (rain && worldOf?.environment) {
        const weather = worldOf.environment.get()
        // the ground wets in two minutes of rain and dries three minutes after it stops (game-weather); the terrain's paving reads it
        rain.step(dt, weather.rain, Math.max(wetness.update(dt, Math.min(1, weather.rain / 15)), weather.wetness), 1 - (weather.nightFactor ?? 0))
      }
      leaks?.step(dt)
    },
    step(dt) {
      for (const system of powerSteps) system({ dt } as Parameters<Parameters<KitWorld['frame']['add']>[0]>[0])
    },
    collide(x, z, radius) {
      for (const { center, half } of solidsOf()) {
        if (Math.abs(x - center[0]) < half[0] + radius && Math.abs(z - center[2]) < half[2] + radius) return true
      }
      return false
    },
    solids: solidsOf,
    watch(world) {
      worldOf = world
      type Blow = { point: readonly [number, number, number]; radius: number; totalDepth: number }
      const terrain = world.terrain
      const original = { applyHit: terrain.applyHit, strike: terrain.strike }
      for (const method of ['applyHit', 'strike'] as const) {
        const inner = original[method].bind(terrain) as (...args: never[]) => Blow
        terrain[method] = ((...args: never[]) => {
          const result = inner(...args)
          for (const handler of blowHandlers) handler(result)
          return result
        }) as (typeof terrain)[typeof method]
      }
      ensureLeaks()
      settle()
      const stop = world.destruction?.world.on('*', (event) => {
        if (candidateIds.has(event.object)) solidList = undefined
      })
      return () => {
        stop?.()
        forgetObstacles()
        Object.assign(terrain, original)
      }
    },
    setCut(on) {
      isCut = on
      setLevel(level)
    },
    runoff: () => rain,
    parking: () => parked,
    trees: () => treed,
    outages: () => ({ dryLots: leaks?.dryLots ?? new Set<string>(), lids: leaks?.lids ?? [] }),
    leaks: () => ({ opened: (leaks?.events ?? []).flatMap((event) => (event.type === 'network_leak' ? [event.leak] : [])), running: leaks?.running ?? [] }),
    clear,
    plan: () => planned,
    drawn: () => drawn,
  }
  return site
}
