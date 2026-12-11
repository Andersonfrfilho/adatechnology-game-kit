/**
 * The arm's two rate bounds on a track whose joint pins (specs/golpe-na-mira-design.md §12; police_baton's R jab, measured 2026-12-11): the wrist's travel and the elbow's turn in a
 * drawn frame, on synthetic sweeps of the hand across the body (pure, no room).
 *
 * Catch-up. A joint pinned at its limit holds the wrist back from the asked hand; when the asked hand comes back within reach the wrist closes the gap. A real arm that fell behind
 * does it at a bounded speed: the arm's farthest point, `upper + fore` from the shoulder, turns at no more than the joints' `rate`, so it gains at most
 * `rate × (upper + fore)` on the hand it follows (2 × 1000°/s × 0.58 m = 20.2 m/s). Between two neighbouring samples the wrist's travel is therefore at most the hand's own travel
 * plus that bound times the span. (Before the fix the wrist, held 0.4 m back, covered 0.333 m in one 4.4 ms span, 75 m/s, with the hand 0.05 m on.)
 *
 * Swivel across a sample. A span's swivel is limited in its own measure (the elbow carried by the least turn onto the span's new line); a frame that crosses from one span into the
 * next measures it across both lines at once, and that differs by the area the lines enclose. The kernel takes that area off the step, so a frame crossing a sample boundary in a
 * saturated stretch stays at or under `rate × frame` (it read 33.3343° against 33.3333° before).
 */
import { describe, expect, it } from 'vitest'

import { ARM_POSE_SIZE, ARM_RESIDUAL_SIZE, ARM_STATE_SIZE, ARM_TARGET_SIZE, armBlend, armForward, armStep, armTrack } from '../src'
import type { ArmChainSpec } from '../src'
import { FRAME, RIGHT_ARM, RIGHT_SHOULDER, swivelBetween, turnsOf } from './helpers/arm-spec'

const DEGREES = 180 / Math.PI
const CATCH_UP = RIGHT_ARM.rate * (RIGHT_ARM.upper + RIGHT_ARM.fore)

interface Sweep {
  readonly name: string
  readonly radius: number
  readonly height: number
  /** Radians the hand's bearing sweeps (out, then back). */
  readonly span: number
  /** Samples each way. */
  readonly each: number
  /** Seconds between samples. */
  readonly dt: number
}

/** Sweeps across the body that pin the elbow's swivel at its limit for several samples and then come back; the first is the police baton's R jab's own failure. */
const SWEEPS: readonly Sweep[] = [
  { name: 'wide, low, 4.4 ms', radius: 0.5, height: -0.2, span: 3.5, each: 14, dt: 0.0044 },
  { name: 'wide, low, 4.4 ms, longer', radius: 0.5, height: -0.2, span: 3.5, each: 24, dt: 0.0044 },
  { name: 'wide, high, 4.4 ms', radius: 0.4, height: 0.2, span: 3.5, each: 24, dt: 0.0044 },
  { name: 'wide, low, 10.5 ms', radius: 0.5, height: -0.2, span: 3.5, each: 14, dt: 0.0105 },
  { name: 'near, high, 10.5 ms', radius: 0.3, height: 0.2, span: 3.5, each: 24, dt: 0.0105 },
]

const build = (sweep: Sweep): { targets: Float64Array; times: Float64Array; count: number } => {
  const count = 2 * sweep.each
  const targets = new Float64Array(count * ARM_TARGET_SIZE)
  const times = new Float64Array(count)
  for (let k = 0; k < count; k++) {
    const u = k < sweep.each ? k / (sweep.each - 1) : (count - 1 - k) / (sweep.each - 1)
    const bearing = -0.3 + sweep.span * u * u * (3 - 2 * u)
    // the hand's x along the forearm's way, -z of the body: (x, y, z, w) of the turn that lays x on -z
    targets.set([RIGHT_SHOULDER[0] + sweep.radius * Math.sin(-bearing), sweep.height, -sweep.radius * Math.cos(bearing), 0, Math.SQRT1_2, 0, Math.SQRT1_2], k * ARM_TARGET_SIZE)
    times[k] = k * sweep.dt
  }
  return { targets, times, count }
}

const walk = (spec: ArmChainSpec, sweep: Sweep): { states: Float64Array; residuals: Float64Array; targets: Float64Array; times: Float64Array; count: number } => {
  const { targets, times, count } = build(sweep)
  const seed = Float64Array.of(RIGHT_SHOULDER[0], RIGHT_SHOULDER[1] - 0.55, RIGHT_SHOULDER[2], 0, 0, 0, 0)
  armStep(spec, RIGHT_SHOULDER, seed, 0, targets, 0, Infinity, seed, 0, null, 0)
  const states = new Float64Array(count * ARM_STATE_SIZE)
  const residuals = new Float64Array(count * ARM_RESIDUAL_SIZE)
  armTrack(spec, RIGHT_SHOULDER, seed, targets, times, count, states, residuals)
  return { states, residuals, targets, times, count }
}

const travel = (a: Float64Array, ai: number, b: Float64Array, bi: number): number => Math.hypot(a[ai]! - b[bi]!, a[ai + 1]! - b[bi + 1]!, a[ai + 2]! - b[bi + 2]!)

describe('the arm that fell behind catches up at a bounded speed', () => {
  it.each(SWEEPS)('$name: the wrist gains on the hand by no more than rate x (upper + fore), and a swivel pins on the way', (sweep) => {
    const { states, targets, times, count } = walk(RIGHT_ARM, sweep)
    let pinned = 0
    for (let k = 1; k < count; k++) {
      if (Math.abs(states[k * ARM_STATE_SIZE + 3]!) > RIGHT_ARM.swivel - 0.01) pinned++
      const dt = times[k]! - times[k - 1]!
      const wrist = travel(states, k * ARM_STATE_SIZE, states, (k - 1) * ARM_STATE_SIZE)
      const hand = travel(targets, k * ARM_TARGET_SIZE, targets, (k - 1) * ARM_TARGET_SIZE)
      expect(wrist - hand, `span ${k}: wrist travel beyond the hand's (m)`).toBeLessThanOrEqual(CATCH_UP * dt + 1e-9)
      expect(Math.abs(states[k * ARM_STATE_SIZE + 3]!), `sample ${k}: swivel within its limit`).toBeLessThanOrEqual(RIGHT_ARM.swivel + 1e-9)
      expect(Math.abs(states[k * ARM_STATE_SIZE + 4]!), `sample ${k}: twist within its limit`).toBeLessThanOrEqual(RIGHT_ARM.twist + 1e-9)
    }
    expect(pinned, 'samples with the swivel at its limit').toBeGreaterThan(0)
  })

  it('the wrist is back on the hand when the track ends where it began, and a second run gives the same bytes', () => {
    for (const sweep of SWEEPS) {
      const first = walk(RIGHT_ARM, sweep)
      const second = walk(RIGHT_ARM, sweep)
      expect(Array.from(second.states), sweep.name).toEqual(Array.from(first.states))
      const last = first.count - 1
      expect(first.residuals[last * ARM_RESIDUAL_SIZE]!, `${sweep.name}: wrist gap at the end (m)`).toBeLessThan(1e-3)
    }
  })
})

describe('the elbow turns by no more than the rate in a frame that crosses a sample', () => {
  it.each(SWEEPS)('$name: no drawn frame swivels past rate x frame', (sweep) => {
    const { states, times, count } = walk(RIGHT_ARM, sweep)
    const cap = RIGHT_ARM.rate * FRAME
    const state = new Float64Array(ARM_STATE_SIZE)
    const pose = new Float64Array(ARM_POSE_SIZE)
    let before: ReturnType<typeof turnsOf> | null = null
    let worst = 0
    let k = 0
    for (let t = times[0]!; t <= times[count - 1]!; t += FRAME) {
      while (k < count - 2 && times[k + 1]! <= t) k++
      const span = times[k + 1]! - times[k]!
      armBlend(RIGHT_ARM, RIGHT_SHOULDER, states, k * ARM_STATE_SIZE, states, (k + 1) * ARM_STATE_SIZE, span > 0 ? Math.min(1, (t - times[k]!) / span) : 1, state, 0)
      armForward(RIGHT_ARM, RIGHT_SHOULDER, state, 0, pose, 0)
      const now = turnsOf(RIGHT_SHOULDER, pose)
      if (before) worst = Math.max(worst, Math.abs(swivelBetween(before, now)))
      before = now
    }
    expect(worst * DEGREES, `${sweep.name}: elbow swivel in a frame (°)`).toBeLessThanOrEqual(cap * DEGREES + 1e-6)
  })
})
