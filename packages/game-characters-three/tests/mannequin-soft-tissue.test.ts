import { skeleton as pure } from '@adatechnology/game-characters'
import { describe, expect, it } from 'vitest'

import { createSoftTissueMotion } from '../src/mannequin/soft-tissue'

const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.63, sex: 'female', age: 30, build: 1 }))
const FRAME = 1 / 60

/** The motion of each of 40 frames of a body going up and down 4 cm; `redraw` is called after each with the pose of the frame. */
const framesOf = (redraw?: (next: ReturnType<typeof createSoftTissueMotion>, posed: pure.PosedSkeleton, height: number) => void): number[] => {
  const next = createSoftTissueMotion(skeleton)
  const posed = pure.createPosedSkeleton(skeleton)
  pure.poseSkeleton(skeleton, pure.createPose(skeleton), posed)
  return Array.from({ length: 40 }, (_, k) => {
    const height = 0.04 * Math.sin(k * 0.4)
    const { bounce } = next(posed, height, FRAME)
    redraw?.(next, posed, height)
    return bounce
  })
}

describe('the motion of the soft parts', () => {
  it('a frame drawn again keeps it: the same as drawn once, that frame and after', () => {
    const once = framesOf()
    expect(Math.max(...once.map(Math.abs))).toBeGreaterThan(0.05)
    let drawnAgain = 0
    const again = framesOf((next, posed, height) => {
      drawnAgain = Math.max(drawnAgain, Math.abs(next(posed, height + 0.01, null).bounce))
    })
    expect(again).toEqual(once)
    expect(drawnAgain).toBe(Math.max(...once.map(Math.abs)))
  })

  it('zero still forgets it (a seek)', () => {
    let left = 1
    framesOf((next, posed, height) => {
      left = next(posed, height, 0).bounce
    })
    expect(left).toBe(0)
  })
})
