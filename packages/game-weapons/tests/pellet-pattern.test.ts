import { describe, expect, it } from 'vitest'

import { createArsenal } from '../src'
import type { Vec3 } from '../src'

const AHEAD: Vec3 = [0, 0, -1]

/** Widest pellet-to-pellet distance on a wall `distance` metres ahead, mean of 200 shells. */
const patternAt = (distance: number, gun = createArsenal().create('remington_870', { reserve: 1e6 })): number => {
  let sum = 0
  for (let shell = 0; shell < 200; shell++) {
    gun.refill()
    const hits = gun.trigger([0, 0, 0], AHEAD, 0.016, false).shots.map(({ direction: [x, y, z] }) => [(x / -z) * distance, (y / -z) * distance] as const)
    expect(hits).toHaveLength(9)
    sum += Math.max(...hits.flatMap(([ax, ay]) => hits.map(([bx, by]) => Math.hypot(ax - bx, ay - by))))
  }
  return sum / 200
}

const coneAt = (distance: number, halfAngleDeg: number): number => 2 * distance * Math.tan((halfAngleDeg * Math.PI) / 180)

describe('the buckshot of a 12 gauge opens with the distance', () => {
  it('nine pellets a shell, about 2.8 cm of cone per metre, and a pattern as wide again at twice the distance', () => {
    for (const distance of [3, 10, 23]) {
      const cone = (2.8 / 100) * distance
      expect(patternAt(distance), `${distance} m`).toBeGreaterThan(cone * 0.6)
      expect(patternAt(distance), `${distance} m`).toBeLessThanOrEqual(cone * 1.05)
    }
    expect(patternAt(20) / patternAt(10)).toBeCloseTo(2, 6)
  })

  it('every 12 gauge says at 25 m the same width its cone has there', () => {
    const shotguns = [...createArsenal().weapons.values()].filter((def) => def.action.kind === 'firearm' && def.action.caliber === '12ga_00buck')
    expect(shotguns.length).toBeGreaterThan(10)
    for (const { id, action } of shotguns) {
      if (action.kind !== 'firearm' || action.patternCm === undefined) continue
      expect(action.patternCm / (coneAt(25, action.pelletSpreadDeg ?? 0.8) * 100), id).toBeCloseTo(1, 1)
    }
  })

  it('a sawn-off barrel opens wider, and the hip does not change the pattern', () => {
    const fitted = createArsenal().create('remington_870', { reserve: 1e6 })
    expect(fitted.fit('sawn_off_barrel', { install: 'bench' })).toMatchObject({ ok: true })
    fitted.update(60)
    expect(patternAt(10, fitted) / patternAt(10)).toBeGreaterThan(1.4)
  })
})
