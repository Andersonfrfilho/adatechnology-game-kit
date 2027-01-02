import { skeleton as pure } from '@adatechnology/game-characters'
import { describe, expect, it } from 'vitest'

import { aimLookOf, createPunchAim } from '../src/test-area/mannequin-punch-aim'

/**
 * With nobody on the line, who is at hand comes before who asks for a step only while it is not much farther off the line (`AT_HAND_MARGIN`): a body nearly under the aim is not left for one far to the
 * side just because that one is closer.
 */
const MAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
const ARM = 1.23
const STEP = 0.6

/** A body face to face with the player, `distance` metres away, `degrees` off its front. */
const bodyAt = (degrees: number, distance: number) => {
  const posed = pure.createPosedSkeleton(MAN)
  pure.poseSkeleton(MAN, pure.createPose(MAN), posed)
  const angle = (degrees * Math.PI) / 180
  return { skeleton: MAN, posed, place: { x: Math.sin(angle) * distance, z: Math.cos(angle) * distance, yaw: Math.PI } }
}

/** The eye, straight ahead and level; in the third person the crosshair is on the wall behind, as high as the eye. */
const EYE = [0, 1.62, 0]
const CAMERAS = { first: null, third: [0.9, 1.62, 5] } as const

describe('who a punch is for with nobody on the line', () => {
  it.each(['first', 'third'] as const)('%s person: the body nearly under the aim, a step away, is not left for one at hand far to the side', (camera) => {
    const under = bodyAt(6, 0.95)
    const aside = bodyAt(45, 0.55)
    const look = new Float64Array(3)
    aimLookOf(EYE, [0, 0, 1], CAMERAS[camera], look)
    const mark = createPunchAim<typeof under>().mark({ bodies: [under, aside], eye: EYE, look, origin: [0, 1.4, 0], yaw: 0, arm: ARM, step: STEP, extra: 0.3 })!
    expect(mark.direct).toBe(false)
    expect(mark.body).toBe(under)
  })
})
