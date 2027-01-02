/**
 * The arm as a chain of joints (src/arm/arm-chain.ts): a state comes back exactly from its own pose; the pose comes back from the inverse wherever the arm can lay it, and where
 * it cannot the gap reported is the gap drawn; the forearm's twist never wraps from one end to the other; an elbow that can stay, stays; no joint moves faster than the rate;
 * the same input gives the same bytes.
 */
import { describe, expect, it } from 'vitest'

import { ARM_POSE_SIZE, ARM_RESIDUAL_SIZE, ARM_STATE_SIZE, ARM_TARGET_SIZE, armForward, armStep, armSwivelBetween, armTrack, turnBetween } from '../src'
import type { ArmChainSpec } from '../src'
import { FRAME, RIGHT_ARM, RIGHT_SHOULDER, seeded, swivelBetween, turnsOf } from './helpers/arm-spec'

const EXACT = 1e-9
const reachAt = (spec: ArmChainSpec, bend: number): number => Math.sqrt(spec.upper ** 2 + spec.fore ** 2 + 2 * spec.upper * spec.fore * Math.cos(bend))

/** A state within every limit, its wrist off the line opposite the reference. */
const randomState = (spec: ArmChainSpec, shoulder: readonly number[], next: () => number): Float64Array => {
  const k = Math.hypot(...spec.reference)
  let x = 0
  let y = 0
  let z = 0
  for (;;) {
    x = 2 * next() - 1
    y = 2 * next() - 1
    z = 2 * next() - 1
    const length = Math.hypot(x, y, z)
    if (length < 0.1 || length > 1) continue
    x /= length
    y /= length
    z /= length
    if ((x * spec.reference[0] + y * spec.reference[1] + z * spec.reference[2]) / k > -0.8) break
  }
  const near = reachAt(spec, spec.bendMax)
  const far = reachAt(spec, spec.bendMin)
  const reach = near + (far - near) * (0.05 + 0.9 * next())
  const turn = 2 * Math.PI * next()
  const size = 0.9 * next()
  const cos = Math.cos(turn)
  const sin = Math.sin(turn)
  return Float64Array.of(
    shoulder[0]! + x * reach,
    shoulder[1]! + y * reach,
    shoulder[2]! + z * reach,
    (2 * next() - 1) * 1.4,
    (2 * next() - 1) * 1.5,
    cos * size * (cos >= 0 ? spec.swing.towardY : spec.swing.awayY),
    sin * size * (sin >= 0 ? spec.swing.towardZ : spec.swing.awayZ),
  )
}

/** The target that asks for `state`'s own pose. */
const targetOf = (spec: ArmChainSpec, state: Float64Array): Float64Array => {
  const pose = new Float64Array(ARM_POSE_SIZE)
  armForward(spec, RIGHT_SHOULDER, state, 0, pose, 0)
  return pose.slice(3, 3 + ARM_TARGET_SIZE)
}

/** The wrist's and the hand's gap between a pose and a target. */
const gapOf = (pose: Float64Array, target: Float64Array): [number, number] => [
  Math.hypot(pose[3]! - target[0]!, pose[4]! - target[1]!, pose[5]! - target[2]!),
  turnBetween(pose, 6, target, 3),
]

const REST = Float64Array.of(RIGHT_SHOULDER[0] + 0.02, -0.55, -0.05, 0, 0, 0, 0)

describe('the arm as a chain of joints', () => {
  it('a state comes back exactly from its own pose, stepped from itself', () => {
    const next = seeded(7)
    const out = new Float64Array(ARM_STATE_SIZE)
    const residual = new Float64Array(ARM_RESIDUAL_SIZE)
    let worst = 0
    for (let i = 0; i < 500; i++) {
      const state = randomState(RIGHT_ARM, RIGHT_SHOULDER, next)
      armStep(RIGHT_ARM, RIGHT_SHOULDER, state, 0, targetOf(RIGHT_ARM, state), 0, FRAME, out, 0, residual, 0)
      for (let j = 0; j < ARM_STATE_SIZE; j++) worst = Math.max(worst, Math.abs(out[j]! - state[j]!))
      worst = Math.max(worst, residual[0]!, residual[1]!)
    }
    expect(worst).toBeLessThan(EXACT)
  })

  it('the pose comes back from the inverse where the arm lays it, and the gap it reports elsewhere is the gap drawn', () => {
    const next = seeded(11)
    const out = new Float64Array(ARM_STATE_SIZE)
    const pose = new Float64Array(ARM_POSE_SIZE)
    const residual = new Float64Array(ARM_RESIDUAL_SIZE)
    let whole = 0
    let honest = 0
    const count = 400
    for (let i = 0; i < count; i++) {
      const target = targetOf(RIGHT_ARM, randomState(RIGHT_ARM, RIGHT_SHOULDER, next))
      armStep(RIGHT_ARM, RIGHT_SHOULDER, REST, 0, target, 0, Infinity, out, 0, residual, 0)
      armForward(RIGHT_ARM, RIGHT_SHOULDER, out, 0, pose, 0)
      const [wrist, hand] = gapOf(pose, target)
      if (Math.abs(wrist - residual[0]!) < EXACT && Math.abs(hand - residual[1]!) < EXACT) honest++
      if (wrist < EXACT && hand < EXACT) whole++
    }
    expect(honest).toBe(count)
    // every target is a pose the arm has: a first solve, free within the limits, lays it
    expect(whole).toBe(count)
  })

  it('the forearm\'s twist never wraps from one end to the other: asked on past a half turn, it stays on its own side and reports what it leaves', () => {
    const start = Float64Array.of(RIGHT_SHOULDER[0] + 0.1, -0.3, -0.35, 0.2, 1.5, 0.1, 0.05)
    const state = start.slice()
    const before = new Float64Array(ARM_STATE_SIZE)
    const residual = new Float64Array(ARM_RESIDUAL_SIZE)
    const step = RIGHT_ARM.rate * FRAME
    let least = Infinity
    for (let k = 1; k <= 16; k++) {
      // the hand turned on about the forearm, past the half turn where a wrapped angle reads the far end (a clamp of the wrapped angle laid it on -1.6 rad there)
      const asked = start.slice()
      asked[4] = 1.5 + 0.25 * k
      before.set(state)
      armStep(RIGHT_ARM, RIGHT_SHOULDER, before, 0, targetOf(RIGHT_ARM, asked), 0, FRAME, state, 0, residual, 0)
      least = Math.min(least, state[4]!)
      expect(Math.abs(state[4]! - before[4]!)).toBeLessThanOrEqual(step + EXACT)
    }
    expect(least).toBeGreaterThan(0)
    // the last ask is 1.5 + 4 rad round the forearm: what the arm cannot turn is shown, not hidden
    expect(residual[1]).toBeGreaterThan(0.5)
  })

  it('an elbow that can stay, stays: two arms asked the same hand keep their own sides', () => {
    const state = Float64Array.of(RIGHT_SHOULDER[0] + 0.05, -0.25, -0.4, 0.2, 0.3, 0.1, 0)
    const target = targetOf(RIGHT_ARM, state)
    const residual = new Float64Array(ARM_RESIDUAL_SIZE)
    for (const swivel of [-0.4, 0.6]) {
      const prev = state.slice()
      prev[3] = swivel
      const out = new Float64Array(ARM_STATE_SIZE)
      armStep(RIGHT_ARM, RIGHT_SHOULDER, prev, 0, target, 0, FRAME, out, 0, residual, 0)
      expect(out[3]).toBeCloseTo(swivel, 12)
      expect(residual[1]).toBeLessThan(EXACT)
    }
  })

  it('the elbow\'s turn between two states is the drawn elbow\'s, not the difference of their swivels, whose zero turns with the line', () => {
    const next = seeded(31)
    const [a, b] = [new Float64Array(ARM_POSE_SIZE), new Float64Array(ARM_POSE_SIZE)]
    let worst = 0
    let differs = 0
    for (let i = 0; i < 200; i++) {
      const from = randomState(RIGHT_ARM, RIGHT_SHOULDER, next)
      const to = randomState(RIGHT_ARM, RIGHT_SHOULDER, next)
      armForward(RIGHT_ARM, RIGHT_SHOULDER, from, 0, a, 0)
      armForward(RIGHT_ARM, RIGHT_SHOULDER, to, 0, b, 0)
      const drawn = Math.abs(swivelBetween(turnsOf(RIGHT_SHOULDER, a), turnsOf(RIGHT_SHOULDER, b)))
      worst = Math.max(worst, Math.abs(armSwivelBetween(RIGHT_ARM, RIGHT_SHOULDER, from, 0, to, 0) - drawn))
      differs = Math.max(differs, Math.abs(Math.abs(to[3]! - from[3]!) - drawn))
    }
    expect(worst).toBeLessThan(1e-6)
    expect(differs, 'the swivels alone say another turn').toBeGreaterThan(0.5)
  })

  it('no joint moves faster than the rate, asked anything at every step', () => {
    const next = seeded(23)
    const state = REST.slice()
    const before = new Float64Array(ARM_STATE_SIZE)
    const posed = new Float64Array(ARM_POSE_SIZE)
    const pose = new Float64Array(ARM_POSE_SIZE)
    const step = RIGHT_ARM.rate * FRAME
    let worst = 0
    let worstRound = 0
    let pinned = 0
    for (let i = 0; i < 600; i++) {
      before.set(state)
      armStep(RIGHT_ARM, RIGHT_SHOULDER, before, 0, targetOf(RIGHT_ARM, randomState(RIGHT_ARM, RIGHT_SHOULDER, next)), 0, FRAME, state, 0, null, 0)
      // the elbow's turn round the line, read off the drawn arms (the swivel's own zero turns with the line); a wrist thrown across the body in one step can carry the elbow
      // past its limit, and the limit then sets it: it stands exactly on it
      armForward(RIGHT_ARM, RIGHT_SHOULDER, before, 0, posed, 0)
      armForward(RIGHT_ARM, RIGHT_SHOULDER, state, 0, pose, 0)
      const round = swivelBetween(turnsOf(RIGHT_SHOULDER, posed), turnsOf(RIGHT_SHOULDER, pose))
      if (Math.abs(state[3]!) === RIGHT_ARM.swivel) pinned++
      else worstRound = Math.max(worstRound, Math.abs(round))
      worst = Math.max(worst, Math.abs(state[4]! - before[4]!), Math.hypot(state[5]! - before[5]!, state[6]! - before[6]!))
      expect(Math.abs(state[3]!)).toBeLessThanOrEqual(RIGHT_ARM.swivel)
      expect(Math.abs(state[4]!)).toBeLessThanOrEqual(RIGHT_ARM.twist)
    }
    expect(worst).toBeLessThanOrEqual(step + EXACT)
    expect(worstRound).toBeLessThanOrEqual(step + EXACT)
    expect(pinned).toBeLessThan(300)
  })

  it('a wrist thrown across the body is held back: the elbow stays in its range and never goes round faster than the rate, pinned or not', () => {
    const next = seeded(29)
    const state = REST.slice()
    const before = new Float64Array(ARM_STATE_SIZE)
    const posed = new Float64Array(ARM_POSE_SIZE)
    const pose = new Float64Array(ARM_POSE_SIZE)
    const residual = new Float64Array(ARM_RESIDUAL_SIZE)
    const step = RIGHT_ARM.rate * FRAME
    let worstRound = 0
    let held = 0
    for (let i = 0; i < 600; i++) {
      before.set(state)
      armStep(RIGHT_ARM, RIGHT_SHOULDER, before, 0, targetOf(RIGHT_ARM, randomState(RIGHT_ARM, RIGHT_SHOULDER, next)), 0, FRAME, state, 0, residual, 0)
      armForward(RIGHT_ARM, RIGHT_SHOULDER, before, 0, posed, 0)
      armForward(RIGHT_ARM, RIGHT_SHOULDER, state, 0, pose, 0)
      worstRound = Math.max(worstRound, Math.abs(swivelBetween(turnsOf(RIGHT_SHOULDER, posed), turnsOf(RIGHT_SHOULDER, pose))))
      if (residual[0]! > 1e-6) held++
      expect(Math.abs(state[3]!)).toBeLessThanOrEqual(RIGHT_ARM.swivel)
    }
    expect(worstRound).toBeLessThanOrEqual(step + 1e-6)
    // the hold is the exception: most wrists asked are had
    expect(held).toBeLessThan(300)
  })

  it('a state handed in past the elbow\'s range comes back toward it within the rate, never by a jump', () => {
    const step = RIGHT_ARM.rate * FRAME
    const prev = REST.slice()
    prev[3] = RIGHT_ARM.swivel + 3 * step
    const out = new Float64Array(ARM_STATE_SIZE)
    armStep(RIGHT_ARM, RIGHT_SHOULDER, prev, 0, targetOf(RIGHT_ARM, prev), 0, FRAME, out, 0, null, 0)
    expect(out[3]).toBeGreaterThanOrEqual(prev[3]! - step - 1e-9)
    expect(out[3]).toBeLessThan(prev[3]!)
  })

  it('a whole move gives the same bytes every time', () => {
    const next = seeded(31)
    const count = 40
    const targets = new Float64Array(count * ARM_TARGET_SIZE)
    const times = new Float64Array(count)
    for (let k = 0; k < count; k++) {
      targets.set(targetOf(RIGHT_ARM, randomState(RIGHT_ARM, RIGHT_SHOULDER, next)), k * ARM_TARGET_SIZE)
      times[k] = k * 0.02
    }
    const run = (): Float64Array => {
      const states = new Float64Array(count * ARM_STATE_SIZE)
      armTrack(RIGHT_ARM, RIGHT_SHOULDER, REST, targets, times, count, states, new Float64Array(count * ARM_RESIDUAL_SIZE))
      return states
    }
    expect(Buffer.from(run().buffer).equals(Buffer.from(run().buffer))).toBe(true)
  })
})
