import { ANTHROPOMETRY_REFERENCE, skeleton as pure } from '@adatechnology/game-characters'
import { describe, expect, it } from 'vitest'

import { MANNEQUIN_BODY_GROUPS, mannequinGridOf, mannequinMeasuresOf, mannequinRowOf } from '../src/testing'
import { CHILD_PRESET, GRID_ROW } from './helpers/mannequin-row'

/**
 * The body groups of the mannequin area (owner, 2026-12-15: "temos as variações de pessoas, alturas, gordas, magras, musculosas; se faltar alguma, pode adicionar"): each group is the extremes
 * and the middle of one axis, from the sourced tables, and the default row is the one the goldens and the draw cost were recorded on.
 */
const { variants, referenceStatureMm } = ANTHROPOMETRY_REFERENCE.body
const find = (group: (typeof MANNEQUIN_BODY_GROUPS)[number], id: string) => mannequinRowOf(CHILD_PRESET, group).find((body) => body.id === id)!

describe('the groups of bodies of the mannequin area', () => {
  it('keeps the default row as it was: the child, then thin, average, full and strong of each sex, at the median stature', () => {
    const row = mannequinRowOf(CHILD_PRESET)
    expect(row.map((body) => body.id)).toEqual(['child', 'thin_f', 'average_f', 'full_f', 'strong_f', 'thin_m', 'average_m', 'full_m', 'strong_m'])
    for (const body of row.filter((entry) => entry.id !== 'child')) {
      expect(body.stature).toBe(referenceStatureMm[body.sex] / 1000)
      expect(body.age).toBe(30)
      expect(body.fatDistribution).toBeUndefined()
    }
    expect(mannequinRowOf(CHILD_PRESET, 'current')).toEqual(row)
  })

  it('gives every group a middle and its extremes, with unique ids, and the same body the same numbers in every group', () => {
    const seen = new Map<string, string>()
    for (const group of MANNEQUIN_BODY_GROUPS) {
      const ids = mannequinRowOf(CHILD_PRESET, group).map((body) => body.id)
      expect(new Set(ids).size, group).toBe(ids.length)
      expect(ids, group).toContain('average_m')
      for (const body of mannequinRowOf(CHILD_PRESET, group)) {
        const key = JSON.stringify(body)
        expect(seen.get(body.id) ?? key, `${body.id} differs between groups`).toBe(key)
        seen.set(body.id, key)
      }
    }
    expect(GRID_ROW.length).toBe(seen.size)
  })

  it('takes the short and tall ends of the height group from the P5 and P95 of the survey of each sex', () => {
    for (const sex of ['male', 'female'] as const) {
      const sfx = sex === 'male' ? 'm' : 'f'
      expect(find('heights', `short_${sfx}`).stature).toBe(variants.statureMm[sex].p5 / 1000)
      expect(find('heights', `tall_${sfx}`).stature).toBe(variants.statureMm[sex].p95 / 1000)
      expect(find('heights', `short_${sfx}`).stature).toBeLessThan(find('heights', `average_${sfx}`).stature)
      expect(find('heights', `tall_${sfx}`).stature).toBeGreaterThan(find('heights', `average_${sfx}`).stature)
    }
  })

  it('makes the elder shorter by the loss of stature of its age and weaker in muscle, and the adolescent of the age the survey gives', () => {
    for (const sex of ['male', 'female'] as const) {
      const sfx = sex === 'male' ? 'm' : 'f'
      const elder = find('ages', `elder_${sfx}`)
      const loss = (elder.age - 70) / 10
      const [at70, at80] = [variants.heightLoss[sex][1]!, variants.heightLoss[sex][2]!]
      expect(elder.stature * 1000).toBeCloseTo(referenceStatureMm[sex] - (at70 + (at80 - at70) * loss), 6)
      expect(elder.muscularity).toBe('weak')
      const teen = find('ages', `teen_${sfx}`)
      expect(teen.age).toBe(variants.adolescent.ageYears)
      expect(teen.stature * 1000).toBe(variants.adolescent.statureMm[sex])
      expect(teen.stature).toBeLessThan(find('ages', `average_${sfx}`).stature)
    }
  })

  it('names the fat distribution of the two fat bodies, on the same obese build, and the muscle steps of the muscle group', () => {
    for (const sfx of ['f', 'm']) {
      const [android, gynoid] = [find('fat', `android_${sfx}`), find('fat', `gynoid_${sfx}`)]
      expect([android.fatDistribution, gynoid.fatDistribution]).toEqual(['android', 'gynoid'])
      expect(android.build).toBe(gynoid.build)
      expect(android.build).toBeGreaterThan(1)
      expect(['weak', 'medium', 'strong'].map((step) => mannequinRowOf(CHILD_PRESET, 'muscle').find((body) => body.sex === (sfx === 'm' ? 'male' : 'female') && body.muscularity === step)?.muscularity)).toEqual(['weak', 'medium', 'strong'])
    }
  })

  it('moves the body by the distribution: the waist of an android body is wider over its hips than a gynoid one, and the gynoid hips are larger', () => {
    for (const sfx of ['f', 'm']) {
      const [a, g] = [mannequinMeasuresOf(find('fat', `android_${sfx}`)), mannequinMeasuresOf(find('fat', `gynoid_${sfx}`))]
      const ratio = (m: pure.BodyMeasures) => m.sections.torso.waist.girth / m.sections.torso.hips.girth
      expect(ratio(a), sfx).toBeGreaterThan(ratio(g))
      expect(g.sections.torso.hips.girth, sfx).toBeGreaterThan(a.sections.torso.hips.girth)
    }
  })

  it('builds a skeleton for every body of the grid', () => {
    for (const body of mannequinGridOf(CHILD_PRESET)) {
      const skeleton = pure.buildSkeleton(mannequinMeasuresOf(body))
      expect(skeleton.measures.stature, body.id).toBeCloseTo(body.stature, 6)
    }
  })
})
