import { describe, expect, it } from 'vitest'

import { ANTHROPOMETRY_REFERENCE } from '../src/body/anthropometry'
import estimates from '../src/skeleton/estimates.json'
import { bmiOfBuild, bodyMeasuresOf } from '../src/skeleton/measures'
import type { BodyMeasures, Sex } from '../src/skeleton/measures'
import { shapePerimeter } from './helpers/body-section-guards'

/**
 * Guard `skeleton-sourced` (spec 027 Fase 0): the cross-sections are the sourced numbers (ANSUR II, NIOSH, K16, SN75: `anthropometry.json` body), not estimates. At the reference
 * stature, medium build and muscularity every sourced measure is within 3% of the normal-BMI class value of its sex; at the build of each BMI class centre within 3% of that class;
 * the ranked male/female ratios fall on the sourced side with at least half the sourced gap; children match the child survey; the shape perimeter is the sourced girth.
 */
const { body } = ANTHROPOMETRY_REFERENCE
const SEXES: readonly Sex[] = ['male', 'female']
const TOL = 0.03
const mm = (metres: number): number => metres * 1000
const normalOf = (key: string, sex: Sex): number => {
  const row = body.adult[key]![sex]
  return row.normal ?? row.byBmi?.[1] ?? row.p50 ?? row.mean
}
const refStature = (sex: Sex): number => body.referenceStatureMm[sex] / 1000

/** Where the model puts each sourced adult measure, in millimetres. `bimalleolar` is not read: the ankle joint is capped by the depth of the shank section (a known conflict, see the report of the spec). */
export const READ: Readonly<Record<string, (m: BodyMeasures) => number>> = {
  neckCirc: (m) => mm(m.sections.neck.girth),
  neckBaseCirc: (m) => mm(m.sections.torso.neckBase.girth),
  biacromial: (m) => mm(m.biacromial),
  bideltoid: (m) => mm(m.bideltoid),
  chestBreadth: (m) => mm(m.sections.torso.chest.caliperBreadth!),
  chestDepth: (m) => mm(m.sections.torso.chest.depth),
  chestCirc: (m) => mm(m.sections.torso.chest.girth),
  waistBreadth: (m) => mm(m.sections.torso.waist.caliperBreadth!),
  waistDepth: (m) => mm(m.sections.torso.waist.depth),
  waistCirc: (m) => mm(m.sections.torso.waist.girth),
  bicristal: (m) => mm(m.sections.torso.iliacCrest.caliperBreadth!),
  hipBreadth: (m) => mm(m.sections.torso.hips.caliperBreadth!),
  buttockDepth: (m) => mm(m.sections.torso.hips.depth),
  buttockCirc: (m) => mm(m.sections.torso.hips.girth),
  // the hanging arm is the relaxed one: the flexed girth of the table times the declared relaxed/flexed ratio
  bicepsFlexed: (m) => mm(m.sections.upperArm.mid.girth) / estimates.sections.relaxed.bicepsFlexed,
  forearmFlexed: (m) => mm(m.sections.forearm.proximal.girth),
  wristCirc: (m) => mm(m.sections.forearm.distal.girth),
  thighCirc: (m) => mm(m.sections.thigh.proximal.girth),
  lowerThighCirc: (m) => mm(m.sections.thigh.distal.girth),
  calfCirc: (m) => mm(m.sections.shank.mid.girth),
  ankleCirc: (m) => mm(m.sections.shank.distal.girth),
  headBreadth: (m) => mm(m.sections.head.breadth),
  headLength: (m) => mm(m.sections.head.length),
  headCirc: (m) => mm(m.girths.head),
  bizygomatic: (m) => mm(m.sections.head.face.bizygomatic),
  mandibularBreadth: (m) => mm(m.sections.head.face.mandibular),
  faceHeight: (m) => mm(m.sections.head.face.height),
  lowerFaceDepth: (m) => mm(m.sections.head.face.lowerDepth),
  midFaceDepth: (m) => mm(m.sections.head.face.midDepth),
  upperFaceDepth: (m) => mm(m.sections.head.face.upperDepth),
  noseBreadth: (m) => mm(m.sections.head.face.noseBreadth),
  noseLength: (m) => mm(m.sections.head.face.noseLength),
  mouthWidth: (m) => mm(m.sections.head.face.mouthWidth),
  interpupillary: (m) => mm(m.sections.head.face.interpupillary),
  handBreadth: (m) => mm(m.sections.hand.breadth),
  footBreadth: (m) => mm(m.sections.foot.breadth),
}

/** The sourced measures a body misses by more than the tolerance, against the value `expected` gives for each key. */
export const missed = (read: (key: string) => number | undefined, expected: (key: string) => number | undefined, keys: readonly string[], tolerance = TOL): string[] =>
  keys.filter((key) => {
    const value = read(key)
    const target = expected(key)
    return value !== undefined && target !== undefined && Math.abs(value / target - 1) > tolerance
  })

const medium = (sex: Sex, build = 1, stature = refStature(sex)): BodyMeasures => bodyMeasuresOf({ stature, sex, age: 30, build })

describe('sourced body sections (spec 027 Fase 0)', () => {
  it('gives every sourced measure at medium build within 3% of the normal-BMI value of the sex', () => {
    for (const sex of SEXES) {
      const m = medium(sex)
      expect(missed((key) => READ[key]!(m), (key) => normalOf(key, sex), Object.keys(READ)), sex).toEqual([])
    }
  })

  it('has a negative control: the old estimated medium sections fail the same guard', () => {
    // secoes-medido.md before this change, cm: chest breadth, waist depth, hips depth; female buttock depth 26.4, male chest breadth 33.9, female chest breadth 29.9, male waist depth 22.9
    const old: Readonly<Record<Sex, Readonly<Record<string, number>>>> = {
      male: { chestBreadth: 339, waistDepth: 229, buttockDepth: 249 },
      female: { chestBreadth: 299, buttockDepth: 264, calfCirc: 333 },
    }
    for (const sex of SEXES) expect(missed((key) => old[sex][key], (key) => normalOf(key, sex), Object.keys(old[sex])).length, sex).toBeGreaterThan(1)
  })

  it('follows each BMI class table at the build of the class centre (fat moves the sections along the sourced classes)', () => {
    for (const sex of SEXES) body.bmi.classCentres[sex].forEach((centre, i) => {
      const build = Math.sqrt(centre / bmiOfBuild(1, sex))
      const m = medium(sex, build)
      const keys = Object.keys(READ).filter((key) => body.adult[key]![sex].byBmi && key !== 'biacromial')
      expect(missed((key) => READ[key]!(m), (key) => body.adult[key]![sex].byBmi![i], keys), `${sex} class ${i}`).toEqual([])
    })
  })

  it('keeps the bone breadths and the head and face where they are for every build', () => {
    for (const sex of SEXES) for (const build of [0.9, 1.35]) {
      const m = medium(sex, build)
      const normal = medium(sex)
      expect(m.biacromial).toBe(normal.biacromial)
      expect(m.sections.head).toEqual(normal.sections.head)
    }
  })

  it('makes the chest, waist and hip shape perimeter the sourced girth within 1% and reports the exponent range', () => {
    const shapes: number[] = []
    for (const sex of SEXES) for (const centre of body.bmi.classCentres[sex]) {
      const m = medium(sex, Math.sqrt(centre / bmiOfBuild(1, sex)))
      for (const [level, girthKey] of [['chest', 'chestCirc'], ['waist', 'waistCirc'], ['hips', 'buttockCirc']] as const) {
        const s = m.sections.torso[level]
        shapes.push(s.shape)
        const perimeter = 0.5 * shapePerimeter(s.breadth, 2 * s.front, s.shape) + 0.5 * shapePerimeter(s.breadth, 2 * s.back, s.shape)
        expect(Math.abs(mm(perimeter) / READ[girthKey]!(m) - 1), `${sex} ${level} ${centre}`).toBeLessThan(0.01)
      }
    }
    expect(Math.min(...shapes)).toBeGreaterThanOrEqual(2)
    expect(Math.max(...shapes)).toBeLessThanOrEqual(4)
  })

  /** The ranked sex ratios (referencia-tracos-por-sexo.md, "o que modelar primeiro"): value of the ratio for a body, and which sex is larger in the source. */
  const RATIOS: readonly { readonly id: string; readonly larger: Sex; readonly of: (m: BodyMeasures) => number; readonly sourced: (sex: Sex) => number }[] = [
    { id: 'neckCirc/stature', larger: 'male', of: (m) => READ.neckCirc!(m) / mm(m.stature), sourced: (s) => normalOf('neckCirc', s) / body.referenceStatureMm[s] },
    { id: 'bideltoid/hipBreadth', larger: 'male', of: (m) => READ.bideltoid!(m) / READ.hipBreadth!(m), sourced: (s) => normalOf('bideltoid', s) / normalOf('hipBreadth', s) },
    { id: 'biacromial/hipBreadth', larger: 'male', of: (m) => READ.biacromial!(m) / READ.hipBreadth!(m), sourced: (s) => normalOf('biacromial', s) / normalOf('hipBreadth', s) },
    { id: 'buttockCirc/stature', larger: 'female', of: (m) => READ.buttockCirc!(m) / mm(m.stature), sourced: (s) => normalOf('buttockCirc', s) / body.referenceStatureMm[s] },
    { id: 'hipBreadth/stature', larger: 'female', of: (m) => READ.hipBreadth!(m) / mm(m.stature), sourced: (s) => normalOf('hipBreadth', s) / body.referenceStatureMm[s] },
    { id: 'wristCirc/stature', larger: 'male', of: (m) => READ.wristCirc!(m) / mm(m.stature), sourced: (s) => normalOf('wristCirc', s) / body.referenceStatureMm[s] },
    { id: 'handBreadth/stature', larger: 'male', of: (m) => READ.handBreadth!(m) / mm(m.stature), sourced: (s) => normalOf('handBreadth', s) / body.referenceStatureMm[s] },
    { id: 'chestCirc/buttockCirc', larger: 'male', of: (m) => READ.chestCirc!(m) / READ.buttockCirc!(m), sourced: (s) => normalOf('chestCirc', s) / normalOf('buttockCirc', s) },
    { id: 'thighCirc/stature', larger: 'female', of: (m) => READ.thighCirc!(m) / mm(m.stature), sourced: (s) => normalOf('thighCirc', s) / body.referenceStatureMm[s] },
    { id: 'waistCirc/buttockCirc', larger: 'male', of: (m) => READ.waistCirc!(m) / READ.buttockCirc!(m), sourced: (s) => normalOf('waistCirc', s) / normalOf('buttockCirc', s) },
  ]
  it('puts every ranked male/female ratio on the sourced side with at least half the sourced gap, for every pair of equal stature, build and muscularity', () => {
    const failed: string[] = []
    for (const stature of [1.5, 1.62, 1.75, 1.85, 1.95]) for (const build of [0.88, 1, 1.12, 1.23]) for (const muscularity of ['weak', 'medium', 'strong'] as const) {
      const male = bodyMeasuresOf({ stature, sex: 'male', age: 30, build, muscularity })
      const female = bodyMeasuresOf({ stature, sex: 'female', age: 30, build, muscularity })
      for (const ratio of RATIOS) {
        const sign = ratio.larger === 'male' ? 1 : -1
        const gap = sign * (ratio.sourced('male') - ratio.sourced('female'))
        const model = sign * (ratio.of(male) - ratio.of(female))
        if (!(model >= gap / 2)) failed.push(`${ratio.id} H${stature} b${build} ${muscularity}: model gap ${(model).toFixed(4)} < half of ${gap.toFixed(4)}`)
      }
    }
    expect(failed.slice(0, 10)).toEqual([])
  })

  it('matches the child survey within 5% for the head and the trunk at 4, 8 and 12 years, both sexes alike', () => {
    const keys = ['headLength', 'headCirc', 'neckCirc', 'bideltoid', 'chestBreadth', 'chestDepth', 'chestCirc', 'waistBreadth', 'waistCirc']
    body.child.ages.forEach((age, i) => {
      for (const sex of SEXES) {
        const m = bodyMeasuresOf({ stature: body.child.statureM[i]! / 1000, sex, age })
        const readable = [...keys, ...(age < 12 ? ['headBreadth'] : [])]
        const row = (key: string): number | undefined => body.child.values[key]?.[i] ?? undefined
        expect(missed((key) => READ[key]!(m), row, readable, 0.05), `${sex} ${age}`).toEqual([])
      }
    })
  })

  // the survey reads the thigh only at its middle (SN75 "Mid-thigh circumference"): read as the girth at the gluteal furrow, it made every child's thigh at the crotch a mid-thigh one
  it('puts the child survey\'s mid-thigh girth on the thigh\'s mid station, not on its crotch station, within 5% at 4, 8 and 12 years, both sexes alike', () => {
    body.child.ages.forEach((age, i) => {
      for (const sex of SEXES) {
        const m = bodyMeasuresOf({ stature: body.child.statureM[i]! / 1000, sex, age })
        const mid = mm(m.sections.thigh.mid.girth)
        const survey = body.child.values.midThighCirc![i]!
        expect(Math.abs(mid / survey - 1), `${sex} ${age}: mid station ${mid.toFixed(0)} mm against the survey's ${survey} mm`).toBeLessThan(0.05)
        expect(mm(m.sections.thigh.proximal.girth), `${sex} ${age}: the crotch station is above the mid-thigh girth`).toBeGreaterThan(survey)
      }
    })
  })

  it('shows no sex difference of shoulders and hips before the ages the child surveys say, and a difference grown by 18', () => {
    const ratio = (sex: Sex, age: number): number => {
      const m = bodyMeasuresOf({ stature: 1.3, sex, age })
      return m.biacromial / m.sections.torso.hips.breadth
    }
    expect(Math.abs(ratio('male', 8) / ratio('female', 8) - 1)).toBeLessThan(0.01)
    expect(ratio('male', 18)).toBeGreaterThan(ratio('female', 18) * 1.1)
  })
})
