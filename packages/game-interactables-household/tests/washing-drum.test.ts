import { describe, expect, it } from 'vitest'
import type { Primitive } from '@adatechnology/game-props3d'
import { build, holds, localPrims } from './helpers'

/** The clear run (m) a ray needs from the porthole into the drum: the drum is open inside, not a solid cylinder drawn behind the glass. */
const MIN_CLEAR_RUN = 0.35
const STEP = 0.005

describe('the drum of a washing machine is hollow and deep', () => {
  it('a ray from the open porthole runs into the drum before it meets anything', () => {
    const built = build('washing_machine')
    // the drum is a part of its own (it turns while a program runs) and the door stands open: what the ray meets is the cabinet and the drum
    const drawn = built.rec.parts.drum ? [...built.rec.primitives, ...localPrims(built, 'drum')] : built.rec.primitives
    const front = Math.max(...drawn.filter((p): p is Extract<Primitive, { kind: 'box' }> => p.kind === 'box').map((p) => p.z + p.d / 2))
    // between two paddles, inside the wall: 0.1 m from the axis at 150 degrees
    const angle = (150 * Math.PI) / 180
    const drumY = 0.4
    const point = [0.1 * Math.cos(angle), drumY + 0.1 * Math.sin(angle)] as const
    let clear = 0
    for (let z = front - 0.03; z > front - 0.7; z -= STEP) {
      if (drawn.some((p) => holds(p, [point[0], point[1], z]))) break
      clear += STEP
    }
    expect(clear).toBeGreaterThanOrEqual(MIN_CLEAR_RUN)
  })
})
