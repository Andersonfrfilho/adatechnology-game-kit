// The street of the houses the floorplan area lays (`?street=1`): pure planning, no three.js. The houses stand in a row facing +z; the street runs along x in front of them, a sidewalk between its kerb
// and every lot's front edge; the networks are laid by game-urban for what each house declares (`connectionsInWorld`).
import type { UtilityConnection } from '@adatechnology/game-contracts'
import type { FloorplanResult } from '@adatechnology/game-floorplan'
import { PUBLIC_SIDEWALK } from '@adatechnology/game-floorplan-three'
import { connectionsInWorld } from '@adatechnology/game-floorplan-structure'
import type { CityPlanInput, PlanRect } from '@adatechnology/game-urban'
import { generateNetworks, validateNetworks } from '@adatechnology/game-urban/networks'
import type { GeneratedNetworks, NetworkViolation } from '@adatechnology/game-urban/networks'

export const STREET = { width: 10, sidewalk: PUBLIC_SIDEWALK, reach: 45 } as const
/** The planting strip (canteiro) on the sidewalk: its width, how far the kerb stands off the road's edge, how often a bed comes and how long it is. */
export const PLANTING_BED = { width: 0.8, offset: 0.15, every: 10, length: 3, clear: 2.2, kerb: 0.12 } as const

export type StreetHouse = {
  readonly plan: FloorplanResult
  /** The house group's place: the plan's origin, the group turned half a circle. */
  readonly x: number
  readonly z: number
}

export type StreetLot = { readonly id: string; readonly house: StreetHouse; readonly rect: readonly [number, number, number, number]; readonly connections: readonly UtilityConnection[] }

export type StreetPlan = {
  readonly lots: readonly StreetLot[]
  /** z of the street's axis; the road runs from `axisZ - width / 2` to `axisZ + width / 2`. */
  readonly axisZ: number
  readonly xRange: readonly [number, number]
  readonly generated: GeneratedNetworks
  readonly violations: readonly NetworkViolation[]
  /** Where the planting beds go (world rects), clear of the poles, the inlets and the gates. */
  readonly beds: readonly PlanRect[]
}

/** A house's lot in the world: the plan's rect turned half a circle about the group's origin. Undefined for a plan with no lot. */
function lotRectOf(house: StreetHouse): readonly [number, number, number, number] | undefined {
  const rect = house.plan.lot?.rect
  return rect ? [house.x - rect[2], house.z - rect[3], house.x - rect[0], house.z - rect[1]] : undefined
}

/** Lays the street in front of the houses that have a lot and the networks for what they declare; undefined when no house has one. */
export function planStreet({ houses, seed }: { readonly houses: readonly StreetHouse[]; readonly seed: number }): StreetPlan | undefined {
  const lots = houses.flatMap((house, index): StreetLot[] => {
    const rect = lotRectOf(house)
    if (!rect) return []
    const id = `street_lot_${index}`
    return [{ id, house, rect, connections: connectionsInWorld({ plan: house.plan, lot: id, placement: { x: house.x, z: house.z, ry: Math.PI }, kerb: STREET.sidewalk }) }]
  })
  if (lots.length === 0) return undefined
  const frontZ = Math.max(...lots.map((lot) => lot.rect[3]))
  const axisZ = frontZ + STREET.sidewalk + STREET.width / 2
  const xRange = [Math.min(...lots.map((lot) => lot.rect[0])) - 12, Math.max(...lots.map((lot) => lot.rect[2])) + 12] as const
  const centre = (xRange[0] + xRange[1]) / 2
  const half = Math.max(STREET.reach, (xRange[1] - xRange[0]) / 2 + 8)
  const city: CityPlanInput = {
    id: 'floorplan_street',
    scale: 'town',
    size: [400, 400],
    districts: [{ id: 'periphery', kind: 'residential_popular', rect: [centre - 150, axisZ - 150, centre + 150, axisZ + 150] }],
    lines: [{ id: 'main_street', kind: 'street', width: STREET.width, points: [[centre - half, axisZ], [centre + half, axisZ]] }],
  }
  const connections = lots.flatMap((lot) => lot.connections)
  const kerbZ = axisZ - STREET.width / 2
  const avoid = connections.filter((connection) => connection.network === 'power').map((connection): PlanRect => [connection.at[0] - 1.5, kerbZ - STREET.sidewalk, connection.at[0] + 1.5, kerbZ])
  const generated = generateNetworks({ plan: city, lots: lots.map((lot) => ({ id: lot.id, rect: lot.rect })), seed, connections, avoid })
  const violations = validateNetworks(generated.networks, { connections: generated.connections, surfaceAt: generated.surfaceAt, frontages: generated.frontages })
  return { lots, axisZ, xRange: [centre - half, centre + half], generated, violations, beds: bedsOf({ generated, axisZ, lots, from: centre - half, to: centre + half }) }
}

/** Planting beds along both edges of the road, one every `every` metres, none near a pole, an inlet or a house's own connection. */
function bedsOf({ generated, axisZ, lots, from, to }: { readonly generated: GeneratedNetworks; readonly axisZ: number; readonly lots: readonly StreetLot[]; readonly from: number; readonly to: number }): PlanRect[] {
  const { width, offset, every, length, clear } = PLANTING_BED
  const sides = [
    { edge: axisZ - STREET.width / 2, toward: -1 },
    { edge: axisZ + STREET.width / 2, toward: 1 },
  ] as const
  const beds: PlanRect[] = []
  for (const { edge, toward } of sides) {
    const nearby = [...generated.networks.nodes.filter((node) => Math.abs(node.at[2] - edge) < STREET.sidewalk + 1).map((node) => node.at[0]), ...(toward < 0 ? lots.flatMap((lot) => lot.connections.map((connection) => connection.at[0])) : [])]
    for (let x = Math.ceil(from / every) * every; x < to; x += every) {
      if (nearby.some((other) => Math.abs(other - x) < clear + length / 2)) continue
      const near = edge + toward * offset
      const far = near + toward * width
      beds.push([x - length / 2, Math.min(near, far), x + length / 2, Math.max(near, far)])
    }
  }
  return beds
}
