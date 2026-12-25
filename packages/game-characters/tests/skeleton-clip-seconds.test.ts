import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src'

describe('the seconds of a ground clip, read without solving it', () => {
  it.each([30, 70])('are those of the solved clip, for every ground clip of a body of %d years', (age) => {
    const body = pure.buildSkeleton(pure.bodyMeasuresOf({ sex: 'male', stature: 1.75, age }))
    for (const animation of pure.ground.groundAnimationsOf(body)) {
      if (!pure.ground.GROUND_CLIPS.some((def) => def.id === animation.id)) continue
      expect(pure.groundClipSecondsOf(animation.id, body.measures), animation.id).toBeCloseTo(animation.duration, 9)
    }
  }, 600_000)

  it('the longest knockout rise of an adult is the one from the back', () => {
    const adult = pure.bodyMeasuresOf({ sex: 'female', stature: 1.6, age: 40 })
    expect(pure.knockoutRiseSecondsOf()).toBeCloseTo(pure.groundClipSecondsOf(pure.KNOCKOUT_CLIPS.back.up, adult), 9)
  })
})
