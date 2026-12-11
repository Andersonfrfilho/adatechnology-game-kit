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
