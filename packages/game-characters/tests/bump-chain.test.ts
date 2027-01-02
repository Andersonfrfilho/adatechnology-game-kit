import { describe, expect, it } from 'vitest'

import { CHAIN_RULES, topplingAt, topplingOf } from '../src/skeleton/bump-chain'
import type { BumpReaction } from '../src/skeleton/bump'

/**
 * The toppling of a body a bump throws (`bump-chain.ts`): a fall is a rod of length L over its feet, theta'' = (3 g / 2 L) sin theta, so omega^2 = omega0^2 + (3 g / L)(cos theta0 - cos theta); a
 * point at the share s of the rod is s L sin theta from the feet and goes s L omega cos theta; the rod's end carries m / 3. What is passed on dies by `decay` for each body the push went through.
 */
const reaction = (kind: BumpReaction['outcome']['kind'], energy: number): BumpReaction => ({
  outcome: { kind, ratio: 1, margin: 1, steps: 1, hard: false, side: 'forward', spin: 0 },
  request: { direction: [0, 1], cause: 'bump', energy, balance: { base: 'standing', tiredness: 0 }, spin: 0, give: 1 },
  kick: [0, 0.8],
})
const G = 9.81
const L = CHAIN_RULES.length

describe('the toppling a bump starts', () => {
  it('throws nothing for a jolt or a shrug', () => {
    expect(topplingOf(reaction('twist', 0.5), 1)).toBeNull()
    expect(topplingOf(reaction('none', 0.5), 1)).toBeNull()
    expect(topplingOf({ ...reaction('fall', 1), kick: [0, 0] }, 1)).toBeNull()
  })

  it('a fall is the rod of the inverted pendulum: energy kept, the points at s L sin(theta) going s L omega cos(theta), the end carrying a third of the mass', () => {
    const fall = topplingOf(reaction('fall', 1), 1)!
    expect(fall.way).toEqual([0, 1])
    const omega0 = CHAIN_RULES.startSpeed / L
    for (const at of [0.05, 0.2, 0.4]) {
      const state = topplingAt(fall, at)!
      const theta = Math.asin(state.points[2]!.offset[1] / L)
      const omega = state.points[2]!.velocity[1] / (L * Math.cos(theta))
      expect(omega ** 2).toBeCloseTo(omega0 ** 2 + ((3 * G) / L) * (Math.cos(CHAIN_RULES.startTilt) - Math.cos(theta)), 1)
      // the chest and the hips on the same rod, at their share of it
      for (const [k, share] of CHAIN_RULES.trunkAt.entries()) {
        expect(state.points[k]!.offset[1]).toBeCloseTo(share * L * Math.sin(theta), 4)
        expect(state.points[k]!.velocity[1]).toBeCloseTo(share * L * omega * Math.cos(theta), 3)
      }
      expect(state.mass).toBeCloseTo(1 / 3, 6)
    }
    // the head goes farther as the fall goes on and is quicker than the hips; lying, it has nothing left to hit
    expect(topplingAt(fall, 0.4)!.points[2]!.offset[1]).toBeGreaterThan(topplingAt(fall, 0.1)!.points[2]!.offset[1])
    expect(topplingAt(fall, 0.3)!.points[2]!.velocity[1]).toBeGreaterThan(topplingAt(fall, 0.3)!.points[0]!.velocity[1])
    expect(topplingAt(fall, fall.seconds)).toBeNull()
    // a harder push falls sooner
    expect(topplingOf(reaction('fall', 1), 1)!.seconds).toBeLessThan(topplingOf(reaction('fall', 0.2), 1)!.seconds)
  })

  it('what is passed on is less than what was received: each body the push went through carries `decay` of it', () => {
    const peak = (generation: number): number => {
      const fall = topplingOf(reaction('fall', 0.8), 1, CHAIN_RULES, generation)!
      let fastest = 0
      for (let at = 0; at < fall.seconds; at += 0.01) fastest = Math.max(fastest, topplingAt(fall, at)!.points[2]!.velocity[1])
      return fastest
    }
    const start = (generation: number): number => topplingOf(reaction('fall', 0.8), 1, CHAIN_RULES, generation)!.speed
    expect(start(1)).toBeCloseTo(start(0) * CHAIN_RULES.decay, 9)
    expect(start(2)).toBeLessThan(start(1))
    expect(peak(1)).toBeLessThan(peak(0))
    expect(peak(2)).toBeLessThan(peak(1))
    const stagger = (generation: number): number => topplingOf(reaction('stagger', 0.8), 1, CHAIN_RULES, generation)!.speed
    expect(stagger(1)).toBeLessThan(stagger(0))
  })

  it('a stumble carries the body along its way, slowing as its steps end, and asks nothing of the allocator: the same object each call', () => {
    const stagger = topplingOf(reaction('stagger', 0.5), 0.8)!
    expect(stagger.seconds).toBe(0.8)
    const early = topplingAt(stagger, 0.2)!
    const v = early.points[0]!.velocity[1]
    const o = early.points[0]!.offset[1]
    const late = topplingAt(stagger, 0.6)!
    expect(late).toBe(early)
    expect(late.points[0]!.offset[1]).toBeGreaterThan(o)
    expect(late.points[0]!.velocity[1]).toBeLessThan(v)
    expect(late.mass).toBe(1)
    expect(topplingAt(stagger, 0.8)).toBeNull()
  })
})
