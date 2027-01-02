import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createPlayerMannequin } from '../src/runtime/player-mannequin'

// Owner, 2026-12-25, on the blow with the butt: the trunk dived and came back as the step in began. What is added to the pose every frame went into the cross-fade's start as well, twice.
const FRAME = 1 / 60
const LOOK_DOWN = -0.63
/** The most the eye may go ahead of the hips or back in a frame, metres: a trunk bending as fast as a body does (the double bow went 7 cm). */
const PER_FRAME = 0.02

describe('a clip changing under what is laid over it', () => {
  it.each([['level', 0], ['looking down', LOOK_DOWN]] as const)('%s, starting and stopping to walk does not bend the trunk twice', (_, pitch) => {
    const avatar = createPlayerMannequin({ THREE, body: { sex: 'male' } })
    const ahead = (): number => {
      avatar.root.updateMatrixWorld(true)
      return avatar.eye().z - avatar.root.position.z
    }
    const step = (speed: number): void => {
      avatar.root.position.z += speed * FRAME
      avatar.update(FRAME, { speed, running: false, crouch: false, down: false, pitch })
    }
    for (let i = 0; i < 60; i++) step(0)
    let before = ahead(), most = 0
    for (const speed of [1.3, 0, 1.3, 0]) {
      for (let i = 0; i < 24; i++) {
        step(speed)
        const now = ahead()
        most = Math.max(most, Math.abs(now - before))
        before = now
      }
    }
    expect(most).toBeLessThan(PER_FRAME)
    avatar.dispose()
  })
})
