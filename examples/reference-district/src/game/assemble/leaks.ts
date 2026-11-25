import type * as THREE_NS from 'three'

import type { KitWorld } from '@adatechnology/game-kit-defaults/world'
import type { GeneratedNetworks } from '@adatechnology/game-urban/networks'
import { createStreetLeaks } from '@adatechnology/game-urban-three'
import type { StreetLeaks, StreetLeaksParams } from '@adatechnology/game-urban-three'

import type { DistrictSewers } from './networks'

export type LeaksParams = {
  readonly world: KitWorld
  readonly scene: THREE_NS.Object3D
  readonly generated: GeneratedNetworks
  readonly sewers: DistrictSewers
  /** Whether it rains now (`game-weather`): the drainage only runs then. */
  readonly isRaining: () => boolean
  readonly houses: StreetLeaksParams['houses']
  readonly lamps?: StreetLeaksParams['lamps']
}

export type DistrictLeaks = StreetLeaks

/** What a blast does to the buried networks (`createStreetLeaks` of game-urban-three), on the district's world: its fluids, its terrain, its destruction world and its drops. */
export function createDistrictLeaks({ world, scene, generated, sewers, isRaining, houses, lamps }: LeaksParams): DistrictLeaks {
  return createStreetLeaks({
    world: {
      fluids: world.liquids.fluids,
      openHole: (opening) => world.ground.terrain.open(opening),
      destruction: world.destruction,
      burst: (kind, at, direction, count, speed) => world.effects.world.burst(kind, at, direction, count, speed),
    },
    scene,
    generated,
    sewers,
    isRaining,
    houses,
    ...(lamps ? { lamps } : {}),
  })
}
