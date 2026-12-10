import { describe, expect, it } from 'vitest'
import { squatShoulder } from '@adatechnology/game-contracts'
import type { HandPose, HandTargets, Vec3 } from '@adatechnology/game-contracts'

import { createGestureHands } from '../src/gesture-hands'

// Taking an arrow back (CLAUDE.md §18, owner 2026-12-08): off the ground the body bends down and the hand closes on it (`pick_up`); out of a target the other hand braces on the
// target and the working one draws it out (`pull_out`). Either way the hand carries it to where it is kept (the quiver) and lets go there, then comes back to rest.

const REST = { position: [0.2, 1.1, -0.3] as [number, number, number], quaternion: [0, 0, 0, 1] as [number, number, number, number] }
const QUIVER: Vec3 = [0.3, 0.95, 0.12]

function setup(holding = { R: false, L: false }) {
  const crouches: number[] = []
  // squatted, the shoulder goes down and forward as the avatar draws it (`squatShoulder`)
  const squat = (): number => crouches.at(-1) ?? 0
  const hands = createGestureHands({
    shoulder: (hand) => [hand === 'R' ? 0.2 : -0.2, 1.3 - squatShoulder(squat())[0], -squatShoulder(squat())[1]],
    restOf: () => REST,
    holding: () => holding,
    yaw: () => 0,
    body: { at: () => [0, 0], moveBy: () => undefined, face: () => undefined, posture: (crouch) => void crouches.push(crouch) },
  })
  return { hands, crouches }
}

const distance = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!)

describe('the hand takes an arrow back to the quiver', () => {
  it('pick_up: the body stoops for one on the ground, the hand closes on it, carries it to the quiver and lets go there', () => {
    const { hands, crouches } = setup()
    const arrow: Vec3 = [0.2, 0.02, -0.35]
    const carried: (HandPose | null)[] = []
    let acted = 0
    expect(hands.start({ gesture: 'pick_up', at: () => arrow, onAct: () => void acted++, carryTo: () => QUIVER, carry: (hand) => void carried.push(hand) }).ok).toBe(true)
    let nearest = Infinity
    let grip = 0
    for (let k = 0; k < 240 && hands.busy; k++) {
      hands.step(1 / 60)
      const targets = hands.targets(null)
      const r = targets?.R?.position
      if (r) nearest = Math.min(nearest, distance(r, arrow))
      grip = Math.max(grip, targets?.grip ?? 0)
    }
    expect(acted).toBe(1)
    expect(nearest, 'the hand gets down to it').toBeLessThan(0.03)
    expect(grip, 'the fingers close on it').toBeGreaterThan(0.9)
    expect(Math.max(...crouches), 'it squats all the way down for it').toBeGreaterThan(0.85)
    for (let k = 0; k < 120; k++) hands.step(1 / 60)
    expect(crouches.at(-1), 'it stands up again').toBe(0)
    const held = carried.filter((pose): pose is HandPose => pose !== null)
    expect(held.length).toBeGreaterThan(10)
    expect(carried.at(-1), 'let go once, at the end of the carry').toBeNull()
    expect(carried.filter((pose) => pose === null).length).toBe(1)
    expect(distance(held.at(-1)!.position, QUIVER), 'let go at the quiver').toBeLessThan(0.08)
  })

  it('stopped before the hand had it, the take is let go of once (null), so the host can take it again', () => {
    const { hands } = setup()
    const carried: (HandPose | null)[] = []
    hands.start({ gesture: 'pick_up', at: () => [0.2, 0.02, -0.35], onAct: () => undefined, carryTo: () => QUIVER, carry: (hand) => void carried.push(hand) })
    hands.step(1 / 60)
    hands.cancel()
    expect(carried).toEqual([null])
  })

  it('the hand carries what it took by the front of the body, below the shoulder, on its way to a quiver on the back', () => {
    const { hands } = setup()
    const held: HandPose[] = []
    hands.start({ gesture: 'pick_up', at: () => [0.2, 0.02, -0.35], onAct: () => undefined, carryTo: () => QUIVER, carry: (hand) => void (hand && held.push(hand)) })
    for (let k = 0; k < 240 && hands.busy; k++) hands.step(1 / 60)
    // up off the floor while still ahead of the body (-z), not on the straight line from the floor to the back, which is behind the eye by the time it is that high
    expect(held.some((pose) => pose.position[1] > 0.6 && pose.position[2] < -0.25)).toBe(true)
  })

  it('pull_out: the other hand is braced on the target round the arrow while the working one draws it straight out', () => {
    const { hands, crouches } = setup({ R: true, L: false })
    const shaft: Vec3 = [0, 1.3, -0.55]
    const face: Vec3 = [0.12, 1.3, -0.6]
    const bow: HandTargets = { R: { position: [0.2, 1.3, -0.4], quaternion: [0, 0, 0, 1] }, grip: 1 }
    const carried: (HandPose | null)[] = []
    hands.start({ gesture: 'pull_out', at: () => shaft, onAct: () => undefined, brace: () => face, carryTo: () => QUIVER, carry: (hand) => void carried.push(hand) })
    expect(hands.hand, 'the free hand pulls').toBe('L')
    expect(crouches.length, 'a target at chest height: no bending').toBe(0)
    let braced = Infinity
    let drawn = 0
    for (let k = 0; k < 240 && hands.busy; k++) {
      hands.step(1 / 60)
      const targets = hands.targets(bow)
      if (targets?.R) braced = Math.min(braced, distance(targets.R.position, face))
      const pulling = carried.at(-1)
      if (pulling) drawn = Math.max(drawn, shaft[2] < pulling.position[2] ? pulling.position[2] - shaft[2] : 0)
    }
    expect(braced, 'the bow hand is on the target').toBeLessThan(0.05)
    expect(drawn, 'drawn back toward the body').toBeGreaterThan(0.2)
    expect(carried.at(-1)).toBeNull()
  })

  it('a host that draws the body after the step: the hand closes on the arrow where the frame draws it, not where the step saw the body', () => {
    // the avatar draws the squat after the gesture's step and eases into it (the page, first person, 2026-12-08: the drawn shoulder still 3 cm a frame on its way down as the act
    // began, and the step's hand, clamped to the arm's reach from there, took the arrow 7 cm above where it lay and carried it that far off the fist)
    const crouches: number[] = []
    let drawnSquat = 0
    const hands = createGestureHands({
      shoulder: (hand) => [hand === 'R' ? 0.2 : -0.2, 1.3 - squatShoulder(drawnSquat)[0], -squatShoulder(drawnSquat)[1]],
      restOf: () => REST,
      holding: () => ({ R: false, L: false }),
      yaw: () => 0,
      body: { at: () => [0, 0], moveBy: () => undefined, face: () => undefined, posture: (crouch) => void crouches.push(crouch) },
    })
    const arrow: Vec3 = [0.2, 0.02, -0.35]
    const carried: HandPose[] = []
    hands.start({ gesture: 'pick_up', at: () => arrow, onAct: () => undefined, carryTo: () => QUIVER, carry: (hand) => void (hand && carried.push(hand)) })
    let taken: { readonly first: HandPose; readonly drawn: HandPose } | null = null
    for (let k = 0; k < 240 && hands.busy && !taken; k++) {
      const before = carried.length
      hands.step(1 / 60)
      drawnSquat += ((crouches.at(-1) ?? 0) - drawnSquat) * 0.25
      const drawn = hands.targets(null)?.R
      if (drawn && carried.length > before) taken = { first: carried[before]!, drawn }
    }
    expect(taken, 'the hand took it').not.toBeNull()
    expect(distance(taken!.first.position, taken!.drawn.position), 'first held where the hand is drawn').toBeLessThan(1e-9)
  })

  it('a gesture stopped while the hand holds the arrow lets it go', () => {
    const { hands } = setup()
    const carried: (HandPose | null)[] = []
    hands.start({ gesture: 'pick_up', at: () => [0.1, 0.02, -0.5], onAct: () => undefined, carryTo: () => QUIVER, carry: (hand) => void carried.push(hand) })
    for (let k = 0; k < 40; k++) hands.step(1 / 60)
    expect(carried.length).toBeGreaterThan(0)
    hands.cancel()
    expect(carried.at(-1)).toBeNull()
  })
})
