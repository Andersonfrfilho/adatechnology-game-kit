import { ANTHROPOMETRY_REFERENCE, skeleton } from '@adatechnology/game-characters'
import { describe, expect, it } from 'vitest'

import { UNDEAD_MANNEQUIN_LOOKS, drawUndeadLooks } from '../src'

/**
 * The undead looks are design values (no source measures an undead), but each is a body of the street's people turned: its stature and build sit inside the kit's sourced anthropometry
 * (revisão monstros, 2026-12-22). Stature between the sex's P5 and P95 of ANSUR II; the build's BMI between the sex's lowest record and its obese class centre, past which the class tables
 * only extrapolate.
 */
describe('UNDEAD_MANNEQUIN_LOOKS against the anthropometry', () => {
  const body = ANTHROPOMETRY_REFERENCE.body

  it.each(UNDEAD_MANNEQUIN_LOOKS.map((look, index) => [index, look] as const))('look %i: stature between the P5 and P95 of its sex', (_index, look) => {
    const row = body.variants.statureMm[look.sex]
    expect(look.stature * 1000).toBeGreaterThanOrEqual(row.p5)
    expect(look.stature * 1000).toBeLessThanOrEqual(row.p95)
  })

  it.each(UNDEAD_MANNEQUIN_LOOKS.map((look, index) => [index, look] as const))('look %i: the BMI of its build between the lowest record and the obese class centre', (_index, look) => {
    const bmi = skeleton.bmiOfBuild(look.build, look.sex)
    const centres = body.bmi.classCentres[look.sex]
    expect(bmi).toBeGreaterThanOrEqual(skeleton.bmiFloorOf(look.sex))
    expect(bmi).toBeLessThanOrEqual(centres[centres.length - 1]!)
  })
})

it('draws a repeatable, varied adult cast within the measured bounds', () => {
  const cast = drawUndeadLooks(84)
  expect(drawUndeadLooks(84)).toEqual(cast)
  expect([...cast, ...UNDEAD_MANNEQUIN_LOOKS].every((look) => look.clothes.torn === 0)).toBe(true)
  expect(drawUndeadLooks(85)).not.toEqual(cast)
  for (const sex of ['female', 'male'] as const) {
    const group = cast.filter((look) => look.sex === sex)
    expect(new Set(group.map((look) => look.muscularity))).toEqual(new Set(['weak', 'medium', 'strong']))
    expect(new Set(group.map((look) => look.hair)).size).toBeGreaterThan(3)
    expect(group.some((look) => look.build < 1)).toBe(true)
    expect(group.some((look) => look.build > 1.1)).toBe(true)
    for (const look of group) {
      const bounds = ANTHROPOMETRY_REFERENCE.body.variants.statureMm[sex]
      expect(look.stature * 1000).toBeGreaterThanOrEqual(bounds.p5)
      expect(look.stature * 1000).toBeLessThanOrEqual(bounds.p95)
      expect(look.clothes.upper).not.toEqual(look.clothes.lower)
    }
  }
})
