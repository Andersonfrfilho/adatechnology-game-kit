import type * as THREE_NS from 'three'

import type { CityPlanInput } from '@adatechnology/game-urban'
import { createRunoff } from '@adatechnology/game-urban/networks'
import type { GeneratedNetworks, RunoffState } from '@adatechnology/game-urban/networks'
import { TERRAIN_SKY, TERRAIN_WET } from '@adatechnology/game-terrain-three'
import { drawRunoff } from '@adatechnology/game-urban-three'
import type { DrawnRunoff } from '@adatechnology/game-urban-three'

import { SIDEWALK_WIDTH } from '../ground'
import type { DistrictSewers } from './networks'

/** The roof a house sends to its downspout, square metres (the plan's own footprint is not read here). */
const ROOF_AREA = 70
/** How far past a kerb an inlet or a downspout still belongs to that street, metres. */
const KERB_REACH = 1.5
/** The runoff is drawn this often, seconds. */
const DRAW_EVERY = 0.1

export type DistrictRunoff = {
  /** The rain on each straight east-west street: where it falls, runs and goes. */
  readonly streets: readonly { readonly id: string; readonly state: RunoffState; readonly drawn: DrawnRunoff }[]
  /** Runs the rain of this step (mm/h) over every street; draws the result every tenth of a second. */
  step(dt: number, rainMmPerHour: number, groundWetness?: number, daylight?: number): void
  /** A broken storm gallery stops every inlet from taking water. */
  setGalleryBroken(isBroken: boolean): void
  reset(): void
  dispose(): void
}

/**
 * The rain on the streets of the district (`createRunoff`): for each straight street running along x, the gutters of both kerbs run to the inlets the sewers drew (`drawNetworkSurface`), each house's
 * downspout discharges at its storm outlet, the sidewalks fall to the kerb. The weather's rain (mm/h) drives it; nothing falls while it is dry.
 */
export function createDistrictRunoff({ THREE, plan, generated, sewers, scene }: { readonly THREE: typeof THREE_NS; readonly plan: CityPlanInput; readonly generated: GeneratedNetworks; readonly sewers: DistrictSewers; readonly scene: THREE_NS.Object3D }): DistrictRunoff {
  const inletPieces = sewers.surface.pieces.filter((piece) => piece.kind === 'inlet_grate')
  const storm = generated.connections.filter((connection) => connection.network === 'storm')
  const streets = (plan.lines ?? []).filter((line) => line.kind === 'street' || line.kind === 'avenue').flatMap((line) =>
    line.points.slice(1).flatMap((to, index) => {
      const from = line.points[index]!
      if (Math.abs(to[1] - from[1]) > 1e-6) return []
      const axis = from[1]
      const [x0, x1] = [Math.min(from[0], to[0]), Math.max(from[0], to[0])]
      const half = line.width / 2
      const belongs = (x: number, z: number): boolean => x >= x0 && x <= x1 && Math.abs(Math.abs(z - axis) - half) <= SIDEWALK_WIDTH + KERB_REACH
      const sideOf = (z: number): 0 | 1 => (z < axis ? 0 : 1)
      const inlets = inletPieces.filter((piece) => belongs(piece.at[0], piece.at[2])).map((piece, n) => ({ id: `${piece.id}:${n}`, x: piece.at[0], z: piece.at[2], side: sideOf(piece.at[2]) }))
      if (inlets.length === 0) return []
      const downspouts = storm.filter((connection) => belongs(connection.at[0], connection.at[2])).map((connection) => ({ id: `${connection.lot}:storm`, x: connection.at[0], side: sideOf(connection.at[2]), area: ROOF_AREA }))
      const state = createRunoff({ x0, x1, halfRoad: half, sidewalk: SIDEWALK_WIDTH, inlets, downspouts, beds: [] })
      const drawn = drawRunoff(THREE, state, {
        x0,
        gutterZ: [axis - half + 0.2, axis + half - 0.2],
        sidewalkZ: [[axis - half - SIDEWALK_WIDTH, axis - half], [axis + half, axis + half + SIDEWALK_WIDTH]],
        road: [x0, axis - half, x1, axis + half],
        beds: [],
        inlets: inlets.map((inlet) => [inlet.x, inlet.z] as const),
        downspouts: storm.filter((connection) => belongs(connection.at[0], connection.at[2])).map((connection) => [connection.at[0], connection.at[2]] as const),
      })
      scene.add(drawn.root)
      return [{ id: `${line.id}:${index}`, state, drawn }]
    }),
  )
  let since = 0
  let clock = 0
  return {
    streets,
    step(dt, rainMmPerHour, groundWetness = 0, daylight = 1) {
      TERRAIN_WET.value = groundWetness
      TERRAIN_SKY.value = Math.max(0.12, daylight)
      clock += dt
      since += dt
      const draw = since >= DRAW_EVERY
      if (draw) since = 0
      for (const street of streets) {
        street.state.step(dt, rainMmPerHour)
        street.drawn.animate(clock)
        if (draw) street.drawn.update(groundWetness)
      }
    },
    setGalleryBroken(isBroken) {
      for (const street of streets) street.state.isGalleryBroken = isBroken
    },
    reset() {
      for (const street of streets) street.state.reset()
    },
    dispose() {
      for (const street of streets) street.drawn.dispose()
    },
  }
}
