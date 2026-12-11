import { describe, expect, it } from 'vitest'

import { DEMO_SEQUENCES, compileSequence, jointSweeps, sampleSequence } from '../src/skeleton/demo-sequences'
import { bodyMeasuresOf } from '../src/skeleton/measures'
import { buildSkeleton, clampedNames, createPose, createPosedSkeleton, poseSkeleton } from '../src/skeleton/skeleton'

/**
 * Demo sequences of the anatomical mannequin (spec 027 T1.3c): every named joint axis exists, and every sequence, sampled all along, stays inside the ranges of `joints.json`
 * (no angle clamped). The sweep of every joint is built from the skeleton's own ranges.
 */
const skeleton = buildSkeleton(bodyMeasuresOf({ stature: 1.75, sex: 'male', age: 30 }))
const sequences = [...DEMO_SEQUENCES, jointSweeps(skeleton)]

describe('demo sequences', () => {
  it('has the sequences the owner asked for', () => {
    const ids = DEMO_SEQUENCES.map((s) => s.id)
    for (const id of ['fingers_open_close', 'fingers_pinch', 'wrists', 'elbows', 'arms', 'legs', 'touch_toes', 'side_split', 'arm_behind_head', 'trunk_twist', 'hip_turn', 'walk', 'run', 'blink_jaw']) expect(ids).toContain(id)
  })

  it.each(sequences.map((s) => [s.id, s] as const))('%s: names resolve and no angle is clamped', (_id, sequence) => {
    const compiled = compileSequence(skeleton, sequence)
    const pose = createPose(skeleton)
    const posed = createPosedSkeleton(skeleton)
    const clamped = new Set<string>()
    for (let t = 0; t <= sequence.duration; t += 1 / 30) {
      sampleSequence(compiled, t, pose)
      poseSkeleton(skeleton, pose, posed)
      for (const name of clampedNames(skeleton, posed)) clamped.add(name)
    }
    expect([...clamped]).toEqual([])
  })

  it('touch_toes folds with straight arms (no elbow angle) whose fingertips reach the toe tips within 6 cm, for a man and a woman', () => {
    const sequence = DEMO_SEQUENCES.find((candidate) => candidate.id === 'touch_toes')!
    for (const key of sequence.keys) for (const [name, value] of Object.entries(key.angles)) if (name.startsWith('elbow')) expect(value, name).toBe(0)
    for (const [sex, stature] of [['male', 1.756], ['female', 1.628]] as const) {
      const sk = buildSkeleton(bodyMeasuresOf({ stature, sex, age: 30 }))
      const compiled = compileSequence(sk, sequence)
      const pose = createPose(sk)
      const posed = createPosedSkeleton(sk)
      sampleSequence(compiled, 3.5, pose)
      expect(poseSkeleton(sk, pose, posed), sex).toBe(0)
      const at = (id: string, array: Float64Array = posed.position): number[] => [0, 1, 2].map((k) => array[sk.index.get(id)! * 3 + k]!)
      const [s, e, w] = [at('shoulderL'), at('elbowL'), at('wristL')]
      const upper = s.map((v, k) => e[k]! - v)
      const fore = e.map((v, k) => w[k]! - v)
      const cos = upper.reduce((sum, v, k) => sum + v * fore[k]!, 0) / (Math.hypot(...upper) * Math.hypot(...fore))
      expect(cos, `${sex} elbow straight`).toBeGreaterThan(1 - 1e-9)
      const tip = at('middleDIPL', posed.end)
      const toe = at('toesL', posed.end)
      expect(Math.hypot(tip[1]! - toe[1]!, tip[2]! - toe[2]!), `${sex} fingertip to toe tip`).toBeLessThan(0.06)
    }
  })

  it('a loop ends where it starts', () => {
    for (const sequence of sequences) {
      const compiled = compileSequence(skeleton, sequence)
      const first = compiled.poses[0]!
      const end = compiled.poses[compiled.poses.length - 1]!
      for (let k = 0; k < first.length; k++) expect(Math.abs(first[k]! - end[k]!), `${sequence.id} slot ${k}`).toBeLessThan(1e-9)
    }
  })

  it('rejects a name the skeleton does not have', () => {
    expect(() => compileSequence(skeleton, { id: 'x', name: { en: 'x', 'pt-BR': 'x' }, duration: 1, keys: [{ t: 0, angles: { 'nope.flexion': 1 } }, { t: 1, angles: {} }] })).toThrow()
  })
})
