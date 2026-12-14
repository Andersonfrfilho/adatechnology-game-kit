import { describe, expect, it } from 'vitest'

import { ANTHROPOMETRY_REFERENCE } from '../src/body/anthropometry'
import estimates from '../src/skeleton/estimates.json'
import { bmiOfBody, bodyMeasuresOf, buildOfBmi, extentsOf } from '../src/skeleton/measures'
import type { BodyMeasures, Stance } from '../src/skeleton/measures'
import { AGE_GROUPS, BUILDS, MUSCULARITIES, SEXES } from './helpers/body-section-guards'

/**
 * The thighs from the crotch to the knee (spec 027, owner point: from the front the fused thighs ended in a corner, the "shorts hem"). Measured on the old measures (bugs-prints
 * golpe-antebraco/anatomia/boneco/degrau-coxa.md): the contact squeeze was applied at the crotch only, so on the full and strong bodies the breadth GREW from the crotch to the mid
 * thigh (full woman 18.5 to 19.8 cm), the mid thigh crossed the midline and the two thighs were one block 13 to 18 cm below the crotch; the knee gap was 6 to 8.5 cm on the thin
 * bodies. These guards read the sections the skin is drawn from, every sex x age group x build x muscle the catalogue can ask for.
 */
/** The stature the adult stance width is read at: the stance scales with the stature over this. */
const referenceOf = (m: BodyMeasures): number => ANTHROPOMETRY_REFERENCE.body.referenceStatureMm[m.sex] / 1000
const bodies = function* (stance: Stance = 'natural'): Generator<{ readonly label: string; readonly m: BodyMeasures }> {
  for (const sex of SEXES) for (const group of AGE_GROUPS) for (const build of BUILDS) for (const muscularity of MUSCULARITIES) {
    const stature = group.years < 12 ? 1.3 : sex === 'male' ? 1.756 : 1.628
    yield { label: `${sex} age${group.years} b${build} ${muscularity}`, m: bodyMeasuresOf({ stature, sex, age: group.years, build, muscularity, stance }) }
  }
}

describe('thighs from the crotch to the knee', () => {
  it('never get broader going down, never cross the midline and keep the sourced girth (breadth traded for depth)', () => {
    const failed: string[] = []
    let count = 0
    for (const { label, m } of bodies()) {
      count++
      const t = m.sections.thigh
      if (!(t.mid.breadth <= t.proximal.breadth + 1e-12 && t.distal.breadth <= t.mid.breadth + 1e-12)) failed.push(`${label}: breadth ${[t.proximal, t.mid, t.distal].map((s) => (s.breadth * 100).toFixed(1)).join(' / ')} cm grows going down`)
      // the girths: the sourced ones at the ends, the mid between them (the estimate is bounded by the sourced circumferences either side)
      if (!(t.proximal.girth >= t.mid.girth && t.mid.girth >= t.distal.girth)) failed.push(`${label}: girth does not fall to the knee`)
      const sin = Math.sin((m.legRestAbduction * Math.PI) / 180)
      const cos = Math.cos((m.legRestAbduction * Math.PI) / 180)
      for (const st of ['mid', 'distal'] as const) {
        const inner = m.hipJointSpacing / 2 + t[st].at * m.thigh * sin - extentsOf('thigh', t[st]).x / (2 * cos)
        if (inner < -1e-9) failed.push(`${label}: thigh.${st} crosses the midline by ${(-inner * 1000).toFixed(2)} mm`)
      }
    }
    expect(count).toBeGreaterThan(160)
    expect(failed.slice(0, 10)).toEqual([])
  })

  it('stand, in the natural stance, at the angle the sourced stance gives: the ankles 17 cm apart (scaled by stature), capped at +-2 degrees', () => {
    for (const { label, m } of bodies('natural')) {
      const heelSpacing = estimates.sections.legRest.heelSpacing * (m.stature / referenceOf(m))
      const leg = m.thigh + m.shank
      const want = (Math.asin((heelSpacing - m.hipJointSpacing) / 2 / leg) * 180) / Math.PI
      expect(m.legRestAbduction, label).toBeCloseTo(Math.max(-2, Math.min(2, want)), 9)
    }
  })

  it('open at the knee, in the natural stance, by the gap the sourced stance gives: the centre spacing 15 to 18.1 cm (heels, hip joints) less the lower-thigh circle', () => {
    // fonte-vao-coxas.md section 4: the gap at the knee is the centre spacing of the knees less the thigh breadth there; the spacing lies between the heel spacing of a quiet stance
    // (15 to 18 cm, McIlroy and Maki 1997; Appl Sci 2025) and the hip joint spacing (17.4 to 18.1 cm, Hara 2016; Knee 2012); the breadth is at most the circle of the sourced
    // lower-thigh circumference (ANSUR II lowerthighcircumference), and the kit's own knee section the least
    const failed: string[] = []
    for (const { label, m } of bodies('natural')) {
      const t = m.sections.thigh.distal
      const centres = m.hipJointSpacing + 2 * t.at * m.thigh * Math.sin((m.legRestAbduction * Math.PI) / 180)
      const gap = centres - t.breadth
      // the sources are adult surveys (ANSUR II, adult stance studies): a child only has to stand with its knees apart
      if (m.age < 18) {
        if (!(gap > 0)) failed.push(`${label}: the child's knees touch`)
        continue
      }
      const scale = m.stature / referenceOf(m)
      const low = 0.15 * scale - t.girth / Math.PI
      const high = 0.181 * scale - t.breadth
      if (!(gap >= Math.max(0, low) - 1e-9 && gap <= high + 1e-9)) failed.push(`${label}: knee gap ${(gap * 100).toFixed(1)} cm outside ${(Math.max(0, low) * 100).toFixed(1)}-${(high * 100).toFixed(1)}`)
    }
    expect(failed.slice(0, 10)).toEqual([])
  })

  it('stand, in the reference stance, with the feet together: the legs come in until the first of the knees, calves, ankles or feet meets the other leg skin to skin, and none crosses into it', () => {
    // the owner's reference pose (2026-12-14): an anatomy plate's stance, the feet together. The stops are the hard or nearly hard pairs: the knee (its section, at least the femoral
    // condyles), the shank's stations, the ankle (at least the malleoli) and the foot, flat under the ankle, reaching in to the medial malleolus at most. Skin to skin is the contact clearance off the
    // midline per side (the same as the thighs' at the crotch from BMI 22: a web of two skins).
    const contact = estimates.sections.legRest.clearanceByBmi.clearance[1]!
    const failed: string[] = []
    for (const { label, m } of bodies('reference')) {
      const sin = Math.sin((m.legRestAbduction * Math.PI) / 180)
      const { thigh: t, shank: k, foot, joints } = m.sections
      const stops = [
        { name: 'knee', along: t.distal.at * m.thigh, half: Math.max(t.distal.breadth, joints.knee) / 2 },
        ...(['proximal', 'mid', 'distal'] as const).map((st) => ({ name: `shank ${st}`, along: m.thigh + k[st].at * m.shank, half: k[st].breadth / 2 })),
        { name: 'ankle', along: m.thigh + m.shank, half: Math.max(k.distal.breadth, joints.ankle) / 2 },
        { name: 'foot', along: m.thigh + m.shank, half: Math.min(foot.breadth / 2, foot.medialReach) },
      ]
      // the gap of each stop's inner edge to the midline: never under the contact (crossing into the other leg), and the contact for the first that meets
      const gaps = stops.map((p) => ({ name: p.name, gap: m.hipJointSpacing / 2 + p.along * sin - p.half }))
      const least = gaps.reduce((a, g) => (g.gap < a.gap ? g : a))
      if (Math.abs(least.gap - contact) > 1e-6) failed.push(`${label}: the first stop (${least.name}) stands ${(least.gap * 1000).toFixed(2)} mm off the midline, not at the contact ${(contact * 1000).toFixed(2)} mm`)
    }
    expect(failed.slice(0, 10)).toEqual([])
  })

  it('leave a web between the thighs at the crotch of at most 2 mm from BMI 22 (contact) and of 0 to 20 mm below it, falling with the BMI (11 mm at the middle of the thin class)', () => {
    // fonte-largura-virilha.md section 1d (research of 2026-12-13, derived from ANSUR II hip breadth and thigh girth; confidence medium from BMI 22, low below): H/M at BMI >= 22 a web of
    // at most 2 mm (two skins in contact); thin class 18.5 to 22 a web of 0 to 20 mm, 5 mm per side as the class default; held at the ends of the sourced range (no extrapolation)
    const failed: string[] = []
    for (const sex of SEXES) {
      let previous = Infinity
      for (const build of [17, 18.5, 19.5, 20.25, 21, 22, 24, 27, 31].map((bmi) => buildOfBmi(bmi, sex))) {
        const m = bodyMeasuresOf({ stature: sex === 'male' ? 1.756 : 1.628, sex, age: 30, build })
        const bmi = bmiOfBody(sex, 30, build)
        const crotch = m.sections.thigh.proximal
        const axis = m.hipJointSpacing / 2 + crotch.at * m.thigh * Math.sin((m.legRestAbduction * Math.PI) / 180)
        const web = 2 * (axis - crotch.breadth / 2 - (crotch.medial ?? 0)) * 1000
        const label = `${sex} build ${build.toFixed(3)} BMI ${bmi.toFixed(1)}: web ${web.toFixed(2)} mm`
        if (bmi >= 22 - 1e-9 && !(web >= -1e-9 && web <= 2 + 1e-9)) failed.push(`${label} outside 0-2 mm`)
        if (bmi < 22 - 1e-9 && !(web >= -1e-9 && web <= 20 + 1e-9)) failed.push(`${label} outside 0-20 mm`)
        if (!(web <= previous + 1e-9)) failed.push(`${label} grows with the BMI`)
        previous = web
        if (bmi <= 18.5 + 1e-9 && Math.abs(web - 20) > 1e-6) failed.push(`${label} is not held at 20 mm at the thin end`)
        if (bmi >= 22 - 1e-9 && Math.abs(web - 2) > 1e-6) failed.push(`${label} is not held at 2 mm in contact`)
        if (Math.abs(bmi - 20.25) < 0.05 && Math.abs(web - 11) > 1) failed.push(`${label} is not 11 mm +- 1 at the class middle`)
      }
    }
    expect(failed.slice(0, 10)).toEqual([])
  })
})
