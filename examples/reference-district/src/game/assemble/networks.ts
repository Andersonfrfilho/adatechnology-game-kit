import type * as THREE_NS from 'three'

import { connectionsInWorld } from '@adatechnology/game-floorplan-structure'
import type { KitWorld } from '@adatechnology/game-kit-defaults/world'
import type { LightBudget } from '@adatechnology/game-render-three'
import type { CityPlanInput, LampShares, PlanRect, UrbanKit } from '@adatechnology/game-urban'
import { createStreetSewers, createUrbanThree } from '@adatechnology/game-urban-three'
import type { DrawnNetworks, StreetSewers } from '@adatechnology/game-urban-three'
import { generateNetworks, validateNetworks } from '@adatechnology/game-urban/networks'
import type { Breach, Crater, GeneratedNetworks, PowerModes } from '@adatechnology/game-urban/networks'

import { SIDEWALK_WIDTH } from '../ground'
import type { Site } from '../site'
import type { PlannedLot } from './houses'

export type NetworksParams = {
  readonly plan: CityPlanInput
  readonly site: Site
  /** The planned houses (`planLots`, `street: 'network'`): each declares where it takes every network. */
  readonly lots: readonly PlannedLot[]
  /** Ground no pole may stand on: the doors, gates and entrance posts of the planned houses (`keepOutOf`). */
  readonly avoid: readonly PlanRect[]
  /** On poles or underground, per street (`PowerModes`): default overhead everywhere. */
  readonly power?: PowerModes
}

/** The downtown of the reference district with its power underground (`?energia=enterrada`): the periphery keeps its poles. */
export const DOWNTOWN_UNDERGROUND: PowerModes = { districts: { downtown_edge: 'underground' } }

/** Whether a lot stands on a street whose power runs underground: its middle in a district the modes put underground. */
export function isUndergroundLot({ plan, power, rect }: { readonly plan: CityPlanInput; readonly power: PowerModes | undefined; readonly rect: PlanRect }): boolean {
  const [x, z] = [(rect[0] + rect[2]) / 2, (rect[1] + rect[3]) / 2]
  const holder = [...(plan.districts ?? [])].reverse().find((district) => x >= district.rect[0] && x <= district.rect[2] && z >= district.rect[1] && z <= district.rect[3])
  return holder !== undefined && (power?.districts?.[holder.id] ?? power?.districts?.[holder.kind] ?? power?.default) === 'underground'
}

/**
 * The utility networks of the district as data (power, street lights, telecom, sewer, drainage, water), laid by `game-urban` from the plan's
 * streets and the site's lots and checked by its validator: every violation (and every warning of the generator) is logged with the id of
 * its node or edge and the district keeps loading; the example's test fails on any of them. Every house declares its own points
 * (`connectionsInWorld`: the anchor on its meter post, the inspection box, the downspout carried out to the kerb, the water meter); the drawing comes in T2.8d.
 */
export function buildNetworks({ plan, site, lots, avoid, power }: NetworksParams): GeneratedNetworks {
  const connections = lots.flatMap(({ lot, plan: house, placement }) => connectionsInWorld({ plan: house, lot: lot.id, placement, kerb: SIDEWALK_WIDTH }))
  const generated = generateNetworks({ plan, lots: site.lots, seed: site.seed, avoid, connections, ...(power === undefined ? {} : { power }) })
  const violations = validateNetworks(generated.networks, { connections: generated.connections, surfaceAt: generated.surfaceAt, frontages: generated.frontages, undergroundAt: generated.undergroundAt })
  if (violations.length > 0) console.error(`the networks of "${plan.id}" break ${violations.length} rule(s)`, violations)
  if (generated.warnings.length > 0) console.error(`the networks of "${plan.id}" were laid with ${generated.warnings.length} warning(s)`, generated.warnings)
  return generated
}

/** The camera moves this far (metres) before the networks' level of detail is looked at again. */
const REFOCUS_DISTANCE = 10

export type DrawNetworksParams = {
  readonly THREE: typeof THREE_NS
  readonly urban: UrbanKit
  readonly generated: GeneratedNetworks
  readonly lights: LightBudget
  readonly isNight: boolean
  /** At night, the share of lamps that work and the share that flicker (the rest are burnt out). Default every lamp works. */
  readonly lamps?: LampShares
}

export type DistrictNetworks = {
  readonly drawn: DrawnNetworks
  /** Each frame: the failing lamps blink, and the near spans follow the camera once it has moved `REFOCUS_DISTANCE`. */
  update(time: number, focus: { readonly x: number; readonly z: number }): void
}

/**
 * The aerial networks drawn by `game-urban-three` (`drawNetworks`): the poles the network stands, their hardware, the conductors and the drops,
 * the lamps of its light nodes lit at night by their state through the world's light budget. The poles of the street are the network's: the scene draws no other.
 */
export function drawDistrictNetworks({ THREE, urban, generated, lights, isNight, lamps }: DrawNetworksParams): DistrictNetworks {
  const drawn = createUrbanThree(THREE, { lights, physicalLights: true, flickerLenses: true }).drawNetworks(generated.networks, {
    isNight,
    surfaceAt: generated.surfaceAt,
    poles: urban.poles,
    ...(lamps === undefined ? {} : { lamps }),
  })
  let focus: { x: number; z: number } | undefined
  return {
    drawn,
    update(time, at) {
      drawn.animate(time)
      if (focus && Math.hypot(at.x - focus.x, at.z - focus.z) < REFOCUS_DISTANCE) return
      focus = { x: at.x, z: at.z }
      drawn.setFocus(at.x, at.z)
    },
  }
}

export type BreachListener = (breach: Breach, crater: Crater) => void

export type DistrictSewers = StreetSewers

/**
 * The sewer, the drainage and the water where they meet the ground (`createStreetSewers` of game-urban-three), answering each blow that digs the district's ground (`world.ground.on('blow')`): a pipe the bowl got
 * down to breaks, a cover inside it is thrown off, and the listeners are told.
 */
export function drawDistrictSewers({ THREE, generated, world }: { readonly THREE: typeof THREE_NS; readonly generated: GeneratedNetworks; readonly world: KitWorld }): DistrictSewers {
  return createStreetSewers({ THREE, generated, onBlow: (handler) => world.ground.on('blow', handler) })
}
