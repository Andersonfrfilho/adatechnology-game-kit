/**
 * The arm's chain steps with no allocation (src/arm/arm-chain.ts): states, targets and residuals are the caller's, the module's scratch is made once. What a step still touches on
 * the heap is the doubles V8 boxes across calls it did not inline: measured alone, once tiered up (a test file of its own, as strike-hand-path-alloc of game-weapons).
 */
import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'

import { describe, expect, it } from 'vitest'

import { ARM_POSE_SIZE, ARM_RESIDUAL_SIZE, ARM_STATE_SIZE, ARM_TARGET_SIZE, armForward, armStep } from '../src'
import { FRAME, RIGHT_ARM, RIGHT_SHOULDER } from './helpers/arm-spec'

/** Heap a tiered-up step may touch, bytes: a few boxed doubles. One Float64Array a step would be ~100 bytes, one a swivel tried ~7 KB. */
const BYTES_PER_STEP = 192
const WARM_STEPS = 20_000
const MEASURED_STEPS = 1000
const TARGETS = 32

describe('the arm\'s chain allocates nothing', () => {
  it('allocates nothing over 1000 steps', () => {
    setFlagsFromString('--expose-gc')
    const collect = runInNewContext('gc') as () => void
    const pose = new Float64Array(ARM_POSE_SIZE)
    const targets = new Float64Array(TARGETS * 7)
    const state = Float64Array.of(RIGHT_SHOULDER[0], -0.5, -0.1, 0, 0, 0, 0)
    for (let k = 0; k < TARGETS; k++) {
      const asked = Float64Array.of(RIGHT_SHOULDER[0] + 0.3 * Math.sin(k), -0.3 + 0.2 * Math.cos(k), -0.35, 0.5 * Math.sin(2 * k), 1.2 * Math.cos(k), 0.3 * Math.sin(k), 0.1)
      armForward(RIGHT_ARM, RIGHT_SHOULDER, asked, 0, pose, 0)
      targets.set(pose.subarray(3, 3 + ARM_TARGET_SIZE), k * 7)
    }
    const out = new Float64Array(ARM_STATE_SIZE)
    const residual = new Float64Array(ARM_RESIDUAL_SIZE)
    const run = (steps: number): void => {
      for (let i = 0; i < steps; i++) {
        armStep(RIGHT_ARM, RIGHT_SHOULDER, state, 0, targets, (i % TARGETS) * 7, FRAME, out, 0, residual, 0)
        state.set(out)
      }
    }
    run(WARM_STEPS)
    collect()
    const before = process.memoryUsage().heapUsed
    run(MEASURED_STEPS)
    const perStep = (process.memoryUsage().heapUsed - before) / MEASURED_STEPS
    expect(perStep, `${perStep.toFixed(0)} bytes a step`).toBeLessThan(BYTES_PER_STEP)
  })
})
