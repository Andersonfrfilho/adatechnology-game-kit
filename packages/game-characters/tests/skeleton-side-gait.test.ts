import { describe, expect, it } from 'vitest'

import { ANTHROPOMETRY_REFERENCE } from '../src/body/anthropometry'
import { bodyAnimationsOf } from '../src/skeleton/animation-catalogue'
import { DEMO_SEQUENCES, compileSequence, mirrorSequence, sampleSequence, standOf } from '../src/skeleton/demo-sequences'
import { bodyMeasuresOf } from '../src/skeleton/measures'
import { buildSkeleton, clampedNames, createPose, createPosedSkeleton, lowestSupport, poseSkeleton } from '../src/skeleton/skeleton'
import type { Skeleton } from '../src/skeleton/skeleton'

/**
 * The sideways gaits (owner, 2026-12-18): the step-close walk (`side_step`) and the gallop (`side_run`), each to the left and (mirrored) to the right. Held to the medians over the styles of the 100STYLE Dataset
 * (Ian Mason, CC BY 4.0, "The 100STYLE Dataset - Ian Mason": ONE actor in ten styles, so the proportions, not the speeds), cross-checked on the CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu; 41_02,
 * 41_03, 83_*) and the ACCAD Open Motion Project, Ohio State (CC BY 3.0). The numbers (SW sideways walk, SR sideways run; the ranges are the least and the most over the styles):
 * - the legs never cross: the least gap of the ankles along the travel axis over every sideways stretch is 0.112 m (100% of the 164 stretches); the trail foot closes to 0.13 to 0.24 m behind the lead one;
 * - the lead foot lands 0.53 to 0.80 m ahead of the other (SW), the cadence is 1.44 steps/s (0.91 to 2.70), the step 0.39 m (0.27 to 0.52);
 * - the swing ankle clears the floor by 0.057 m (0.031 to 0.068) in the walk and 0.070 m (0.054 to 0.074) in the gallop (the forward walk's 0.133);
 * - the contacts alternate at a ratio of 0.91 (0.81 to 0.92) in the walk and 0.58 (0.44 to 0.72) in the gallop (below 0.6 it is a gallop); the gallop has 0.26 of the cycle in flight (0.16 to 0.43), the walk none;
 * - the pelvis turns about 15 degrees toward the travel, the arms swing 0.56 (0.2 to 1.33) of the forward walk's and 0.95 of the run's, the trunk leans 6.3 (4.0 to 10.3) and 2.6 degrees forward.
 * The bands below are those ranges (distances scaled by the hip height over the adult man's); none is loosened to make a clip pass.
 */
const MEDIAN = ANTHROPOMETRY_REFERENCE.body.referenceStatureMm
const BODIES: readonly (readonly [string, Skeleton])[] = [
  ['man', buildSkeleton(bodyMeasuresOf({ stature: MEDIAN.male / 1000, sex: 'male', age: 30 }))],
  ['woman', buildSkeleton(bodyMeasuresOf({ stature: MEDIAN.female / 1000, sex: 'female', age: 30 }))],
  ['child', buildSkeleton(bodyMeasuresOf({ stature: 1.17, sex: 'male', age: 6 }))],
  ['elder', buildSkeleton(bodyMeasuresOf({ stature: 1.68, sex: 'female', age: 75 }))],
  ['tall', buildSkeleton(bodyMeasuresOf({ stature: 1.9, sex: 'male', age: 30 }))],
  ['heavy', buildSkeleton(bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1.35 }))],
]
const MAN_HIP = BODIES[0]![1].measures.hipHeight
const FRAMES = 400
const sequenceOf = (id: string) => DEMO_SEQUENCES.find((s) => s.id === id)!

type Frame = { readonly phase: number; readonly ankleU: readonly [number, number]; readonly toesU: readonly [number, number]; readonly sole: readonly [number, number]; readonly ankleY: readonly [number, number]; readonly pelvisY: number; readonly clamped: string[] }
/** One cycle at `FRAMES` samples; `u` is along the travel axis (+x for the left clips, mirrored for the right ones), from the pelvis, `sole` the lowest sole point of each foot over the floor (left, right). */
const trace = (skeleton: Skeleton, id: string): { readonly frames: Frame[]; readonly seconds: number } => {
  const sequence = sequenceOf(id)
  const compiled = compileSequence(skeleton, sequence)
  const pose = createPose(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const pelvis = skeleton.index.get('pelvis')!
  const ankles = [skeleton.index.get('ankleL')!, skeleton.index.get('ankleR')!] as const
  const toes = [skeleton.index.get('toesL')!, skeleton.index.get('toesR')!] as const
  const toward = sequence.side!.lead === 'L' ? 1 : -1
  const frames: Frame[] = []
  for (let f = 0; f < FRAMES; f++) {
    sampleSequence(compiled, (f / FRAMES) * sequence.duration, pose)
    poseSkeleton(skeleton, pose, posed, standOf(sequence))
    const u = (j: number): number => toward * (posed.position[j * 3]! - posed.position[pelvis * 3]!)
    frames.push({
      phase: f / FRAMES,
      ankleU: [u(ankles[0]), u(ankles[1])],
      toesU: [u(toes[0]), u(toes[1])],
      sole: [lowestSupport(skeleton, posed, 'L'), lowestSupport(skeleton, posed, 'R')],
      ankleY: [posed.position[ankles[0] * 3 + 1]!, posed.position[ankles[1] * 3 + 1]!],
      pelvisY: posed.position[pelvis * 3 + 1]!,
      clamped: clampedNames(skeleton, posed),
    })
  }
  return { frames, seconds: sequence.duration }
}
const TRACES = new Map<string, ReturnType<typeof trace>>()
const traceOf = (name: string, skeleton: Skeleton, id: string): ReturnType<typeof trace> => {
  const key = `${name}/${id}`
  if (!TRACES.has(key)) TRACES.set(key, trace(skeleton, id))
  return TRACES.get(key)!
}
const IDS = ['side_step', 'side_step_right', 'side_run', 'side_run_right'] as const
const scaleOf = (skeleton: Skeleton): number => skeleton.measures.hipHeight / MAN_HIP
/** The left foot's lead (the clips travel toward the side of the foot that leads). */
const leadOf = (id: string): 0 | 1 => (id.endsWith('_right') ? 1 : 0)

describe('the sideways gaits in the catalogue', () => {
  it('are locomotion, named in English and Portuguese, looping, and the right ones are the left ones mirrored', () => {
    const animations = bodyAnimationsOf(BODIES[0]![1])
    for (const id of IDS) {
      const animation = animations.find((a) => a.id === id)!
      expect(animation.category, id).toBe('locomotion')
      expect(animation.name.en.trim(), id).not.toBe('')
      expect(animation.name['pt-BR'].trim(), id).not.toBe('')
      expect(animation.loop, id).toBe(true)
      expect(animation.side, id).toBeDefined()
    }
    expect(sequenceOf('side_step').side!.lead).toBe('L')
    expect(sequenceOf('side_step_right').side!.lead).toBe('R')
    const mirrored = mirrorSequence(sequenceOf('side_step'), 'x', 'x', 'x')
    expect(mirrored.keys.map((k) => k.angles)).toEqual(sequenceOf('side_step_right').keys.map((k) => k.angles))
    const key = sequenceOf('side_step').keys[7]!.angles
    const other = sequenceOf('side_step_right').keys[7]!.angles
    expect(other['shoulderR.flexion']).toBe(key['shoulderL.flexion'])
    expect(other['pelvis.twist']).toBe(-key['pelvis.twist']!)
  })

  it('hold the pelvis about 15 degrees toward the travel, the trunk leaning and the arms swinging as measured', () => {
    const swing = (id: string): number => {
      const values = sequenceOf(id).keys.map((k) => k.angles['shoulderL.flexion']!)
      return Math.max(...values) - Math.min(...values)
    }
    const twist = (id: string): number => sequenceOf(id).keys.reduce((sum, k) => sum + k.angles['pelvis.twist']!, 0) / sequenceOf(id).keys.length
    const lean = (id: string): number => ['pelvis', 'lumbar', 'thoracic'].reduce((sum, joint) => sum + sequenceOf(id).keys[0]!.angles[`${joint}.flexion`]!, 0)
    for (const id of IDS) {
      const toward = id.endsWith('_right') ? -1 : 1
      expect(toward * twist(id), id).toBeGreaterThan(13)
      expect(toward * twist(id), id).toBeLessThan(17)
    }
    expect(lean('side_step')).toBeGreaterThan(4.0)
    expect(lean('side_step')).toBeLessThan(10.3)
    expect(lean('side_run')).toBeGreaterThan(0.2)
    expect(lean('side_run')).toBeLessThan(5)
    // arms: 0.56 (0.2 to 1.33) of the walk's in the step, 0.95 of the run's (0.44 to 1.51) in the gallop
    expect(swing('side_step') / swing('walk')).toBeGreaterThan(0.4)
    expect(swing('side_step') / swing('walk')).toBeLessThan(0.75)
    expect(swing('side_run') / swing('run')).toBeGreaterThan(0.8)
    expect(swing('side_run') / swing('run')).toBeLessThan(1.05)
  })
})

describe.each(BODIES)('the sideways gaits on the %s', (name, skeleton) => {
  const scale = scaleOf(skeleton)
  it.each(IDS)('%s: no joint is pushed past its range, no pelvis jump, the legs never cross', (id) => {
    const { frames } = traceOf(name, skeleton, id)
    expect(frames.flatMap((f) => f.clamped)).toEqual([])
    // the legs never cross: the lead foot stays ahead of the trail one; the least gap of the ankles (0.112 m in the data, 100% of the stretches) is kept
    const lead = leadOf(id)
    const gaps = frames.map((f) => f.ankleU[lead]! - f.ankleU[1 - lead]!)
    expect(Math.min(...gaps)).toBeGreaterThan(0.1 * scale)
    // the pelvis' height has no step between frames (a cycle of 400 frames: a few millimetres at most)
    const steps = frames.map((f, i) => Math.abs(f.pelvisY - frames[(i + 1) % frames.length]!.pelvisY))
    expect(Math.max(...steps)).toBeLessThan(0.009 * scale)
  })

  it.each(['side_step', 'side_run'] as const)('%s: the cadence, the step and the swing clearance are in the measured ranges', (id) => {
    const { frames, seconds } = traceOf(name, skeleton, id)
    const sequence = sequenceOf(id)
    const cadence = 2 / seconds
    const stride = sequence.side!.strideOfHipHeight * skeleton.measures.hipHeight
    const step = stride / 2
    const walk = id === 'side_step'
    // cadence, steps/s: SW 0.91 to 2.70, SR 2.55 to 3.52
    expect(cadence).toBeGreaterThan(walk ? 0.91 : 2.55)
    expect(cadence).toBeLessThan(walk ? 2.7 : 3.52)
    // the step, m: SW 0.27 to 0.52, SR 0.33 to 0.48 (scaled by the hip height over the man's) in the walk; the gallop's covers the speed the room runs it at
    expect(step / scale).toBeGreaterThan(walk ? 0.24 : 0.33)
    expect(step / scale).toBeLessThan(walk ? 0.52 : 0.55)
    // the swing ankle's clearance, as the data measured it: the peak of the ankle's height over the median of its height (the stance's): SW 0.031 to 0.068 m (mean of the peaks 0.057), SR 0.054 to 0.074 (0.070, the maximum 0.087)
    for (const foot of [0, 1] as const) {
      const heights = frames.map((f) => f.ankleY[foot])
      const clearance = Math.max(...heights) - [...heights].sort((a, b) => a - b)[heights.length >> 1]!
      expect(clearance / scale, `${id} foot ${foot}`).toBeGreaterThan(walk ? 0.03 : 0.045)
      expect(clearance / scale, `${id} foot ${foot}`).toBeLessThan(walk ? 0.075 : 0.095)
    }
  })

  it('side_step has no flight and alternates its contacts at 0.81 to 0.92; side_run flies 0.16 to 0.43 of the cycle and alternates below 0.66', () => {
    for (const id of ['side_step', 'side_run'] as const) {
      const { frames } = traceOf(name, skeleton, id)
      const { trailLand, stance } = sequenceOf(id).side!
      const flying = frames.filter((f) => f.sole[0] > 0.004 * scale && f.sole[1] > 0.004 * scale).length / frames.length
      // the contacts: the lead foot lands at 0 and the trail one at `trailLand`; the shorter interval over the longer
      const ratio = Math.min(trailLand, 1 - trailLand) / Math.max(trailLand, 1 - trailLand)
      const near = (phase: number): Frame => frames[Math.round(phase * FRAMES) % FRAMES]!
      const lead = leadOf(id)
      if (id === 'side_step') {
        expect(flying).toBeLessThan(0.02)
        expect(ratio).toBeGreaterThan(0.81)
        expect(ratio).toBeLessThan(0.92)
        // alone on the floor: the lead foot between the trail foot's lift and landing, the trail foot between the lead foot's lift and landing; it is on the floor there
        expect(near((trailLand + stance[1]) % 1 + 0.1).sole[lead]).toBeLessThan(0.003 * scale)
        expect(near((stance[0] + 1) / 2 + 0.15).sole[1 - lead]).toBeLessThan(0.003 * scale)
      } else {
        expect(flying).toBeGreaterThan(0.16)
        expect(flying).toBeLessThan(0.43)
        expect(ratio).toBeGreaterThan(0.44)
        expect(ratio).toBeLessThan(0.66)
        // the middle of the flight: both soles are off the floor, the body is on the arc
        expect(near(0.87).sole[0]).toBeGreaterThan(0.005 * scale)
        expect(near(0.87).sole[1]).toBeGreaterThan(0.005 * scale)
      }
    }
  })

  it('a foot in contact goes back under the pelvis at one speed (it does not slide)', () => {
    for (const id of ['side_step', 'side_run'] as const) {
      const { frames, seconds } = traceOf(name, skeleton, id)
      const sequence = sequenceOf(id)
      const speed = (sequence.side!.strideOfHipHeight * skeleton.measures.hipHeight) / seconds
      const lead = leadOf(id)
      // the ankle of each foot over the middle of its stance: a straight line at the speed of the travel; the toes' joint, which rolls with the sole, within 2 cm of one
      const { trailLand, stance } = sequence.side!
      const stances: readonly [0 | 1, number, number][] = [
        [lead, 0.1 * stance[0], 0.9 * stance[0]],
        [(1 - lead) as 0 | 1, trailLand + 0.1 * stance[1], trailLand + 0.9 * stance[1]],
      ]
      for (const [foot, from, to] of stances) {
        const inside = (f: Frame): boolean => (((f.phase - from) % 1) + 1) % 1 <= to - from
        const run = frames.filter(inside)
        expect(run.length).toBeGreaterThan(20)
        const t = run.map((f) => ((((f.phase - from) % 1) + 1) % 1) * seconds)
        const fitOf = (u: readonly number[]): { speed: number; miss: number } => {
          const n = run.length
          const mt = t.reduce((a, b) => a + b, 0) / n
          const mu = u.reduce((a, b) => a + b, 0) / n
          let sxx = 0
          let sxy = 0
          for (let k = 0; k < n; k++) {
            sxx += (t[k]! - mt) ** 2
            sxy += (t[k]! - mt) * (u[k]! - mu)
          }
          const fitted = sxy / sxx
          return { speed: -fitted, miss: Math.max(...u.map((v, k) => Math.abs(v - (mu + fitted * (t[k]! - mt))))) }
        }
        const ankle = fitOf(run.map((f) => f.ankleU[foot]))
        expect(ankle.speed, `${id} foot ${foot} speed`).toBeGreaterThan(speed * 0.95)
        expect(ankle.speed, `${id} foot ${foot} speed`).toBeLessThan(speed * 1.05)
        expect(ankle.miss / scale, `${id} foot ${foot} ankle line`).toBeLessThan(0.008)
        expect(fitOf(run.map((f) => f.toesU[foot])).miss / scale, `${id} foot ${foot} toes line`).toBeLessThan(0.02)
      }
    }
  })
})
