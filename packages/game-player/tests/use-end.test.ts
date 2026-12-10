import { describe, expect, it } from 'vitest'

import { composePose, gripOfItem, handPoseOnItem, itemPoseIntoMouth, rotateVector, useEndOf } from '../src'
import type { Pose } from '../src'

/** Things the mouth sweep found wrong with the middle at the key: a wedge, a long root, a bar, a tall package, a bottle standing on its base. */
const THINGS: ReadonlyArray<{ readonly id: string; readonly size: readonly number[]; readonly upright?: boolean }> = [
  { id: 'cheese', size: [0.15, 0.04, 0.1] },
  { id: 'cassava_root', size: [0.4, 0.07, 0.07] },
  { id: 'rapadura', size: [0.19, 0.1, 0.06] },
  { id: 'pasta', size: [0.1, 0.25, 0.04] },
  { id: 'cooking_oil', size: [0.07, 0.26, 0.07], upright: true },
]
const MOUTH = [0, -0.062, 0.014] as const
/** A bite key (eye frame): the end at the mouth, the hand tilted up a little. */
const BITE: Pose = { position: MOUTH, quaternion: [-Math.sin(0.15), 0, 0, Math.cos(0.15)] }
const mirror = (pose: Pose): Pose => ({ position: [-pose.position[0], pose.position[1], pose.position[2]], quaternion: [pose.quaternion[0], -pose.quaternion[1], -pose.quaternion[2], pose.quaternion[3]] })
const endOf = (item: Pose, size: readonly number[], hand: 'R' | 'L', upright: boolean): readonly number[] =>
  composePose(item, { position: useEndOf(gripOfItem(size, hand, { upright }), size, hand), quaternion: [0, 0, 0, 1] }).position
const distance = (a: readonly number[], b: readonly number[]): number => Math.hypot((a[0] ?? 0) - (b[0] ?? 0), (a[1] ?? 0) - (b[1] ?? 0), (a[2] ?? 0) - (b[2] ?? 0))

describe('a use into the mouth puts the end of the thing there, and the hand the same way for every thing', () => {
  for (const { id, size, upright = false } of THINGS) {
    const grips = { R: gripOfItem(size, 'R', { upright }), L: gripOfItem(size, 'L', { upright }) }
    it(`${id}: the end at the mouth with either hand, the fist back by half the thing, under it`, () => {
      for (const hand of ['R', 'L'] as const) {
        const item = itemPoseIntoMouth({ played: hand === 'L' ? mirror(BITE) : BITE, hand, grips, size })
        expect(distance(endOf(item, size, hand, upright), MOUTH)).toBeLessThan(1e-6)
        const fist = handPoseOnItem(item, grips[hand]).position
        expect(fist[1]).toBeLessThan(MOUTH[1])
        expect(fist[2]).toBeLessThan(MOUTH[2])
      }
    })
    it(`${id}: the left hand is the right one in the mirror`, () => {
      const right = handPoseOnItem(itemPoseIntoMouth({ played: BITE, hand: 'R', grips, size }), grips.R)
      const left = handPoseOnItem(itemPoseIntoMouth({ played: mirror(BITE), hand: 'L', grips, size }), grips.L)
      expect(distance(left.position, [-right.position[0], right.position[1], right.position[2]])).toBeLessThan(1e-6)
      const fingers = [rotateVector(right.quaternion, [1, 0, 0]), rotateVector(left.quaternion, [1, 0, 0])] as const
      expect(fingers[1][0]).toBeCloseTo(-fingers[0][0], 6)
      expect(fingers[1][1]).toBeCloseTo(fingers[0][1], 6)
    })
  }

  it('the hand is turned the same whatever the thing: its turn does not follow which side of the thing is the longest', () => {
    const turns = THINGS.map(({ size, upright = false }) => {
      const grips = { R: gripOfItem(size, 'R', { upright }), L: gripOfItem(size, 'L', { upright }) }
      return handPoseOnItem(itemPoseIntoMouth({ played: BITE, hand: 'R', grips, size }), grips.R).quaternion
    })
    for (const turn of turns) expect(Math.abs(turn.reduce((sum, value, i) => sum + value * (turns[0]![i] ?? 0), 0))).toBeCloseTo(1, 6)
  })

  it('the old play, the key as the middle and the turn of the thing, left the end of a long thing far from the mouth', () => {
    const size = [0.4, 0.07, 0.07]
    const middle: Pose = { position: [0, -0.062, -0.03], quaternion: BITE.quaternion }
    expect(distance(endOf(middle, size, 'R', false), MOUTH)).toBeGreaterThan(0.1)
  })
})
