import { describe, expect, it } from 'vitest'
import type { BodyGesture } from '@adatechnology/game-contracts'

import { GESTURE_ARM_REACH, GESTURE_TIMING, createGestureTimeline, gestureHandOf, gestureHandPose } from '../src'
import type { GesturePhase, Pose } from '../src'

const SHOULDER = [0.2, 1.45, 0] as const
const REST: Pose = { position: [0.2, 1.1, -0.3], quaternion: [0, 0, 0, 1] }
const BUTTON = [0.2, 1.2, -0.55] as const
const distance = (a: readonly number[], b: readonly number[]): number => Math.hypot((a[0] ?? 0) - (b[0] ?? 0), (a[1] ?? 0) - (b[1] ?? 0), (a[2] ?? 0) - (b[2] ?? 0))
const hand = (gesture: BodyGesture, phase: GesturePhase, progress: number, at: readonly [number, number, number] = BUTTON) =>
  gestureHandPose({ gesture, hand: 'R', phase, progress, shoulder: SHOULDER, rest: REST, at, yaw: 0 })

describe('the body works a control with the hand (CLAUDE.md §18)', () => {
  it('reach, act and back, and the thing reacts once, when the hand is on it', () => {
    const timeline = createGestureTimeline('press')
    expect(timeline.duration).toBeCloseTo(GESTURE_TIMING.reach + GESTURE_TIMING.act.press + GESTURE_TIMING.back)
    const seen: string[] = []
    let acted = 0
    for (let k = 0; k < 120; k++) {
      const step = timeline.advance(1 / 60)
      if (seen.at(-1) !== step.phase) seen.push(step.phase)
      if (step.acted) {
        acted++
        expect(step.phase).not.toBe('reach')
      }
      if (step.done) break
    }
    expect(seen).toEqual(['reach', 'act', 'back'])
    expect(acted).toBe(1)
  })

  it('a paper is read as it is held up, not after it is lowered', () => {
    const timeline = createGestureTimeline('read')
    let at = -1
    for (let k = 0; k < 200 && at < 0; k++) if (timeline.advance(1 / 60).acted) at = (k + 1) / 60
    expect(at).toBeLessThan(GESTURE_TIMING.reach + 0.05)
  })

  it('the hand leaves the rest, gets to the button with the finger straight and comes back', () => {
    expect(distance(hand('press', 'reach', 0).pose.position, REST.position)).toBeLessThan(1e-6)
    const pressing = hand('press', 'act', 0.5)
    expect(distance(pressing.pose.position, BUTTON)).toBeLessThan(0.02)
    expect(pressing.index).toBe(0)
    expect(distance(hand('press', 'back', 1).pose.position, REST.position)).toBeLessThan(1e-6)
  })

  it('a knob is turned a quarter in the hand, and the hand ends where it began the turn', () => {
    const begin = hand('turn', 'act', 0).pose
    const end = hand('turn', 'act', 1).pose
    expect(distance(begin.position, end.position)).toBeLessThan(1e-6)
    const dot = Math.abs(begin.quaternion.reduce((sum, value, i) => sum + value * (end.quaternion[i] ?? 0), 0))
    expect(2 * Math.acos(Math.min(1, dot))).toBeCloseTo(Math.PI / 2, 3)
  })

  it('the hand round a knob turns with the knob: about its axis, the way it goes on or off', () => {
    const axis = [0, 0, 1] as const
    const turned = (angle: number) => {
      const params = { gesture: 'turn' as const, hand: 'R' as const, shoulder: SHOULDER, rest: REST, at: BUTTON, yaw: 0, turn: { axis, angle } }
      const begin = gestureHandPose({ ...params, phase: 'act', progress: 0 }).pose.quaternion
      const end = gestureHandPose({ ...params, phase: 'act', progress: 1 }).pose.quaternion
      // the turn from the start of the act to its end, as an axis-angle in the world: end = r * begin
      const [bx, by, bz, bw] = begin
      const [ex, ey, ez, ew] = end
      const r = [ew * -bx + ex * bw + ey * -bz - ez * -by, ew * -by - ex * -bz + ey * bw + ez * -bx, ew * -bz + ex * -by - ey * -bx + ez * bw, ew * bw - ex * -bx - ey * -by - ez * -bz]
      const sign = (r[3] ?? 0) < 0 ? -1 : 1
      const half = Math.acos(Math.min(1, Math.abs(r[3] ?? 0)))
      const along = ((r[0] ?? 0) * axis[0] + (r[1] ?? 0) * axis[1] + (r[2] ?? 0) * axis[2]) * sign
      return Math.sign(along) * 2 * half
    }
    expect(turned(0.9)).toBeCloseTo(0.9, 5)
    expect(turned(-0.9)).toBeCloseTo(-0.9, 5)
  })

  it('a point out of reach is touched at the end of the arm, never with the arm stretched past it', () => {
    const far = [0.2, 1.2, -3] as const
    for (const phase of ['act', 'back'] as const) expect(distance(hand('press', phase, 0).pose.position, SHOULDER)).toBeLessThanOrEqual(GESTURE_ARM_REACH + 1e-6)
    expect(distance(hand('turn', 'act', 0.5, far).pose.position, SHOULDER)).toBeLessThanOrEqual(GESTURE_ARM_REACH + 1e-6)
  })

  it('a hand puts in by letting go, and stows by closing on the thing and going down to the hip', () => {
    expect(hand('put_in', 'act', 1).grip).toBeLessThan(0.3)
    expect(hand('stow', 'act', 1).grip).toBeGreaterThan(0.9)
    expect(hand('stow', 'back', 1).pose.position[1]).toBeLessThan(REST.position[1] - 0.2)
  })

  it('a left hand is the mirror of a right one: the thumb up on both, the little finger on the other side', () => {
    const at = (hand: 'R' | 'L') => gestureHandPose({ gesture: 'press', hand, phase: 'act', progress: 0, shoulder: SHOULDER, rest: REST, at: BUTTON, yaw: 0 }).pose.quaternion
    const z = (q: readonly number[]) => {
      const [x, y, zq, w] = q as [number, number, number, number]
      return [2 * (x * zq + w * y), 2 * (y * zq - w * x), 1 - 2 * (x * x + y * y)]
    }
    expect(z(at('R'))[1]).toBeCloseTo(-1, 5)
    expect(z(at('L'))[1]).toBeCloseTo(1, 5)
  })

  it('the weapon hand keeps the weapon: the free hand works the control', () => {
    expect(gestureHandOf({ busy: { R: false, L: false }, gesture: 'press' })).toBe('R')
    expect(gestureHandOf({ busy: { R: true, L: false }, gesture: 'press' })).toBe('L')
    expect(gestureHandOf({ busy: { R: false, L: true }, gesture: 'flip' })).toBe('R')
  })

  it('a pistol in one hand and a torch in the other: no hand is free, the gesture never steps on a hand that holds something', () => {
    expect(gestureHandOf({ busy: { R: true, L: true }, gesture: 'press' })).toBeNull()
    expect(gestureHandOf({ busy: { R: true, L: true }, gesture: 'turn' })).toBeNull()
  })

  it('what is put in a bin or poured goes with the hand that holds it, never the free one', () => {
    // a cup in the left hand, the right free: the left hand puts it in, the left hand pours it
    expect(gestureHandOf({ busy: { R: false, L: true }, gesture: 'put_in', carrying: 'L' })).toBe('L')
    expect(gestureHandOf({ busy: { R: true, L: true }, gesture: 'pour', carrying: 'L' })).toBe('L')
    expect(gestureHandOf({ busy: { R: true, L: false }, gesture: 'put_in', carrying: 'R' })).toBe('R')
    // nothing carried: nothing to put in
    expect(gestureHandOf({ busy: { R: false, L: false }, gesture: 'put_in', carrying: null })).toBeNull()
  })
})
