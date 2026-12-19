import { describe, expect, it } from 'vitest'

import { applyGaze, applyGazeToward, headDirectionOf } from '../src/skeleton/gaze'
import { bodyMeasuresOf } from '../src/skeleton/measures'
import { buildSkeleton, createPose, poseSlot } from '../src/skeleton/skeleton'

const man = buildSkeleton(bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30 }))

describe('a look toward a direction, whatever the pose turned the head to', () => {
  it('reads the head straight ahead at rest, and the turn a look gives it', () => {
    const pose = createPose(man)
    const rest = headDirectionOf(man, pose)
    expect(Math.abs(rest.yaw)).toBeLessThan(0.5)
    expect(Math.abs(rest.pitch)).toBeLessThan(0.5)
    applyGaze(man, pose, { yaw: 30, pitch: 10 })
    const turned = headDirectionOf(man, pose)
    // a look to the left turns the head to the left (positive yaw), a look down tilts it down
    expect(turned.yaw).toBeGreaterThan(20)
    expect(turned.pitch).toBeGreaterThan(5)
  })

  it('a trunk turned to the side by a guard: the plain look keeps the head off by the turn of the guard, the look toward lands within 3 degrees', () => {
    const guard = createPose(man)
    // pose angles are degrees; a fighting stance turns the trunk about 35 degrees to one side and the head a little
    guard[poseSlot(man, 'thoracic', 'twist')] = 20
    guard[poseSlot(man, 'lumbar', 'twist')] = 15
    guard[poseSlot(man, 'neck', 'twist')] = -5
    // the lumbar twist stops at its 5 degrees: the head points 20 degrees off the front
    const before = headDirectionOf(man, guard)
    expect(before.yaw).toBeCloseTo(20, 0)
    const plain = Float64Array.from(guard)
    applyGaze(man, plain, { yaw: 0, pitch: 0 })
    expect(Math.abs(headDirectionOf(man, plain).yaw)).toBeGreaterThan(15)
    const toward = Float64Array.from(guard)
    const after = applyGazeToward(man, toward, { yaw: 0, pitch: 0 })
    expect(Math.abs(after.yaw)).toBeLessThan(3)
    expect(Math.abs(after.pitch)).toBeLessThan(3)
  })
})
