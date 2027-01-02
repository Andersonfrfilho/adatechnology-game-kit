import type * as THREE_NS from 'three'
import { bayKindOf, createRunoff, parkedCarsOf, planBays, validateBays, validateParked } from '@adatechnology/game-urban/networks'
import type { KerbObstacles, ParkedCar, ParkedChoice, ParkingBay, ParkingViolation, RunoffState } from '@adatechnology/game-urban/networks'

import { drawParking } from './parking'
import type { DrawnParking } from './parking'
import { drawRunoff } from './runoff'
import type { DrawnRunoff } from './runoff'

type Three = typeof THREE_NS
type Rect = readonly [x0: number, z0: number, x1: number, z1: number]
type Point = readonly [number, number]

/**
 * A straight street along x: its stretch, the z of its axis, half its road width and the width of its sidewalks. Side 0 is the kerb with the smaller z.
 * `roadLevel` is the height of the road's surface (metres, default 0): a street whose road lies under its sidewalks (the street section of game-urban) says how far, and what stands on the road stands there.
 * `gutter` is the width of the gutter along each kerb (default 0): the bays' lines start past it.
 */
export type StreetFrame = { readonly x0: number; readonly x1: number; readonly axisZ: number; readonly halfRoad: number; readonly sidewalk: number; readonly roadLevel?: number; readonly gutter?: number }

const sideOf = (frame: StreetFrame, z: number): 0 | 1 => (z < frame.axisZ ? 0 : 1)
const DRAW_EVERY = 0.1

export type StreetRunoffParams = {
  readonly THREE: Three
  readonly scene: THREE_NS.Object3D
  readonly frame: StreetFrame
  /** The inlets' grates (x, z). */
  readonly inlets: readonly Point[]
  /** Where each downspout discharges (x, z) and the roof it drains, square metres. */
  readonly downspouts: readonly { readonly at: Point; readonly area: number }[]
  /** The planting beds on the sidewalks (their lawn). */
  readonly beds?: readonly Rect[]
  /** The ground's shared wet and sky (`TERRAIN_WET`, `TERRAIN_SKY` of game-terrain-three), written by `step`; absent, the ground is not touched. */
  readonly wet?: { value: number }
  readonly sky?: { value: number }
}

export type StreetRunoff = {
  readonly state: RunoffState
  readonly drawn: DrawnRunoff
  /** One frame of rain (mm/h) over the street: the water runs, the ripples move, the ground wets with the weather's `groundWetness` and mirrors `daylight`. Draws every tenth of a second. */
  step(dt: number, rainMmPerHour: number, groundWetness?: number, daylight?: number): void
  dispose(): void
}

/** The rain on one street (`createRunoff`) with its drawing: gutters to the inlets, the downspouts, the sidewalks, the beds that soak first. */
export function createStreetRunoff({ THREE, scene, frame, inlets, downspouts, beds = [], wet, sky }: StreetRunoffParams): StreetRunoff {
  const state = createRunoff({
    x0: frame.x0,
    x1: frame.x1,
    halfRoad: frame.halfRoad,
    sidewalk: frame.sidewalk,
    inlets: inlets.map((at, index) => ({ id: `inlet:${index}`, x: at[0], side: sideOf(frame, at[1]) })),
    downspouts: downspouts.map((spout, index) => ({ id: `spout:${index}`, x: spout.at[0], side: sideOf(frame, spout.at[1]), area: spout.area })),
    beds: beds.map((bed, index) => ({ id: `bed:${index}`, x0: bed[0], x1: bed[2], side: sideOf(frame, (bed[1] + bed[3]) / 2), depth: bed[3] - bed[1] })),
  })
  const kerbA = frame.axisZ - frame.halfRoad
  const kerbB = frame.axisZ + frame.halfRoad
  const drawn = drawRunoff(THREE, state, {
    x0: frame.x0,
    gutterZ: [kerbA + 0.2, kerbB - 0.2],
    sidewalkZ: [[kerbA - frame.sidewalk, kerbA], [kerbB, kerbB + frame.sidewalk]],
    road: [frame.x0, kerbA, frame.x1, kerbB],
    ...(frame.roadLevel ? { roadLevel: frame.roadLevel } : {}),
    beds,
    inlets,
    downspouts: downspouts.map((spout) => spout.at),
  })
  scene.add(drawn.root)
  let clock = 0
  let since = 0
  return {
    state,
    drawn,
    step(dt, rainMmPerHour, groundWetness = 0, daylight = 1) {
      if (wet) wet.value = groundWetness
      if (sky) sky.value = Math.max(0.12, daylight)
      clock += dt
      since += dt
      state.step(dt, rainMmPerHour)
      drawn.animate(clock, rainMmPerHour, daylight)
      if (since >= DRAW_EVERY) {
        since = 0
        drawn.update(groundWetness)
      }
    },
    dispose: () => (drawn.dispose(), state.reset()),
  }
}

/** Builds a model of the fleet by id (`game-vehicles-three`): the composer never imports the fleet, the host lends it. */
export type ParkedVehicles = { build(ref: string, options: { quality: 'lite'; seed: number }): { readonly group: THREE_NS.Object3D } }

export type StreetParkingParams = {
  readonly THREE: Three
  readonly scene: THREE_NS.Object3D
  readonly frame: StreetFrame
  readonly inlets: readonly Point[]
  readonly hydrants?: readonly Point[]
  /** The lowered kerbs: where a lot's vehicle gate opens on the street (x0 to x1, and the side of the kerb). */
  readonly driveways: readonly { readonly x0: number; readonly x1: number; readonly side: 0 | 1 }[]
  /** x of the crossing streets. */
  readonly corners?: readonly number[]
  readonly vehicles?: ParkedVehicles
  /** The models parked, by weight (`parkedMixOf` of the fleet by the kind of district). */
  readonly mix?: readonly ParkedChoice[]
  readonly share?: number
  readonly seed: number | string
}

export type StreetParking = {
  readonly bays: readonly ParkingBay[]
  readonly violations: readonly ParkingViolation[]
  readonly obstacles: KerbObstacles
  readonly cars: readonly ParkedCar[]
  readonly drawn: DrawnParking
  /** The group of the parked cars; absent without vehicles. */
  readonly carsRoot?: THREE_NS.Object3D
  dispose(): void
}

/** The parking of one street: bays marked where the rules allow along both kerbs, cars standing in some bays (the same for the same seed). */
export function createStreetParking({ THREE, scene, frame, inlets, hydrants = [], driveways, corners = [], vehicles, mix = [], share = 0.5, seed }: StreetParkingParams): StreetParking {
  const obstacles: KerbObstacles = {
    x0: frame.x0,
    x1: frame.x1,
    inlets: inlets.map((at) => ({ x: at[0], side: sideOf(frame, at[1]) })),
    hydrants: hydrants.map((at) => ({ x: at[0], side: sideOf(frame, at[1]) })),
    driveways,
    crossings: [],
    corners,
  }
  const bays = ([0, 1] as const).flatMap((side) => planBays(obstacles, side))
  const drawn = drawParking(THREE, { bays, kerbZ: [frame.axisZ - frame.halfRoad, frame.axisZ + frame.halfRoad], ...(frame.gutter ? { gutter: frame.gutter } : {}) })
  drawn.root.position.y = frame.roadLevel ?? 0
  scene.add(drawn.root)
  const cars = vehicles ? parkedCarsOf({ bays, seed, share, refs: mix }) : []
  let carsRoot: THREE_NS.Object3D | undefined
  if (vehicles && cars.length > 0) {
    carsRoot = new THREE.Group()
    carsRoot.name = 'street:parked'
    cars.forEach((car, index) => {
      const bay = bays.find((entry) => entry.id === car.bay)!
      const vehicle = vehicles.build(car.ref, { quality: 'lite', seed: index + 1 })
      const [x, z] = drawn.centreOf(bay)
      vehicle.group.position.set(x + car.along, frame.roadLevel ?? 0, z)
      // a bike stands across the kerb, rear wheel to it, facing the road; a car stands along it
      if (bayKindOf(bay) === 'moto') vehicle.group.rotation.y = (bay.side === 0 ? 0 : Math.PI) + car.yaw
      else vehicle.group.rotation.y = (bay.side === 0 ? -Math.PI / 2 : Math.PI / 2) + car.yaw
      carsRoot!.add(vehicle.group)
    })
    scene.add(carsRoot)
  }
  return {
    bays,
    violations: [...validateBays(bays, obstacles), ...validateParked(cars, bays)],
    obstacles,
    cars,
    drawn,
    ...(carsRoot ? { carsRoot } : {}),
    dispose() {
      drawn.dispose()
      carsRoot?.traverse((object) => (object as THREE_NS.Mesh).geometry?.dispose?.())
      carsRoot?.removeFromParent()
    },
  }
}
