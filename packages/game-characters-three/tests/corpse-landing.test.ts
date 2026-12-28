import { skeleton as pure } from '@adatechnology/game-characters'
import { CROWD_DEFAULTS } from '@adatechnology/game-crowd'
import { describe, expect, it } from 'vitest'

import { animationsFor, playerSkeletonOf } from '../src'
import { sampleFall } from '../src/runtime/mannequin-horde'

/**
 * The crowd works out where a body that dies running lies with one number, the seconds its trunk takes to land (`corpseLandingSeconds`): it is read from the knockout falls the drawing plays
 * (from the pelvis under 90 % of standing to under 40 %, as `createMannequinHorde` reads them), so the slide starts to brake when the drawn trunk is on the ground.
 */
describe('the seconds a knockout fall takes to land, as the crowd holds them', () => {
  it('is within 0.15 s of the fall of every side, man and woman', () => {
    const measured: number[] = []
    for (const sex of ['male', 'female'] as const) {
      const skeleton = playerSkeletonOf({ sex })
      const animationOf = animationsFor(skeleton)
      const pelvis = skeleton.index.get('pelvis')! * 3 + 1
      for (const direction of [[0, -1], [1, 0], [-1, 0]] as const) {
        const animation = animationOf(pure.fallClipsOf({ cause: 'knockout', direction: [...direction] })!.down)!
        const table = sampleFall(skeleton, animation as pure.ground.GroundAnimation, direction)
        const heights = table.frames.map((frame) => frame.position[pelvis]!)
        const at = (share: number): number => (heights.findIndex((height) => height < heights[0]! * share) / (heights.length - 1)) * table.duration
        measured.push(at(0.4) - at(0.9))
      }
    }
    for (const seconds of measured) expect(Math.abs(seconds - CROWD_DEFAULTS.numbers.corpseLandingSeconds), measured.map((value) => value.toFixed(3)).join(' ')).toBeLessThanOrEqual(0.15)
  })
})
