import { describe, expect, it, vi } from 'vitest'

import { ANTHROPOMETRY_REFERENCE } from '../src/body/anthropometry'
import estimates from '../src/skeleton/estimates.json'
import { bmiFloorOf, bmiOfBuild, bmiRangeOf, bodyMeasuresOf, childAgeOfStature } from '../src/skeleton/measures'
import type { Muscularity, Sex } from '../src/skeleton/measures'
import { AGE_GROUPS, BUILDS, SEXES, sweepStatures } from './helpers/body-section-guards'

/**
 * Guard `skeleton-bodies` (spec 027 Fase 0, review of the mannequin prints): what muscle and fat add and where, the children's mass, the thin end, the mass, and the back of the
 * trunk seen from the side. Every body of the catalogue sweep; no exception lists.
 */
const { muscle, child } = ANTHROPOMETRY_REFERENCE.body
const adults = AGE_GROUPS.filter((group) => group.years >= 18)
vi.setConfig({ testTimeout: 60_000 })

describe('muscle goes where muscle is (strong against medium, equal stature, sex and build)', () => {
  it('leaves the waist and the hip breadth alone, widens the shoulders, adds the sourced margin to arm, thigh, calf, chest and neck', () => {
    const failed: string[] = []
    let count = 0
    for (const stature of sweepStatures()) for (const sex of SEXES) for (const group of adults) for (const build of BUILDS) {
      count++
      const medium = bodyMeasuresOf({ stature, sex, age: group.years, build })
      const strong = bodyMeasuresOf({ stature, sex, age: group.years, build, muscularity: 'strong' })
      const who = `${sex} H${stature} age${group.years} b${build}`
      if (Math.abs(strong.girths.waist / medium.girths.waist - 1) > 0.01) failed.push(`${who}: waist girth moved ${(strong.girths.waist / medium.girths.waist - 1).toFixed(3)}`)
      if (strong.sections.torso.waist.breadth > medium.sections.torso.waist.breadth * 1.01) failed.push(`${who}: waist breadth grew`)
      if (strong.sections.torso.hips.breadth > medium.sections.torso.hips.breadth * (1 + 1e-9)) failed.push(`${who}: hip breadth grew`)
      if (strong.bitrochanteric > medium.bitrochanteric * (1 + 1e-9)) failed.push(`${who}: bitrochanteric grew`)
      if (!(strong.bideltoid / strong.sections.torso.waist.breadth > medium.bideltoid / medium.sections.torso.waist.breadth)) failed.push(`${who}: shoulder over waist not larger`)
      const ratios = muscle[sex]
      for (const [key, of] of [['bicepsFlexed', (m: typeof strong) => m.girths.upperArm], ['thighCirc', (m: typeof strong) => m.girths.thigh], ['calfCirc', (m: typeof strong) => m.girths.calf], ['chestCirc', (m: typeof strong) => m.girths.chest], ['neckCirc', (m: typeof strong) => m.girths.neck], ['forearmFlexed', (m: typeof strong) => m.girths.forearm]] as const) {
        const margin = of(strong) / of(medium)
        if (margin < ratios[key]! * 0.995) failed.push(`${who}: ${key} ${margin.toFixed(3)} under the sourced ${ratios[key]}`)
      }
    }
    expect(count).toBeGreaterThan(300)
    expect(failed.slice(0, 10)).toEqual([])
  })
})

describe('the mass follows fat and muscle', () => {
  it('is the BMI of the body over the stature squared, rising with the build and with the muscle, and never under the lowest sourced BMI', () => {
    for (const sex of SEXES) for (const stature of sweepStatures()) for (const muscularity of ['weak', 'medium', 'strong'] as Muscularity[]) {
      let previous = 0
      for (const build of BUILDS) {
        const m = bodyMeasuresOf({ stature, sex, age: 35, build, muscularity })
        expect(m.mass, `${sex} H${stature} b${build} ${muscularity}`).toBeGreaterThanOrEqual(previous - 1e-9)
        expect(m.mass / (stature * stature), `${sex} b${build}`).toBeGreaterThanOrEqual(bmiFloorOf(sex) * (muscularity === 'weak' ? 1 - 0.7 * (muscle.massOfBmi[sex] - 1) : 1) - 1e-9)
        previous = m.mass
      }
    }
    for (const sex of SEXES) {
      const at = (muscularity: Muscularity): number => bodyMeasuresOf({ stature: 1.7, sex, age: 35, muscularity }).mass
      expect(at('medium') / 1.7 ** 2, sex).toBeCloseTo(ANTHROPOMETRY_REFERENCE.body.bmi.classCentres[sex][1]!, 6)
      expect(at('strong') / at('medium'), sex).toBeCloseTo(muscle.massOfBmi[sex], 6)
      expect(at('weak')).toBeLessThan(at('medium'))
    }
  })
})

describe('the thin end', () => {
  it('has the underweight class body at its class centre and a visibly thinner waist than the medium body, and holds a build under the lowest BMI at that BMI', () => {
    for (const sex of SEXES) {
      const stature = ANTHROPOMETRY_REFERENCE.body.referenceStatureMm[sex] / 1000
      const medium = bodyMeasuresOf({ stature, sex, age: 30 })
      const thin = bodyMeasuresOf({ stature, sex, age: 30, build: Math.sqrt(bmiFloorOf(sex) / bmiOfBuild(1, sex)) })
      expect(thin.mass / stature ** 2, sex).toBeCloseTo(bmiFloorOf(sex), 6)
      expect(thin.girths.waist / medium.girths.waist, sex).toBeLessThan(0.85)
      expect(thin.girths.chest / medium.girths.chest, sex).toBeLessThan(0.9)
      expect(thin.girths.thigh / medium.girths.thigh, sex).toBeLessThan(0.85)
      const underweight = bodyMeasuresOf({ stature, sex, age: 30, build: Math.sqrt(ANTHROPOMETRY_REFERENCE.body.bmi.classCentres[sex][0]! / bmiOfBuild(1, sex)) })
      expect(underweight.girths.waist * 1000 / ANTHROPOMETRY_REFERENCE.body.adult.waistCirc![sex].byBmi![0]!, sex).toBeCloseTo(1, 1)
      const under = bodyMeasuresOf({ stature, sex, age: 30, build: 0.4 })
      expect(under.mass, sex).toBeCloseTo(thin.mass, 9)
    }
  })
})

describe('children', () => {
  it('have the BMI of the chart of their age and the head of their age, for every child the people catalogue asks for', () => {
    // the people catalogue's child: stature 0.94 to 1.26 m, build 0.68 to 0.76 (game-characters-people ages.json); the catalogue gives no age, the stature of the child survey does
    const failed: string[] = []
    let count = 0
    for (const sex of SEXES) for (let stature = 0.94; stature <= 1.26 + 1e-9; stature += 0.04) for (const build of [0.68, 0.72, 0.76]) {
      count++
      const age = childAgeOfStature(stature)
      const m = bodyMeasuresOf({ stature, sex, age, build })
      const bmi = m.mass / (stature * stature)
      const range = bmiRangeOf(sex, age)
      if (bmi < range.p5 - 1e-9 || bmi > range.p95 + 1e-9) failed.push(`${sex} H${stature.toFixed(2)} b${build}: BMI ${bmi.toFixed(1)} outside ${range.p5.toFixed(1)}-${range.p95.toFixed(1)} of age ${age.toFixed(1)}`)
      if (Math.abs(bmi / range.p50 - 1) > 0.12) failed.push(`${sex} H${stature.toFixed(2)} b${build}: BMI ${bmi.toFixed(1)} far from the median ${range.p50.toFixed(1)}`)
      const head = m.headHeight / stature
      const keys = estimates.age.keys
      const row = estimates.age.headHeight.values
      const i = keys.findIndex((k) => k >= age)
      const expected = row[i - 1]! + ((row[i]! - row[i - 1]!) * (age - keys[i - 1]!)) / (keys[i]! - keys[i - 1]!)
      if (Math.abs(head / expected - 1) > 0.02) failed.push(`${sex} H${stature.toFixed(2)}: head/stature ${head.toFixed(3)} not the ${expected.toFixed(3)} of age ${age.toFixed(1)}`)
      if (head < 0.14 || head > 0.2) failed.push(`${sex} H${stature.toFixed(2)}: head/stature ${head.toFixed(3)} outside the 1/7 to 1/5 of a child`)
    }
    expect(count).toBeGreaterThan(40)
    expect(failed).toEqual([])
    expect(child.bmi.ages).toEqual([2, 4, 8, 12])
  })
})

describe('the back of the trunk seen from the side', () => {
  it('has the scapula out, the lumbar in and the buttock out, growing with the build, front and back adding up to the depth', () => {
    const failed: string[] = []
    for (const stature of sweepStatures()) for (const sex of SEXES as readonly Sex[]) for (const group of adults) for (const muscularity of ['weak', 'medium', 'strong'] as Muscularity[]) {
      let previousBack = 0
      for (const build of BUILDS) {
        const t = bodyMeasuresOf({ stature, sex, age: group.years, build, muscularity }).sections.torso
        const who = `${sex} H${stature} age${group.years} b${build} ${muscularity}`
        for (const level of Object.values(t)) if (Math.abs(level.front + level.back - level.depth) > 1e-12) failed.push(`${who}: front+back != depth`)
        if (!(t.hips.back >= t.waist.back + 0.1 * t.hips.depth)) failed.push(`${who}: buttock back ${t.hips.back.toFixed(3)} not past the waist back ${t.waist.back.toFixed(3)}`)
        // within the builds of the people catalogue (to 1.18); past them the abdomen of a heavy body is mostly fat in front and the share of its depth behind the spine line is a declared constant
        if (build <= 1.18 && !(t.chest.back > t.waist.back)) failed.push(`${who}: scapula back not past the lumbar`)
        if (!(t.hips.front < t.hips.back)) failed.push(`${who}: the hip joints are not in front of the buttock`)
        if (t.hips.back < previousBack - 1e-12) failed.push(`${who}: buttock back shrank with the build`)
        previousBack = t.hips.back
      }
    }
    expect(failed.slice(0, 10)).toEqual([])
  })

  it('rounds the nape: the neck section is an ellipse with its vertebrae in the front half, and the occiput lies behind the skull-base joint', () => {
    const failed: string[] = []
    for (const stature of sweepStatures()) for (const sex of SEXES) for (const group of AGE_GROUPS) {
      const m = bodyMeasuresOf({ stature, sex, age: group.years })
      const { neck, head } = m.sections
      if (neck.shape !== 2 || m.sections.torso.neckBase.shape !== 2) failed.push(`${sex} H${stature}: the neck is not round`)
      if (!(neck.back > neck.front && Math.abs(neck.front + neck.back - neck.depth) < 1e-12)) failed.push(`${sex} H${stature}: neck front/back`)
      if (!(head.behindJoint > 0.4 * head.length && head.behindJoint < 0.7 * head.length)) failed.push(`${sex} H${stature}: occiput behind the joint ${head.behindJoint.toFixed(3)}`)
    }
    expect(failed.slice(0, 10)).toEqual([])
  })
})
