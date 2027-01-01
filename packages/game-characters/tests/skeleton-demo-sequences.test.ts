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

  /**
   * Fingertip-to-floor test (Tveter, Dagfinrud, Moseng, Holm 2014, Arch Phys Med Rehabil 95:1366-73, table 3, 370 healthy adults): under 50 years the reach has no predictor
   * (R2 0 for age, sex, stature and mass) and its reference is 1.78 cm past the floor, with a 95 % prediction interval of 22.0 cm. Standing on the floor the fingertips cannot pass it,
   * so the reference body (30 years) reaches the floor; an individual still inside the interval stops at most 22.0 - 1.78 cm above it.
   */
  const FTF_REFERENCE = 0.0178
  const FTF_PREDICTION_INTERVAL = 0.22
  /**
   * The gap above the floor the clip still leaves, by sex: with the girdle on Ludewig's flexion rhythm (the clavicle retracts, which takes the hand back up) and the trunk as it is, the
   * fingertips stop short of the floor. Must be met within a millimetre; it only goes down (the trunk split of Esola 1996 does not close it either, see demo-sequences.ts).
   */
  const FTF_GAP: Readonly<Record<'male' | 'female', number>> = { male: 0.079, female: 0.093 }
  const MILLIMETRE = 0.001

  it('touch_toes folds with straight arms (no elbow angle) whose fingertips reach toward the floor inside the fingertip-to-floor norm, for a man and a woman', () => {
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
      // the floor is the lowest point of the feet (poseSkeleton stands the body on its soles)
      const floor = Math.min(...['ankleL', 'toesL', 'ankleR', 'toesR'].flatMap((id) => [at(id)[1]!, at(id, posed.end)[1]!]))
      const gap = at('middleDIPL', posed.end)[1]! - floor
      expect(gap, `${sex} fingertip not under the floor`).toBeGreaterThanOrEqual(0)
      expect(gap, `${sex} fingertip inside the prediction interval`).toBeLessThanOrEqual(FTF_PREDICTION_INTERVAL - FTF_REFERENCE)
      expect(gap, `${sex} gap above the floor at most the pinned one`).toBeLessThanOrEqual(FTF_GAP[sex])
      expect(gap, `${sex} gap dropped: lower FTF_GAP`).toBeGreaterThan(FTF_GAP[sex] - MILLIMETRE)
    }
  })

  // (a move that plays once, `loop: false`, ends where the body is left: see locomotion-transitions.test.ts). One test a sequence: together they take longer than one test has
  it.each(sequences.filter(({ loop }) => loop !== false).map((sequence) => [sequence.id, sequence] as const))('a loop ends where it starts: %s', (_id, sequence) => {
    const { poses } = compileSequence(skeleton, sequence)
    const [first, end] = [poses[0]!, poses[poses.length - 1]!]
    expect(end.length).toBe(first.length)
    first.forEach((value, slot) => expect(Math.abs(value - end[slot]!), `slot ${slot}`).toBeLessThan(1e-9))
  })

  it('rejects a name the skeleton does not have', () => {
    expect(() => compileSequence(skeleton, { id: 'x', name: { en: 'x', 'pt-BR': 'x' }, duration: 1, keys: [{ t: 0, angles: { 'nope.flexion': 1 } }, { t: 1, angles: {} }] })).toThrow()
  })
})
