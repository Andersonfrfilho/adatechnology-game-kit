import { describe, expect, it } from 'vitest'

import { ORGAN_MASS_IDS, organMassOf } from '../src'

describe('organ masses (ICRP 89 Table 2.8)', () => {
  it('reads the table: the adult man\'s and woman\'s liver, the 5-year-old\'s brain, the lungs at their own density', () => {
    expect(organMassOf('liver', 'male', 35)!.mass).toBe(1800)
    expect(organMassOf('liver', 'female', 35)!.mass).toBe(1400)
    expect(organMassOf('brain', 'male', 5)!.mass).toBe(1245)
    // 1200 g at 0.33 g/cm3: 3.64 litres
    expect(organMassOf('lungs', 'male', 25)!.volume).toBeCloseTo(1200 / 0.33 / 1e6, 9)
  })

  it('is linear between the table\'s ages and the adult\'s from 20 on (the elderly take the adult\'s)', () => {
    expect(organMassOf('heart', 'male', 12.5)!.mass).toBeCloseTo((140 + 230) / 2, 9)
    expect(organMassOf('heart', 'male', 80)!.mass).toBe(330)
  })

  it('adds the contents of a hollow organ to its wall, and gives no organ of the other sex', () => {
    const stomach = organMassOf('stomach', 'male', 30)!
    expect(stomach.mass).toBe(400)
    expect(stomach.volume).toBeCloseTo(150 / 1.03 / 1e6 + 250 / 1.03 / 1e6, 12)
    expect(organMassOf('prostate', 'female', 30)).toBeNull()
    expect(organMassOf('uterus', 'male', 30)).toBeNull()
    expect(organMassOf('uterus', 'female', 30)!.mass).toBe(80)
  })

  it('every organ grows from the newborn to the adult of its sex (the uterus excepted: it shrinks after birth, as ICRP 89 has it)', () => {
    for (const organ of ORGAN_MASS_IDS) {
      for (const sex of ['male', 'female'] as const) {
        const newborn = organMassOf(organ, sex, 0)
        const adult = organMassOf(organ, sex, 30)
        if (!newborn || !adult) continue
        expect(adult.mass, `${organ} ${sex}`).toBeGreaterThan(newborn.mass)
      }
    }
  })
})
