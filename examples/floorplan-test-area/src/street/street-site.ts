// The street of the houses as the area's `site` (`?street=1`): the works in the order of a street built in Brazil, staged with the house's own construction levels (one control, one reveal): trenches and the buried networks,
// backfill and the road's base, asphalt with kerb, gutter, inlets and covers, sidewalk with the planting beds and their trees, poles with the overhead lines; then the house (its nine levels, the lot walls at the last);
// then the house's connections (the drops, the inspection box, the water meter, the downspout's mouth). Every piece comes from the SDK: networks from game-urban, their drawing from game-urban-three, the ground from
// game-terrain's layered profiles (a crater digs through asphalt, base and soil down to the pipes).
import type * as THREE_NS from 'three'
import type { GroundExcavation, GroundZone } from '@adatechnology/game-contracts'
import type { AreaSite, AreaSiteGround, AreaSiteStage } from '@adatechnology/game-floorplan-three/testing'
import { parkedMixOf } from '@adatechnology/game-vehicles-fleet'
import { planTrees, validateTrees } from '@adatechnology/game-urban/networks'
import type { PlacedTree, TreeSite, TreeSpecies, TreeViolation } from '@adatechnology/game-urban/networks'
import { breachOf, createRunoff, parkedCarsOf, planBays, validateBays, coverBodyOf, coverThrowOf, drainLeak, leaksOf, openingOf, startLeak, waterOutageOf } from '@adatechnology/game-urban/networks'
import type { KerbObstacles, LeakState, NetworkLeak, ParkedCar, ParkingBay, ParkingViolation, RunoffState, SurfacePiece } from '@adatechnology/game-urban/networks'
import { buriedSewerOf } from '@adatechnology/game-floorplan-three'
import type { UrbanThree } from '@adatechnology/game-urban-three'
import { TERRAIN_SKY, TERRAIN_WET } from '@adatechnology/game-terrain-three'
import { createWetness } from '@adatechnology/game-weather'
import { KERB_WIDTH, createUrbanThree, drawKerbs, drawParking, drawRunoff, kerbRunsOf } from '@adatechnology/game-urban-three'
import type { DrawnBuried, DrawnKerbs, DrawnLid, DrawnNetworks, DrawnParking, DrawnRunoff, DrawnSurface } from '@adatechnology/game-urban-three'

import { STREET, planStreet } from './street-plan'
import type { StreetPlan } from './street-plan'

type Vegetation = { readonly buildLot: (placements: unknown[], resolve: (id: string) => unknown, options: Record<string, unknown>) => unknown; readonly createLotObject: (THREE: unknown, lot: unknown) => THREE_NS.Object3D }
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
/** The street trees to choose from (`game-vegetation-species`): tall shade trees for the open sky and small fruit trees for under the wires. */
const TREE_SPECIES = ['yellow_ipe', 'sidewalk_ficus', 'mango_tree', 'avocado_tree', 'jabuticaba_tree', 'guava_tree', 'lemon_tree', 'pitanga_bush_tree']

/** What the site watches: the room's terrain (every hit that digs it comes through `applyHit`, a thrown piece's blow through `strike`) and its fluids (a severed pipe opens a tap). */
export type StreetWorld = {
  readonly terrain: { applyHit: (...args: never[]) => unknown; strike: (...args: never[]) => unknown; open?(opening: GroundExcavation): void }
  /** The room's destruction world and renderer: a cover thrown by a blast is a loose piece of cast iron in them. */
  /** The room's weather (`EnvironmentBus`): the rain in mm/h and the wet of the ground, 0..1. */
  readonly environment?: { get(): { readonly rain: number; readonly wetness: number; readonly nightFactor?: number } }
  readonly destruction?: {
    readonly world: { add(spec: never, options: { id: string; position: number[]; rotation: number[] }): unknown; remove(id: string): unknown }
    readonly renderer: { bind(id: string, root: THREE_NS.Object3D): void; unbind(id: string): void; makePiece(id: string, options: { mass: number; velocity: number[] }): unknown }
  }
  readonly fluids: { addTap(spec: { id: string; position: [number, number, number]; direction: [number, number, number]; liquid: string; rate: number }): string; removeTap(id: string): void }
}

/** The liquid of `game-fluids` each content of a pipe leaks: the drainage runs clear when it rains. */
const LIQUID_OF = { water: 'water', sewage: 'sewage', stormwater: 'water' } as const

/** Builds the parked cars (`game-vehicles-three`): a model of the fleet by id, with its size. Absent, the bays stay empty. */
export type VehicleMaker = (THREE: typeof THREE_NS) => { build(ref: string, options: { quality: 'lite'; seed: number }): { readonly group: THREE_NS.Object3D; readonly width: number; readonly length: number } }

/** The kind of district the street stands in: the mix of cars parked in it (`game-vehicles-fleet`). */
const DISTRICT_KIND = 'residential_popular'

export type StreetSite = AreaSite & {
  /** The parking along the kerbs: the bays, what the rules say of them (none broken), the lowered kerbs and the cars standing in them. */
  /** The trees planted in the beds, the site they were planned against and what the rules say of them (none broken). */
  trees(): { readonly placed: readonly PlacedTree[]; readonly bare: readonly number[]; readonly site: TreeSite; readonly violations: readonly TreeViolation[] } | undefined
  parking(): { readonly bays: readonly ParkingBay[]; readonly violations: readonly ParkingViolation[]; readonly obstacles: KerbObstacles; readonly cars: readonly ParkedCar[]; readonly drawn: DrawnParking } | undefined
  /** Watches the room's ground: a blow that reaches a pipe or a cover breaks it and opens a leak. Returns what undoes it. */
  watch(world: StreetWorld): () => void
  /** Digs the street open along the house's sewer (the collector into the inspection box, the lateral out of it to the street collector) to see the pipes; the host refreshes the ground (set the level again). */
  setCut(on: boolean): void
  /** The rain on the street: where it falls, runs and goes (`createRunoff`), and what draws it. */
  runoff(): { readonly state: RunoffState; readonly drawn: DrawnRunoff } | undefined
  /** The lots whose water is cut (a main broke upstream), the ids of the covers thrown as loose pieces. */
  outages(): { readonly dryLots: ReadonlySet<string>; readonly lids: readonly string[] }
  /** Every leak opened so far and what still runs. */
  leaks(): { readonly opened: readonly NetworkLeak[]; readonly running: readonly LeakState[] }
  /** The plan of the last build: lots, networks, violations. */
  plan(): StreetPlan | undefined
  /** What was drawn at the last build. */
  drawn(): { readonly networks: DrawnNetworks; readonly surface: DrawnSurface; readonly buried: DrawnBuried; readonly roots: readonly THREE_NS.Object3D[]; readonly furniture: readonly THREE_NS.Object3D[]; readonly trees: number } | undefined
}

export function createStreetSite({ vegetation, vehicles }: { readonly vehicles?: VehicleMaker; readonly vegetation?: { readonly GameVegetation: Vegetation; readonly GameVegetationSpecies: Species } } = {}): StreetSite {
  let planned: StreetPlan | undefined
  let drawn: ReturnType<StreetSite['drawn']>
  let scene: THREE_NS.Object3D | undefined
  let bedRoot: THREE_NS.Object3D | undefined
  let kerbRoot: THREE_NS.Object3D | undefined
  let kerbs: DrawnKerbs | undefined
  let treeRoot: THREE_NS.Object3D | undefined
  const lotPieces = new Set<string>()
  const gone = new Set<string>()
  const opened: NetworkLeak[] = []
  const running: Array<{ readonly state: LeakState; readonly tap: string }> = []
  let fluidsOf: StreetWorld['fluids'] | undefined
  let worldOf: StreetWorld | undefined
  let urbanOf: UrbanThree | undefined
  let sceneOf: THREE_NS.Object3D | undefined
  let isCut = false
  let rain: { state: RunoffState; drawn: DrawnRunoff } | undefined
  let parked: ReturnType<StreetSite['parking']>
  let treed: ReturnType<StreetSite['trees']>
  let carsRoot: THREE_NS.Object3D | undefined
  let sinceDrawn = 0
  let clockSeconds = 0
  const wetness = createWetness()
  let groups: readonly THREE_NS.Object3D[] = []
  const waterOf = new Map<string, NonNullable<Parameters<AreaSite['build']>[0]['houses'][number]['water']>>()
  const dryLots = new Set<string>()
  const lids = new Map<string, DrawnLid>()
  let level = 0

  const clear = (): void => {
    if (!drawn) return
    for (const root of drawn.roots) root.removeFromParent()
    drawn.surface.dispose()
    drawn.buried.dispose()
    drawn.networks.dispose()
    for (const root of [bedRoot, kerbRoot, treeRoot]) root?.removeFromParent()
    kerbs?.dispose()
    kerbs = undefined
    bedRoot = kerbRoot = treeRoot = undefined
    drawn = undefined
    planned = undefined
    lotPieces.clear()
    gone.clear()
    for (const { tap } of running) fluidsOf?.removeTap(tap)
    running.length = 0
    opened.length = 0
    for (const [id, draw] of lids) {
      worldOf?.destruction?.renderer.unbind(id)
      worldOf?.destruction?.world.remove(id)
      draw.root.removeFromParent()
      draw.dispose()
    }
    lids.clear()
    rain?.drawn.dispose()
    parked?.drawn.dispose()
    parked = undefined
    treed = undefined
    carsRoot?.traverse((object) => { const mesh = object as THREE_NS.Mesh; mesh.geometry?.dispose?.() })
    carsRoot?.removeFromParent()
    carsRoot = undefined
    rain?.state.reset()
    rain = undefined
    for (const lot of dryLots) setWater(lot, true)
    dryLots.clear()
    waterOf.clear()
  }

  /** Cuts or gives back one lot's water: drawing the whole tank through one of its points runs it dry. */
  function setWater(lot: string, on: boolean): void {
    const water = waterOf.get(lot)
    const point = water === undefined ? undefined : Object.keys(water.points)[0]
    if (water === undefined || point === undefined) return
    if (on) water.fill(water.capacity - water.level())
    else water.consume(point, water.level())
  }

  const turnOf = (ry: number): number[] => [0, Math.sin(ry / 2), 0, Math.cos(ry / 2)]

  /** A cover the blast threw: its shaft left open in the ground, its lid a loose piece of cast iron in the destruction world. */
  function throwCover(piece: SurfacePiece, crater: { readonly x: number; readonly z: number; readonly radius: number; readonly depth: number }): void {
    const opening = openingOf(piece)
    const body = coverBodyOf(piece)
    const destruction = worldOf?.destruction
    if (!opening || !body || !destruction || !urbanOf || !sceneOf) return
    worldOf?.terrain.open?.(opening)
    const draw = urbanOf.drawCoverLid(piece)
    draw.root.position.set(...body.position)
    draw.root.rotation.y = body.ry
    sceneOf.add(draw.root)
    destruction.world.add(body.spec as never, { id: body.id, position: [...body.position], rotation: turnOf(body.ry) })
    destruction.renderer.bind(body.id, draw.root)
    destruction.renderer.makePiece(body.id, { mass: body.mass, velocity: [...coverThrowOf(piece, crater)] })
    lids.set(body.id, draw)
  }

  const startLeakAt = (leak: NetworkLeak, pipe: { readonly from: readonly number[]; readonly to: readonly number[] }): void => {
    if (!fluidsOf) return
    const [dx, dz] = [(pipe.to[0] ?? 0) - (pipe.from[0] ?? 0), (pipe.to[2] ?? 0) - (pipe.from[2] ?? 0)]
    const length = Math.hypot(dx, dz) || 1
    const direction: [number, number, number] = leak.isPressurised ? [-(dz / length) * 0.3, 1, (dx / length) * 0.3] : [dx / length, -0.2, dz / length]
    const tap = fluidsOf.addTap({ id: `leak:${leak.id}`, position: [leak.at[0], leak.at[1] + leak.diameter / 2, leak.at[2]], direction, liquid: LIQUID_OF[leak.content], rate: leak.rate })
    running.push({ state: startLeak(leak), tap })
    opened.push(leak)
  }

  const onBlow = (result: { readonly point: readonly [number, number, number]; readonly radius: number; readonly totalDepth: number }): void => {
    if (!drawn || result.radius <= 0) return
    const crater = { x: result.point[0], z: result.point[2], radius: result.radius, depth: result.totalDepth }
    const breach = breachOf({ pipes: drawn.buried.pipes, surface: drawn.surface.pieces.filter((piece) => !gone.has(piece.id)) }, crater)
    const fresh = breach.pipes.filter((pipe) => pipe.severed && !gone.has(pipe.id))
    for (const pipe of fresh) drawn.buried.sever(pipe.id, pipe.share)
    if (rain && fresh.some((pipe) => /storm/.test(pipe.id))) rain.state.isGalleryBroken = true
    const before = [...gone]
    for (const id of breach.surface) drawn.surface.remove(id)
    for (const id of [...fresh.map((pipe) => pipe.id), ...breach.surface]) gone.add(id)
    for (const id of breach.surface) {
      const piece = drawn.surface.pieces.find((entry) => entry.id === id)
      if (piece) throwCover(piece, crater)
    }
    const outage = waterOutageOf(planned!.generated.networks, { before, after: [...gone] })
    for (const lot of outage?.lots ?? []) {
      dryLots.add(lot)
      setWater(lot, false)
    }
    const pipes = new Map(drawn.buried.pipes.map((pipe) => [pipe.id, pipe]))
    for (const leak of leaksOf(planned!.generated.networks, { ...breach, pipes: fresh }, { isRaining: false })) {
      const pipe = pipes.get(leak.id)
      if (pipe) startLeakAt(leak, pipe)
    }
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
  }

  const zonesAt = (at: number, plan: StreetPlan): GroundZone[] => {
    const half = STREET.width / 2
    const [x0, x1] = plan.xRange
    const kerb = plan.axisZ - half
    const road = [x0, kerb, x1, kerb + STREET.width] as const
    const walks: Array<readonly [number, number, number, number]> = [[x0, kerb - STREET.sidewalk, x1, kerb], [x0, kerb + STREET.width, x1, kerb + STREET.width + STREET.sidewalk]]
    const roadSurface = at >= 2 ? ASPHALT : at >= 1 ? BASE : SUBGRADE
    const walkSurface = at >= 3 ? SIDEWALK : at >= 1 ? BASE : SUBGRADE
    return [
      ...walks.map((rect): GroundZone => ({ rect, surface: walkSurface })),
      { rect: road, surface: roadSurface },
      ...(at >= 3 ? plan.beds.map((rect): GroundZone => ({ rect, surface: BED_SURFACE })) : []),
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
      const depth = (y: number): number => -(y - pipe.diameter / 2) + 0.1
      const [near, far] = ascending ? [depth(pipe.from[1]), depth(pipe.to[1])] : [depth(pipe.to[1]), depth(pipe.from[1])]
      return [{ rect: [Math.min(pipe.from[0], pipe.to[0]) - half, Math.min(pipe.from[2], pipe.to[2]) - half, Math.max(pipe.from[0], pipe.to[0]) + half, Math.max(pipe.from[2], pipe.to[2]) + half], depth: Math.max(0.2, near), toDepth: Math.max(0.2, far), along: alongX ? 'x' : 'z' }]
    })
    return withHouse ? [...house, ...lateral] : lateral
  }

  /** The street's rain: the gutters of both kerbs run to the inlets' grates, the houses' downspouts discharge at their storm outlets, the sidewalks fall to the kerb and the beds soak first. */
  const runoffOf = (T: typeof THREE_NS, plan: StreetPlan, surface: DrawnSurface, parent: THREE_NS.Object3D): { state: RunoffState; drawn: DrawnRunoff } => {
    const half = STREET.width / 2
    const sideOf = (z: number): 0 | 1 => (z < plan.axisZ ? 0 : 1)
    const inlets = surface.pieces.filter((piece) => piece.kind === 'inlet_grate').map((piece, index) => ({ id: `${piece.id}:${index}`, x: piece.at[0], z: piece.at[2], side: sideOf(piece.at[2]) }))
    const downspouts = plan.lots.flatMap((lot) => lot.connections.filter((connection) => connection.network === 'storm').map((connection) => ({ id: `${lot.id}:storm`, x: connection.at[0], side: sideOf(connection.at[2]), area: Math.max(20, (Number(lot.house.plan.w) || 10) * (Number(lot.house.plan.d) || 10)) })))
    const beds = plan.beds.map((bed, index) => ({ id: `bed_${index}`, x0: bed[0], x1: bed[2], side: sideOf((bed[1] + bed[3]) / 2), depth: bed[3] - bed[1] }))
    const state = createRunoff({ x0: plan.xRange[0], x1: plan.xRange[1], halfRoad: half, sidewalk: STREET.sidewalk, inlets, downspouts, beds })
    const kerbA = plan.axisZ - half
    const kerbB = plan.axisZ + half
    const drawnRunoff = drawRunoff(T, state, {
      x0: plan.xRange[0],
      gutterZ: [kerbA + 0.2, kerbB - 0.2],
      sidewalkZ: [[kerbA - STREET.sidewalk, kerbA], [kerbB, kerbB + STREET.sidewalk]],
      road: [plan.xRange[0], kerbA, plan.xRange[1], kerbB],
      beds: plan.beds,
      inlets: inlets.map((inlet) => [inlet.x, inlet.z] as const),
      downspouts: downspouts.map((spout, index) => [spout.x, plan.lots[index]?.connections.find((connection) => connection.network === 'storm')?.at[2] ?? plan.axisZ] as const),
    })
    parent.add(drawnRunoff.root)
    return { state, drawn: drawnRunoff }
  }

  /** The lowered kerbs: where a lot's vehicle gate (garage, cargo) opens on the street, the kerb has no stone. */
  const drivewaysOf = (plan: StreetPlan): { readonly x0: number; readonly x1: number }[] =>
    plan.lots.flatMap((lot) => (lot.house.plan.lot?.gates ?? []).filter((gate) => gate.type !== 'pedestrian' && gate.side === 'front').map((gate) => ({ x0: lot.house.x - gate.u - gate.width / 2, x1: lot.house.x - gate.u + gate.width / 2 })))

  /** Marked bays on both kerbs where the rules allow, the lowered kerbs' ramps and, in some bays, cars of the fleet (the same for the same plan). */
  const parkOf = (T: typeof THREE_NS, plan: StreetPlan, surface: DrawnSurface, parent: THREE_NS.Object3D): NonNullable<ReturnType<StreetSite['parking']>> => {
    const sideOf = (z: number): 0 | 1 => (z < plan.axisZ ? 0 : 1)
    const driveways = drivewaysOf(plan).map((way) => ({ ...way, side: 0 as const }))
    const obstacles: KerbObstacles = {
      x0: plan.xRange[0],
      x1: plan.xRange[1],
      inlets: surface.pieces.filter((piece) => piece.kind === 'inlet_grate').map((piece) => ({ x: piece.at[0], side: sideOf(piece.at[2]) })),
      hydrants: surface.pieces.filter((piece) => piece.kind === 'hydrant').map((piece) => ({ x: piece.at[0], side: sideOf(piece.at[2]) })),
      driveways,
      crossings: [],
    }
    const bays = ([0, 1] as const).flatMap((side) => planBays(obstacles, side))
    const kerbA = plan.axisZ - STREET.width / 2
    const drawn = drawParking(T, { bays, kerbZ: [kerbA, kerbA + STREET.width], lowered: driveways })
    parent.add(drawn.root)
    const cars = parkedCarsOf({ bays, seed: plan.lots.length * 1000 + Math.round(plan.xRange[0]), share: 0.55, refs: parkedMixOf(DISTRICT_KIND) })
    if (vehicles && cars.length > 0) {
      const maker = vehicles(T)
      carsRoot = new T.Group()
      carsRoot.name = 'street:parked'
      cars.forEach((car, index) => {
        const bay = bays.find((entry) => entry.id === car.bay)!
        const vehicle = maker.build(car.ref, { quality: 'lite', seed: index + 1 })
        const [x, z] = drawn.centreOf(bay)
        vehicle.group.position.set(x + car.along, 0, z)
        vehicle.group.rotation.y = (bay.side === 0 ? -Math.PI / 2 : Math.PI / 2) + car.yaw
        carsRoot!.add(vehicle.group)
      })
      parent.add(carsRoot)
    }
    return { bays, violations: validateBays(bays, obstacles), obstacles, cars, drawn }
  }

  const drawBeds = (THREE: typeof THREE_NS, plan: StreetPlan, parent: THREE_NS.Object3D): void => {
    const [x0, x1] = plan.xRange
    const road = plan.axisZ - STREET.width / 2
    // the kerb along the road's edge on both sides; the gutter is the road's own strip beside it
    const gaps = drivewaysOf(plan)
    kerbs = drawKerbs(THREE, { kerbs: [...kerbRunsOf({ x0, x1, z0: road - KERB_WIDTH, z1: road, gaps }), [x0, road + STREET.width, x1, road + STREET.width + KERB_WIDTH]], beds: plan.beds })
    kerbRoot = kerbs.kerb
    bedRoot = kerbs.beds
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
      driveways: drivewaysOf(plan),
      bayEnds: runs,
    }
  }

  const drawTrees = (THREE: unknown, plan: StreetPlan, parent: THREE_NS.Object3D, treeSite: TreeSite): number => {
    if (!vegetation || plan.beds.length === 0) return 0
    const { GameVegetation: V, GameVegetationSpecies: S } = vegetation
    const species: TreeSpecies[] = TREE_SPECIES.flatMap((id): TreeSpecies[] => {
      const params = S.getSpecies(id)?.params
      if (!params) return []
      return [{ id, height: Number(params.height), crownRadius: Number(params.crownRadius ?? 2), trunkRadius: Number(params.trunkRadius ?? 0.2) }]
    })
    // the bed is a strip a metre wide: the tree is planned on its middle, with the rules of the poles and the networks
    const { trees: placed, bare } = planTrees({ beds: plan.beds, species, site: treeSite, seed: plan.lots.length * 31 + Math.round(plan.xRange[0]) })
    treed = { placed, bare, site: treeSite, violations: validateTrees(placed, treeSite) }
    if (placed.length === 0) return 0
    const placements = placed.map((tree, index) => ({ species: tree.species.id, x: tree.at[0], z: tree.at[1], ry: index, scale: 1, seed: index + 1 }))
    const lot = V.buildLot(placements, (id) => S.toSpec(id), { seed: 'street-trees', quality: 'game' })
    treeRoot = V.createLotObject(THREE, lot)
    treeRoot.name = 'street:trees'
    parent.add(treeRoot)
    return placements.length
  }

  const site: StreetSite = {
    before: STREET_STAGES.before,
    after: STREET_STAGES.after,
    build({ THREE, scene: parent, houses, isNight = false }) {
      clear()
      scene = parent
      const T = THREE as typeof THREE_NS
      planned = planStreet({ houses: houses.map((house) => ({ plan: house.plan, x: house.group.position.x, z: house.group.position.z })), seed: 3 })
      if (!planned) return
      const urban = createUrbanThree(T, {})
      urbanOf = urban
      sceneOf = parent
      groups = houses.map((house) => house.group)
      houses.forEach((house, index) => house.water && waterOf.set(`street_lot_${index}`, house.water))
      const { networks, surfaceAt } = planned.generated
      const net = urban.drawNetworks(networks, { surfaceAt, isNight })
      const surface = urban.drawNetworkSurface(networks, { surfaceAt, roadLevel: 0 })
      const buried = urban.drawBuriedNetworks(networks, { surfaceAt, roadLevel: 0 })
      parent.add(net.root, surface.root, buried.root)
      for (const piece of surface.pieces) if (HOUSE_PIECES.has(piece.kind)) lotPieces.add(piece.id)
      drawBeds(T, planned, parent)
      rain = runoffOf(T, planned, surface, parent)
      parked = parkOf(T, planned, surface, parent)
      const trees = drawTrees(T, planned, parent, treeSiteOf(planned, surface, buried, parked.bays))
      drawn = { networks: net, surface, buried, roots: [net.root, surface.root, buried.root], furniture: [kerbRoot, bedRoot, ...(treeRoot ? [treeRoot] : [])].filter((root): root is THREE_NS.Object3D => root !== undefined), trees }
      setLevel(level)
    },
    setLevel,
    ground(at: number): AreaSiteGround {
      if (!planned) return { zones: [], excavations: [] }
      return { zones: zonesAt(Math.min(at, 4), planned), excavations: at === 0 ? trenchesOf() : isCut ? cutOf(true) : at === BEFORE + HOUSE_ROUGH_IN ? cutOf(false) : [] }
    },
    update(dt, focus) {
      drawn?.networks.setFocus(focus.x, focus.z)
      if (rain && worldOf?.environment) {
        const weather = worldOf.environment.get()
        rain.state.step(dt, weather.rain)
        // the ground wets in two minutes of rain and dries three minutes after it stops (game-weather); the terrain's paving reads it
        const wet = wetness.update(dt, Math.min(1, weather.rain / 15))
        TERRAIN_WET.value = Math.max(wet, weather.wetness)
        TERRAIN_SKY.value = 1 - ((weather as { nightFactor?: number }).nightFactor ?? 0)
        clockSeconds += dt
        rain.drawn.animate(clockSeconds)
        sinceDrawn += dt
        if (sinceDrawn > 0.1) {
          sinceDrawn = 0
          rain.drawn.update(TERRAIN_WET.value)
        }
      }
      for (let index = running.length - 1; index >= 0; index--) {
        const entry = running[index]!
        drainLeak(entry.state, dt)
        if (entry.state.remaining > 0) continue
        fluidsOf?.removeTap(entry.tap)
        running.splice(index, 1)
      }
    },
    watch(world) {
      fluidsOf = world.fluids
      worldOf = world
      type Blow = { point: readonly [number, number, number]; radius: number; totalDepth: number }
      const terrain = world.terrain
      const original = { applyHit: terrain.applyHit, strike: terrain.strike }
      for (const method of ['applyHit', 'strike'] as const) {
        const inner = original[method].bind(terrain) as (...args: never[]) => Blow
        terrain[method] = ((...args: never[]) => {
          const result = inner(...args)
          onBlow(result)
          return result
        }) as (typeof terrain)[typeof method]
      }
      return () => Object.assign(terrain, original)
    },
    setCut(on) {
      isCut = on
      setLevel(level)
    },
    runoff: () => rain,
    parking: () => parked,
    trees: () => treed,
    outages: () => ({ dryLots, lids: [...lids.keys()] }),
    leaks: () => ({ opened, running: running.map((entry) => entry.state) }),
    clear,
    plan: () => planned,
    drawn: () => drawn,
  }
  void scene
  return site
}
