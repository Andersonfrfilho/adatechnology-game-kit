/**
 * An arm laid through a whole move at once (`armThread`): its hand is where it is asked on every sample, its elbow goes round within the arm's rate whatever each sample alone would
 * have it do, and it takes the side that costs least over the move, not the one the first samples do.
 */
import { describe, expect, it } from 'vitest'

import { ARM_POSE_SIZE, ARM_STATE_SIZE, ARM_TARGET_SIZE, ARM_THREAD_CELL, armEasiest, armForward, armLay, armSwivelBetween, armThread } from '../src'
import { RIGHT_ARM, RIGHT_SHOULDER, seeded } from './helpers/arm-spec'

const COUNT = 60
const SECONDS = 0.6
const spec = RIGHT_ARM
const times = Float64Array.from({ length: COUNT }, (_, k) => (SECONDS * k) / (COUNT - 1))
/** The wrist round an arc before the shoulder, the hand turned as the arm has it at rest. */
const targets = new Float64Array(COUNT * ARM_TARGET_SIZE)
for (let k = 0; k < COUNT; k++) {
  const angle = -0.6 + (1.2 * k) / (COUNT - 1)
  const reach = (spec.upper + spec.fore) * 0.75
  const state = Float64Array.of(RIGHT_SHOULDER[0]! + reach * Math.sin(angle), RIGHT_SHOULDER[1]! - 0.1, RIGHT_SHOULDER[2]! + reach * Math.cos(angle) * Math.sign(spec.reference[2]), 0, 0, 0, 0)
  const pose = new Float64Array(ARM_POSE_SIZE)
  armForward(spec, RIGHT_SHOULDER, state, 0, pose, 0)
  targets.set(pose.subarray(3, 3 + ARM_TARGET_SIZE), k * ARM_TARGET_SIZE)
}
const thread = (costOf: (k: number, pose: Float64Array, short: number) => number, start = Number.NaN): Float64Array => {
  const states = new Float64Array(COUNT * ARM_STATE_SIZE)
  // the sample drawn already is the caller's
  if (!Number.isNaN(start)) armLay(spec, RIGHT_SHOULDER, targets, 0, start, states, 0)
  armThread(spec, RIGHT_SHOULDER, targets, times, COUNT, start, 0, false, costOf, states, new Float64Array(COUNT * ARM_THREAD_CELL))
  return states
}
const swivels = (states: Float64Array): number[] => Array.from({ length: COUNT }, (_, k) => states[k * ARM_STATE_SIZE + 3]!)
const fastest = (states: Float64Array): number => {
  let most = 0
  for (let k = 1; k < COUNT; k++) most = Math.max(most, armSwivelBetween(spec, RIGHT_SHOULDER, states, (k - 1) * ARM_STATE_SIZE, states, k * ARM_STATE_SIZE) / (times[k]! - times[k - 1]!))
  return most
}

describe('an arm laid through a whole move', () => {
  it('has its wrist where it is asked on every sample', () => {
    const states = thread(() => 0)
    for (let k = 0; k < COUNT * ARM_TARGET_SIZE; k += ARM_TARGET_SIZE) {
      const at = (k / ARM_TARGET_SIZE) * ARM_STATE_SIZE
      expect(Math.hypot(states[at]! - targets[k]!, states[at + 1]! - targets[k + 1]!, states[at + 2]! - targets[k + 2]!)).toBeLessThan(1e-9)
    }
  })

  it('stays on its rest elbow where nothing is in the way', () => {
    for (const swivel of swivels(thread(() => 0))) expect(Math.abs(swivel)).toBeLessThan(0.15)
  })

  it('goes to the other side within its rate where a side is taken from it halfway, and starts there early', () => {
    // free one way at first, the other way from the middle on: a sample's own best jumps there in one step
    const states = thread((k, pose) => {
      const side = pose[0]! - RIGHT_SHOULDER[0]!
      return 40 * (k < COUNT / 2 ? Math.max(0, side) : Math.max(0, 0.12 - side))
    })
    expect(fastest(states)).toBeLessThanOrEqual(spec.rate * 1.01)
    expect(Math.abs(swivels(states)[COUNT - 1]! - swivels(states)[0]!)).toBeGreaterThan(0.2)
  })

  it('starts from the arm already drawn, which stays, and goes on from it within its rate', () => {
    const states = thread(() => 0, 0.7)
    expect(states[3]).toBeCloseTo(0.7, 9)
    expect(fastest(states)).toBeLessThanOrEqual(spec.rate * 1.01)
  })

  it('never takes the hand from one end of the forearm twist to the other between two samples', () => {
    // the hand asked turns on past the end of the twist: past half a turn from the middle, the other end is the nearer one
    const turning = targets.slice()
    const state = new Float64Array(ARM_STATE_SIZE)
    const pose = new Float64Array(ARM_POSE_SIZE)
    for (let k = 0; k < COUNT; k++) {
      state.set([targets[k * ARM_TARGET_SIZE]!, targets[k * ARM_TARGET_SIZE + 1]!, targets[k * ARM_TARGET_SIZE + 2]!, 0, 1.2 + (2.6 * k) / (COUNT - 1), 0, 0])
      armForward(spec, RIGHT_SHOULDER, state, 0, pose, 0)
      turning.set(pose.subarray(3, 3 + ARM_TARGET_SIZE), k * ARM_TARGET_SIZE)
    }
    const states = new Float64Array(COUNT * ARM_STATE_SIZE)
    armThread(spec, RIGHT_SHOULDER, turning, times, COUNT, Number.NaN, COUNT >> 1, false, () => 0, states, new Float64Array(COUNT * ARM_THREAD_CELL))
    let most = 0
    for (let k = 1; k < COUNT; k++) most = Math.max(most, Math.abs(states[k * ARM_STATE_SIZE + 4]! - states[(k - 1) * ARM_STATE_SIZE + 4]!) / (times[k]! - times[k - 1]!))
    expect(most).toBeLessThanOrEqual(spec.rate * 1.01)
  })

  it('asks a hold with the elbow that costs least, the hand short of it only where the arm does not lay it', () => {
    const next = seeded(7)
    const state = new Float64Array(ARM_STATE_SIZE)
    const pose = new Float64Array(ARM_POSE_SIZE)
    const out = new Float64Array(ARM_STATE_SIZE)
    const best = new Uint8Array(1)
    const swivel = spec.swivel / 6
    for (let i = 0; i < 400; i++) {
      state.set([RIGHT_SHOULDER[0]! + next() * 0.3 - 0.1, next() * 0.5 - 0.3, -0.2 - next() * 0.25, swivel, (next() - 0.5) * 6, (next() - 0.5) * 3, (next() - 0.5) * 1.4])
      armForward(spec, RIGHT_SHOULDER, state, 0, pose, 0)
      const target = pose.slice(3, 3 + ARM_TARGET_SIZE)
      const left = armLay(spec, RIGHT_SHOULDER, target, 0, swivel, out, 0)
      // the elbow it was laid with is one of those asked: any other costs more
      const short = armEasiest(spec, RIGHT_SHOULDER, target, 0, false, (at, off) => (Math.hypot(at[0]! - pose[0]!, at[1]! - pose[1]!, at[2]! - pose[2]!) < 1e-6 ? off : 9), best)
      if (left < 1e-6) expect(short, `hold ${i}`).toBeLessThan(0.12)
      else if (left > 0.4) expect(short, `hold ${i}`).toBeGreaterThan(0.05)
    }
  })

  it('says how far the hand is left off the turn asked', () => {
    const out = new Float64Array(ARM_STATE_SIZE)
    expect(armLay(spec, RIGHT_SHOULDER, targets, 0, 0, out, 0)).toBeLessThan(1e-6)
    // half a turn about the hand's own x is past the forearm's twist
    const turned = targets.slice(0, ARM_TARGET_SIZE)
    const [x, y, z, w] = [turned[3]!, turned[4]!, turned[5]!, turned[6]!]
    turned.set([w, z, -y, -x], 3)
    expect(armLay(spec, RIGHT_SHOULDER, turned, 0, 0, out, 0)).toBeGreaterThan(0.5)
  })
})
