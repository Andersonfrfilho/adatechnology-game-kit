import type * as THREE_NS from 'three'

import { TERRAIN_SKY, TERRAIN_WET } from '@adatechnology/game-terrain-three'
import type { CityPlanInput } from '@adatechnology/game-urban'
import type { GeneratedNetworks, RunoffState } from '@adatechnology/game-urban/networks'
import { createStreetRunoff } from '@adatechnology/game-urban-three'
import type { DrawnRunoff, StreetRunoff } from '@adatechnology/game-urban-three'

import { SIDEWALK_WIDTH } from '../ground'
import type { DistrictSewers } from './networks'

/** The roof a house sends to its downspout, square metres (the plan's own footprint is not read here). */
const ROOF_AREA = 70
/** How far past a kerb an inlet or a downspout still belongs to that street, metres. */
const KERB_REACH = 1.5

export type DistrictRunoff = {
  /** The rain on each straight east-west street: where it falls, runs and goes. */
  readonly streets: readonly { readonly id: string; readonly state: RunoffState; readonly drawn: DrawnRunoff }[]
  /** Runs the rain of this step (mm/h) over every street, wets the ground and mirrors the daylight. */
  step(dt: number, rainMmPerHour: number, groundWetness?: number, daylight?: number): void
  /** A broken storm gallery stops every inlet from taking water. */
  setGalleryBroken(isBroken: boolean): void
  reset(): void
  dispose(): void
}

/** The rain on the streets of the district: each straight street along x is one `createStreetRunoff` (game-urban-three) fed with what the sewers drew and the houses declared. */
export function createDistrictRunoff({ THREE, plan, generated, sewers, scene }: { readonly THREE: typeof THREE_NS; readonly plan: CityPlanInput; readonly generated: GeneratedNetworks; readonly sewers: DistrictSewers; readonly scene: THREE_NS.Object3D }): DistrictRunoff {
  const inlets = sewers.surface.pieces.filter((piece) => piece.kind === 'inlet_grate')
  const storm = generated.connections.filter((connection) => connection.network === 'storm')
  const runs: (StreetRunoff & { readonly id: string })[] = (plan.lines ?? []).filter((line) => line.kind === 'street' || line.kind === 'avenue').flatMap((line) =>
    line.points.slice(1).flatMap((to, index) => {
      const from = line.points[index]!
      if (Math.abs(to[1] - from[1]) > 1e-6) return []
      const axis = from[1]
      const half = line.width / 2
      const [x0, x1] = [Math.min(from[0], to[0]), Math.max(from[0], to[0])]
      const belongs = (x: number, z: number): boolean => x >= x0 && x <= x1 && Math.abs(Math.abs(z - axis) - half) <= SIDEWALK_WIDTH + KERB_REACH
      const here = inlets.filter((piece) => belongs(piece.at[0], piece.at[2])).map((piece) => [piece.at[0], piece.at[2]] as const)
      if (here.length === 0) return []
      const spouts = storm.filter((connection) => belongs(connection.at[0], connection.at[2])).map((connection) => ({ at: [connection.at[0], connection.at[2]] as const, area: ROOF_AREA }))
      return [{ id: `${line.id}:${index}`, ...createStreetRunoff({ THREE, scene, frame: { x0, x1, axisZ: axis, halfRoad: half, sidewalk: SIDEWALK_WIDTH }, inlets: here, downspouts: spouts, wet: TERRAIN_WET, sky: TERRAIN_SKY }) }]
    }),
  )
  return {
    streets: runs,
    step(dt, rainMmPerHour, groundWetness, daylight) {
      for (const street of runs) street.step(dt, rainMmPerHour, groundWetness, daylight)
    },
    setGalleryBroken(isBroken) {
      for (const street of runs) street.state.isGalleryBroken = isBroken
    },
    reset() {
      for (const street of runs) street.state.reset()
    },
    dispose() {
      for (const street of runs) street.dispose()
    },
  }
}
