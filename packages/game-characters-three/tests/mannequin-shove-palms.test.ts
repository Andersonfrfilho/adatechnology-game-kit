import { skeleton as pure } from '@adatechnology/game-characters'
import { describe, expect, it } from 'vitest'

import { PALMS_ON, palmOffOf } from '../src/test-area/mannequin-shove-aim'

/** When a shove down counts, by how far the palm is from the skin: here a flat skin before the left palm of a body in the reference pose (its palm looks toward -x). */
const body = pure.buildSkeleton(pure.bodyMeasuresOf({ sex: 'male', stature: 1.75, age: 30, build: 1 } as never))
const palms = pure.createPalmPush(body)
const posed = pure.createPosedSkeleton(body)
pure.poseSkeleton(body, pure.createPose(body), posed)
const middle = new Float64Array(3)
palms.palmAt(posed, 'L', middle)

/** How far the palm is, the skin `over` metres past its middle (negative: the hand that deep through it). */
const offAt = (over: number): number => {
  const plane = middle[0]! - over
  const skin: pure.BodySkin = { ...pure.createBodySkin(), distance: (x) => x - plane }
  return palmOffOf({ palms, posed, side: 'L', at: { x: 0, y: 0, z: 0, yaw: 0 }, skin })
}

describe('a palm that counts', () => {
  it('is one on the skin', () => {
    expect(offAt(0.002)).toBeLessThanOrEqual(PALMS_ON)
  })

  it('is not one hovering just past the limit', () => {
    expect(offAt(PALMS_ON + 0.003)).toBeGreaterThan(PALMS_ON)
  })

  it('is not one sunk far through the body', () => {
    expect(offAt(-0.08)).toBeGreaterThan(PALMS_ON)
  })
})
