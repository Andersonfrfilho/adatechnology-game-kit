import { describe, expect, it, vi } from 'vitest'

import { lengthRuler } from '../src/index'
import { JOINT_SIZE_IDS, LIMB_IDS, LIMB_STATION_IDS, TORSO_LEVEL_IDS, bodyMeasuresOf, extentsOf } from '../src/skeleton/measures'
import type { BodyMeasures, Cross, Muscularity } from '../src/skeleton/measures'
import { AGE_GROUPS, BUILDS, MUSCULARITIES, SEXES, guardFailures, sweepStatures } from './helpers/body-section-guards'
import type { GuardProbe } from './helpers/body-section-guards'

/**
 * Guard `skeleton-sections` (spec 027 Fase 0): the cross-sections the skin draws from are anatomically possible for every body the catalogue can ask for: statures x sexes x the
 * four age groups x the builds of the people catalogue (0.68-1.18, and 1.35 as a stress) x weak/medium/strong. The old fields (girths only) failed these: the chest ball
 * wider than the shoulders, thighs overlapping, no joint sizes at all.
 */
const TOLERANCE = 0.05

export const probeOf = (m: BodyMeasures): GuardProbe => {
  const s = m.sections
  const fit = (...parts: readonly Cross[]): number => Math.min(...parts.flatMap((part) => [part.breadth, part.depth]))
  const limit = (id: 'shoulder' | 'elbow' | 'wrist' | 'hip' | 'knee' | 'ankle' | 'knuckle'): number => {
    switch (id) {
      case 'shoulder': return fit(s.upperArm.proximal)
      // the bone ends run along the axis they are measured on: the elbow and knee across the body (x), the wrist along the forearm breadth
      case 'elbow': return Math.min(extentsOf('upperArm', s.upperArm.distal).x, extentsOf('forearm', s.forearm.proximal).x)
      case 'wrist': return s.forearm.distal.breadth
      case 'hip': return fit(s.thigh.proximal)
      case 'knee': return Math.min(s.thigh.distal.breadth, s.shank.proximal.breadth)
      case 'ankle': return s.shank.distal.breadth
      case 'knuckle': return Math.min(s.hand.fingerSpacing, s.hand.thickness)
    }
  }
  return {
    torso: TORSO_LEVEL_IDS.map((id) => ({ id, breadth: s.torso[id].breadth, depth: s.torso[id].depth, girth: s.torso[id].girth, shape: s.torso[id].shape, caliperBreadth: s.torso[id].caliperBreadth, front: s.torso[id].front, back: s.torso[id].back })),
    chestBreadth: s.torso.chest.breadth,
    bideltoid: m.bideltoid,
    biacromial: m.biacromial,
    hipJointSpacing: m.hipJointSpacing,
    thighCrotchBreadth: s.thigh.proximal.breadth,
    thighCrotchDepth: s.thigh.proximal.depth,
    hipsBreadth: s.torso.hips.breadth,
    hipsDepth: s.torso.hips.depth,
    joints: JOINT_SIZE_IDS.map((id) => ({ id, breadth: s.joints[id], limit: limit(id) })),
  }
}

const bodiesOfStature = function* (stature: number): Generator<BodyMeasures> {
  for (const sex of SEXES) for (const group of AGE_GROUPS) for (const build of BUILDS) for (const muscularity of MUSCULARITIES) yield bodyMeasuresOf({ stature, sex, age: group.years, build, muscularity })
}
const allBodies = function* (): Generator<BodyMeasures> {
  for (const stature of sweepStatures()) yield* bodiesOfStature(stature)
}

const crosses = (m: BodyMeasures): Cross[] => {
  const s = m.sections
  return [...TORSO_LEVEL_IDS.map((id) => s.torso[id]), s.neck, ...LIMB_IDS.flatMap((id) => LIMB_STATION_IDS.map((st) => s[id][st]))]
}

vi.setConfig({ testTimeout: 60_000 })

describe('body sections (spec 027 Fase 0)', () => {
  // one test per stature, then the count over all of them (the whole sweep in one test held the worker near the 60 s vitest gives its own RPC on CI)
  describe('passes every anatomical rule on every body the catalogue can ask for', () => {
    let bodies = 0
    it.each(sweepStatures())('at %s m', (stature) => {
      const failed: string[] = []
      for (const m of bodiesOfStature(stature)) {
        bodies++
        for (const rule of guardFailures(probeOf(m))) failed.push(`${m.sex} H${m.stature} age${m.age} b${m.build} ${m.muscularity}: ${rule}`)
      }
      expect(failed.slice(0, 10)).toEqual([])
    })

    it('over more than 2000 bodies', () => {
      expect(bodies).toBeGreaterThan(2000)
    })
  })

  it('stacks the torso levels upward and keeps every measure positive', () => {
    for (const m of allBodies()) {
      const label = `${m.sex} H${m.stature} age${m.age} b${m.build} ${m.muscularity}`
      const order = ['hips', 'iliacCrest', 'waist', 'underbust', 'chest', 'shoulders', 'neckBase'] as const
      for (let i = 1; i < order.length; i++) expect(m.sections.torso[order[i]!].height, `${label} ${order[i]}`).toBeGreaterThan(m.sections.torso[order[i - 1]!].height)
      for (const c of crosses(m)) {
        expect(c.breadth).toBeGreaterThan(0)
        expect(c.depth).toBeGreaterThan(0)
      }
    }
  })

  it('has a waist at least 14 cm deep on the thinnest adult of the catalogue (declared floor: a trunk holds the spine, bowels and a wall)', () => {
    for (const sex of SEXES) for (const muscularity of MUSCULARITIES) for (const group of AGE_GROUPS.filter((g) => g.id !== 'child')) {
      const m = bodyMeasuresOf({ stature: 1.62, sex, age: group.years, build: 0.88, muscularity })
      expect(m.sections.torso.waist.depth, `${sex} ${group.id} ${muscularity}`).toBeGreaterThanOrEqual(0.14)
    }
  })

  it('never shrinks a section with more fat or more muscle', () => {
    for (const stature of [1.0, 1.62, 1.8, 1.93]) for (const sex of SEXES) for (const age of [8, 35]) {
      for (const muscularity of MUSCULARITIES) {
        let previous: BodyMeasures | undefined
        for (const build of BUILDS) {
          const m = bodyMeasuresOf({ stature, sex, age, build, muscularity })
          if (previous) {
            const was = crosses(previous)
            crosses(m).forEach((c, i) => {
              expect(c.breadth, `${sex} ${stature} b${build} ${muscularity} #${i} breadth`).toBeGreaterThanOrEqual(was[i]!.breadth - 1e-12)
              expect(c.depth, `${sex} ${stature} b${build} ${muscularity} #${i} depth`).toBeGreaterThanOrEqual(was[i]!.depth - 1e-12)
            })
            // below the BMI floor (build 0.83) the sections stop thinning
            expect(m.sections.torso.waist.girth).toBeGreaterThanOrEqual(previous.sections.torso.waist.girth)
            for (const id of JOINT_SIZE_IDS) expect(m.sections.joints[id]).toBeGreaterThanOrEqual(previous.sections.joints[id])
          }
          previous = m
        }
      }
      let previous: BodyMeasures | undefined
      for (const muscularity of MUSCULARITIES) {
        const m = bodyMeasuresOf({ stature, sex, age, muscularity })
        if (previous) crosses(m).forEach((c, i) => expect(c.breadth, `${sex} ${muscularity} #${i}`).toBeGreaterThanOrEqual(crosses(previous!)[i]!.breadth - 1e-12))
        previous = m
      }
    }
  })

  it('puts fat on the waist, hips and thighs and muscle on the shoulders, chest, arm, thigh and calf; bone stays', () => {
    for (const sex of SEXES) {
      const rel = (a: number, b: number): number => a / b - 1
      const thin = bodyMeasuresOf({ stature: 1.8, sex, age: 35, build: 0.88 })
      const fat = bodyMeasuresOf({ stature: 1.8, sex, age: 35, build: 1.18 })
      const weak = bodyMeasuresOf({ stature: 1.8, sex, age: 35, muscularity: 'weak' })
      const strong = bodyMeasuresOf({ stature: 1.8, sex, age: 35, muscularity: 'strong' })
      const fatGain = (key: (m: BodyMeasures) => number): number => rel(key(fat), key(thin))
      const muscleGain = (key: (m: BodyMeasures) => number): number => rel(key(strong), key(weak))
      const ankle = (m: BodyMeasures): number => m.sections.joints.ankle
      for (const bone of [(m: BodyMeasures) => m.sections.joints.elbow, (m: BodyMeasures) => m.sections.joints.knee, (m: BodyMeasures) => m.sections.joints.wrist, ankle]) {
        // bone breadths: no fat and no muscle moves them (the limb section beside each is made at least that wide, not the bone made to fit the section)
        expect(fatGain(bone)).toBeLessThan(1e-9)
        expect(muscleGain(bone)).toBeLessThan(1e-9)
      }
      expect(fatGain((m) => m.sections.torso.waist.depth)).toBeGreaterThan(3 * fatGain((m) => m.sections.joints.knee))
      expect(fatGain((m) => m.sections.torso.hips.depth)).toBeGreaterThan(0.1)
      expect(fatGain((m) => m.sections.thigh.mid.depth)).toBeGreaterThan(0.05)
      expect(fatGain((m) => m.sections.torso.waist.depth)).toBeGreaterThan(muscleGain((m) => m.sections.torso.waist.depth))
      for (const key of [(m: BodyMeasures) => m.sections.torso.chest.breadth, (m: BodyMeasures) => m.sections.upperArm.mid.breadth, (m: BodyMeasures) => m.sections.thigh.mid.breadth, (m: BodyMeasures) => m.sections.shank.mid.breadth, (m: BodyMeasures) => m.bideltoid]) {
        expect(muscleGain(key)).toBeGreaterThan(0.05)
      }
      expect(muscleGain((m) => m.sections.torso.chest.depth)).toBeGreaterThan(muscleGain((m) => m.sections.torso.waist.depth))
      // bone: lengths, biacromial, hip joint spacing and the acromion breadth of the shoulders level never move
      for (const [a, b] of [[thin, fat], [weak, strong]] as const) {
        for (const key of ['ankleHeight', 'shank', 'thigh', 'neck', 'upperArm', 'forearm', 'biacromial', 'hipJointSpacing', 'headHeight'] as const) expect(a[key], key).toBe(b[key])
        // the trunk is the remainder of the stack: it moves only by what the abducted legs lower the hip
        const hipToFloor = (m: BodyMeasures): number => m.trunk + (m.shank + m.thigh) * Math.cos((m.legRestAbduction * Math.PI) / 180)
        expect(hipToFloor(a)).toBeCloseTo(hipToFloor(b), 12)
        expect(a.sections.torso.shoulders.breadth).toBe(b.sections.torso.shoulders.breadth)
        expect(a.sections.head).toEqual(b.sections.head)
      }
    }
  })

  it('keeps the head of the medium body inside the cited range (the sourced sizes: tests/skeleton-sourced.test.ts)', () => {
    const headLength = lengthRuler('headLength', 'surface')!
    for (const sex of SEXES) for (const stature of [1.62, 1.75, 1.8, 1.93]) {
      const m = bodyMeasuresOf({ stature, sex, age: 35 })
      const label = `${sex} ${stature}`
      expect(m.sections.head.length / stature, label).toBeGreaterThanOrEqual(headLength.min * (1 - TOLERANCE))
      expect(m.sections.head.length / stature, label).toBeLessThanOrEqual(headLength.max * (1 + TOLERANCE))
      // NASA SP-2010-3407 (S6, T0.1 section 6): head breadth 13.3-16.5 cm, head length 17.3-21.6 cm (min-max of astronaut applicants)
      expect(m.sections.head.breadth, label).toBeGreaterThanOrEqual(0.133 * (1 - TOLERANCE))
      expect(m.sections.head.breadth, label).toBeLessThanOrEqual(0.165 * (1 + TOLERANCE))
      expect(m.sections.head.length, label).toBeGreaterThanOrEqual(0.173 * (1 - TOLERANCE))
      expect(m.sections.head.length, label).toBeLessThanOrEqual(0.216 * (1 + TOLERANCE))
    }
  })

  it('is one body: no left and right keys, the girths are those of their sections, the same input gives the same bytes', () => {
    const m = bodyMeasuresOf({ stature: 1.7, sex: 'female', age: 25, build: 1.1, muscularity: 'strong' })
    expect(JSON.stringify(m.sections)).not.toMatch(/left|right/i)
    expect(m.girths.waist).toBe(m.sections.torso.waist.girth)
    expect(m.girths.calf).toBe(m.sections.shank.mid.girth)
    expect(m.bitrochanteric).toBe(m.sections.torso.hips.breadth)
    expect(m.headDepth).toBe(m.sections.head.length)
    expect(JSON.stringify(m)).toBe(JSON.stringify(bodyMeasuresOf({ stature: 1.7, sex: 'female', age: 25, build: 1.1, muscularity: 'strong' })))
  })

  it('rejects a muscularity the catalogue does not have', () => {
    expect(() => bodyMeasuresOf({ stature: 1.8, sex: 'male', age: 30, muscularity: 'huge' as Muscularity })).toThrow(RangeError)
  })

  it('reads the limb sections of every limb on each station along its length', () => {
    const m = bodyMeasuresOf({ stature: 1.8, sex: 'male', age: 30 })
    for (const id of LIMB_IDS) {
      const [p, mid, d] = LIMB_STATION_IDS.map((st) => m.sections[id][st].at)
      expect(p!).toBeLessThan(mid!)
      expect(mid!).toBeLessThan(d!)
    }
  })
})
