import type { CityPlanInput } from '@adatechnology/game-urban'
import { surfacePiecesOf } from '@adatechnology/game-urban/networks'
import type { GeneratedNetworks } from '@adatechnology/game-urban/networks'
import type { StreetSpec } from '@adatechnology/game-kit-defaults/world'

import { SIDEWALK_WIDTH } from '../ground'
import type { PlannedLot } from './houses'

/** The roof a house sends to its downspout, square metres (the plan's own footprint is not read here). */
const ROOF_AREA = 70
/** How far past a kerb an inlet, a hydrant or a downspout still belongs to that street, metres. */
const KERB_REACH = 1.5

/**
 * What the district tells the preset about each of its straight streets along x: where the inlets and hydrants of the networks are, where each house's downspout discharges, where its vehicle gate opens (the
 * lowered kerb), the crossing streets (the corners) and the kind of district. The page reads its plan into this; `attachStreet` (game-kit-defaults) does the rest.
 */
export function streetSpecsOf({ plan, generated, lots }: { readonly plan: CityPlanInput; readonly generated: GeneratedNetworks; readonly lots: readonly PlannedLot[] }): StreetSpec[] {
  const pieces = surfacePiecesOf(generated.networks)
  const storm = generated.connections.filter((connection) => connection.network === 'storm')
  const gates = lots.flatMap(({ plan: house, placement }) =>
    (house.lot?.gates ?? []).filter((gate) => gate.type !== 'pedestrian' && gate.side === 'front').map((gate) => ({
      x: placement.x + gate.u * Math.cos(placement.ry) + gate.v * Math.sin(placement.ry),
      z: placement.z - gate.u * Math.sin(placement.ry) + gate.v * Math.cos(placement.ry),
      width: gate.width,
    })),
  )
  const lines = (plan.lines ?? []).filter((line) => line.kind === 'street' || line.kind === 'avenue')
  return lines.flatMap((line) =>
    line.points.slice(1).flatMap((to, index): StreetSpec[] => {
      const from = line.points[index]!
      if (Math.abs(to[1] - from[1]) > 1e-6) return []
      const axis = from[1]
      const half = line.width / 2
      const [x0, x1] = [Math.min(from[0], to[0]), Math.max(from[0], to[0])]
      const belongs = (x: number, z: number): boolean => x >= x0 && x <= x1 && Math.abs(Math.abs(z - axis) - half) <= SIDEWALK_WIDTH + KERB_REACH
      const pointsOf = (kind: string): (readonly [number, number])[] => pieces.filter((piece) => piece.kind === kind && belongs(piece.at[0], piece.at[2])).map((piece) => [piece.at[0], piece.at[2]] as const)
      const inlets = pointsOf('inlet_grate')
      if (inlets.length === 0) return []
      return [{
        id: `${line.id}:${index}`,
        frame: { x0, x1, axisZ: axis, halfRoad: half, sidewalk: SIDEWALK_WIDTH },
        inlets,
        hydrants: pointsOf('hydrant'),
        driveways: gates.filter((gate) => Math.abs(Math.abs(gate.z - axis) - half) <= SIDEWALK_WIDTH + 4 && gate.x >= x0 && gate.x <= x1).map((gate) => ({ x0: gate.x - gate.width / 2, x1: gate.x + gate.width / 2, side: gate.z < axis ? 0 : (1 as 0 | 1) })),
        corners: lines.filter((other) => other.id !== line.id).flatMap((other) => other.points.slice(1).flatMap((end, k) => (Math.abs(end[0] - other.points[k]![0]) < 1e-6 && Math.min(end[1], other.points[k]![1]) <= axis && Math.max(end[1], other.points[k]![1]) >= axis ? [end[0]] : []))),
        downspouts: storm.filter((connection) => belongs(connection.at[0], connection.at[2])).map((connection) => ({ at: [connection.at[0], connection.at[2]] as const, area: ROOF_AREA })),
        districtKind: (plan.districts ?? []).find((district) => axis >= district.rect[1] && axis <= district.rect[3])?.kind,
      }]
    }),
  )
}
