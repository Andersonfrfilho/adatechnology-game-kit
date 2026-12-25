import { describe, expect, it } from 'vitest'

import { createArmIk } from '../src/skeleton/arm-ik'
import { bodyMeasuresOf } from '../src/skeleton/measures'
import { buildSkeleton, createPose, createPosedSkeleton, poseSkeleton } from '../src/skeleton/skeleton'

const DT = 1 / 60
const SETTLE_FRAMES = 60

describe('an arm that goes on from how it held the thing', () => {
  const skeleton = buildSkeleton(bodyMeasuresOf({ stature: 1.75, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
  const wrist = new Float64Array([-0.25, 1.25, 0.35])
  const turn = new Float64Array([0, 0, 0, 1])
  const settled = () => {
    const ik = createArmIk(skeleton, 'R')
    const pose = createPose(skeleton)
    poseSkeleton(skeleton, pose, createPosedSkeleton(skeleton), false)
    for (let i = 0; i < SETTLE_FRAMES; i++) ik.solve(pose, wrist, turn, undefined, DT)
    return { ik, pose }
  }

  it('has no hold before its first solve', () => {
    expect(createArmIk(skeleton, 'R').hold).toBeNull()
  })

  it('keeps the arm where it was in the first solve of the new solver', () => {
    const before = settled()
    const next = createArmIk(skeleton, 'R')
    next.goOn(before.ik.hold!)
    const pose = Float64Array.from(before.pose)
    next.solve(pose, wrist, turn, undefined, DT)
    const apart = Math.max(...pose.map((value, i) => Math.abs(value - before.pose[i]!)))
    expect(apart, 'most a joint turned, degrees').toBeLessThan(1)
  })

  it('gives a copy: what the old solver does later does not move the hold', () => {
    const before = settled()
    const hold = before.ik.hold!
    const theta = Array.from(hold.theta)
    before.ik.solve(before.pose, new Float64Array([-0.4, 1, 0.2]), turn, undefined, DT)
    expect(Array.from(hold.theta)).toEqual(theta)
  })
})
