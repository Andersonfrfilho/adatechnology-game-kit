import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createStreetParking } from '@adatechnology/game-urban-three'

import { planLots } from '../src/game/assemble/houses'
import { buildNetworks } from '../src/game/assemble/networks'
import { streetSpecsOf } from '../src/game/assemble/street-specs'
import { POLE_MIN_GAP } from '../src/game/roads'
import { keepOutOf } from '../src/game/service'
import { plan, site } from './helpers'

const lots = planLots(site)
const generated = buildNetworks({ plan, site, lots, avoid: keepOutOf(lots, POLE_MIN_GAP) })
const specs = streetSpecsOf({ plan, generated, lots })
const stub = { build: () => ({ group: new THREE.Group() }) }
const parkingOf = (seed: string) => specs.map((spec) => createStreetParking({ THREE, scene: new THREE.Group(), frame: spec.frame, inlets: spec.inlets, hydrants: spec.hydrants ?? [], driveways: spec.driveways ?? [], corners: spec.corners ?? [], vehicles: stub, mix: [{ ref: 'a', weight: 2 }, { ref: 'b', weight: 1 }], seed: `${seed}|${spec.id}` }))

describe('the parking of the streets of the district', () => {
  it('marks bays of 5.0 m along the streets and breaks none of the rules', () => {
    const parking = parkingOf('site')
    expect(parking.length).toBeGreaterThan(0)
    for (const street of parking) {
      expect(street.bays.length).toBeGreaterThan(0)
      expect(street.violations).toEqual([])
      for (const bay of street.bays.filter((entry) => entry.kind !== 'moto')) expect(bay.x1 - bay.x0).toBeCloseTo(5, 9)
    }
  })

  it('leaves no bay across the driveway of a lot and parks the same cars for the same site', () => {
    const parking = parkingOf('site')
    for (const street of parking) for (const way of street.obstacles.driveways) expect(street.bays.some((bay) => bay.side === way.side && bay.x0 < way.x1 && bay.x1 > way.x0)).toBe(false)
    expect(parkingOf('site').map((street) => street.cars)).toEqual(parking.map((street) => street.cars))
  })
})
