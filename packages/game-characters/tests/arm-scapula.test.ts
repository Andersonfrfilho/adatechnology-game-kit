/**
 * The shoulder blade in the arm's chain (specs/golpe-na-mira-design.md §13.8–13.9): a wrist past the arm's own reach (the elbow at its least bend) is reached by the shoulder
 * blade sliding the shoulder toward it, by what it lies past the arm and at most `ArmChainSpec.protraction` (`ARM_REACH.protraction`, 11 cm: the scapula glides about 15 cm
 * on the chest wall, Kapandji vol. 1; it moves with the arm, Inman et al. 1944), forward, up and back alike. Inside the arm's reach the shoulder stays where it is, and past the
 * slide the arm wins: the gap is the residual. The upper arm and the forearm keep their lengths from the slid shoulder.
 */
import { describe, expect, it } from 'vitest'

import { ARM_POSE_SIZE, ARM_REACH, ARM_RESIDUAL_SIZE, ARM_STATE_SIZE, ARM_TARGET_SIZE, armForward, armStep } from '../src'
import type { ArmChainSpec } from '../src'
import { RIGHT_ARM, RIGHT_SHOULDER } from './helpers/arm-spec'

const SCAPULA: ArmChainSpec = { ...RIGHT_ARM, protraction: ARM_REACH.protraction }
const FAR = Math.sqrt(SCAPULA.upper ** 2 + SCAPULA.fore ** 2 + 2 * SCAPULA.upper * SCAPULA.fore * Math.cos(SCAPULA.bendMin))

/** The arm solved free for a wrist `off` metres from the shoulder along `direction`: the wrist's gap, the slide, and the bones' lengths from the slid shoulder. */
const reachFor = (spec: ArmChainSpec, direction: readonly [number, number, number], off: number) => {
  const length = Math.hypot(...direction)
  const target = new Float64Array(ARM_TARGET_SIZE)
  for (let i = 0; i < 3; i++) target[i] = RIGHT_SHOULDER[i]! + (direction[i]! / length) * off
  target[6] = 1
  const seed = new Float64Array(ARM_STATE_SIZE)
  seed.set(target.subarray(0, 3))
  const state = new Float64Array(ARM_STATE_SIZE)
  const residual = new Float64Array(ARM_RESIDUAL_SIZE)
  armStep(spec, RIGHT_SHOULDER, seed, 0, target, 0, Infinity, state, 0, residual, 0)
  const pose = new Float64Array(ARM_POSE_SIZE)
  armForward(spec, RIGHT_SHOULDER, state, 0, pose, 0)
  const slid = [pose[10]!, pose[11]!, pose[12]!]
  return {
    gap: residual[0]!,
    slide: Math.hypot(slid[0]! - RIGHT_SHOULDER[0], slid[1]! - RIGHT_SHOULDER[1], slid[2]! - RIGHT_SHOULDER[2]),
    upper: Math.hypot(pose[0]! - slid[0]!, pose[1]! - slid[1]!, pose[2]! - slid[2]!),
    fore: Math.hypot(pose[3]! - pose[0]!, pose[4]! - pose[1]!, pose[5]! - pose[2]!),
  }
}

describe('the shoulder blade in the arm chain', () => {
  for (const [name, direction] of [
    ['forward', [0.3, 0, -1]],
    ['up', [0.2, 1, -0.3]],
    ['back', [0.4, -0.2, 1]],
  ] as const) {
    it(`a wrist ${name} past the arm is reached by the slide, at most ARM_REACH.protraction`, () => {
      const inside = reachFor(SCAPULA, direction, FAR - 0.05)
      expect(inside.slide).toBeLessThan(1e-9)
      expect(inside.gap).toBeLessThan(1e-6)

      const past = reachFor(SCAPULA, direction, FAR + 0.08)
      expect(past.slide).toBeCloseTo(0.08, 6)
      expect(past.gap).toBeLessThan(1e-6)
      expect(past.upper).toBeCloseTo(SCAPULA.upper, 6)
      expect(past.fore).toBeCloseTo(SCAPULA.fore, 6)

      const beyond = reachFor(SCAPULA, direction, FAR + ARM_REACH.protraction + 0.05)
      expect(beyond.slide).toBeCloseTo(ARM_REACH.protraction, 6)
      expect(beyond.gap).toBeCloseTo(0.05, 6)
    })
  }

  it('an arm with no shoulder blade (no protraction) keeps its shoulder: the wrist past it is the residual', () => {
    const fixed = reachFor(RIGHT_ARM, [0.3, 0, -1], FAR + 0.08)
    expect(fixed.slide).toBeLessThan(1e-9)
    expect(fixed.gap).toBeCloseTo(0.08, 6)
  })
})
