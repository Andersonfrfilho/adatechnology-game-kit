import { describe, expect, it } from 'vitest'

import { tankBlastLift } from '../src/blast-lift'
import type { TankBlastLiftParams } from '../src/blast-lift'

const FLOOR = { rear: -2.2, front: 2.2, halfWidth: 0.9, y: 0.3, height: 1 } as const
const BASE: TankBlastLiftParams = { energy: 1.2e6, mass: 1200, tank: [-1.5, 0.4, 0], floor: FLOOR }

/** Masses from a bicycle to a plane, charges from a firecracker to a bomb, the tank from nearly touching the floor to far above it. */
const MASSES = [15, 150, 1200, 16000, 60000] as const
const ENERGIES = [1, 1e3, 1.2e6, 5e7, 1e10] as const
const TANK_HEIGHTS = [0.31, 0.4, 1, 3, 50] as const

describe('the lift of a tank blast', () => {
  it('is finite and never negative from the smallest to the largest mass, charge and distance', () => {
    for (const mass of MASSES)
      for (const energy of ENERGIES)
        for (const height of TANK_HEIGHTS) {
          const lift = tankBlastLift({ ...BASE, mass, energy, tank: [-1.5, height, 0] })
          const values = [lift.impulse, lift.speed, lift.spin.roll, lift.spin.pitch, ...lift.point]
          expect(values.every(Number.isFinite), `${mass} kg ${energy} J ${height} m`).toBe(true)
          expect(lift.impulse).toBeGreaterThanOrEqual(0)
          expect(lift.speed).toBeCloseTo(lift.impulse / mass, 9)
        }
  })

  it('gives more impulse to a bigger charge and less to a tank farther from the floor', () => {
    const impulses = ENERGIES.map((energy) => tankBlastLift({ ...BASE, energy }).impulse)
    for (let i = 1; i < impulses.length; i++) expect(impulses[i]).toBeGreaterThan(impulses[i - 1] ?? 0)
    const byDistance = TANK_HEIGHTS.map((height) => tankBlastLift({ ...BASE, tank: [-1.5, height, 0] }).impulse)
    for (let i = 1; i < byDistance.length; i++) expect(byDistance[i]).toBeLessThanOrEqual(byDistance[i - 1] ?? Infinity)
  })

  it('divides the same impulse by the mass: a heavier body leaves slower', () => {
    const speeds = MASSES.map((mass) => tankBlastLift({ ...BASE, mass }).speed)
    for (let i = 1; i < speeds.length; i++) expect(speeds[i]).toBeLessThan(speeds[i - 1] ?? 0)
    const impulses = MASSES.map((mass) => tankBlastLift({ ...BASE, mass }).impulse)
    expect(new Set(impulses).size).toBe(1)
  })

  it('acts at the floor point the wave weighs to, nearer the tank than the far end, and tips the body about it', () => {
    const lift = tankBlastLift(BASE)
    expect(lift.point[0]).toBeLessThan(0)
    expect(lift.point[0]).toBeGreaterThan(FLOOR.rear)
    expect(lift.spin.pitch).toBeLessThan(0)
    expect(tankBlastLift({ ...BASE, tank: [0, 0.4, 0] }).spin.roll).toBeCloseTo(0, 9)
  })

  it('gives no lift without energy, mass or a floor', () => {
    for (const bad of [{ energy: 0 }, { energy: Number.NaN }, { mass: 0 }, { mass: Number.NaN }, { floor: { ...FLOOR, front: FLOOR.rear } }]) {
      const lift = tankBlastLift({ ...BASE, ...bad })
      expect(lift.impulse).toBe(0)
      expect(lift.speed).toBe(0)
    }
  })
})
