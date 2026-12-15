import { describe, expect, it } from 'vitest'

import { muscleLeftAt, muscleScaleOf } from '../src'
import table from '../src/data/muscle-mass.json'

describe('muscle mass by sex, age and muscularity (spec 027, muscles level)', () => {
  it('the man of the reference (adult, medium) is the 1 every factor is taken from', () => {
    for (const value of Object.values(muscleScaleOf({ sex: 'male', age: 30, muscularity: 'medium' }))) expect(value).toBeCloseTo(1, 12)
  })

  it('a woman carries less muscle per kilogram than a man, the gap larger in the upper body (Janssen 2000: 40% upper, 33% lower)', () => {
    const woman = muscleScaleOf({ sex: 'female', age: 30, muscularity: 'medium' })
    expect(woman.upperArm).toBeLessThan(woman.thigh)
    expect(woman.thigh).toBeLessThan(1)
    // the mass factors from the abstract's numbers: (1 - 0.40) / (68.63 / 85.94) = 0.751 and (1 - 0.33) / 0.7986 = 0.839, the radius their square roots
    expect(woman.upperArm ** 2).toBeCloseTo(0.7513, 3)
    expect(woman.thigh ** 2).toBeCloseTo(0.839, 3)
    // read so, the shortfalls hold the abstract's total: her 21.0 kg lies between his 33.0 kg less 40% and less 33%
    expect(33.0 * (1 - table.sex.femaleShortfall.upper)).toBeLessThan(table.sex.muscleKg.female)
    expect(33.0 * (1 - table.sex.femaleShortfall.lower)).toBeGreaterThan(table.sex.muscleKg.female)
  })

  it('loses muscle from the end of the fifth decade at Mitchell 2012\'s rates, faster from 75', () => {
    expect(muscleLeftAt('male', 50)).toBe(1)
    expect(muscleLeftAt('male', 60)).toBeCloseTo(1 - 10 * table.age.ratePerYear.male, 12)
    expect(muscleLeftAt('female', 75)).toBeCloseTo(1 - 25 * 0.0037, 12)
    expect(muscleLeftAt('male', 85)).toBeCloseTo(1 - 25 * 0.0047 - 10 * 0.0089, 12)
    const old = muscleScaleOf({ sex: 'male', age: 85, muscularity: 'medium' })
    expect(old.thigh).toBeLessThan(1)
    expect(old.thigh).toBeCloseTo(Math.sqrt(muscleLeftAt('male', 85)), 12)
  })

  it('a strong body has thicker muscles, a weak one thinner, by the sourced girths; a child has no sex factor', () => {
    const strong = muscleScaleOf({ sex: 'male', age: 30, muscularity: 'strong' })
    const weak = muscleScaleOf({ sex: 'male', age: 30, muscularity: 'weak' })
    expect(strong.upperArm).toBeGreaterThan(1.15)
    expect(weak.upperArm).toBeLessThan(1)
    const girl = muscleScaleOf({ sex: 'female', age: 8, muscularity: 'strong' })
    for (const value of Object.values(girl)) expect(value).toBe(1)
  })

  it('carries its sources word for word', () => {
    expect(table.sex.quote).toContain('33.0 vs. 21.0 kg')
    expect(table.age.quote[0]).toContain('0.47% per year in men and 0.37% per year in women')
  })
})
