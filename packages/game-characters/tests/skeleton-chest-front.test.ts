import { describe, expect, it } from 'vitest'

import { bodyMeasuresOf } from '../src/skeleton/measures'

/**
 * The front of the chest (spec 027): where the breasts of an adult woman and the pectorals of an adult man stand on the chest wall, read from the sources of
 * anatomia/fonte-peito-seios.md. The expected values are the sources' numbers, not the estimates file: a share of the chest girth for the nipple span, the
 * fold below the nipple, the breast base by BMI, the level of the nipple line in the trunk. A child (and anyone under 18) has a flat chest.
 */
const REFERENCE = { male: 1.7585, female: 1.6266 } as const
const adult = (sex: 'male' | 'female', build = 1, stature: number = REFERENCE[sex]) => bodyMeasuresOf({ stature, sex, age: 30, build })
const bmiOf = (m: ReturnType<typeof adult>): number => m.mass / (m.stature * m.stature)
const cm = (metres: number): number => metres * 100

describe('chest front data', () => {
  it('puts the nipples of a woman at the Henseler span for her chest girth, and the SizeUSA bust-to-bust within its SD', () => {
    // Henseler 2023 (n = 100, 3D surface): nipple to midline 9.7 cm; the sample's girth taken as the ANSUR II female mean, 94.7 cm
    const m = adult('female')
    const front = m.sections.chestFront
    expect(front.form).toBe('breasts')
    expect(front.nippleToMidline / m.sections.torso.chest.girth).toBeCloseTo(9.7 / 94.7, 2)
    // SizeUSA (n = 2750): bust to bust 21.2 cm (SD 2.5) at a bust girth of 104.6 cm
    expect(Math.abs(cm((2 * front.nippleToMidline * 1.046) / m.sections.torso.chest.girth) - 21.2)).toBeLessThan(2.5)
  })

  it('puts the nipples of a man at a quarter of his chest girth (Mexico, n = 100: 25 +- 1 %)', () => {
    for (const build of [0.8, 1, 1.3]) {
      const m = adult('male', build)
      expect(m.sections.chestFront.form).toBe('pectorals')
      expect((2 * m.sections.chestFront.nippleToMidline) / m.sections.torso.chest.girth).toBeGreaterThan(0.235)
      expect((2 * m.sections.chestFront.nippleToMidline) / m.sections.torso.chest.girth).toBeLessThan(0.255)
    }
  })

  it('drops the inframammary fold 6.4 cm of skin below the nipple (Henseler), less on the vertical', () => {
    const m = adult('female')
    expect(cm(m.sections.chestFront.below)).toBeGreaterThan(0.8 * 6.4)
    expect(cm(m.sections.chestFront.below)).toBeLessThan(6.4)
    // the underbust level of a woman IS the fold: about 0.48 of the hip-joint to C7 span (D3)
    const span = m.cervicaleHeight - m.hipHeight
    expect(m.sections.torso.underbust.height).toBeCloseTo(m.sections.torso.chest.height - m.sections.chestFront.below, 9)
    expect((m.sections.torso.underbust.height - m.hipHeight) / span).toBeCloseTo(0.48, 1)
  })

  it('puts the nipple line at the ANSUR II share of the trunk span by sex (M 0.63, F 0.59)', () => {
    for (const [sex, share] of [['male', 0.63], ['female', 0.59]] as const) {
      const m = adult(sex)
      expect((m.sections.torso.chest.height - m.hipHeight) / (m.cervicaleHeight - m.hipHeight)).toBeCloseTo(share, 3)
    }
  })

  it('widens the breast base with the BMI (13.3 cm about BMI 23, +0.38 cm per unit) and its projection with it, above the ANSUR floor', () => {
    const bodies = [0.8, 1, 1.25, 1.5].map((build) => adult('female', build))
    const at23 = bodies[1]!
    expect(Math.abs(bmiOf(at23) - 23)).toBeLessThan(1)
    expect(Math.abs(cm(2 * at23.sections.chestFront.halfBase) - (13.3 + 0.38 * (bmiOf(at23) - 23)))).toBeLessThan(0.3)
    for (let k = 1; k < bodies.length; k++) {
      const a = bodies[k - 1]!.sections.chestFront
      const b = bodies[k]!.sections.chestFront
      expect(b.halfBase).toBeGreaterThanOrEqual(a.halfBase)
      expect(b.projection).toBeGreaterThanOrEqual(a.projection)
      // the sourced slope holds over the sourced BMI range (18.2 to 39.9); the base is held at its ends
      if (bmiOf(bodies[k - 1]!) < 18.2 || bmiOf(bodies[k]!) > 39.9) continue
      const slope = cm(2 * (b.halfBase - a.halfBase)) / (bmiOf(bodies[k]!) - bmiOf(bodies[k - 1]!))
      expect(slope).toBeGreaterThan(0.33)
      expect(slope).toBeLessThan(0.43)
    }
    // the depth the breast adds over the ribs in ANSUR II is 1.7 to 2.8 cm by class (D2, a floor); the clinic puts the apex 3 to 7 cm out
    for (const m of bodies) {
      expect(cm(m.sections.chestFront.projection)).toBeGreaterThan(1.7)
      expect(cm(m.sections.chestFront.projection)).toBeLessThan(7)
      // the midlineDepth between the bases is bare wall (D5: about 6 cm between the bases): the midline lies the whole projection behind the apex
      expect(m.sections.chestFront.halfBase).toBeLessThan(m.sections.chestFront.nippleToMidline)
      expect(m.sections.chestFront.midlineDepth).toBeCloseTo(m.sections.chestFront.projection, 9)
    }
  })

  it('solves the projection from the skin of the lower pole (Henseler: nipple to fold 6.4 cm): a parabola over the fold\'s drop with that arc, 2.5 to 3.5 cm at BMI 23', () => {
    const m = adult('female')
    const front = m.sections.chestFront
    // the lower pole drawn from the apex to the fold, z = P (1 - (v / below)^2), integrated numerically: its arc is the sourced skin, grown with the base by the BMI
    const arc = (depth: number): number => {
      let sum = 0
      const steps = 2000
      for (let i = 0; i < steps; i++) {
        const v = ((i + 0.5) / steps) * front.below
        sum += Math.hypot(1, (2 * depth * v) / front.below ** 2) * (front.below / steps)
      }
      return sum
    }
    const atBase = front.projection / (2 * front.halfBase / (0.133 * (m.stature / 1.6266)))
    expect(cm(arc(atBase))).toBeCloseTo(6.4 * (m.stature / 1.6266), 1)
    expect(cm(front.projection)).toBeGreaterThan(2.5)
    expect(cm(front.projection)).toBeLessThan(3.5)
  })

  it('raises both mounds from the clavicle at the sternal notch, with a soft lower edge', () => {
    for (const sex of ['female', 'male'] as const) {
      const m = adult(sex)
      const front = m.sections.chestFront
      // the upper pole runs up to the notch: ANSUR II vertical notch to nipple 13.8 to 17.2 cm (F), 13.8 to 15.3 (M) by BMI class; Henseler 19.9 cm of skin (F)
      expect(front.above).toBeCloseTo(m.suprasternaleHeight - m.sections.torso.chest.height, 9)
      expect(cm(front.above)).toBeGreaterThan(13)
      expect(cm(front.above)).toBeLessThan(17.5)
      expect(front.softness).toBeGreaterThan(0)
      expect(front.softness).toBeLessThan(front.below / 2)
    }
  })

  it('puts the nipple line within 1.5 cm of the ANSUR II chest height (F 0.719, M 0.735 of the stature, CSV means)', () => {
    // the share of the span is the survey's over the trochanter, a few centimetres under the hip joint the kit spans from: the line sits 0.7 cm (F) and 1.4 cm (M) high.
    // Taking it down to the stature share would put a woman's fold under the thoracic piece's bottom ring (the lowest ribs' joint): open, not hidden here
    for (const [sex, share] of [['female', 0.719], ['male', 0.735]] as const) {
      const m = adult(sex)
      expect(cm(m.sections.torso.chest.height - share * m.stature)).toBeGreaterThan(0)
      expect(cm(m.sections.torso.chest.height - share * m.stature)).toBeLessThan(1.5)
    }
  })

  it('gives a man a pectoral with a lower border 2 to 4 cm under the nipple and a sternal groove shallower than the muscle', () => {
    const m = adult('male')
    const front = m.sections.chestFront
    expect(cm(front.below)).toBeGreaterThanOrEqual(2)
    expect(cm(front.below)).toBeLessThanOrEqual(4)
    expect(front.projection).toBeGreaterThan(0)
    expect(front.midlineDepth).toBeLessThan(front.projection)
    // the muscle reaches the anterior axillary line: the nipple span is 60 % of the chest width between those lines (Mexico, n = 100)
    expect((2 * front.nippleToMidline) / (2 * (front.nippleToMidline + front.halfBase))).toBeCloseTo(0.6, 2)
  })

  it('keeps the chest of a child and of anyone under 18 flat', () => {
    for (const body of [{ sex: 'male', age: 6, stature: 1.15 }, { sex: 'female', age: 6, stature: 1.15 }, { sex: 'female', age: 17, stature: 1.6 }, { sex: 'male', age: 17, stature: 1.72 }] as const) {
      const front = bodyMeasuresOf({ ...body, build: 1 }).sections.chestFront
      expect(front.form).toBe('flat')
      expect(front.projection).toBe(0)
      expect(front.softness).toBe(0)
    }
  })
})
