import { describe, expect, it } from 'vitest'

import { gripOfItem, handPoseOnItem, itemPoseForLeftUse, rotateVector } from '../src'

describe('a use played by the left hand', () => {
  const size = [0.1, 0.05, 0.08]
  const [right, left] = [gripOfItem(size, 'R'), gripOfItem(size, 'L')]
  // the key as the right hand has it, and the same key mirrored (what `handUseForSide` gives the left hand)
  const written = { position: [0.02, -0.06, -0.03] as const, quaternion: [-0.15, 0, 0, 0.9887] as const }
  const mirrored = { position: [-0.02, -0.06, -0.03] as const, quaternion: [-0.15, 0, 0, 0.9887] as const }

  it('the left hand is the right hand across the middle plane of the eye: fingers, back of the hand and place', () => {
    const rightHand = handPoseOnItem(written, right)
    const leftHand = handPoseOnItem(itemPoseForLeftUse(mirrored, right, left), left)
    expect(leftHand.position[0]).toBeCloseTo(-rightHand.position[0], 3)
    expect(leftHand.position[1]).toBeCloseTo(rightHand.position[1], 3)
    expect(leftHand.position[2]).toBeCloseTo(rightHand.position[2], 3)
    const fingersRight = rotateVector(rightHand.quaternion, [1, 0, 0])
    const fingersLeft = rotateVector(leftHand.quaternion, [1, 0, 0])
    expect(fingersLeft[0]).toBeCloseTo(-fingersRight[0], 3)
    expect(fingersLeft[1]).toBeCloseTo(fingersRight[1], 3)
    expect(fingersLeft[2]).toBeCloseTo(fingersRight[2], 3)
  })

  it('without it the mirrored key sends the left fingers away from the mouth (the old play)', () => {
    const naive = handPoseOnItem(mirrored, left)
    const fingers = rotateVector(naive.quaternion, [1, 0, 0])
    const wanted = rotateVector(handPoseOnItem(written, right).quaternion, [1, 0, 0])
    expect(fingers[2]).toBeLessThan(0)
    expect(wanted[2]).toBeGreaterThan(0)
  })
})
