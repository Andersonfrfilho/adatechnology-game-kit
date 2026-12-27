/**
 * A marched move pinned at one sample (`armPinAt`, specs/golpe-na-mira-design.md §13.3.4): the blow's arm goes through the aimed impact as asked, and no joint jumps on the
 * way in or out. The asked move turns the forearm faster than the arm can into the pin (a target the march out of the rest lags behind): the march alone misses the
 * pin, the pinned move holds it, and every step of it stays within the joints' rate (the windup's blend eased between two marches that each do).
 */
import { describe, expect, it } from 'vitest'

import { ARM_POSE_SIZE, ARM_RESIDUAL_SIZE, ARM_STATE_SIZE, ARM_TARGET_SIZE, armForward, armPinAt, armPushAt, armTrack } from '../src'
import type { ArmChainSpec } from '../src'
import { FRAME, LEFT_ARM, LEFT_SHOULDER, RIGHT_ARM, RIGHT_SHOULDER } from './helpers/arm-spec'

const COUNT = 40
const PIN = 24
/** The windup's blend crosses between two marches within the rate: a step may add the ease's own share of their gap, never a jump. */
const BLEND_SLACK = 0.15

/** The asked move: the arm's own states (so every target is one the arm can hold), the forearm turned 1.6 rad between the sample before the pin and the pin. */
const askedOf = (spec: ArmChainSpec, shoulder: readonly number[]): { targets: Float64Array; times: Float64Array } => {
  const side = spec.hinge === 1 ? 1 : -1
  const state = new Float64Array(ARM_STATE_SIZE)
  const pose = new Float64Array(ARM_POSE_SIZE)
  const targets = new Float64Array(COUNT * ARM_TARGET_SIZE)
  const times = new Float64Array(COUNT)
  for (let k = 0; k < COUNT; k++) {
    times[k] = k * FRAME
    const u = k / (COUNT - 1)
    state[0] = shoulder[0]! + side * 0.12 + 0.1 * u
    state[1] = -0.25 + 0.3 * u
    state[2] = -0.3 - 0.15 * u
    state[3] = 0.2 * u
    state[4] = k < PIN ? -0.7 : 0.9
    state[5] = 0.2
    state[6] = 0
    armForward(spec, shoulder, state, 0, pose, 0)
    for (let i = 0; i < 3; i++) targets[k * ARM_TARGET_SIZE + i] = pose[3 + i]!
    for (let i = 0; i < 4; i++) targets[k * ARM_TARGET_SIZE + 3 + i] = pose[6 + i]!
  }
  return { targets, times }
}

const seedOf = (targets: Float64Array): Float64Array => {
  const seed = new Float64Array(ARM_STATE_SIZE)
  for (let i = 0; i < 3; i++) seed[i] = targets[i]!
  return seed
}

describe('armPinAt: the move goes through its pinned sample', () => {
  for (const [name, spec, shoulder] of [
    ['right', RIGHT_ARM, RIGHT_SHOULDER],
    ['left', LEFT_ARM, LEFT_SHOULDER],
  ] as const) {
    it(`${name} arm: the march alone lags the pin, the pinned move holds it within the rate`, () => {
      const { targets, times } = askedOf(spec, shoulder)
      const marched = new Float64Array(COUNT * ARM_STATE_SIZE)
      const residuals = new Float64Array(COUNT * ARM_RESIDUAL_SIZE)
      armTrack(spec, shoulder, seedOf(targets), targets, times, COUNT, marched, residuals)
      // the march out of the rest cannot turn the forearm 1.6 rad in one frame
      expect(residuals[PIN * ARM_RESIDUAL_SIZE + 1]).toBeGreaterThan(0.2)

      const states = marched.slice()
      const pinned = new Float64Array(COUNT * ARM_RESIDUAL_SIZE)
      armPinAt(spec, shoulder, targets, times, COUNT, PIN, states, new Float64Array(COUNT * ARM_STATE_SIZE), pinned)
      expect(pinned[PIN * ARM_RESIDUAL_SIZE]).toBeLessThan(1e-3)
      expect(pinned[PIN * ARM_RESIDUAL_SIZE + 1]).toBeLessThan(0.01)
      // the rest is the march's own
      for (let i = 0; i < ARM_STATE_SIZE; i++) expect(states[i]).toBe(marched[i])
      // no joint (the swivel, the twist, the wrist's two swings) jumps between two samples
      const most = spec.rate * FRAME
      for (let k = 1; k < COUNT; k++) {
        for (const joint of [3, 4, 5, 6]) {
          const step = Math.abs(states[k * ARM_STATE_SIZE + joint]! - states[(k - 1) * ARM_STATE_SIZE + joint]!)
          expect(step, `sample ${k}, joint ${joint}`).toBeLessThan(most + (k <= PIN ? BLEND_SLACK : 1e-6))
        }
      }
    })

    it(`${name} arm: carried by a push between its ends and its pin, it moves there within the rate and stays at the rest, the pin and the end`, () => {
      const { targets, times } = askedOf(spec, shoulder)
      const states = new Float64Array(COUNT * ARM_STATE_SIZE)
      const back = new Float64Array(COUNT * ARM_STATE_SIZE)
      armTrack(spec, shoulder, seedOf(targets), targets, times, COUNT, states, null)
      armPinAt(spec, shoulder, targets, times, COUNT, PIN, states, back, null)
      const before = states.slice()
      const pushed = PIN >> 1
      const pushes = new Float64Array(COUNT * 3)
      pushes[pushed * 3 + 1] = 0.02
      armPushAt(spec, shoulder, pushes, times, COUNT, PIN, states, back)
      expect(states[pushed * ARM_STATE_SIZE + 1]! - before[pushed * ARM_STATE_SIZE + 1]!).toBeCloseTo(0.02, 6)
      for (const kept of [0, PIN, COUNT - 1])
        for (let i = 0; i < ARM_STATE_SIZE; i++) expect(states[kept * ARM_STATE_SIZE + i], `sample ${kept}, number ${i}`).toBe(before[kept * ARM_STATE_SIZE + i])
      const most = spec.rate * FRAME
      for (let k = 1; k < COUNT; k++)
        for (const joint of [4, 5, 6]) expect(Math.abs(states[k * ARM_STATE_SIZE + joint]! - states[(k - 1) * ARM_STATE_SIZE + joint]!), `sample ${k}, joint ${joint}`).toBeLessThan(most + 1e-6)
    })
  }
})
