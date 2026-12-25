import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src'

/** The rounding of `KNOCKOUT_RISE_EXITS` (m). */
const ROUNDED = 0.0051
/** How far from it another adult's clip may end (m): what the drawing has left to blend. */
const PROPORTIONS = 0.1

/** Where the last frame of `up` has the pelvis, and the way it faces, on `body`. */
const exitOf = (body: pure.Skeleton, up: string): pure.RiseExit => {
  const animation = pure.ground.groundAnimationsOf(body).find((one) => one.id === up)!
  const compiled = pure.compileSequence(body, animation)
  const pose = pure.createPose(body)
  const posed = pure.createPosedSkeleton(body)
  const last = animation.duration - 1e-6
  pure.samplePose(compiled, last, pose)
  pure.poseSkeleton(body, pose, posed, false)
  pure.ground.placeGroundFrame(pure.ground.groundOf(body).volume, animation, last, posed)
  const pelvis = body.index.get('pelvis')!
  const q = posed.orientation
  const [x, y, z, w] = [q[pelvis * 4]!, q[pelvis * 4 + 1]!, q[pelvis * 4 + 2]!, q[pelvis * 4 + 3]!]
  return { x: posed.position[pelvis * 3]!, z: posed.position[pelvis * 3 + 2]!, turn: Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)) }
}

const SIDES = ['back', 'left', 'right'] as const

describe('where a knockout rise leaves the body', () => {
  it.each([
    [{ sex: 'male', stature: 1.75, age: 30 }, ROUNDED],
    [{ sex: 'female', stature: 1.6, age: 30 }, PROPORTIONS],
    [{ sex: 'male', stature: 1.9, age: 30 }, PROPORTIONS],
  ] as const)('is where the clip ends, on %j within %f m', (measures, within) => {
    const body = pure.buildSkeleton(pure.bodyMeasuresOf(measures))
    for (const side of SIDES) {
      const said = pure.KNOCKOUT_RISE_EXITS[side]
      const ends = exitOf(body, pure.KNOCKOUT_CLIPS[side].up)
      expect(Math.abs(ends.x - said.x), `${side} x ${ends.x}`).toBeLessThan(within)
      expect(Math.abs(ends.z - said.z), `${side} z ${ends.z}`).toBeLessThan(within)
      expect(Math.cos(ends.turn - said.turn), `${side} turn ${ends.turn}`).toBeGreaterThan(Math.cos((2 * Math.PI) / 180))
    }
  }, 600_000)
})
