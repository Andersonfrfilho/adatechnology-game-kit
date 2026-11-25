import type * as THREE_NS from 'three'

import { defaultVehicleFleet } from '@adatechnology/game-kit-defaults'
import type { CityPlanInput } from '@adatechnology/game-urban'
import { parkedCarsOf, planBays, validateBays } from '@adatechnology/game-urban/networks'
import type { KerbObstacles, ParkedCar, ParkingBay, ParkingViolation } from '@adatechnology/game-urban/networks'
import { drawParking } from '@adatechnology/game-urban-three'
import type { DrawnParking } from '@adatechnology/game-urban-three'
import { createVehicleKit } from '@adatechnology/game-vehicles'
import { installFleet, parkedMixOf } from '@adatechnology/game-vehicles-fleet'
import { createVehiclesThree } from '@adatechnology/game-vehicles-three'

import { SIDEWALK_WIDTH } from '../ground'
import type { PlannedLot } from './houses'
import type { DistrictSewers } from './networks'

/** The share of bays that hold a car; the models are the fleet's ordinary cars, mixed by the kind of the district the street lies in. */
const PARKED_SHARE = 0.5

/** Builds a model of the fleet by id (the district's own: `game-vehicles-three`, the lite build); a test hands in a stub. */
export type ParkedVehicles = { build(ref: string, options: { quality: 'lite'; seed: number }): { readonly group: THREE_NS.Object3D } }

const fleetVehicles = (THREE: typeof THREE_NS): ParkedVehicles => {
  const kit = createVehicleKit({ THREE, locale: 'pt-BR' })
  installFleet(kit)
  return createVehiclesThree(THREE, { kit, fleet: defaultVehicleFleet() })
}

export type DistrictParking = {
  readonly streets: readonly { readonly id: string; readonly bays: readonly ParkingBay[]; readonly violations: readonly ParkingViolation[]; readonly obstacles: KerbObstacles; readonly cars: readonly ParkedCar[]; readonly drawn: DrawnParking }[]
  dispose(): void
}

/**
 * The parking of the district: on each straight east-west street the marked bays along both kerbs (5.0 x 2.2 m) where the rules allow, none in front of an inlet, a hydrant, a driveway or near a corner, a
 * ramp at the lowered kerb of every lot's vehicle gate, and cars of the fleet in some bays (the same for the same site).
 */
export function createDistrictParking({ THREE, plan, lots, sewers, scene, seed, vehicles = fleetVehicles(THREE) }: { readonly vehicles?: ParkedVehicles; readonly THREE: typeof THREE_NS; readonly plan: CityPlanInput; readonly lots: readonly PlannedLot[]; readonly sewers: DistrictSewers; readonly scene: THREE_NS.Object3D; readonly seed: number }): DistrictParking {
  const roots: THREE_NS.Object3D[] = []
  const gates = lots.flatMap(({ plan: house, placement }) =>
    (house.lot?.gates ?? []).filter((gate) => gate.type !== 'pedestrian' && gate.side === 'front').map((gate) => ({
      x: placement.x + gate.u * Math.cos(placement.ry) + gate.v * Math.sin(placement.ry),
      z: placement.z - gate.u * Math.sin(placement.ry) + gate.v * Math.cos(placement.ry),
      width: gate.width,
    })),
  )
  const pieces = sewers.surface.pieces
  const streets = (plan.lines ?? []).filter((line) => line.kind === 'street' || line.kind === 'avenue').flatMap((line) =>
    line.points.slice(1).flatMap((to, index) => {
      const from = line.points[index]!
      if (Math.abs(to[1] - from[1]) > 1e-6) return []
      const axis = from[1]
      const half = line.width / 2
      const [x0, x1] = [Math.min(from[0], to[0]), Math.max(from[0], to[0])]
      const sideOf = (z: number): 0 | 1 => (z < axis ? 0 : 1)
      const onStreet = (x: number, z: number): boolean => x >= x0 && x <= x1 && Math.abs(Math.abs(z - axis) - half) <= SIDEWALK_WIDTH + 1.5
      const obstacles: KerbObstacles = {
        x0,
        x1,
        inlets: pieces.filter((piece) => piece.kind === 'inlet_grate' && onStreet(piece.at[0], piece.at[2])).map((piece) => ({ x: piece.at[0], side: sideOf(piece.at[2]) })),
        hydrants: pieces.filter((piece) => piece.kind === 'hydrant' && onStreet(piece.at[0], piece.at[2])).map((piece) => ({ x: piece.at[0], side: sideOf(piece.at[2]) })),
        driveways: gates.filter((gate) => Math.abs(Math.abs(gate.z - axis) - half) <= SIDEWALK_WIDTH + 4 && gate.x >= x0 && gate.x <= x1).map((gate) => ({ x0: gate.x - gate.width / 2, x1: gate.x + gate.width / 2, side: sideOf(gate.z) })),
        crossings: [],
        corners: (plan.lines ?? []).filter((other) => other.id !== line.id && (other.kind === 'street' || other.kind === 'avenue')).flatMap((other) => other.points.slice(1).flatMap((end, k) => (Math.abs(end[0] - other.points[k]![0]) < 1e-6 && Math.min(end[1], other.points[k]![1]) <= axis && Math.max(end[1], other.points[k]![1]) >= axis ? [end[0]] : []))),
      }
      const bays = ([0, 1] as const).flatMap((side) => planBays(obstacles, side))
      if (bays.length === 0) return []
      const drawn = drawParking(THREE, { bays, kerbZ: [axis - half, axis + half], lowered: obstacles.driveways })
      scene.add(drawn.root)
      roots.push(drawn.root)
      const cars = parkedCarsOf({ bays, seed: `${seed}|${line.id}|${index}`, share: PARKED_SHARE, refs: parkedMixOf((plan.districts ?? []).find((district) => axis >= district.rect[1] && axis <= district.rect[3])?.kind) })
      cars.forEach((car, n) => {
        const bay = bays.find((entry) => entry.id === car.bay)!
        const vehicle = vehicles.build(car.ref, { quality: 'lite', seed: n + 1 })
        const [x, z] = drawn.centreOf(bay)
        vehicle.group.position.set(x + car.along, 0, z)
        vehicle.group.rotation.y = (bay.side === 0 ? -Math.PI / 2 : Math.PI / 2) + car.yaw
        scene.add(vehicle.group)
        roots.push(vehicle.group)
      })
      return [{ id: `${line.id}:${index}`, bays, violations: validateBays(bays, obstacles), obstacles, cars, drawn }]
    }),
  )
  return {
    streets,
    dispose() {
      for (const street of streets) street.drawn.dispose()
      for (const root of roots) root.removeFromParent()
    },
  }
}
