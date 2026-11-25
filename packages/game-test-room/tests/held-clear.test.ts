import { describe, expect, it } from 'vitest'

import type { RayHit, Vec3 } from '@adatechnology/game-contracts'

import { HELD_SKIN, heldStepClear } from '../src/held-clear'
import type { HeldSweepWorld } from '../src/held-clear'

/** A world with one wall: the plane x = `face` (its part named `part`), facing -x; the box sweeps into it when its max x passes it. */
function wallAt(face: number, part = 'wall_0_3'): HeldSweepWorld {
  return {
    sweepBox(box, direction, distance) {
      const d = Math.hypot(direction[0], direction[1], direction[2])
      const dx = direction[0] / d
      if (dx <= 0) return null
      const gap = face - box.max[0]
      if (gap < 0) return hitOf(part, 0)
      return gap / dx > distance ? null : hitOf(part, gap / dx)
    },
  }
}

const hitOf = (part: string, distance: number): RayHit => ({ object: 'house', part, point: [0, 0, 0] as Vec3, normal: [-1, 0, 0] as Vec3, distance })

const BOX = { min: [-0.1, 0.9, -0.1], max: [0.1, 1.1, 0.1] }

describe('the carried item never goes into a wall (the hand stops it there)', () => {
  it('a step into the wall stops at its face', () => {
    const step = heldStepClear({ world: wallAt(0.3), objectId: 'can', box: BOX, move: [0.5, 0, 0], arenaLimit: 20 })
    expect(step[0]).toBeGreaterThan(0.1)
    expect(BOX.max[0]! - HELD_SKIN + step[0]).toBeLessThanOrEqual(0.3 + 1e-9)
  })

  it('a step along the wall slides on it', () => {
    const step = heldStepClear({ world: wallAt(0.3), objectId: 'can', box: BOX, move: [0.5, 0, 0.4], arenaLimit: 20 })
    expect(step[2]).toBeCloseTo(0.4, 5)
    expect(BOX.max[0]! - HELD_SKIN + step[0]).toBeLessThanOrEqual(0.3 + 1e-9)
  })

  it('against the wall, a step into it does not go and a step away goes', () => {
    const against = wallAt(BOX.max[0]! - HELD_SKIN)
    expect(heldStepClear({ world: against, objectId: 'can', box: BOX, move: [0.2, 0, 0], arenaLimit: 20 })[0]).toBeCloseTo(0, 6)
    expect(heldStepClear({ world: against, objectId: 'can', box: BOX, move: [-0.2, 0, 0], arenaLimit: 20 })[0]).toBeCloseTo(-0.2, 6)
  })

  it('furniture it brushes (not a wall, door or window) does not stop the hand', () => {
    const step = heldStepClear({ world: wallAt(0.3, 'drawer_top'), objectId: 'can', box: BOX, move: [0.5, 0, 0], arenaLimit: 20 })
    expect(step[0]).toBeCloseTo(0.5, 6)
  })

  it('its middle stays inside the arena', () => {
    const step = heldStepClear({ world: { sweepBox: () => null }, objectId: 'can', box: BOX, move: [30, 0, 0], arenaLimit: 20 })
    expect(step[0]).toBeLessThan(20)
  })
})
