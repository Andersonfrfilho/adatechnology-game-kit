import { describe, expect, it } from 'vitest'

import source from '../../game-characters-people/src/data/attack-clips.json'
import ported from '../src/skeleton/clips/attack-clips.json'
import { ANIMATION_CATEGORIES, BODY_ANIMATIONS, COMBOS, animationCategoriesIn, bodyAnimationsOf, captionOf } from '../src/skeleton/animation-catalogue'
import { DEMO_SEQUENCES, compileSequence, sampleSequence } from '../src/skeleton/demo-sequences'
import { bodyMeasuresOf } from '../src/skeleton/measures'
import { buildSkeleton, clampedNames, createPose, createPosedSkeleton, poseSkeleton } from '../src/skeleton/skeleton'
import type { Skeleton } from '../src/skeleton/skeleton'

/**
 * The animation catalogue of the pure skeleton (PR 1 of the animation plan): the demo sequences and the 14 attack clips of the old rig, ported once to the skeleton's
 * joints by `tools/body-clips/port-attack-clips.mjs`. Every clip of the source is in it with names in both locales, every key of every animation stays inside the
 * ranges of `joints.json` (no angle clamped, sampled all along, on a man, a woman and a child), the port is faithful to the old rig's limb directions within the error
 * the port recorded, and the legs never cross at bone level.
 */
const BODIES: readonly [string, Skeleton][] = [
  ['man', buildSkeleton(bodyMeasuresOf({ stature: 1.756, sex: 'male', age: 30 }))],
  ['woman', buildSkeleton(bodyMeasuresOf({ stature: 1.628, sex: 'female', age: 30 }))],
  ['child', buildSkeleton(bodyMeasuresOf({ stature: 1.15, sex: 'male', age: 6 }))],
]
const SOURCE_IDS = (source as { clips: { id: string }[] }).clips.map((clip) => clip.id)
const AUTHORED_ONLY = ['uppercut_lead']
type Ported = { clips: { id: string; port: { maxErrorDeg: { arms: number; legs: number } } }[] }

/** The least distance between the segments p0-p1 and q0-q1 (closest points, clamped to the segments). */
const segmentDistance = (p0: number[], p1: number[], q0: number[], q1: number[]): number => {
  const d1 = p1.map((v, k) => v - p0[k]!)
  const d2 = q1.map((v, k) => v - q0[k]!)
  const r = p0.map((v, k) => v - q0[k]!)
  const dot = (a: number[], b: number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!
  const a = dot(d1, d1)
  const e = dot(d2, d2)
  const f = dot(d2, r)
  const c = dot(d1, r)
  const b = dot(d1, d2)
  const denom = a * e - b * b
  let s = denom > 1e-12 ? Math.min(1, Math.max(0, (b * f - c * e) / denom)) : 0
  let t = (b * s + f) / e
  if (t < 0) {
    t = 0
    s = Math.min(1, Math.max(0, -c / a))
  } else if (t > 1) {
    t = 1
    s = Math.min(1, Math.max(0, (b - c) / a))
  }
  return Math.hypot(...p0.map((v, k) => v + d1[k]! * s - (q0[k]! + d2[k]! * t)))
}

describe('animation catalogue', () => {
  it('holds every attack clip of the old rig, ported, the strikes authored on the guard and every demo sequence, with unique ids', () => {
    const ids = BODY_ANIMATIONS.map((animation) => animation.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of SOURCE_IDS) expect(ids, id).toContain(id)
    for (const sequence of DEMO_SEQUENCES) expect(ids).toContain(sequence.id)
    expect(SOURCE_IDS.length).toBe(14)
    // and the strikes authored whole on the guard, which the old rig never had (the lead uppercut)
    for (const id of AUTHORED_ONLY) expect(ids, id).toContain(id)
    expect(BODY_ANIMATIONS.length).toBe(DEMO_SEQUENCES.length + SOURCE_IDS.length + AUTHORED_ONLY.length + COMBOS.length)
  })

  it('names every animation, category and caption in English and Portuguese', () => {
    const skeleton = BODIES[0]![1]
    for (const animation of bodyAnimationsOf(skeleton)) {
      expect(animation.name.en.trim(), animation.id).not.toBe('')
      expect(animation.name['pt-BR'].trim(), animation.id).not.toBe('')
      for (const key of animation.keys) if (key.label !== undefined && animation.captions) for (const locale of ['en', 'pt-BR'] as const) expect(captionOf(animation, key.label, locale), `${animation.id} ${key.label}`).not.toBe(key.label)
    }
    for (const category of animationCategoriesIn(bodyAnimationsOf(skeleton))) {
      expect(ANIMATION_CATEGORIES[category].en).not.toBe('')
      expect(ANIMATION_CATEGORIES[category]['pt-BR']).not.toBe('')
    }
    expect(animationCategoriesIn(bodyAnimationsOf(skeleton))).toEqual(['demo', 'strikes', 'melee', 'tools', 'firearms'])
  })

  it('keeps the old rig\'s limb directions: the port recorded at most 2 degrees off on any arm or leg segment of any key', () => {
    for (const clip of (ported as Ported).clips) {
      expect(clip.port.maxErrorDeg.arms, clip.id).toBeLessThanOrEqual(2)
      expect(clip.port.maxErrorDeg.legs, clip.id).toBeLessThanOrEqual(2)
    }
  })

  describe.each(BODIES)('on the %s', (_body, skeleton) => {
    const pose = createPose(skeleton)
    const posed = createPosedSkeleton(skeleton)
    const ported = BODY_ANIMATIONS.filter((animation) => animation.category !== 'demo')

    it.each(bodyAnimationsOf(skeleton).map((animation) => [animation.id, animation] as const))('%s: every key inside the joint ranges (no angle clamped)', (_id, animation) => {
      const compiled = compileSequence(skeleton, animation)
      const clamped = new Set<string>()
      for (let t = 0; t <= animation.duration; t += Math.min(1 / 60, animation.duration / 40)) {
        sampleSequence(compiled, t, pose)
        poseSkeleton(skeleton, pose, posed)
        for (const name of clampedNames(skeleton, posed)) clamped.add(name)
      }
      expect([...clamped]).toEqual([])
    })

    it.each(ported.map((animation) => [animation.id, animation] as const))('%s: the legs never cross (thigh, shank and foot centre lines at least 4 cm apart)', (_id, animation) => {
      const compiled = compileSequence(skeleton, animation)
      const at = (id: string, field: 'position' | 'end'): number[] => {
        const i = skeleton.index.get(id)!
        return [posed[field][i * 3]!, posed[field][i * 3 + 1]!, posed[field][i * 3 + 2]!]
      }
      const leg = (side: 'L' | 'R'): [number[], number[]][] => [
        [at(`hip${side}`, 'position'), at(`knee${side}`, 'position')],
        [at(`knee${side}`, 'position'), at(`ankle${side}`, 'position')],
        [at(`ankle${side}`, 'position'), at(`toes${side}`, 'end')],
      ]
      let least = Infinity
      for (let t = 0; t <= animation.duration; t += animation.duration / 60) {
        sampleSequence(compiled, t, pose)
        poseSkeleton(skeleton, pose, posed)
        for (const [p0, p1] of leg('L')) for (const [q0, q1] of leg('R')) least = Math.min(least, segmentDistance(p0, p1, q0, q1))
      }
      expect(least).toBeGreaterThan(0.04)
    })
  })
})
