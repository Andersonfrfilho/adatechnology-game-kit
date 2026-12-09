/**
 * A blow is drawn on the fixed clock's steps, and the body fires a clip's impact on the first step that reaches it: the impact the blow is decided for (`strikePhases`) is that step,
 * or a stab whose clip marks it between two steps is drawn 3.3 ms past it, 0.7 mm farther along its aim than decided.
 */
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { ATTACK_CLIPS, clipPhases } from '@adatechnology/game-characters-people'

import { createPlayerAvatar, toRoomAvatar } from '../src'

const STEP = 1 / 60

describe('the impact a blow is decided for is the step the body fires it on', () => {
  const body = toRoomAvatar(createPlayerAvatar(THREE, { cascade: false }), { strikeClips: ATTACK_CLIPS })
  const blows = ATTACK_CLIPS.filter((clip) => clipPhases(clip.id) !== null)

  it('the clips have blows marked between two steps', () => {
    expect(blows.some((clip) => Math.abs(clipPhases(clip.id)!.impact * 60 - Math.round(clipPhases(clip.id)!.impact * 60)) > 1e-6)).toBe(true)
  })

  for (const clip of blows) {
    it(`${clip.id}: on a step, the first at or past the clip's impact; the strike and recover as the clip marks them`, () => {
      const own = clipPhases(clip.id)!
      const phases = body.strikePhases(clip.id)!
      const steps = phases.impact * 60
      expect(Math.abs(steps - Math.round(steps))).toBeLessThan(1e-9)
      expect(phases.impact).toBeGreaterThanOrEqual(own.impact - 1e-9)
      expect(phases.impact - own.impact).toBeLessThan(STEP)
      expect(phases.strike).toBe(own.strike)
      expect(phases.recover).toBe(own.recover)
    })
  }
})
