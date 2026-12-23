import type * as THREE_NS from 'three'

import { planBeds, treeSiteOf } from '@adatechnology/game-urban/networks'
import type { GeneratedNetworks } from '@adatechnology/game-urban/networks'
import { createStreetLeaks, createStreetParking, createStreetRunoff, createStreetSewers, createStreetTrees } from '@adatechnology/game-urban-three'
import type { DrawnKerbs, ParkedVehicles, StreetFrame, StreetLeaks, StreetLeaksParams, StreetParking, StreetPowerGrid, StreetRunoff, StreetSewers, StreetTrees, StreetVegetation } from '@adatechnology/game-urban-three'
import * as GameVegetation from '@adatechnology/game-vegetation'
import * as GameVegetationThree from '@adatechnology/game-vegetation/three'
import * as GameVegetationSpecies from '@adatechnology/game-vegetation-species'
import { TERRAIN_SKY, TERRAIN_WET } from '@adatechnology/game-terrain-three'
import { createVehicleKit } from '@adatechnology/game-vehicles'
import type { VehicleKit } from '@adatechnology/game-vehicles'
import { installFleet, parkedMixOf } from '@adatechnology/game-vehicles-fleet'
import { createVehiclesThree } from '@adatechnology/game-vehicles-three'

import { standVehicle } from './parked-vehicle'
import { drawStreetKerbs } from './street-stretch'
import type { StandingVehicle, VehicleWorldHost } from './parked-vehicle'
import { standTrees } from './standing-trees'
import type { StandingTrees } from './standing-trees'
import { defaultVehicleFleet } from '@adatechnology/game-kit-defaults'
import type { KitWorld } from '@adatechnology/game-kit-defaults/world'
import { createStaticBatcher } from '@adatechnology/game-render-three'

type Point = readonly [number, number]
type Three = typeof THREE_NS

/** One straight street along x and what stands on it: the page reads its own data (a plan, a site) into this. */
export type StreetSpec = {
  readonly id: string
  readonly frame: StreetFrame
  readonly inlets: readonly Point[]
  readonly hydrants?: readonly Point[]
  /** The lowered kerbs: where a lot's vehicle gate opens on the street. */
  readonly driveways?: readonly { readonly x0: number; readonly x1: number; readonly side: 0 | 1 }[]
  readonly corners?: readonly number[]
  /** Where each downspout discharges and the roof it drains. */
  readonly downspouts?: readonly { readonly at: Point; readonly area: number }[]
  readonly beds?: readonly (readonly [number, number, number, number])[]
  /** The kind of district it lies in: the mix of parked cars (`parkedMixOf`). */
  readonly districtKind?: string
}

/** Each part of a street is on by default and turns off by an explicit `false`. */
export type StreetOptions = { readonly underground?: boolean; readonly runoff?: boolean; readonly parking?: boolean; readonly trees?: boolean; readonly parkedShare?: number; readonly treeSpecies?: readonly string[] }

/** The street trees to choose from (`game-vegetation-species`): tall shade trees for the open sky and small flowering and fruit trees for under the wires. */
export const STREET_TREE_SPECIES = ['yellow_ipe', 'sidewalk_ficus', 'mango_tree', 'avocado_tree', 'jabuticaba_tree', 'guava_tree', 'lemon_tree', 'pitanga_bush_tree', 'crape_myrtle', 'ipe_mirim', 'dwarf_quaresmeira', 'myrtle'] as const

/** The vegetation kit for the street's trees: the preset's own packages. */
export const defaultStreetVegetation = (): StreetVegetation => ({ vegetation: { ...GameVegetation, ...GameVegetationThree } as unknown as StreetVegetation['vegetation'], species: GameVegetationSpecies })

export type AttachStreetParams = {
  readonly THREE: Three
  readonly generated: GeneratedNetworks
  readonly streets: readonly StreetSpec[]
  /** The houses: a lot an outage marks dry has its water cut, a lot it leaves dark its grid. */
  readonly houses: StreetLeaksParams['houses']
  readonly lamps?: StreetLeaksParams['lamps']
  /** The grid of the whole network (`attachPowerNetworks(...).grid`): a duct the underground loses is cut in it, with the aerial cuts; absent, the leaks darken the lots past it themselves. */
  readonly power?: StreetPowerGrid
  /** The weather as the street reads it: the rain (mm/h), the ground's wetness and the daylight (0..1); absent, a dry day. */
  readonly weather?: () => { readonly rain: number; readonly groundWetness: number; readonly sun: number }
  readonly seed: number | string
  readonly options?: StreetOptions
  /** The cars parked in the bays; the fleet's own by default (`game-vehicles-three`). */
  readonly vehicles?: (ParkedVehicles & { readonly kit?: VehicleKit }) | false
  /** The vegetation kit for the trees; the preset's own by default. */
  readonly vegetation?: StreetVegetation
  readonly scene?: THREE_NS.Object3D
}

export type StreetPack = {
  readonly sewers?: StreetSewers
  readonly leaks?: StreetLeaks
  readonly runoff: readonly (StreetRunoff & { readonly id: string })[]
  readonly parking: readonly (StreetParking & { readonly id: string })[]
  /** The ground each parked vehicle takes (x0, z0, x1, z1): what a walk grid marks solid. Empty when the lent vehicles come with no kit. */
  readonly footprints: readonly StandingVehicle['footprint'][]
  readonly trees: readonly (StreetTrees & { readonly id: string })[]
  dispose(): void
}

/** The body colour each drawn vehicle of the preset was built with: its destructible is painted the same. */
const bodyColours = new WeakMap<THREE_NS.Object3D, string>()

/** The fleet's cars for the bays of a street (`game-vehicles-three`, the lite build: scenery until someone boards one). */
export function defaultParkedVehicles(THREE: Three): ParkedVehicles & { readonly kit: VehicleKit } {
  const kit = createVehicleKit({ THREE, locale: 'pt-BR' })
  installFleet(kit)
  const vehicles = createVehiclesThree(THREE, { kit, fleet: defaultVehicleFleet() })
  return {
    kit,
    build(ref, options) {
      const built = vehicles.build(ref, options)
      if (built.color !== null) bodyColours.set(built.group, built.color)
      return built
    },
  }
}

export type StandParkingParams = {
  readonly THREE: Three
  readonly scene: THREE_NS.Object3D
  /** The kit the parked cars were built with (`defaultParkedVehicles`). */
  readonly kit: VehicleKit
  readonly streetId: string
  readonly parking: Pick<StreetParking, 'cars' | 'carsRoot'>
}

/** What is drawn collides: each parked vehicle of a street stands in the world as the destructible of its model. */
export function standParking(world: VehicleWorldHost, { THREE, scene, kit, streetId, parking }: StandParkingParams): readonly StandingVehicle[] {
  return parking.cars.map((car, index) => {
    const drawn = parking.carsRoot!.children[index]!
    return standVehicle(world, { THREE, scene, kit, key: car.ref, id: `parked:${streetId}:${car.bay}:${index}`, drawn, color: bodyColours.get(drawn) })
  })
}

/**
 * The street of a game, wired with what the preset owns: the networks' underground answering the world's blows (leaks, lids, outages), the rain running along each street (gutters to the inlets, the ground
 * wetting and mirroring the sky) and the parking (marked bays, lowered kerbs, the civilian mix of the fleet). Everything is on by default; `options` turns a part off. The pieces step in the world's frame.
 */
export function attachStreet(world: KitWorld, { THREE, generated, streets, houses, lamps, power, weather, seed, options = {}, vehicles, vegetation = defaultStreetVegetation(), scene = world.view.scene }: AttachStreetParams): StreetPack {
  const stops: Array<() => void> = []
  let sewers: StreetSewers | undefined
  let leaks: StreetLeaks | undefined
  if (options.underground !== false) {
    sewers = createStreetSewers({ THREE, generated, onBlow: (handler) => world.ground.on('blow', handler) })
    scene.add(sewers.surface.root, sewers.buried.root)
    leaks = createStreetLeaks({
      world: { fluids: world.liquids.fluids, openHole: (opening) => world.ground.terrain.open(opening), destruction: world.destruction, burst: (kind, at, direction, count, speed) => world.effects.world.burst(kind, at, direction, count, speed) },
      scene,
      generated,
      sewers,
      isRaining: () => (weather?.().rain ?? 0) > 0,
      houses,
      ...(lamps ? { lamps } : {}),
      ...(power ? { power } : {}),
    })
    const underground = leaks
    stops.push(world.frame.add((context) => underground.step(context.dt), { phase: 'fixedSimulate', order: 600, id: 'street.leaks' }))
  }
  // the planting beds of each street: its own, or planned along the kerbs clear of the poles, inlets, hydrants and driveways
  const poles = generated.networks.nodes.filter((node) => node.kind === 'pole')
  const bedsOf = (street: StreetSpec): readonly (readonly [number, number, number, number])[] => {
    if (street.beds) return street.beds
    if (options.trees === false) return []
    const { frame } = street
    const sideOf = (z: number): 0 | 1 => (z < frame.axisZ ? 0 : 1)
    const near = (z: number): boolean => Math.abs(Math.abs(z - frame.axisZ) - frame.halfRoad) <= frame.sidewalk + 1.5
    const avoid = [
      ...poles.filter((pole) => near(pole.at[2])).map((pole) => [pole.at[0], sideOf(pole.at[2])] as const),
      ...[...street.inlets, ...(street.hydrants ?? [])].map((at) => [at[0], sideOf(at[1])] as const),
      ...(street.driveways ?? []).flatMap((way) => [[(way.x0 + way.x1) / 2, way.side] as const, [way.x0, way.side] as const, [way.x1, way.side] as const]),
    ]
    return planBeds({ x0: frame.x0, x1: frame.x1, axisZ: frame.axisZ, halfRoad: frame.halfRoad, avoid })
  }
  const bedsFor = new Map(streets.map((street) => [street.id, bedsOf(street)]))
  const runoff = options.runoff === false ? [] : streets.flatMap((street) => (street.inlets.length === 0 ? [] : [{ id: street.id, ...createStreetRunoff({ THREE, scene, frame: street.frame, inlets: street.inlets, downspouts: street.downspouts ?? [], beds: bedsFor.get(street.id) ?? [], wet: TERRAIN_WET, sky: TERRAIN_SKY }) }]))
  if (runoff.length > 0) {
    stops.push(
      world.frame.add(
        (context) => {
          const now = weather?.() ?? { rain: 0, groundWetness: 0, sun: 1 }
          for (const street of runoff) street.step(context.dt, now.rain, now.groundWetness, now.sun)
        },
        { phase: 'fixedSimulate', order: 650, id: 'street.runoff' },
      ),
    )
    if (sewers) {
      const wet = runoff
      sewers.onBreach((breach) => {
        if (breach.pipes.some((pipe) => pipe.severed && /storm/.test(pipe.id))) for (const street of wet) street.state.isGalleryBroken = true
      })
    }
  }
  const lent = vehicles === false ? undefined : (vehicles ?? defaultParkedVehicles(THREE))
  const parking = options.parking === false ? [] : streets.flatMap((street) => {
    const made = createStreetParking({ THREE, scene, frame: street.frame, inlets: street.inlets, hydrants: street.hydrants ?? [], driveways: street.driveways ?? [], corners: street.corners ?? [], ...(lent ? { vehicles: lent, mix: parkedMixOf(street.districtKind) } : {}), share: options.parkedShare ?? 0.5, seed: `${seed}|${street.id}` })
    return made.bays.length === 0 ? [] : [{ id: street.id, ...made }]
  })
  const standing = lent?.kit === undefined ? [] : parking.flatMap((street) => standParking(world, { THREE, scene, kit: lent.kit!, streetId: street.id, parking: street }))
  // the kerb with its gaps at the lowered kerbs, the stones round the beds, and the trees the rules allow in them
  const kerbs: DrawnKerbs[] = []
  const stoodTrees: StandingTrees[] = []
  const trees = options.trees === false ? [] : streets.flatMap((street) => {
    const beds = bedsFor.get(street.id) ?? []
    const { frame } = street
    const drawn = drawStreetKerbs(THREE, frame, { gaps: street.driveways ?? [], beds })
    scene.add(drawn.kerb, drawn.beds)
    kerbs.push(drawn)
    const own = parking.find((entry) => entry.id === street.id)
    const planted = createStreetTrees({ THREE, scene, beds, site: treeSiteOf({ networks: generated.networks, driveways: street.driveways ?? [], bays: own?.bays ?? [] }), speciesIds: options.treeSpecies ?? STREET_TREE_SPECIES, kit: vegetation, seed: `${seed}|${street.id}|trees` })
    stoodTrees.push(standTrees(world, { THREE, scene, trees: planted, idPrefix: `tree:${street.id}` }))
    return [{ id: street.id, ...planted }]
  })
  // the paint of the bays and the stones of the kerbs are a few hundred meshes of two materials that never move: a draw each, not one per stroke and stone
  const batchers = [...parking.map((street) => street.drawn.root), ...kerbs.flatMap((drawn) => [drawn.kerb, drawn.beds])].map((root) => createStaticBatcher(THREE, root))
  return {
    ...(sewers ? { sewers } : {}),
    ...(leaks ? { leaks } : {}),
    runoff,
    parking,
    footprints: standing.map((vehicle) => vehicle.footprint),
    trees,
    dispose() {
      for (const stop of stops) stop()
      for (const batcher of batchers) batcher.dispose()
      for (const street of runoff) street.dispose()
      for (const vehicle of standing) vehicle.dispose()
      for (const stand of stoodTrees) stand.dispose()
      for (const street of parking) street.dispose()
      for (const planted of trees) planted.dispose()
      for (const drawn of kerbs) {
        drawn.kerb.removeFromParent()
        drawn.beds.removeFromParent()
        drawn.dispose()
      }
      leaks?.dispose()
      sewers?.dispose()
    },
  }
}
