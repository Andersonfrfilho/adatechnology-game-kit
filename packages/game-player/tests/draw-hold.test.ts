import { describe, expect, it } from 'vitest'

import { DRAW_HOLD_DEFAULTS, archerHoldN, createDrawHold, steadyHoldSeconds } from '../src'
import type { DrawHold } from '../src'

const DT = 1 / 60
/** A 40 lb recurve at full draw: 178 N held, no let-off. */
const RECURVE_N = 178
/** A 60 lb compound bow letting off 75 % at full draw. */
const COMPOUND_N = 267 * 0.25

/** Holds `heldN` for `seconds` and returns the largest sway seen (rad). */
const hold = (arm: DrawHold, heldN: number, seconds: number): number => {
  let most = 0
  for (let t = 0; t < seconds; t += DT) {
    arm.step(DT, heldN)
    most = Math.max(most, Math.hypot(arm.swayPitch, arm.swayYaw))
  }
  return most
}

describe('a bow held drawn tires the arm', () => {
  it('holds steady for about 3 s with a 40 lb recurve, and a let-off compound bow about three times longer', () => {
    const steady = steadyHoldSeconds(RECURVE_N, archerHoldN())
    expect(steady).toBeGreaterThan(2)
    expect(steady).toBeLessThan(4)
    expect(steadyHoldSeconds(COMPOUND_N, archerHoldN()) / steady).toBeCloseTo(RECURVE_N / COMPOUND_N, 6)
    // a stronger archer holds longer
    expect(steadyHoldSeconds(RECURVE_N, archerHoldN(8))).toBeGreaterThan(steady)
  })

  it('does not sway in the first second, sways after the steady time, more the longer it is held', () => {
    const arm = createDrawHold({ seed: 3 })
    expect(hold(arm, RECURVE_N, 1)).toBeLessThan(1e-6)
    hold(arm, RECURVE_N, 3)
    const early = hold(arm, RECURVE_N, 2)
    expect(early).toBeGreaterThan(0.001)
    const late = hold(arm, RECURVE_N, 4)
    expect(late).toBeGreaterThan(early)
    expect(late).toBeLessThanOrEqual(DRAW_HOLD_DEFAULTS.maxSwayRad + 1e-9)
  })

  it('wanders smoothly: no step turns the bore by more than a sliver', () => {
    const arm = createDrawHold({ seed: 5 })
    let jump = 0
    for (let t = 0; t < 15; t += DT) {
      arm.step(DT, RECURVE_N)
      jump = Math.max(jump, Math.hypot(arm.turnPitch, arm.turnYaw))
    }
    // 2.5 knots a second: a full swing takes a few frames, never one
    expect(jump).toBeLessThan(DRAW_HOLD_DEFAULTS.maxSwayRad * 0.2)
  })

  it('rests when the string is let down: the sway fades at once and the next hold is steady again', () => {
    const arm = createDrawHold({ seed: 7 })
    hold(arm, RECURVE_N, 10)
    const tired = arm.fatigue
    expect(tired).toBeGreaterThan(0.8)
    hold(arm, 0, 1)
    expect(Math.hypot(arm.swayPitch, arm.swayYaw)).toBeLessThan(1e-4)
    hold(arm, 0, 20)
    expect(arm.fatigue).toBeLessThan(tired * 0.05)
    expect(hold(arm, RECURVE_N, 1)).toBeLessThan(1e-6)
  })

  it('held past what the arm gives, the string creeps forward', () => {
    const arm = createDrawHold({ seed: 9 })
    hold(arm, RECURVE_N, 10)
    expect(arm.draw).toBe(1)
    hold(arm, RECURVE_N, 4)
    expect(arm.draw).toBeLessThan(1)
    hold(arm, RECURVE_N, 60)
    expect(arm.draw).toBe(DRAW_HOLD_DEFAULTS.minDraw)
    hold(arm, 0, DT)
    expect(arm.draw).toBe(1)
  })

  it('the same seed and the same steps give the same sway, another seed another', () => {
    const trace = (seed: number): number[] => {
      const arm = createDrawHold({ seed })
      const out: number[] = []
      for (let i = 0; i < 600; i++) {
        arm.step(DT, RECURVE_N)
        out.push(arm.swayPitch, arm.swayYaw)
      }
      return out
    }
    expect(trace(11)).toEqual(trace(11))
    expect(trace(12)).not.toEqual(trace(11))
  })
})
