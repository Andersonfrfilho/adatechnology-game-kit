import { skeleton } from '@adatechnology/game-characters'
import { describe, expect, it } from 'vitest'

import { AGE_PRESETS } from '../src/index'

const { bodyMeasuresOf, bmiRangeOf, childAgeOfStature } = skeleton

/**
 * Every child the catalogue can draw (the `child` preset: its stature range and its `build` range, both sexes) has the BMI of the sourced child chart of its age and a head of the
 * proportion of that age. The catalogue gives a child a stature and a `build` (0.68 to 0.76, a scaled-down adult) and no age: the age is the one whose survey stature is the child's
 * (`childAgeOfStature`), and the `build` is read against the median child build (`sections.child.buildMedian`), so the body is the child table row of the age, never an adult's BMI
 * times the child's `build` squared (the 1.10 m child was BMI 8.2).
 */
describe('the catalogue child body', () => {
  const preset = AGE_PRESETS.find((entry) => entry.id === 'child')!
  it('has a BMI inside the child chart of its age and a child-sized head, whatever stature and build of the preset', () => {
    const failed: string[] = []
    let count = 0
    const steps = 9
    for (const sex of ['male', 'female'] as const) {
      for (let i = 0; i <= steps; i++) {
        const stature = preset.heightMetres[0] + ((preset.heightMetres[1] - preset.heightMetres[0]) * i) / steps
        for (const build of [preset.build[0], (preset.build[0] + preset.build[1]) / 2, preset.build[1]]) {
          for (const muscularity of ['weak', 'medium', 'strong'] as const) {
            count++
            const age = childAgeOfStature(stature)
            const m = bodyMeasuresOf({ stature, sex, age, build, muscularity })
            const bmi = m.mass / (stature * stature)
            const range = bmiRangeOf(sex, age)
            const who = `${sex} H${stature.toFixed(2)} b${build} ${muscularity} age ${age.toFixed(1)}`
            // children have no muscle response before 12 years: strong and weak read as medium
            if (bmi < range.p5 - 1e-9 || bmi > range.p95 + 1e-9) failed.push(`${who}: BMI ${bmi.toFixed(1)} outside ${range.p5.toFixed(1)}-${range.p95.toFixed(1)}`)
            const head = m.headHeight / stature
            if (head < 0.14 || head > 0.2) failed.push(`${who}: head/stature ${head.toFixed(3)} outside 0.14-0.20`)
          }
        }
      }
    }
    expect(count).toBeGreaterThan(100)
    expect(failed).toEqual([])
  })
})
