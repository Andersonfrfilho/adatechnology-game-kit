import { describe, expect, it } from 'vitest'
import type { Primitive } from '@adatechnology/game-props3d'
import { build, localPrims } from './helpers'

/** The clear run (m) a ray needs from the porthole into the drum: the drum is open inside, not a solid cylinder drawn behind the glass. */
const MIN_CLEAR_RUN = 0.35
const STEP = 0.005

function holds(primitive: Primitive, point: readonly [number, number, number]): boolean {
  const [x, y, z] = point
  if (primitive.kind === 'cylinder') {
    // a cylinder lying along z (`rod`): its circle is in x and y
    if (Math.abs(primitive.rx - Math.PI / 2) > 1e-6) return false
    return (x - primitive.x) ** 2 + (y - primitive.y) ** 2 <= primitive.r ** 2 && Math.abs(z - primitive.z) <= primitive.h / 2
  }
  if (primitive.kind !== 'box') return false
  const centreY = primitive.y + primitive.h / 2
  const cos = Math.cos(-primitive.rz)
  const sin = Math.sin(-primitive.rz)
  const dx = x - primitive.x
  const dy = y - centreY
  const localX = dx * cos - dy * sin
  const localY = dx * sin + dy * cos
  return Math.abs(localX) <= primitive.w / 2 && Math.abs(localY) <= primitive.h / 2 && Math.abs(z - primitive.z) <= primitive.d / 2
}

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
