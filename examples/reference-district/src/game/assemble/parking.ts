import type * as THREE_NS from 'three'

import { defaultVehicleFleet } from '@adatechnology/game-kit-defaults'
import type { CityPlanInput } from '@adatechnology/game-urban'
import { createStreetParking } from '@adatechnology/game-urban-three'
import type { ParkedVehicles, StreetParking } from '@adatechnology/game-urban-three'
import { createVehicleKit } from '@adatechnology/game-vehicles'
import { installFleet, parkedMixOf } from '@adatechnology/game-vehicles-fleet'
import { createVehiclesThree } from '@adatechnology/game-vehicles-three'

import { SIDEWALK_WIDTH } from '../ground'
import type { PlannedLot } from './houses'
import type { DistrictSewers } from './networks'

/** The share of bays that hold a car; the models are the fleet's ordinary cars, mixed by the kind of the district the street lies in. */
const PARKED_SHARE = 0.5

const fleetVehicles = (THREE: typeof THREE_NS): ParkedVehicles => {
  const kit = createVehicleKit({ THREE, locale: 'pt-BR' })
  installFleet(kit)
  return createVehiclesThree(THREE, { kit, fleet: defaultVehicleFleet() })
}

export type DistrictParking = {
  readonly streets: readonly (StreetParking & { readonly id: string })[]
  dispose(): void
}

/** The parking of the district: each straight street along x is one `createStreetParking` (game-urban-three), fed with the inlets and hydrants the sewers drew and the vehicle gates of the lots. */
export function createDistrictParking({ THREE, plan, lots, sewers, scene, seed, vehicles = fleetVehicles(THREE) }: { readonly vehicles?: ParkedVehicles; readonly THREE: typeof THREE_NS; readonly plan: CityPlanInput; readonly lots: readonly PlannedLot[]; readonly sewers: DistrictSewers; readonly scene: THREE_NS.Object3D; readonly seed: number }): DistrictParking {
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
      const onStreet = (x: number, z: number): boolean => x >= x0 && x <= x1 && Math.abs(Math.abs(z - axis) - half) <= SIDEWALK_WIDTH + 1.5
      const pointsOf = (kind: string): (readonly [number, number])[] => pieces.filter((piece) => piece.kind === kind && onStreet(piece.at[0], piece.at[2])).map((piece) => [piece.at[0], piece.at[2]] as const)
      const kind = (plan.districts ?? []).find((district) => axis >= district.rect[1] && axis <= district.rect[3])?.kind
      const parking = createStreetParking({
        THREE,
        scene,
        frame: { x0, x1, axisZ: axis, halfRoad: half, sidewalk: SIDEWALK_WIDTH },
        inlets: pointsOf('inlet_grate'),
        hydrants: pointsOf('hydrant'),
        driveways: gates.filter((gate) => Math.abs(Math.abs(gate.z - axis) - half) <= SIDEWALK_WIDTH + 4 && gate.x >= x0 && gate.x <= x1).map((gate) => ({ x0: gate.x - gate.width / 2, x1: gate.x + gate.width / 2, side: gate.z < axis ? 0 : (1 as 0 | 1) })),
        corners: (plan.lines ?? []).filter((other) => other.id !== line.id && (other.kind === 'street' || other.kind === 'avenue')).flatMap((other) => other.points.slice(1).flatMap((end, k) => (Math.abs(end[0] - other.points[k]![0]) < 1e-6 && Math.min(end[1], other.points[k]![1]) <= axis && Math.max(end[1], other.points[k]![1]) >= axis ? [end[0]] : []))),
        vehicles,
        mix: parkedMixOf(kind),
        share: PARKED_SHARE,
        seed: `${seed}|${line.id}|${index}`,
      })
      return parking.bays.length === 0 ? [] : [{ id: `${line.id}:${index}`, ...parking }]
    }),
  )
  return {
    streets,
    dispose() {
      for (const street of streets) street.dispose()
    },
  }
}
