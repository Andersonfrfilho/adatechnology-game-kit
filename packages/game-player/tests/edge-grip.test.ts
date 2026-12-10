import { describe, expect, it } from 'vitest'

import { EDGE_GRIP, edgeGripOf, edgeHand, gripOfItem, handPoseOnItem, rotateVector } from '../src'
import type { Pose } from '../src'

const close = (a: readonly number[], b: readonly number[], digits = 6): void => a.forEach((value, i) => expect(value).toBeCloseTo(b[i] ?? 0, digits))
/** A letter (16 x 0.5 x 10 cm, print on +y) turned toward an eye ahead of it. */
const LETTER = [0.16, 0.005, 0.1]
const ITEM: Pose = { position: [0.1, 1.4, -0.3], quaternion: [Math.sin(0.7), 0, 0, Math.cos(0.7)] }
const inItem = (pose: Pose, vector: readonly [number, number, number]): number[] => {
  const world = rotateVector(pose.quaternion, vector)
  return rotateVector([-ITEM.quaternion[0], -ITEM.quaternion[1], -ITEM.quaternion[2], ITEM.quaternion[3]], world)
}
const placeInItem = (pose: Pose): number[] =>
  rotateVector([-ITEM.quaternion[0], -ITEM.quaternion[1], -ITEM.quaternion[2], ITEM.quaternion[3]], [pose.position[0] - ITEM.position[0], pose.position[1] - ITEM.position[1], pose.position[2] - ITEM.position[2]])

describe('a sheet held up by its two side edges', () => {
  it.each(['R', 'L'] as const)('the %s hand takes the edge on its own side, the palm behind the sheet and the thumb toward its top', (hand) => {
    const side = hand === 'R' ? 1 : -1
    const pose = handPoseOnItem(ITEM, edgeGripOf(LETTER, hand))
    const at = placeInItem(pose)
    // the palm's middle just past the edge, behind the printed face
    expect(at[0]! * side).toBeCloseTo(0.08 + EDGE_GRIP.out, 6)
    expect(at[1]).toBeLessThan(0)
    expect(Math.abs(at[2]!)).toBeLessThan(1e-6)
    // the fingers point in, the palm faces the back of the sheet (+y), the thumb (-z of a right hand, +z of a left one) toward the top (-z of the letter)
    close(inItem(pose, [1, 0, 0]), [-side, 0, 0])
    close(inItem(pose, [0, -1, 0]), [0, 1, 0])
    close(inItem(pose, [0, 0, hand === 'R' ? -1 : 1]), [0, 0, -1])
  })

  it('the other hand is the mirror image of the holding one across the middle of the sheet, for either hand', () => {
    const right = handPoseOnItem(ITEM, edgeGripOf(LETTER, 'R'))
    const left = handPoseOnItem(ITEM, edgeGripOf(LETTER, 'L'))
    const fromRight = edgeHand(right, ITEM)
    const fromLeft = edgeHand(left, ITEM)
    close(fromRight.position, left.position)
    close(fromLeft.position, right.position)
    // the same turn (a quaternion or its negative)
    const same = (a: Pose, b: Pose): void => expect(Math.abs(a.quaternion.reduce((sum, value, i) => sum + value * (b.quaternion[i] ?? 0), 0))).toBeCloseTo(1, 6)
    same(fromRight, left)
    same(fromLeft, right)
  })

  it('a thing thinner along z than y (a book standing) is faced by its +z', () => {
    const pose = handPoseOnItem(ITEM, edgeGripOf([0.15, 0.22, 0.03], 'R'))
    close(inItem(pose, [0, -1, 0]), [0, 0, 1])
    expect(placeInItem(pose)[2]).toBeLessThan(0)
  })

  it('the carry grip of the same letter puts the palm on its printed face, the defect the edge grip replaces', () => {
    const pose = handPoseOnItem(ITEM, gripOfItem(LETTER, 'R'))
    expect(Math.abs(placeInItem(pose)[0]!)).toBeLessThan(0.01)
  })
})
