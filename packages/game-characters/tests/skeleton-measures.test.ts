import { describe, expect, it } from 'vitest'

import { ANTHROPOMETRY_REFERENCE, lengthRuler } from '../src/index'
import { SEGMENT_IDS, bodyMeasuresOf, stackedStature } from '../src/skeleton/measures'
import type { BodyMeasures, Sex } from '../src/skeleton/measures'

const STATURES = [0.94, 1.1, 1.26, 1.5, 1.62, 1.75, 1.8, 1.93, 2.1] as const
const SEXES: readonly Sex[] = ['male', 'female']
const CHILD_AGES = [4, 8, 12] as const

describe('bodyMeasuresOf (spec 027 T1.1)', () => {
  it('stacks the segments from the floor to the declared stature within 1 mm, for 9 statures x 2 sexes x adult and 3 child ages', () => {
    for (const stature of STATURES) {
      for (const sex of SEXES) {
        for (const age of [30, ...CHILD_AGES]) {
          for (const build of [0.68, 1, 1.18]) {
            const m = bodyMeasuresOf({ stature, sex, age, build })
            expect(Math.abs(stackedStature(m) - stature), `${stature} ${sex} ${age} b${build}`).toBeLessThan(0.001)
            for (const length of [m.ankleHeight, m.shank, m.thigh, m.trunk, m.neck, m.headAboveJoint, m.upperArm, m.forearm]) expect(length).toBeGreaterThan(0)
          }
        }
      }
    }
  })

  it('matches every cited proportion of the table within 1% (adult)', () => {
    const near = (value: number, fraction: number, label: string): void => expect(Math.abs(value / 1.8 / fraction - 1), label).toBeLessThan(0.01)
    for (const sex of SEXES) {
      const m = bodyMeasuresOf({ stature: 1.8, sex, age: 30 })
      const f = (id: string, landmark: 'joint-centre' | 'surface', source: string): number => {
        const rows = ANTHROPOMETRY_REFERENCE.lengths.filter((row) => row.id === id && row.landmark === landmark && row.source === source)
        return (rows.find((row) => row.population === (sex === 'male' ? 'M' : 'F')) ?? rows[0]!).fraction
      }
      near(m.headHeight, f('headHeight', 'surface', 'S1'), `${sex} headHeight`)
      // biacromial, bideltoid and hip breadth are the normal-BMI class values of the sourced table now (tests/skeleton-sourced.test.ts)
      near(m.handLength, f('hand', 'surface', 'S4'), `${sex} hand`)
      near(m.footLength, f('footLength', 'surface', 'S4'), `${sex} foot`)
      near(m.shoulderHeight, f('shoulderHeight', 'surface', 'S4'), `${sex} shoulder height`)
      near(m.cervicaleHeight, f('cervicaleHeight', 'surface', 'S4'), `${sex} C7 height`)
      near(m.ankleHeight, f('ankleHeight', 'surface', 'S4'), `${sex} ankle height`)
      if (sex === 'male') {
        for (const id of ['upperArm', 'forearm', 'thigh', 'shank'] as const) near(m[id], f(id, 'joint-centre', 'S3'), `male ${id}`)
      }
      // every length inside the span of the cited rows of its landmark, +-5% like the guard (the female rows are the male ones times the ANSUR II ratio)
      for (const id of ['upperArm', 'forearm', 'thigh', 'shank'] as const) {
        const ruler = lengthRuler(id, 'joint-centre')!
        expect(m[id] / 1.8, `${sex} ${id}`).toBeGreaterThanOrEqual(ruler.min * 0.95)
        expect(m[id] / 1.8, `${sex} ${id}`).toBeLessThanOrEqual(ruler.max * 1.05)
      }
    }
  })

  it('has mass fractions that close on the whole body and keeps the cited centre of mass', () => {
    for (const sex of SEXES) {
      const m = bodyMeasuresOf({ stature: 1.75, sex, age: 30 })
      const total = SEGMENT_IDS.reduce((sum, id) => sum + (['head', 'trunk'].includes(id) ? 1 : 2) * m.segments[id].mass, 0)
      expect(total / m.mass, sex).toBeCloseTo(1, 3)
      expect(m.segments.forearm.comFraction).toBeCloseTo(sex === 'male' ? 0.4574 : 0.4559, 4)
    }
  })

  it('makes a child a different shape, not a small adult', () => {
    const adult = bodyMeasuresOf({ stature: 1.26, sex: 'male', age: 30 })
    const child = bodyMeasuresOf({ stature: 1.26, sex: 'male', age: 8 })
    expect(child.headHeight / 1.26).toBeGreaterThan(adult.headHeight / 1.26 * 1.1)
    expect(child.thigh + child.shank).toBeLessThan(adult.thigh + adult.shank)
    expect(child.estimated).toContain('headHeight')
  })

  it('changes girths and mass with build and never a bone or a width', () => {
    const thin = bodyMeasuresOf({ stature: 1.8, sex: 'male', age: 30, build: 0.76 })
    const heavy = bodyMeasuresOf({ stature: 1.8, sex: 'male', age: 30, build: 1.18 })
    for (const key of ['ankleHeight', 'shank', 'thigh', 'neck', 'headAboveJoint', 'upperArm', 'forearm', 'biacromial', 'hipJointSpacing', 'headHeight'] as const) {
      expect(heavy[key], key).toBe(thin[key])
    }
    // the trunk is the remainder of the stack: it moves only by what the abducted legs lower the hip (their vertical reach, `stackedStature`)
    const hipToFloor = (m: typeof thin): number => m.trunk + (m.shank + m.thigh) * Math.cos((m.legRestAbduction * Math.PI) / 180)
    expect(hipToFloor(heavy)).toBeCloseTo(hipToFloor(thin), 12)
    expect(heavy.mass).toBeGreaterThan(thin.mass)
    expect(heavy.girths.waist).toBeGreaterThan(thin.girths.waist)
  })

  it('is monotonic in stature and the same for the same input', () => {
    for (const sex of SEXES) {
      for (const age of [30, 8]) {
        let previous: BodyMeasures | undefined
        for (const stature of STATURES) {
          const m = bodyMeasuresOf({ stature, sex, age })
          if (previous) for (const key of ['ankleHeight', 'shank', 'thigh', 'trunk', 'neck', 'upperArm', 'forearm', 'biacromial', 'headHeight', 'mass'] as const) expect(m[key], `${sex} ${age} ${key}`).toBeGreaterThan(previous[key])
          previous = m
        }
      }
    }
    expect(JSON.stringify(bodyMeasuresOf({ stature: 1.7, sex: 'female', age: 25 }))).toBe(JSON.stringify(bodyMeasuresOf({ stature: 1.7, sex: 'female', age: 25 })))
  })

  it('hangs the arm from the glenohumeral centre under the acromion by the BodyParts3D measure, so the elbow lands between the cited elbow heights (adults, every stature, sex and build)', () => {
    const row = (id: string, landmark: 'surface' | 'joint-centre', source: string, population: 'M' | 'F'): number =>
      ANTHROPOMETRY_REFERENCE.lengths.find((r) => r.id === id && r.landmark === landmark && r.source === source && r.population === population)!.fraction
    const arm = ANTHROPOMETRY_REFERENCE.body.armSections
    expect(arm.source).toBe('BP3D')
    expect(arm.measured).toBe(true)
    for (const stature of STATURES) {
      for (const sex of SEXES) {
        for (const build of [0.68, 1, 1.18]) {
          const m = bodyMeasuresOf({ stature, sex, age: 30, build })
          const label = `${stature} ${sex} b${build}`
          // the measured depth of the centre under the acromion's skin, as a share of the humerus (BodyParts3D: 39 mm under a 269 mm humerus)
          expect(m.shoulderHeight - m.shoulderJointHeight, label).toBeCloseTo(arm.jointBelowAcromionOfUpperArm * m.upperArm, 9)
          const elbow = m.shoulderJointHeight - m.upperArm
          // Drillis and Contini (Winter, S1): acromion height less acromion-elbow, 0.632 H for the man
          const winter = (row('shoulderHeight', 'surface', 'S1', 'M') - row('upperArm', 'surface', 'S1', 'M')) * stature
          // ANSUR II (S4): acromion height less acromion-radiale, the elbow centre over the radiale by the BodyParts3D measure
          const P = sex === 'male' ? 'M' : 'F'
          const ansur = (row('shoulderHeight', 'surface', 'S4', P) - row('upperArm', 'surface', 'S4', P)) * stature + arm.elbowAboveRadialeOfUpperArm * m.upperArm
          expect(Math.abs(elbow - winter) / stature, `${label} elbow against Winter`).toBeLessThan(0.006)
          expect(Math.abs(elbow - ansur) / stature, `${label} elbow against ANSUR II`).toBeLessThan(0.006)
        }
      }
    }
  })

  it('rejects an impossible input', () => {
    expect(() => bodyMeasuresOf({ stature: 0, sex: 'male', age: 30 })).toThrow(RangeError)
    expect(() => bodyMeasuresOf({ stature: 1.8, sex: 'male', age: -1 })).toThrow(RangeError)
    expect(() => bodyMeasuresOf({ stature: 1.8, sex: 'male', age: 30, build: 0 })).toThrow(RangeError)
  })
})
