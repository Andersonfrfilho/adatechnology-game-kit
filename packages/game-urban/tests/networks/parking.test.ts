import { describe, expect, it } from 'vitest'

import { PARKING_RULES, PARKING_VIOLATION, parkedCarsOf, planBays, validateBays } from '../../src/networks'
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
      for (const bay of bays) expect(bay.x1 - bay.x0).toBeCloseTo(PARKING_RULES.bayLength, 9)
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
})
