/**
 * Where a blow lands when the surface is past the arm (specs/golpe-na-mira-design.md §2.7, §12.5): the step is the least that reaches it, looked for under the whole step when the
 * whole step brings the body too near to swing; and a body that reaches nothing stepped swings standing, at the arm's own reach, never from the near end of the search.
 */
import { describe, expect, it } from 'vitest'

import { createStrikeDecision, decideStrike } from '../src'
import type { StrikeFit, StrikeProbe, StrikeQuery } from '../src'

const BOUNDS = { near: -0.3, far: 0.75 }
const STEP = 0.2
const ARM_FAR = 0.6
const DISTANCE_TOLERANCE = 0.005

const decide = (surface: number, fits: (distance: number, probe: StrikeProbe) => StrikeFit) => {
  const query: StrikeQuery = { surface, bounds: BOUNDS, stepRange: STEP, fits }
  return decideStrike(query, createStrikeDecision())
}

describe('a surface past the arm', () => {
  it('a whole step too near to swing: a part of it reaches the surface, on it', () => {
    // the arm reaches out to its far plus the step; a step past 6 cm leaves no room to swing
    const decision = decide(0.65, (distance, probe) => {
      if (probe.commitStep > 0.06) return 'too-near'
      return distance > ARM_FAR + probe.commitStep ? 'too-far' : 'fits'
    })
    expect(decision.onSurface).toBe(true)
    expect(decision.distance).toBe(0.65)
    expect(decision.commitStep).toBeGreaterThanOrEqual(0.05 - 1e-9)
    expect(decision.commitStep).toBeLessThanOrEqual(0.06)
  })

  it('a step that reaches nothing: standing, at the arm, not behind the eye', () => {
    // stepping lowers the chest under a point aimed high: no distance is reached stepped
    const decision = decide(0.65, (distance, probe) => (probe.commitStep > 0 || distance > ARM_FAR ? 'too-far' : 'fits'))
    expect(decision.onSurface).toBe(false)
    expect(decision.commitStep).toBe(0)
    expect(decision.distance).toBeLessThanOrEqual(ARM_FAR)
    expect(decision.distance).toBeGreaterThan(ARM_FAR - DISTANCE_TOLERANCE)
  })
})
