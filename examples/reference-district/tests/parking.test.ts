import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { surfacePiecesOf } from '@adatechnology/game-urban/networks'

import { planLots } from '../src/game/assemble/houses'
import { buildNetworks } from '../src/game/assemble/networks'
import { createDistrictParking } from '../src/game/assemble/parking'
import { POLE_MIN_GAP } from '../src/game/roads'
import { keepOutOf } from '../src/game/service'
import { plan, site } from './helpers'

const lots = planLots(site)
const generated = buildNetworks({ plan, site, lots, avoid: keepOutOf(lots, POLE_MIN_GAP) })
const sewers = { surface: { pieces: surfacePiecesOf(generated.networks) } } as never
const stub = { build: () => ({ group: new THREE.Group() }) }
const parking = createDistrictParking({ THREE, plan, lots, sewers, scene: new THREE.Group(), seed: site.seed, vehicles: stub })

describe('the parking of the streets of the district', () => {
  it('marks bays of 5.0 m along the streets and breaks none of the rules', () => {
    expect(parking.streets.length).toBeGreaterThan(0)
    for (const street of parking.streets) {
      expect(street.bays.length, street.id).toBeGreaterThan(0)
      expect(street.violations, street.id).toEqual([])
      for (const bay of street.bays) expect(bay.x1 - bay.x0).toBeCloseTo(5, 9)
    }
  })

  it('leaves no bay across the driveway of a lot and parks the same cars for the same site', () => {
    for (const street of parking.streets) {
      for (const way of street.obstacles.driveways) expect(street.bays.some((bay) => bay.side === way.side && bay.x0 < way.x1 && bay.x1 > way.x0)).toBe(false)
    }
    const again = createDistrictParking({ THREE, plan, lots, sewers, scene: new THREE.Group(), seed: site.seed, vehicles: stub })
    expect(again.streets.map((street) => street.cars)).toEqual(parking.streets.map((street) => street.cars))
    again.dispose()
  })
})
