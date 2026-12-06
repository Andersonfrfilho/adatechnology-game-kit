import { describe, expect, it } from 'vitest'

import type { ItemLadder } from '@adatechnology/game-contracts'
import { createLadderClimb, ladderToClimb } from '../src'

// the ladder of a 7 x 3.5 m pool (game-props3d `poolLayout(7, 3.5)`), its front wall at z = 1.75: the floor 1.52 m under the deck, four treads, the deck 4 cm up
const POOL_LADDER: ItemLadder = {
  id: 'pool_ladder',
  foot: [2.6, -1.52, 1.13],
  rungs: [[2.6, -1.12, 1.63], [2.6, -0.84, 1.63], [2.6, -0.56, 1.63], [2.6, -0.28, 1.63]],
  railHalfWidth: 0.25,
  grip: [2.6, 0.89, 1.63],
  exit: [2.6, 0.04, 2.65],
}

describe('climbing a ladder', () => {
  it('a body in the water walking to the ladder takes it; one walking away or standing on top does not', () => {
    expect(ladderToClimb({ ladders: [POOL_LADDER], feet: [2.5, -1.52, 1.0], wish: [0, 1] })).toBe(POOL_LADDER)
    expect(ladderToClimb({ ladders: [POOL_LADDER], feet: [2.5, -1.52, 1.0], wish: [0, -1] })).toBeNull()
    expect(ladderToClimb({ ladders: [POOL_LADDER], feet: [2.5, -1.52, 1.0], wish: [0, 0] })).toBeNull()
    expect(ladderToClimb({ ladders: [POOL_LADDER], feet: [-2, -1.52, 0], wish: [0, 1] })).toBeNull()
    expect(ladderToClimb({ ladders: [POOL_LADDER], feet: [2.6, 0.04, 2.2], wish: [0, 1] })).toBeNull()
  })

  it('goes from the water up the rungs and ends standing on the deck within a few seconds', () => {
    const climb = createLadderClimb({ ladder: POOL_LADDER, from: [2.5, -1.52, 1.0], yaw: 2 })
    let seconds = 0
    let lastY = -Infinity
    const phases = new Set<string>()
    while (!climb.done && seconds < 10) {
      const step = climb.step(1 / 60)
      seconds += 1 / 60
      phases.add(step.phase)
      if (step.phase === 'climb') {
        expect(step.feet[1]).toBeGreaterThanOrEqual(lastY)
        lastY = step.feet[1]
        // the hands on the rails: each at the rail's distance from the middle, never over the top of the rails
        for (const hand of [step.hands.R, step.hands.L]) {
          expect(hand).not.toBeNull()
          expect(Math.abs(Math.abs(hand![0] - 2.6) - 0.25)).toBeLessThan(1e-9)
          expect(hand![1]).toBeLessThanOrEqual(POOL_LADDER.grip[1] + 1e-9)
        }
        // a foot on a rung stands on one under the feet's height plus half a rung
        for (const foot of [step.feetOn.R, step.feetOn.L]) if (foot) expect(foot[1]).toBeLessThanOrEqual(step.feet[1] + 0.14 + 1e-9)
      }
    }
    expect(climb.done).toBe(true)
    expect(seconds).toBeLessThan(6)
    expect([...phases]).toEqual(['mount', 'climb', 'exit', 'done'])
    expect(climb.state.feet).toEqual([2.6, 0.04, 2.65])
    // facing the wall (+z): the view's yaw looks down +z
    expect(Math.cos(climb.state.yaw)).toBeCloseTo(-1, 6)
    expect(climb.state.hands).toEqual({ R: null, L: null })
  })

  it('the feet and the hands take turns: the leading foot changes rung after rung', () => {
    const climb = createLadderClimb({ ladder: POOL_LADDER, from: POOL_LADDER.foot, yaw: Math.PI })
    const leads = new Set<string>()
    for (let i = 0; i < 300 && !climb.done; i++) {
      const step = climb.step(1 / 60)
      if (step.phase !== 'climb' || !step.feetOn.R || !step.feetOn.L) continue
      leads.add(step.feetOn.R[1] > step.feetOn.L[1] ? 'R' : step.feetOn.L[1] > step.feetOn.R[1] ? 'L' : '=')
    }
    expect(leads.has('R')).toBe(true)
    expect(leads.has('L')).toBe(true)
  })
})
