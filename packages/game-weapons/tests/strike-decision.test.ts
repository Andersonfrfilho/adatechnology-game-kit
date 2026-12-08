/**
 * Where a blow lands is decided once, at the strike's start (specs/golpe-na-mira-design.md §2.3, §2.7): the farthest point along the aim the body's own trial accepts, never past
 * the surface the aim is on; a surface beyond the arm is reached by stepping in, the least step that does; a surface too near is met by choking up on the handle, the least choke
 * that does, and closer still by the haft or the pommel. The blow is never refused. A body here is synthetic: it fits between a near limit the choke brings in and a far limit
 * the step carries out.
 */
import { describe, expect, it } from 'vitest'

import { createStrikeDecision, decideStrike } from '../src'
import type { StrikeFit, StrikeProbe, StrikeQuery } from '../src'

/** A body whose grip fits a target from `near - chokeGain * choke` (0 with the haft) to `far + step`. */
const body = (shape: { near: number; far: number; chokeGain: number }) => {
  let probes = 0
  const fits = (distance: number, probe: StrikeProbe): StrikeFit => {
    probes++
    const nearest = probe.close ? 0 : shape.near - shape.chokeGain * probe.choke
    if (distance < nearest) return 'too-near'
    if (distance > shape.far + probe.commitStep) return 'too-far'
    return 'fits'
  }
  return { fits, probes: () => probes }
}

const ARM = { near: 0.35, far: 0.6, chokeGain: 0.2 }
const BOUNDS = { near: 0.2, far: 0.75 }
const STEP = 0.45
const DISTANCE_TOLERANCE = 0.005
const STEP_TOLERANCE = 0.01
const PROBE_LIMIT = 16

const decide = (surface: number | null, stepRange = STEP) => {
  const fake = body(ARM)
  const query: StrikeQuery = { surface, bounds: BOUNDS, stepRange, fits: fake.fits }
  const decision = decideStrike(query, createStrikeDecision())
  expect(fake.probes(), 'probes once per blow, a few').toBeLessThanOrEqual(PROBE_LIMIT)
  return decision
}

describe('a blow decides where it lands once', () => {
  it('in open air: the farthest the arm reaches, no step, no choke', () => {
    const decision = decide(null)
    expect(decision.onSurface).toBe(false)
    expect(decision.distance).toBeLessThanOrEqual(ARM.far)
    expect(decision.distance).toBeGreaterThan(ARM.far - DISTANCE_TOLERANCE)
    expect(decision).toMatchObject({ commitStep: 0, choke: 0, close: false })
  })

  it('on a surface in reach: exactly the surface', () => {
    const decision = decide(0.5)
    expect(decision).toMatchObject({ distance: 0.5, onSurface: true, commitStep: 0, choke: 0, close: false })
  })

  it('on a surface beyond the arm: steps in by the least step that reaches it', () => {
    const decision = decide(0.8)
    expect(decision.distance).toBe(0.8)
    expect(decision.onSurface).toBe(true)
    expect(decision.commitStep).toBeGreaterThanOrEqual(0.8 - ARM.far)
    expect(decision.commitStep).toBeLessThan(0.8 - ARM.far + STEP_TOLERANCE)
  })

  it('on a surface beyond the step: the farthest the stepping body reaches, in the air short of it', () => {
    const decision = decide(1.5)
    expect(decision.onSurface).toBe(false)
    expect(decision.commitStep).toBe(STEP)
    expect(decision.distance).toBeLessThanOrEqual(ARM.far + STEP)
    expect(decision.distance).toBeGreaterThan(ARM.far + STEP - DISTANCE_TOLERANCE)
  })

  it('a blow that never steps stops at the arm, short of a surface beyond it', () => {
    const decision = decide(0.8, 0)
    expect(decision.onSurface).toBe(false)
    expect(decision.commitStep).toBe(0)
    expect(decision.distance).toBeLessThanOrEqual(ARM.far)
    expect(decision.distance).toBeGreaterThan(ARM.far - DISTANCE_TOLERANCE)
  })

  it('on a surface too near: chokes up by the least choke that fits, on the surface', () => {
    const decision = decide(0.25)
    const least = (ARM.near - 0.25) / ARM.chokeGain
    expect(decision).toMatchObject({ distance: 0.25, onSurface: true, close: false, commitStep: 0 })
    expect(decision.choke).toBeGreaterThanOrEqual(least)
    expect(decision.choke).toBeLessThan(least + 0.05)
  })

  it('on a surface nearer than any choke: closes on the haft, never refused, never past it', () => {
    const decision = decide(0.1)
    expect(decision).toMatchObject({ distance: 0.1, onSurface: true, close: true, choke: 1, commitStep: 0 })
  })

  it('reuses the scratch it is given', () => {
    const out = createStrikeDecision()
    const fake = body(ARM)
    expect(decideStrike({ surface: 0.5, bounds: BOUNDS, stepRange: STEP, fits: fake.fits }, out)).toBe(out)
  })
})
