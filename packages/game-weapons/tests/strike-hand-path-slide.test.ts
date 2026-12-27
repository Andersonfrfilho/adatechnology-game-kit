/**
 * The support hand slides on the haft, not on the tool's line (`HandPathSlide`): an axe's length runs from the grip to its edge, a hand off its haft, and the support palm lies across
 * the haft from the working one. The support's place is the haft's in every sample of the stroke, carried with the tool, and inside its arm's shell there.
 */
import { describe, expect, it } from 'vitest'

import type { Vec3 } from '@adatechnology/game-contracts'

import { createHandPath, segmentsApart, solveHandPath } from '../src'
import type { HandPathInput } from '../src'
import { EXACT, LEFT, SLIDE, cases, cross, dot, inputOf, length, minus, plus, scale, unit } from './support/hand-path-body'

/** How far the haft leans from the tool's own line (an axe's grip to its edge: 34 degrees). */
const LEAN = 0.6
/** The support's wrist off the working grip, across the haft and along the swing's axis (m). */
const ACROSS = 0.05
const BESIDE = 0.03

describe('the support hand slides on the haft', () => {
  for (const each of cases.filter((one) => one.twoHands && one.attack.stroke.path === 'arc')) {
    it(`${each.name}: every sample of the stroke has it on the haft's line, off the working grip as it is held`, () => {
      const base = inputOf(each, 0.32)
      const radial = base.impact.tool as Vec3
      const lateral = unit(cross(base.axis as Vec3, radial))
      const haft = plus(scale(radial, Math.cos(LEAN)), lateral, Math.sin(LEAN))
      const aside = plus(scale(base.axis as Vec3, BESIDE), cross(base.axis as Vec3, haft), ACROSS)
      const input: HandPathInput = { ...base, slide: { ...SLIDE, haft, aside } }
      const path = createHandPath()
      solveHandPath(input, path)
      expect(path.reached).toBe(true)
      const stroke = path.samples.filter((sample) => (sample.section === 'strike' || sample.section === 'follow'))
      expect(stroke.length).toBeGreaterThan(3)
      for (const sample of stroke) {
        const label = `${sample.section} ${sample.share.toFixed(2)}`
        const off = minus(sample.support, sample.grip)
        const held = plus(aside, haft, -sample.slide)
        expect(length(off), `${label}: as far from the working grip as on the haft`).toBeCloseTo(length(held), 6)
        expect(dot(off, sample.tool), `${label}: turned with the tool`).toBeCloseTo(dot(held, radial), 6)
        expect(length(minus(sample.support, LEFT.joint)), `${label}: in its arm's shell`).toBeLessThanOrEqual(LEFT.far + EXACT)
      }
    })
  }
})

describe('how far apart two rods are', () => {
  it('crossed, end to end, side by side, and a ball beside a rod', () => {
    expect(segmentsApart([-1, 0, 0], [1, 0, 0], [0, -1, 0.3], [0, 1, 0.3])).toBeCloseTo(0.3, 9)
    expect(segmentsApart([0, 0, 0], [1, 0, 0], [1.5, 0, 0], [3, 0, 0])).toBeCloseTo(0.5, 9)
    expect(segmentsApart([0, 0, 0], [1, 0, 0], [0, 0.2, 0], [1, 0.2, 0])).toBeCloseTo(0.2, 9)
    expect(segmentsApart([0.5, 0.4, 0], [0.5, 0.4, 0], [0, 0, 0], [1, 0, 0])).toBeCloseTo(0.4, 9)
  })
})
