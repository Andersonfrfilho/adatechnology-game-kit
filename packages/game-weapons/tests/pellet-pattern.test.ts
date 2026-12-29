import { describe, expect, it } from 'vitest'

import { createArsenal } from '../src'
import type { Vec3 } from '../src'

const AHEAD: Vec3 = [0, 0, -1]

/** Widest pellet-to-pellet distance on a wall `distance` metres ahead, mean of 200 shells. */
const patternAt = (distance: number): number => {
  const gun = createArsenal().create('remington_870', { reserve: 1e6 })
  let sum = 0
  for (let shell = 0; shell < 200; shell++) {
    gun.refill()
    const hits = gun.trigger([0, 0, 0], AHEAD, 0.016, false).shots.map(({ direction: [x, y, z] }) => [(x / -z) * distance, (y / -z) * distance] as const)
    expect(hits).toHaveLength(9)
    sum += Math.max(...hits.flatMap(([ax, ay]) => hits.map(([bx, by]) => Math.hypot(ax - bx, ay - by))))
  }
  return sum / 200
}

describe('the buckshot of a 12 gauge opens with the distance', () => {
  it('nine pellets a shell, and a pattern as wide again at twice the distance, inside the cone of the gun', () => {
    const cone = (distance: number): number => 2 * distance * Math.tan((3 * Math.PI) / 180)
    for (const distance of [3, 10, 23]) {
      expect(patternAt(distance), `${distance} m`).toBeGreaterThan(cone(distance) * 0.6)
      expect(patternAt(distance), `${distance} m`).toBeLessThanOrEqual(cone(distance) * 1.05)
    }
    expect(patternAt(20) / patternAt(10)).toBeCloseTo(2, 6)
  })
})
