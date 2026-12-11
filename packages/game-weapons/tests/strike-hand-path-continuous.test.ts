/**
 * The windup and the recovery of the hands' path are one continuous path round the shoulder (specs/026-golpe-tabela-por-familia, T1.1): with the head where the straight chord between
 * the rest and the strike's start used to cross it, neighbouring samples of each section stay within 1.5 times the section's median step, and the same input gives the same bytes.
 */
import { describe, expect, it } from 'vitest'

import type { Vec3 } from '@adatechnology/game-contracts'

import { HAND_PATH_SAMPLES, createHandPath, handPathSectionStart, solveHandPath } from '../src'
import type { HandPath, HandPathInput } from '../src'
import { HEAD, cases, inputOf, length, minus, plus } from './support/hand-path-body'

const STEP_WITHIN = 1.5
const RHO = 0.45

/** The head moved onto the middle of the chord from the rest's grip to the strike's start grip, the head's own radius kept. */
const headOnChord = (input: HandPathInput, strikeStart: Vec3): HandPathInput => {
  const rest = input.rest!.grip
  const centre = plus(rest, minus(strikeStart, rest), 0.5)
  return { ...input, clearance: { ...input.clearance, spheres: [{ centre, radius: HEAD.radius }] } }
}

const median = (values: number[]): number => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!

const steps = (path: HandPath, section: 'windup' | 'recover'): number[] => {
  const start = handPathSectionStart(section)
  const out: number[] = []
  for (let k = 0; k < HAND_PATH_SAMPLES[section]; k++) out.push(length(minus(path.samples[start + k + 1]!.grip, path.samples[start + k]!.grip)))
  return out
}

describe('the windup and the recovery are one continuous path', () => {
  for (const each of cases) {
    it(`${each.name}: steps within ${STEP_WITHIN}x of the median, same bytes twice`, () => {
      const first = createHandPath()
      solveHandPath(inputOf(each, RHO), first)
      const input = headOnChord(inputOf(each, RHO), first.samples[handPathSectionStart('strike')]!.grip as Vec3)
      const path = createHandPath()
      solveHandPath(input, path)
      for (const section of ['windup', 'recover'] as const) {
        const each2 = steps(path, section)
        const middle = median(each2)
        for (const step of each2) expect(step, `${section}`).toBeLessThanOrEqual(middle * STEP_WITHIN + 1e-9)
      }
      const again = createHandPath()
      solveHandPath(input, again)
      expect(JSON.stringify(again.samples)).toBe(JSON.stringify(path.samples))
    })
  }
})
