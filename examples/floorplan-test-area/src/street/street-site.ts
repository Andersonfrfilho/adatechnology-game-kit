// The street of the houses as the area's `site` (`?street=1`): the works in the order of a street built in Brazil, staged with the house's own construction levels (one control, one reveal): trenches and the buried networks,
// backfill and the road's base, asphalt with kerb, gutter, inlets and covers, sidewalk with the planting beds and their trees, poles with the overhead lines; then the house (its nine levels, the lot walls at the last);
// then the house's connections (the drops, the inspection box, the water meter, the downspout's mouth). Every piece comes from the SDK: networks from game-urban, their drawing from game-urban-three, the ground from
// game-terrain's layered profiles (a crater digs through asphalt, base and soil down to the pipes).
import type * as THREE_NS from 'three'
import type { GroundExcavation, GroundZone } from '@adatechnology/game-contracts'
import type { AreaSite, AreaSiteGround, AreaSiteStage } from '@adatechnology/game-floorplan-three/testing'
import { breachOf, drainLeak, leaksOf, startLeak } from '@adatechnology/game-urban/networks'
import type { LeakState, NetworkLeak } from '@adatechnology/game-urban/networks'
import { KERB_WIDTH, createUrbanThree, drawKerbs } from '@adatechnology/game-urban-three'
import type { DrawnBuried, DrawnKerbs, DrawnNetworks, DrawnSurface } from '@adatechnology/game-urban-three'

import { STREET, planStreet } from './street-plan'
import type { StreetPlan } from './street-plan'

type Vegetation = { readonly buildLot: (placements: unknown[], resolve: (id: string) => unknown, options: Record<string, unknown>) => unknown; readonly createLotObject: (THREE: unknown, lot: unknown) => THREE_NS.Object3D }
type Species = { readonly toSpec: (id: string) => unknown }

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
const CONNECTED = BEFORE + HOUSE_LEVELS
const TRENCH = { margin: 0.45, bed: 0.1 } as const
const HOUSE_PIECES = new Set(['meter_box', 'inspection_cover', 'downspout_mouth'])
/** Within this many metres of the camera the trench list covers the street. */
const SUBGRADE = 'dirt'
const BASE = 'gravel_bed'
const ASPHALT = 'road'
const SIDEWALK = 'sidewalk'
const BED_SURFACE = 'lawn'
const TREE_SPECIES = ['yellow_ipe', 'oak_like', 'mango_tree']

/** What the site watches: the room's terrain (every hit that digs it comes through `applyHit`, a thrown piece's blow through `strike`) and its fluids (a severed pipe opens a tap). */
export type StreetWorld = {
  readonly terrain: { applyHit: (...args: never[]) => unknown; strike: (...args: never[]) => unknown }
  readonly fluids: { addTap(spec: { id: string; position: [number, number, number]; direction: [number, number, number]; liquid: string; rate: number }): string; removeTap(id: string): void }
}

/** The liquid of `game-fluids` each content of a pipe leaks: the drainage runs clear when it rains. */
const LIQUID_OF = { water: 'water', sewage: 'sewage', stormwater: 'water' } as const

export type StreetSite = AreaSite & {
  /** Watches the room's ground: a blow that reaches a pipe or a cover breaks it and opens a leak. Returns what undoes it. */
  watch(world: StreetWorld): () => void
  /** Every leak opened so far and what still runs. */
  leaks(): { readonly opened: readonly NetworkLeak[]; readonly running: readonly LeakState[] }
  /** The plan of the last build: lots, networks, violations. */
  plan(): StreetPlan | undefined
  /** What was drawn at the last build. */
  drawn(): { readonly networks: DrawnNetworks; readonly surface: DrawnSurface; readonly buried: DrawnBuried; readonly roots: readonly THREE_NS.Object3D[]; readonly furniture: readonly THREE_NS.Object3D[]; readonly trees: number } | undefined
}

export function createStreetSite({ vegetation }: { readonly vegetation?: { readonly GameVegetation: Vegetation; readonly GameVegetationSpecies: Species } } = {}): StreetSite {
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
    for (const id of breach.surface) drawn.surface.remove(id)
    for (const id of [...fresh.map((pipe) => pipe.id), ...breach.surface]) gone.add(id)
    const pipes = new Map(drawn.buried.pipes.map((pipe) => [pipe.id, pipe]))
    for (const leak of leaksOf(planned!.generated.networks, { ...breach, pipes: fresh }, { isRaining: false })) {
      const pipe = pipes.get(leak.id)
      if (pipe) startLeakAt(leak, pipe)
    }
  }

  const setLevel = (next: number): void => {
    level = next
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

  const drawBeds = (THREE: typeof THREE_NS, plan: StreetPlan, parent: THREE_NS.Object3D): void => {
    const [x0, x1] = plan.xRange
    const road = plan.axisZ - STREET.width / 2
    // the kerb along the road's edge on both sides; the gutter is the road's own strip beside it
    kerbs = drawKerbs(THREE, { kerbs: [[x0, road - KERB_WIDTH, x1, road], [x0, road + STREET.width, x1, road + STREET.width + KERB_WIDTH]], beds: plan.beds })
    kerbRoot = kerbs.kerb
    bedRoot = kerbs.beds
    parent.add(kerbRoot, bedRoot)
  }

  const drawTrees = (THREE: unknown, plan: StreetPlan, parent: THREE_NS.Object3D): number => {
    if (!vegetation || plan.beds.length === 0) return 0
    const { GameVegetation: V, GameVegetationSpecies: S } = vegetation
    const usable = TREE_SPECIES.filter((id) => { try { S.toSpec(id); return true } catch { return false } })
    if (usable.length === 0) return 0
    const placements = plan.beds.map((bed, index) => ({ species: usable[index % usable.length], x: (bed[0] + bed[2]) / 2, z: (bed[1] + bed[3]) / 2, ry: index, scale: 1, seed: index + 1 }))
    const lot = V.buildLot(placements, (id) => S.toSpec(id), { seed: 'street-trees', quality: 'game' })
    treeRoot = V.createLotObject(THREE, lot)
    treeRoot.name = 'street:trees'
    parent.add(treeRoot)
    return placements.length
  }

  const site: StreetSite = {
    before: STREET_STAGES.before,
    after: STREET_STAGES.after,
    build({ THREE, scene: parent, houses }) {
      clear()
      scene = parent
      const T = THREE as typeof THREE_NS
      planned = planStreet({ houses: houses.map((house) => ({ plan: house.plan, x: house.group.position.x, z: house.group.position.z })), seed: 3 })
      if (!planned) return
      const urban = createUrbanThree(T, {})
      const { networks, surfaceAt } = planned.generated
      const net = urban.drawNetworks(networks, { surfaceAt, isNight: false })
      const surface = urban.drawNetworkSurface(networks, { surfaceAt, roadLevel: 0 })
      const buried = urban.drawBuriedNetworks(networks, { surfaceAt, roadLevel: 0 })
      parent.add(net.root, surface.root, buried.root)
      for (const piece of surface.pieces) if (HOUSE_PIECES.has(piece.kind)) lotPieces.add(piece.id)
      drawBeds(T, planned, parent)
      const trees = drawTrees(T, planned, parent)
      drawn = { networks: net, surface, buried, roots: [net.root, surface.root, buried.root], furniture: [kerbRoot, bedRoot, ...(treeRoot ? [treeRoot] : [])].filter((root): root is THREE_NS.Object3D => root !== undefined), trees }
      setLevel(level)
    },
    setLevel,
    ground(at: number): AreaSiteGround {
      if (!planned) return { zones: [], excavations: [] }
      return { zones: zonesAt(Math.min(at, 4), planned), excavations: at === 0 ? trenchesOf() : [] }
    },
    update(dt, focus) {
      drawn?.networks.setFocus(focus.x, focus.z)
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
    leaks: () => ({ opened, running: running.map((entry) => entry.state) }),
    clear,
    plan: () => planned,
    drawn: () => drawn,
  }
  void scene
  return site
}
