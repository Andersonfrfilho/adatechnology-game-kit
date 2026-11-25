import type * as THREE_NS from 'three'

import type { GeneratedNetworks } from '@adatechnology/game-urban/networks'
import { createStreetLeaks, createStreetParking, createStreetRunoff, createStreetSewers } from '@adatechnology/game-urban-three'
import type { ParkedVehicles, StreetFrame, StreetLeaks, StreetLeaksParams, StreetParking, StreetRunoff, StreetSewers } from '@adatechnology/game-urban-three'
import { TERRAIN_SKY, TERRAIN_WET } from '@adatechnology/game-terrain-three'
import { createVehicleKit } from '@adatechnology/game-vehicles'
import { installFleet, parkedMixOf } from '@adatechnology/game-vehicles-fleet'
import { createVehiclesThree } from '@adatechnology/game-vehicles-three'

import { defaultVehicleFleet } from '../vehicles'
import type { KitWorld } from './types'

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
export type StreetOptions = { readonly underground?: boolean; readonly runoff?: boolean; readonly parking?: boolean; readonly parkedShare?: number }

export type AttachStreetParams = {
  readonly THREE: Three
  readonly generated: GeneratedNetworks
  readonly streets: readonly StreetSpec[]
  /** The houses: a lot an outage marks dry has its water cut, a lot it leaves dark its grid. */
  readonly houses: StreetLeaksParams['houses']
  readonly lamps?: StreetLeaksParams['lamps']
  /** The weather as the street reads it: the rain (mm/h), the ground's wetness and the daylight (0..1); absent, a dry day. */
  readonly weather?: () => { readonly rain: number; readonly groundWetness: number; readonly sun: number }
  readonly seed: number | string
  readonly options?: StreetOptions
  /** The cars parked in the bays; the fleet's own by default (`game-vehicles-three`). */
  readonly vehicles?: ParkedVehicles | false
  readonly scene?: THREE_NS.Object3D
}

export type StreetPack = {
  readonly sewers?: StreetSewers
  readonly leaks?: StreetLeaks
  readonly runoff: readonly (StreetRunoff & { readonly id: string })[]
  readonly parking: readonly (StreetParking & { readonly id: string })[]
  dispose(): void
}

/** The fleet's cars for the bays of a street (`game-vehicles-three`, the lite build: scenery until someone boards one). */
export function defaultParkedVehicles(THREE: Three): ParkedVehicles {
  const kit = createVehicleKit({ THREE, locale: 'pt-BR' })
  installFleet(kit)
  return createVehiclesThree(THREE, { kit, fleet: defaultVehicleFleet() })
}

/**
 * The street of a game, wired with what the preset owns: the networks' underground answering the world's blows (leaks, lids, outages), the rain running along each street (gutters to the inlets, the ground
 * wetting and mirroring the sky) and the parking (marked bays, lowered kerbs, the civilian mix of the fleet). Everything is on by default; `options` turns a part off. The pieces step in the world's frame.
 */
export function attachStreet(world: KitWorld, { THREE, generated, streets, houses, lamps, weather, seed, options = {}, vehicles, scene = world.view.scene }: AttachStreetParams): StreetPack {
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
    })
    const underground = leaks
    stops.push(world.frame.add((context) => underground.step(context.dt), { phase: 'fixedSimulate', order: 600, id: 'street.leaks' }))
  }
  const runoff = options.runoff === false ? [] : streets.flatMap((street) => (street.inlets.length === 0 ? [] : [{ id: street.id, ...createStreetRunoff({ THREE, scene, frame: street.frame, inlets: street.inlets, downspouts: street.downspouts ?? [], beds: street.beds ?? [], wet: TERRAIN_WET, sky: TERRAIN_SKY }) }]))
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
  return {
    ...(sewers ? { sewers } : {}),
    ...(leaks ? { leaks } : {}),
    runoff,
    parking,
    dispose() {
      for (const stop of stops) stop()
      for (const street of runoff) street.dispose()
      for (const street of parking) street.dispose()
      leaks?.dispose()
      sewers?.dispose()
    },
  }
}
