import { describe, expect, it } from 'vitest'
import type { HandTargets, Vec3 } from '@adatechnology/game-contracts'

import { createGestureHands } from '../src/gesture-hands'
import type { BodyHand } from '../src'

const REST = { position: [0, 1.1, -0.3] as [number, number, number], quaternion: [0, 0, 0, 1] as [number, number, number, number] }

function setup(holding = { R: false, L: false }, start: [number, number] = [0, 0], carrying: BodyHand | null = null) {
  const feet: [number, number] = [...start]
  const crouches: number[] = []
  const state = { able: true }
  const hands = createGestureHands({
    shoulder: (hand) => [feet[0] + (hand === 'R' ? 0.2 : -0.2), 1.45, feet[1]],
    restOf: () => REST,
    holding: () => holding,
    carrying: () => carrying,
    yaw: () => 0,
    body: { at: () => feet, moveBy: (dx, dz) => ((feet[0] += dx), (feet[1] += dz)), face: () => undefined, posture: (crouch) => void crouches.push(crouch), able: () => state.able },
  })
  return { hands, feet, crouches, state }
}

describe('the room plays the gesture of a control with the free hand (CLAUDE.md §18)', () => {
  it('the TV reacts once, when the hand is at its button, not when the menu was picked', () => {
    const { hands } = setup()
    const button: Vec3 = [0.2, 1.2, -0.4]
    let acted = 0
    expect(hands.start({ gesture: 'press', at: () => button, onAct: () => void acted++ })).toEqual({ ok: true, hand: 'R' })
    hands.step(0)
    expect(acted).toBe(0)
    let nearest = Infinity
    for (let k = 0; k < 120 && hands.busy; k++) {
      hands.step(1 / 60)
      const r = hands.targets(null)?.R?.position
      if (r) nearest = Math.min(nearest, Math.hypot(r[0] - button[0], r[1] - button[1], r[2] - button[2]))
    }
    expect(acted).toBe(1)
    expect(nearest).toBeLessThan(0.03)
  })

  it('a button out of reach: the body steps up to it first, then the hand presses it', () => {
    const { hands, feet } = setup({ R: false, L: false }, [0, 0])
    const button: Vec3 = [0, 1.2, -2]
    let acted = false
    hands.start({ gesture: 'press', at: () => button, onAct: () => void (acted = true) })
    for (let k = 0; k < 240 && hands.busy; k++) hands.step(1 / 60)
    expect(acted).toBe(true)
    expect(Math.hypot(feet[0] - button[0], feet[1] - button[2])).toBeLessThan(0.6)
  })

  it('with a pistol in the right hand the left hand works: the right keeps the targets of the pistol', () => {
    const { hands } = setup({ R: true, L: false })
    const gun: HandTargets = { R: { position: [0.1, 1.3, -0.4], quaternion: [0, 0, 0, 1] }, grip: 1 }
    hands.start({ gesture: 'turn', at: () => [-0.1, 1.0, -0.4], onAct: () => undefined })
    for (let k = 0; k < 30; k++) hands.step(1 / 60)
    const merged = hands.targets(gun)
    expect(hands.hand).toBe('L')
    expect(merged?.R).toBe(gun.R)
    expect(merged?.L).toBeTruthy()
  })

  it("a stove's knob low on its front: the body stoops for it and stands up again after; a switch at the shoulder's height does not", () => {
    const low = setup()
    low.hands.start({ gesture: 'turn', at: () => [0.2, 0.81, -0.45], onAct: () => undefined })
    for (let k = 0; k < 120 && low.hands.busy; k++) low.hands.step(1 / 60)
    expect(Math.max(...low.crouches), 'it bends for it').toBeGreaterThan(0)
    for (let k = 0; k < 120; k++) low.hands.step(1 / 60)
    expect(low.crouches.at(-1), 'and stands up again').toBe(0)
    const high = setup()
    high.hands.start({ gesture: 'flip', at: () => [0.2, 1.3, -0.45], onAct: () => undefined })
    for (let k = 0; k < 120 && high.hands.busy; k++) high.hands.step(1 / 60)
    expect(high.crouches.filter((crouch) => crouch > 0)).toEqual([])
  })

  it('one gesture at a time', () => {
    const { hands } = setup()
    expect(hands.start({ gesture: 'press', at: () => [0, 1, -0.4], onAct: () => undefined }).ok).toBe(true)
    expect(hands.start({ gesture: 'flip', at: () => [0, 1, -0.4], onAct: () => undefined })).toEqual({ ok: false, reason: 'busy' })
  })

  it('both hands full: refused with the reason, and nothing is worked', () => {
    const { hands } = setup({ R: true, L: true })
    let acted = false
    expect(hands.start({ gesture: 'press', at: () => [0, 1, -0.4], onAct: () => void (acted = true) })).toEqual({ ok: false, reason: 'hands_full' })
    for (let k = 0; k < 120; k++) hands.step(1 / 60)
    expect(acted).toBe(false)
    expect(hands.busy).toBe(false)
  })

  it('a body without an arm (no avatar): refused, never worked at once behind the body', () => {
    const hands = createGestureHands({ shoulder: () => null, restOf: () => REST, holding: () => ({ R: false, L: false }), yaw: () => 0 })
    let acted = false
    expect(hands.start({ gesture: 'flip', at: () => [0, 1, -0.4], onAct: () => void (acted = true) })).toEqual({ ok: false, reason: 'no_body' })
    expect(acted).toBe(false)
  })

  it('a cup in the left hand is put in the bin by the left hand, while the right keeps the pistol', () => {
    const { hands } = setup({ R: true, L: true }, [0, 0], 'L')
    expect(hands.start({ gesture: 'put_in', at: () => [0, 0.8, -0.5], onAct: () => undefined })).toEqual({ ok: true, hand: 'L' })
  })

  it('the body knocked down in the middle of the gesture: it stops, the thing is not worked and the body stands up from the stoop', () => {
    const { hands, crouches, state } = setup()
    let acted = false
    hands.start({ gesture: 'turn', at: () => [0.2, 0.81, -0.45], onAct: () => void (acted = true) })
    // knocked down once it is on its way down to the knob (it steps up to it first)
    for (let k = 0; k < 60 && crouches.length === 0; k++) hands.step(1 / 60)
    hands.step(1 / 60)
    state.able = false
    hands.step(1 / 60)
    expect(hands.busy).toBe(false)
    for (let k = 0; k < 120; k++) hands.step(1 / 60)
    expect(acted).toBe(false)
    expect(Math.max(...crouches)).toBeGreaterThan(0)
    expect(crouches.at(-1)).toBe(0)
  })
})
