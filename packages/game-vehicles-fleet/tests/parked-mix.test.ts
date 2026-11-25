import { describe, expect, it } from 'vitest'

import { PARKED_MIXES, fleetVehicleIds, parkedMixOf } from '../src'

const SERVICE = /police|ambulance|bus|truck|helicopter|tank|apc|armored|jet|plane|boat|tractor|monster|troop/

describe('the cars parked in the street', () => {
  it('are models of the fleet, ordinary ones: never a police, rescue, military or heavy vehicle', () => {
    for (const [kind, mix] of Object.entries(PARKED_MIXES)) {
      expect(mix.length, kind).toBeGreaterThan(8)
      for (const { ref, weight } of mix) {
        expect(fleetVehicleIds as readonly string[], ref).toContain(ref)
        expect(SERVICE.test(ref), ref).toBe(false)
        expect(weight).toBeGreaterThan(0)
      }
    }
  })

  it('mix hatches, sedans, pickups and SUVs, with a motorcycle now and then, by the kind of district', () => {
    const popular = parkedMixOf('residential_popular').map((model) => model.ref)
    const centre = parkedMixOf('mixed').map((model) => model.ref)
    for (const mix of [popular, centre]) expect(mix.some((ref) => /hatch/.test(ref)) && mix.some((ref) => /sedan/.test(ref)) && mix.some((ref) => /pickup|suv/.test(ref)) && mix.some((ref) => /motorcycle|bike|scooter/.test(ref))).toBe(true)
    expect(popular).not.toEqual(centre)
    expect(parkedMixOf('church')).toEqual(parkedMixOf('mixed'))
    expect(parkedMixOf(undefined)).toEqual(parkedMixOf('mixed'))
  })
})
