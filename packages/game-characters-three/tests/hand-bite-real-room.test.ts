/**
 * The bite as the owner sees it (prints of 2026-12-05): the end of the food away from the fist touches the lips, the hand never covers them and the food points at the mouth,
 * not up along the cheek. Both hands, both views, on the real body in the real room.
 */
import { describe, expect, it } from 'vitest'

import type { Side } from './support/hand-measure'
import { basisOf, distanceToSegment, fingerSegments, frames, handGroupOf, holding, middleOf, verticesOf } from './support/hand-measure'

type Bite = { endToMouth: number; handCover: number; handFarther: boolean; pointing: number; vertical: number }

const measureBite = (side: Side, mode: 'first' | 'third'): Bite => {
  const { room, avatar, body } = holding('cheese', side, mode)
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }))
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF' }))
  let best: Bite = { endToMouth: Infinity, handCover: 0, handFarther: false, pointing: -1, vertical: 1 }
  for (let i = 0; i < 80; i++) {
    frames(room, 1)
    const cheese = room.spawned()[0]
    if (!cheese) break
    const mouth = avatar.mouth()
    const points = verticesOf(cheese.root)
    const grip = basisOf(body.reached(side)!).origin
    const middle = middleOf(cheese.root)
    // the long axis of the food: farthest pair along the line from the fist through the middle
    const outward = middle.clone().sub(grip).normalize()
    // the bite end: the vertices of the far half, away from the fist, along the way the food runs from it
    const farHalf = points.filter((point) => point.clone().sub(middle).dot(outward) > 0)
    const end = farHalf.reduce((nearest, point) => (point.distanceTo(mouth) < nearest.distanceTo(mouth) ? point : nearest), farHalf[0]!)
    const endToMouth = end.distanceTo(mouth)
    if (endToMouth >= best.endToMouth) continue
    let cover = Infinity
    for (const finger of fingerSegments(handGroupOf(avatar, side))) cover = Math.min(cover, distanceToSegment(mouth, finger.a, finger.b) - finger.radius)
    const axis = end.clone().sub(middle).normalize()
    best = { endToMouth, handCover: cover, handFarther: grip.distanceTo(mouth) > endToMouth, pointing: axis.dot(mouth.clone().sub(grip).normalize()), vertical: Math.abs(axis.y) }
  }
  return best
}

describe('a mordida: a ponta do queijo nos lábios, a mão fora da boca, o queijo apontando para ela', () => {
  for (const mode of ['third', 'first'] as const) {
    for (const side of ['R', 'L'] as const) {
      it(`${mode}, mão ${side}`, () => {
        const bite = measureBite(side, mode)
        expect(bite.endToMouth).toBeLessThan(0.02)
        expect(bite.handCover).toBeGreaterThan(0.01)
        expect(bite.handFarther).toBe(true)
        expect(bite.pointing).toBeGreaterThan(0.5)
      })
    }
  }
})
