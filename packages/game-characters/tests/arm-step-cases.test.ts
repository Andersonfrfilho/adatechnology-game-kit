/**
 * The arm's step against its own answers before its search was made to skip work (2026-12-26): the shoulder-to-wrist line laid once for every elbow tried, and an elbow let go as soon as its own
 * move, or what the forearm's twist leaves of the hand, costs as much as the best one's. What is skipped can never win, so the elbow chosen is the same one: 48 steps, free and at a frame's
 * rate, near the arm's pose and far from it, recorded on the search that tried them all.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { ARM_RESIDUAL_SIZE, ARM_STATE_SIZE, armStep, strikeArmSpecOf } from '../src'

interface ArmStepCase {
  readonly hand: 'R' | 'L'
  readonly free: boolean
  readonly prev: readonly number[]
  readonly target: readonly number[]
  readonly state: readonly number[]
  readonly left: readonly number[]
}

const cases: readonly ArmStepCase[] = JSON.parse(readFileSync(new URL('./fixtures/arm-step-cases.json', import.meta.url), 'utf8'))
const SHOULDER = [0.2, 1.4, 0]

describe('the arm chooses the elbow the whole search chose', () => {
  it.each(cases.map((each, at) => [at, each] as const))('step %i', (_, { hand, free, prev, target, state, left }) => {
    const spec = strikeArmSpecOf(hand, { upper: 0.3, fore: 0.26, palm: 0.08, right: [1, 0, 0] })
    const out = new Float64Array(ARM_STATE_SIZE)
    const residual = new Float64Array(ARM_RESIDUAL_SIZE)
    armStep(spec, SHOULDER, Float64Array.from(prev), 0, Float64Array.from(target), 0, free ? Infinity : 1 / 60, out, 0, residual, 0)
    for (const [i, value] of state.entries()) expect(out[i]).toBeCloseTo(value, 12)
    for (const [i, value] of left.entries()) expect(residual[i]).toBeCloseTo(value, 12)
  })
})
