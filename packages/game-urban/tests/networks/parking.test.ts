import { describe, expect, it } from 'vitest'

import { PARKING_RULES, PARKING_VIOLATION, bayKindOf, bikeSlotsOf, parkedCarsOf, planBays, validateBays, validateParked } from '../../src/networks'
import type { KerbObstacles, ParkingBay } from '../../src/networks'

const STREET: KerbObstacles = {
  x0: 0,
  x1: 100,
  inlets: [{ x: 30.5, side: 0 }, { x: 70.5, side: 1 }],
  hydrants: [{ x: 50, side: 0 }],
  driveways: [{ x0: 10, x1: 13.6, side: 0 }],
  crossings: [{ x0: 85, x1: 88 }],
  corners: [],
}

describe('the bays along a kerb', () => {
  it('are 5.0 x 2.2 m bays, whole, and break no rule', () => {
    for (const side of [0, 1] as const) {
      const bays = planBays(STREET, side)
      expect(bays.length).toBeGreaterThan(3)
      for (const bay of bays.filter((entry) => bayKindOf(entry) === 'car')) expect(bay.x1 - bay.x0).toBeCloseTo(PARKING_RULES.bayLength, 9)
      expect(validateBays(bays, STREET)).toEqual([])
    }
    expect(PARKING_RULES.bayWidth).toBe(2.2)
  })

  it('leave no bay in front of an inlet, a hydrant, a driveway, a crossing or within 5 m of a corner', () => {
    const near = (bays: readonly ParkingBay[], x: number): boolean => bays.some((bay) => bay.x0 < x && bay.x1 > x)
    const side0 = planBays(STREET, 0)
    expect(near(side0, 30.5)).toBe(false)
    expect(near(side0, 50)).toBe(false)
    expect(near(side0, 11.5)).toBe(false)
    expect(near(planBays(STREET, 1), 70.5)).toBe(false)
    expect(near(side0, 86)).toBe(false)
    expect(near(side0, 2)).toBe(false)
    expect(near(side0, 98)).toBe(false)
    // the other kerb has its own: the inlet of side 1 does not close side 0
    expect(near(side0, 70.5)).toBe(true)
  })

  it('names the rule a forbidden bay breaks, with a stable code', () => {
    const bay = (x0: number, side: 0 | 1 = 0): ParkingBay => ({ id: `bay:${x0}`, side, x0, x1: x0 + 5 })
    const codes = (bays: readonly ParkingBay[]): string[] => validateBays(bays, STREET).map((violation) => violation.code)
    expect(codes([bay(28)])).toContain(PARKING_VIOLATION.OVER_INLET)
    expect(codes([bay(48)])).toContain(PARKING_VIOLATION.AT_HYDRANT)
    expect(codes([bay(9)])).toContain(PARKING_VIOLATION.AT_DRIVEWAY)
    expect(codes([bay(84)])).toContain(PARKING_VIOLATION.AT_CROSSING)
    expect(codes([bay(1)])).toContain(PARKING_VIOLATION.NEAR_CORNER)
    expect(codes([bay(95)])).toContain(PARKING_VIOLATION.NEAR_CORNER)
    expect(codes([{ id: 'short', side: 0, x0: 40, x1: 43 }])).toContain(PARKING_VIOLATION.BAD_SIZE)
    expect(codes([bay(-3)])).toContain(PARKING_VIOLATION.OFF_STREET)
    expect(codes([bay(61)])).toEqual([])
  })

  it('park the same cars for the same seed, and others for another', () => {
    const bays = planBays(STREET, 0)
    const params = { bays, share: 0.5, refs: ['compact_hatch', 'police_sedan'] }
    const first = parkedCarsOf({ ...params, seed: 7 })
    expect(parkedCarsOf({ ...params, seed: 7 })).toEqual(first)
    expect(first.length).toBeGreaterThan(0)
    expect(first.length).toBeLessThan(bays.length)
    expect(parkedCarsOf({ ...params, seed: 8 })).not.toEqual(first)
    expect(parkedCarsOf({ ...params, refs: [], seed: 7 })).toEqual([])
  })

  it('park a mix by weight: the heavy model most often, a light one now and then', () => {
    const bays = Array.from({ length: 400 }, (_, index): ParkingBay => ({ id: `bay:0:${index}`, side: 0, x0: index * 5, x1: index * 5 + 5 }))
    const cars = parkedCarsOf({ bays, seed: 3, share: 1, refs: [{ ref: 'hatch', weight: 8 }, { ref: 'pickup', weight: 3 }, { ref: 'bike', weight: 1 }] })
    const count = (ref: string): number => cars.filter((car) => car.ref === ref).length
    expect(cars).toHaveLength(400)
    expect(count('hatch')).toBeGreaterThan(count('pickup'))
    expect(count('pickup')).toBeGreaterThan(count('bike'))
    expect(count('bike')).toBeGreaterThan(5)
    expect(count('hatch') / 400).toBeGreaterThan(0.55)
  })

  describe('the motorcycle bays', () => {
    const motoOf = (bays: readonly ParkingBay[]): ParkingBay[] => bays.filter((bay) => bayKindOf(bay) === 'moto')
    const bike = { ref: 'moto', weight: 1, bike: true }
    const car = { ref: 'hatch', weight: 1 }

    it('take the leftovers a car cannot use, end a long run, and never break a rule that forbids a bay', () => {
      for (const side of [0, 1] as const) {
        const bays = planBays(STREET, side)
        expect(motoOf(bays).length).toBeGreaterThan(0)
        expect(validateBays(bays, STREET)).toEqual([])
        for (const moto of motoOf(bays)) {
          expect(moto.x1 - moto.x0).toBeGreaterThanOrEqual(PARKING_RULES.motoMinLength - 1e-9)
          expect(moto.x1 - moto.x0).toBeLessThanOrEqual(PARKING_RULES.bayLength + 1e-9)
          expect(bays.some((other) => other !== moto && other.x0 < moto.x1 - 1e-9 && other.x1 > moto.x0 + 1e-9)).toBe(false)
        }
      }
      // 4 m between two driveways: no car bay, but a moto bay of 4 m, 5 wheels' worth of kerb
      const tight: KerbObstacles = { x0: 0, x1: 40, inlets: [], hydrants: [], driveways: [{ x0: 10, x1: 12, side: 0 }, { x0: 16.6, x1: 20, side: 0 }], crossings: [], corners: [] }
      const motos = motoOf(planBays(tight, 0))
      expect(motos.some((moto) => moto.x0 >= 12.5 - 1e-9 && moto.x1 <= 16.1 + 1e-9 && moto.x1 - moto.x0 > 3)).toBe(true)
      expect(planBays(tight, 0).filter((bay) => bayKindOf(bay) === 'car').some((bay) => bay.x0 >= 12.5 && bay.x1 <= 16.1)).toBe(false)
      // still no moto bay over an inlet, a hydrant or a driveway
      const near = (x: number): boolean => planBays(STREET, 0).some((bay) => bay.x0 < x && bay.x1 > x)
      expect([30.5, 50, 11.5].some(near)).toBe(false)
    })

    it('names a moto bay over an inlet, a bad-sized one, a bike in a car bay and a car in a moto bay', () => {
      const moto = (x0: number, x1: number): ParkingBay => ({ id: `moto:${x0}`, side: 0, x0, x1, kind: 'moto' })
      const codes = (bays: readonly ParkingBay[]): string[] => validateBays(bays, STREET).map((violation) => violation.code)
      expect(codes([moto(28, 33)])).toContain(PARKING_VIOLATION.OVER_INLET)
      expect(codes([moto(48, 52)])).toContain(PARKING_VIOLATION.AT_HYDRANT)
      expect(codes([moto(9, 14)])).toContain(PARKING_VIOLATION.AT_DRIVEWAY)
      expect(codes([moto(40, 41)])).toContain(PARKING_VIOLATION.BAD_SIZE)
      expect(codes([moto(40, 47)])).toContain(PARKING_VIOLATION.BAD_SIZE)
      expect(codes([moto(61, 66)])).toEqual([])
      const carBay: ParkingBay = { id: 'bay:0:0', side: 0, x0: 61, x1: 66 }
      const motoBay = moto(61, 66)
      expect(validateParked([{ bay: carBay.id, ref: 'moto', along: 0, yaw: 0, isBike: true }], [carBay]).map((violation) => violation.code)).toEqual([PARKING_VIOLATION.BIKE_IN_CAR_BAY])
      expect(validateParked([{ bay: motoBay.id, ref: 'hatch', along: 0, yaw: 0, isBike: false }], [motoBay]).map((violation) => violation.code)).toEqual([PARKING_VIOLATION.CAR_IN_MOTO_BAY])
      expect(validateParked([{ bay: motoBay.id, ref: 'moto', along: 0, yaw: 0, isBike: true }, { bay: carBay.id, ref: 'hatch', along: 0, yaw: 0, isBike: false }], [carBay, motoBay])).toEqual([])
    })

    it('park bikes only in moto bays (several, 0.8 to 1.0 m apart, inside the bay) and cars only in car bays', () => {
      const bays = [...planBays(STREET, 0), ...planBays(STREET, 1)]
      const parked = parkedCarsOf({ bays, seed: 5, share: 1, refs: [car, bike] })
      expect(validateParked(parked, bays)).toEqual([])
      const motoBays = motoOf(bays)
      expect(parked.filter((entry) => entry.isBike).length).toBeGreaterThan(motoBays.length)
      for (const bay of motoBays) {
        const bikes = parked.filter((entry) => entry.bay === bay.id)
        expect(bikes).toHaveLength(bikeSlotsOf(bay))
        const pitch = (bay.x1 - bay.x0) / bikeSlotsOf(bay)
        expect(pitch).toBeGreaterThanOrEqual(0.8)
        expect(pitch).toBeLessThanOrEqual(1.0)
        for (const entry of bikes) expect(Math.abs(entry.along)).toBeLessThan((bay.x1 - bay.x0) / 2)
      }
      for (const entry of parked.filter((other) => !other.isBike)) expect(bays.find((bay) => bay.id === entry.bay)!.kind).toBeUndefined()
      // no bike in the mix: the moto bays stay empty; no car in the mix: the car bays do
      expect(parkedCarsOf({ bays, seed: 5, share: 1, refs: [car] }).every((entry) => !entry.isBike)).toBe(true)
      expect(parkedCarsOf({ bays, seed: 5, share: 1, refs: [bike] }).every((entry) => entry.isBike)).toBe(true)
    })
  })
})
