import { describe, expect, it } from 'vitest'
import type { HandTargets, Vec3 } from '@adatechnology/game-contracts'

import { createGestureHands } from '../src/gesture-hand'

const REST = { position: [0, 1.1, -0.3] as [number, number, number], quaternion: [0, 0, 0, 1] as [number, number, number, number] }

function setup(holding = { R: false, L: false }, start: [number, number] = [0, 0]) {
  const feet: [number, number] = [...start]
  const stoops: boolean[] = []
  const hands = createGestureHands({
    shoulder: (hand) => [feet[0] + (hand === 'R' ? 0.2 : -0.2), 1.45, feet[1]],
    restOf: () => REST,
    holding: () => holding,
    yaw: () => 0,
    body: { at: () => feet, moveBy: (dx, dz) => ((feet[0] += dx), (feet[1] += dz)), face: () => undefined, stoop: (on) => void stoops.push(on) },
  })
  return { hands, feet, stoops }
}

describe('the room plays the gesture of a control with the free hand (CLAUDE.md §18)', () => {
  it('the TV reacts once, when the hand is at its button, not when the menu was picked', () => {
    const { hands } = setup()
    const button: Vec3 = [0.2, 1.2, -0.4]
    let acted = 0
    expect(hands.start({ gesture: 'press', at: () => button, onAct: () => void acted++ })).toBe(true)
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
    expect(low.stoops).toEqual([true, false])
    const high = setup()
    high.hands.start({ gesture: 'flip', at: () => [0.2, 1.3, -0.45], onAct: () => undefined })
    for (let k = 0; k < 120 && high.hands.busy; k++) high.hands.step(1 / 60)
    expect(high.stoops.filter(Boolean)).toEqual([])
  })

  it('one gesture at a time', () => {
    const { hands } = setup()
    expect(hands.start({ gesture: 'press', at: () => [0, 1, -0.4], onAct: () => undefined })).toBe(true)
    expect(hands.start({ gesture: 'flip', at: () => [0, 1, -0.4], onAct: () => undefined })).toBe(false)
  })
})
