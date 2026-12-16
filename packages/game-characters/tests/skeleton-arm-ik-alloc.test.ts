import { describe, expect, it } from 'vitest'

import { measureFrames } from '../../game-test-room/tests/alloc/frame-alloc'
import { createArmIk } from '../src/skeleton/arm-ik'
import { bodyMeasuresOf } from '../src/skeleton/measures'
import { buildSkeleton, createPose, createPosedSkeleton, poseSkeleton } from '../src/skeleton/skeleton'

/**
 * The arm's inverse kinematics is a frame's work (every body of the row holds a tool): tracking a target, and falling short of one. The budget is DECLARED, not zero: the Jacobian is measured by
 * posing the whole skeleton eight times a step and `poseSkeleton` boxes a few numbers each call (the solver itself holds none: it is a kilobyte a solve, three steps), so the 512 bytes of the
 * other meters wait for an arm-only forward pass (the follow-up).
 */
const FRAMES = 40
const SOLVE_BYTES = 2048
const WARM_FRAMES = 6000

describe('the arm reaching for a wrist stays inside its declared allocation per frame', () => {
  it.each([
    ['tracking a target it reaches', 0.05],
    ['falling short of a target out of reach', 0.5],
  ] as const)('%s', async (_name, far) => {
    const skeleton = buildSkeleton(bodyMeasuresOf({ stature: 1.75, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
    const ik = createArmIk(skeleton, 'R')
    const pose = createPose(skeleton)
    const posed = createPosedSkeleton(skeleton)
    poseSkeleton(skeleton, pose, posed, false)
    const wrist = new Float64Array([-0.3 - far, 1.2, 0.3])
    const turn = new Float64Array([0, 0, 0, 1])
    let t = 0
    const frame = (): void => {
      t += 0.01
      wrist[0] = -0.3 - far + 0.05 * Math.sin(t * 6)
      ik.solve(pose, wrist, turn)
    }
    for (let i = 0; i < WARM_FRAMES; i++) frame()
    const run = await measureFrames(frame, FRAMES)
    expect(run.frames, 'frames measured').toBeGreaterThan(FRAMES / 4)
    expect(run.medianBytes, 'bytes the middle frame allocated').toBeLessThanOrEqual(SOLVE_BYTES)
  })
})
