import type * as THREE_NS from 'three'
import { breachOf, coverBodyOf, coverThrowOf, drainLeak, leaksOf, openingOf, powerOutageOf, startLeak, waterOutageOf } from '@adatechnology/game-urban/networks'
import type { Breach, Crater, FluidContent, GeneratedNetworks, LeakState, NetworkEvent, NetworkLeak, NetworkOutage, SurfacePiece } from '@adatechnology/game-urban/networks'

import { createUrbanThree } from './draw'
import type { DrawnBuried } from './networks/draw-buried'
import type { DrawnLid } from './networks/draw-lid'
import type { DrawnSurface } from './networks/draw-surface'

type Three = typeof THREE_NS

/** The asphalt is the terrain's own layer (no plane over it), so a cover stands on the ground level. */
const ROAD_ON_TERRAIN = 0
/** The liquid of `game-fluids` each content of a pipe leaks: the drainage runs clear when it rains. */
const LIQUID_OF: Readonly<Record<FluidContent, string>> = { water: 'water', sewage: 'sewage', stormwater: 'water' }
/** Spray sprites a pressurised leak throws per litre it lets out. */
const SPRAY_PER_LITER = 80
const MAX_SPRAY_PER_STEP = 24
const SPRAY_SPEED = 6

/** A blow that dug the ground: where, how wide the bowl and how deep under the untouched surface (`TerrainBlowResult`). */
export type GroundBlow = { readonly point: readonly [number, number, number]; readonly radius: number; readonly totalDepth: number }

export type BreachListener = (breach: Breach, crater: Crater) => void

export type StreetSewersParams = {
  readonly THREE: Three
  readonly generated: GeneratedNetworks
  /** Hears the blows that dig the ground; returns what stops listening (the page's own ground: `world.ground.on('blow')`, or a wrapped terrain). */
  readonly onBlow: (handler: (blow: GroundBlow) => void) => () => void
}

export type StreetSewers = {
  readonly surface: DrawnSurface
  readonly buried: DrawnBuried
  /** What each blow that dug the ground did to the pipes and covers under it, in order. */
  readonly breaches: readonly Breach[]
  /** Hears each blow that reached a pipe or a cover, after the pipes are broken and the covers off the ground. */
  onBreach(listener: BreachListener): () => void
  /** The lid of a cover that was thrown, as a body of its own. */
  drawLid(piece: SurfacePiece): DrawnLid
  /** Joins the pipes and puts the covers back (the world is reset). */
  reset(): void
  dispose(): void
}

/**
 * The sewer, the drainage and the water where they meet the ground: the covers, grates, hydrants and wing walls on it (`drawNetworkSurface`) and the pipes and pits under it at their depths
 * (`drawBuriedNetworks`), which a crater shows. Each blow that digs the ground is asked what it reached (`breachOf`): a pipe the bowl got down to breaks, a cover inside it is thrown off, and the listeners are told.
 */
export function createStreetSewers({ THREE, generated, onBlow }: StreetSewersParams): StreetSewers {
  const drawer = createUrbanThree(THREE, {})
  const surface = drawer.drawNetworkSurface(generated.networks, { surfaceAt: generated.surfaceAt, roadLevel: ROAD_ON_TERRAIN })
  const buried = drawer.drawBuriedNetworks(generated.networks, { surfaceAt: generated.surfaceAt, roadLevel: ROAD_ON_TERRAIN })
  const breaches: Breach[] = []
  const listeners = new Set<BreachListener>()
  const gone = new Set<string>()
  const stop = onBlow((result) => {
    if (result.radius <= 0) return
    const crater = { x: result.point[0], z: result.point[2], radius: result.radius, depth: result.totalDepth }
    const breach = breachOf({ pipes: buried.pipes, surface: surface.pieces.filter((piece) => !gone.has(piece.id)) }, crater)
    // a pipe already broken is not reached again
    const fresh = { ...breach, pipes: breach.pipes.filter((pipe) => !(pipe.severed && gone.has(pipe.id))) }
    for (const pipe of fresh.pipes) if (pipe.severed) buried.sever(pipe.id, pipe.share)
    for (const id of fresh.surface) surface.remove(id)
    for (const id of [...fresh.pipes.filter((pipe) => pipe.severed).map((pipe) => pipe.id), ...fresh.surface]) gone.add(id)
    if (fresh.pipes.length === 0 && fresh.surface.length === 0) return
    breaches.push(fresh)
    for (const listener of listeners) listener(fresh, crater)
  })
  return {
    surface,
    buried,
    breaches,
    onBreach(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    drawLid: (piece) => drawer.drawCoverLid(piece),
    reset() {
      for (const id of gone) {
        buried.mend(id)
        surface.restore(id)
      }
      gone.clear()
      breaches.length = 0
    },
    dispose: () => (stop(), listeners.clear(), surface.dispose(), buried.dispose()),
  }
}

/** What the leaks need of a world: fluid taps, the terrain's pits, the destruction world for a thrown lid and, for the spray of a main, a burst of drops. Each page adapts its own. */
export type LeakWorld = {
  readonly fluids: { addTap(spec: { id: string; position: [number, number, number]; direction: [number, number, number]; liquid: string; rate: number }): string; removeTap(id: string): void; setTap(id: string, on: boolean, rate: number): void }
  readonly openHole: (opening: NonNullable<ReturnType<typeof openingOf>>) => void
  readonly destruction: {
    readonly world: { add(spec: never, options: { id: string; position: [number, number, number]; rotation: [number, number, number, number] }): unknown; remove(id: string): unknown }
    readonly renderer: { bind(id: string, root: THREE_NS.Object3D): void; unbind(id: string): void; makePiece(id: string, options: { mass: number; velocity: [number, number, number] }): unknown }
  }
  readonly burst?: (kind: string, at: [number, number, number], direction: [number, number, number], count: number, speed: number) => void
}

export type StreetLeaksParams = {
  readonly world: LeakWorld
  readonly scene: THREE_NS.Object3D
  readonly generated: GeneratedNetworks
  readonly sewers: StreetSewers
  /** Whether it rains now (`game-weather`): the drainage only runs then. */
  readonly isRaining: () => boolean
  /** The houses: a lot an outage marks dry has its water cut, a lot it leaves dark its grid, both given back on reset. */
  readonly houses: { setLotWater(lot: string, on: boolean): boolean; setLotGrid(lot: string, on: boolean): boolean }
  /** The drawn street lights (`DrawnNetworks`): the lamps a cut duct leaves dark go out, and light again on reset. */
  readonly lamps?: { setLampsPowered(ids: readonly string[], on: boolean): void }
  /**
   * The grid of the whole network, aerial and buried together (`attachPowerNetworks` of game-kit-scene over `PowerNetworkRuntime`). Given, each pipe a blow cuts is reported
   * to it and mended through it on reset, and it alone decides which houses and lamps go dark: a lot fed by a duct the blast cut and by a span a fallen pole cut comes back
   * only when both are mended. Absent, the leaks darken the lots and lamps past a cut duct themselves (`powerOutageOf`).
   */
  readonly power?: StreetPowerGrid
}

/** Where the cuts of the buried networks go when one grid decides the power of the street (`StreetLeaksParams.power`). */
export type StreetPowerGrid = {
  severEdge(edgeId: string): void
  mendEdge(edgeId: string): void
}

export type StreetLeaks = {
  /** Every event so far, in order: a pipe leaks, a house loses its water, a cover opens its hole. */
  readonly events: readonly NetworkEvent[]
  /** What still runs: leaks with something left to let out. */
  readonly running: readonly LeakState[]
  /** The houses without water now (`NetworkOutage.lots`, all outages together). */
  readonly dryLots: ReadonlySet<string>
  /** The houses without power now, and the street lights out, after a duct of underground power was cut. */
  readonly darkLots: ReadonlySet<string>
  readonly darkLamps: ReadonlySet<string>
  /** Ids of the loose lids of the thrown covers (bodies of the destruction world). */
  readonly lids: readonly string[]
  on(listener: (event: NetworkEvent) => void): () => void
  /** One fixed step: lets out what each running leak lets out, to the fluid world and the spray. */
  step(dt: number): void
  /** Takes out what the blasts made (taps, lids, holes' state); the world's own `reset` closes the pits and the pools. */
  reset(): void
  dispose(): void
}

/** A turn about y as the quaternion `game-destruction` takes. */
const turnOf = (ry: number): [number, number, number, number] => [0, Math.sin(ry / 2), 0, Math.cos(ry / 2)]

/**
 * What a blast does to the buried networks beyond breaking them: a severed pipe leaks into the crater (taps, water sprayed up under pressure, sewage a slow dark run, the drainage only when it rains), finite;
 * a main that breaks cuts the water to the houses downstream, a duct of power the grid and the lamps past it (outage events); a cover that was thrown leaves its shaft open in the ground and flies off as a plate of
 * cast iron, a loose piece of the destruction world that lands and stays.
 */
export function createStreetLeaks({ world, scene, generated, sewers, isRaining, houses, lamps, power }: StreetLeaksParams): StreetLeaks {
  const { networks } = generated
  const { fluids } = world
  const events: NetworkEvent[] = []
  const listeners = new Set<(event: NetworkEvent) => void>()
  const running: LeakState[] = []
  const severed = new Set<string>()
  const dryLots = new Set<string>()
  const darkLots = new Set<string>()
  const darkLamps = new Set<string>()
  const lids = new Map<string, { readonly draw: DrawnLid }>()
  const emit = (event: NetworkEvent): void => {
    events.push(event)
    for (const listener of listeners) listener(event)
  }

  function startLeakAt(leak: NetworkLeak, pipe: { readonly from: readonly number[]; readonly to: readonly number[] }): void {
    const [dx, dz] = [(pipe.to[0] ?? 0) - (pipe.from[0] ?? 0), (pipe.to[2] ?? 0) - (pipe.from[2] ?? 0)]
    const length = Math.hypot(dx, dz) || 1
    const [ux, uz] = [dx / length, dz / length]
    const origin: [number, number, number] = [leak.at[0], leak.at[1] + leak.diameter / 2, leak.at[2]]
    // a main under pressure comes up out of the ground, leaning a little across its line; the rest runs down the line of the pipe
    const direction: [number, number, number] = leak.isPressurised ? [-uz * 0.3, 1, ux * 0.3] : [ux, -0.2, uz]
    fluids.addTap({ id: `leak:${leak.id}`, position: origin, direction, liquid: LIQUID_OF[leak.content], rate: leak.rate })
    running.push(startLeak(leak))
    emit({ type: 'network_leak', leak })
  }

  function openHole(piece: SurfacePiece, crater: Crater): void {
    const opening = openingOf(piece)
    const body = coverBodyOf(piece)
    if (opening === undefined || body === undefined) return
    world.openHole(opening)
    const draw = sewers.drawLid(piece)
    draw.root.position.set(...body.position)
    draw.root.rotation.y = body.ry
    scene.add(draw.root)
    world.destruction.world.add(body.spec as never, { id: body.id, position: [body.position[0], body.position[1], body.position[2]], rotation: turnOf(body.ry) })
    world.destruction.renderer.bind(body.id, draw.root)
    world.destruction.renderer.makePiece(body.id, { mass: body.mass, velocity: [coverThrowOf(piece, crater)[0], coverThrowOf(piece, crater)[1], coverThrowOf(piece, crater)[2]] })
    lids.set(body.id, { draw })
    emit({ type: 'network_hole', id: piece.id, kind: piece.kind })
  }

  function handle(breach: Breach, crater: Crater): void {
    const pipes = new Map(sewers.buried.pipes.map((pipe) => [pipe.id, pipe]))
    const fresh = breach.pipes.filter((reached) => reached.severed && !severed.has(reached.id)).map((reached) => reached.id)
    for (const leak of leaksOf(networks, { ...breach, pipes: breach.pipes.filter((reached) => fresh.includes(reached.id)) }, { isRaining: isRaining() })) startLeakAt(leak, pipes.get(leak.id)!)
    const before = [...severed]
    for (const id of fresh) severed.add(id)
    const outage: NetworkOutage | undefined = waterOutageOf(networks, { before, after: [...severed] })
    if (outage !== undefined) {
      for (const lot of outage.lots) {
        dryLots.add(lot)
        houses.setLotWater(lot, false)
      }
      emit({ type: 'network_outage', outage })
    }
    // a duct of underground power cut: the houses past it lose their grid, the lamps past it go out (the street's grid decides that when there is one)
    for (const id of fresh) power?.severEdge(id)
    const dark = powerOutageOf(networks, { before, after: [...severed] })
    if (dark !== undefined) {
      if (power === undefined) {
        for (const lot of dark.lots.filter((id) => !darkLots.has(id))) {
          darkLots.add(lot)
          houses.setLotGrid(lot, false)
        }
        const lights = (dark.lights ?? []).filter((id) => !darkLamps.has(id))
        for (const id of lights) darkLamps.add(id)
        lamps?.setLampsPowered(lights, false)
      }
      emit({ type: 'network_outage', outage: dark })
    }
    for (const id of breach.surface) {
      const piece = sewers.surface.pieces.find((entry) => entry.id === id)
      if (piece !== undefined) openHole(piece, crater)
    }
  }

  function step(dt: number): void {
    for (let index = running.length - 1; index >= 0; index--) {
      const state = running[index]!
      const out = drainLeak(state, dt)
      const id = `leak:${state.leak.id}`
      if (state.remaining <= 0) {
        fluids.removeTap(id)
        running.splice(index, 1)
        continue
      }
      fluids.setTap(id, true, dt > 0 ? out / dt : 0)
      if (state.leak.isPressurised) world.burst?.('drips', [state.leak.at[0], state.leak.at[1] + state.leak.diameter / 2, state.leak.at[2]], [0, 1, 0], Math.min(MAX_SPRAY_PER_STEP, Math.ceil(out * SPRAY_PER_LITER)), SPRAY_SPEED)
    }
  }

  function clear(): void {
    for (const state of running) fluids.removeTap(`leak:${state.leak.id}`)
    running.length = 0
    for (const [id, { draw }] of lids) {
      world.destruction.renderer.unbind(id)
      world.destruction.world.remove(id)
      draw.root.parent?.remove(draw.root)
      draw.dispose()
    }
    lids.clear()
    for (const id of severed) power?.mendEdge(id)
    severed.clear()
    for (const lot of dryLots) houses.setLotWater(lot, true)
    dryLots.clear()
    for (const lot of darkLots) houses.setLotGrid(lot, true)
    darkLots.clear()
    lamps?.setLampsPowered([...darkLamps], true)
    darkLamps.clear()
    events.length = 0
  }

  const stop = sewers.onBreach(handle)
  return {
    events,
    running,
    dryLots,
    darkLots,
    darkLamps,
    get lids() {
      return [...lids.keys()]
    },
    on(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    step,
    reset: clear,
    dispose() {
      stop()
      clear()
      listeners.clear()
    },
  }
}

export type StreetUndergroundParams = {
  readonly THREE: Three
  readonly scene: THREE_NS.Object3D
  readonly generated: GeneratedNetworks
  /** The page's world as the street reads it: blow events and the leak world. */
  readonly world: LeakWorld & { readonly onBlow: StreetSewersParams['onBlow'] }
  readonly isRaining: () => boolean
  readonly houses: StreetLeaksParams['houses']
  readonly lamps?: StreetLeaksParams['lamps']
  readonly power?: StreetPowerGrid
}

/** The whole underground of a street in one call: the sewers drawn and answering the blows, and the leaks, lids and outages they cause. The pages that do not need them apart call this. */
export function createStreetUnderground({ THREE, scene, generated, world, isRaining, houses, lamps, power }: StreetUndergroundParams): { readonly sewers: StreetSewers; readonly leaks: StreetLeaks; dispose(): void } {
  const sewers = createStreetSewers({ THREE, generated, onBlow: world.onBlow })
  scene.add(sewers.surface.root, sewers.buried.root)
  const leaks = createStreetLeaks({ world, scene, generated, sewers, isRaining, houses, ...(lamps ? { lamps } : {}), ...(power ? { power } : {}) })
  return { sewers, leaks, dispose: () => (leaks.dispose(), sewers.dispose()) }
}
