import { describe, expect, it } from 'vitest'

import { DEMO_SEQUENCES, compileSequence, sampleSequence } from '../src/skeleton/demo-sequences'
import { bodyMeasuresOf, childAgeOfStature } from '../src/skeleton/measures'
import { buildSkeleton, createPose, createPosedSkeleton, lowestSupport, poseSkeleton, poseSlot } from '../src/skeleton/skeleton'

/**
 * The walk cycle of the mannequin, measured over one stride on three bodies (the report of the owner: "the walk seems to hop"). The numbers a walking body has, from the gait literature:
 * - the body's centre rises and falls twice per stride, 4 to 5 cm in an adult (Winter, Biomechanics and Motor Control of Human Movement; Saunders, Inman & Eberhart 1953; Perry & Burnfield,
 *   Gait Analysis: Normal and Pathological Function), highest at midstance (about 30% of the stride from the heel strike, Perry & Burnfield) and lowest in the double support;
 * - there is no flight: a foot is on the floor in every frame, and both are for about 20% of the stride (10% + 10%, Perry & Burnfield; longer in a small child, Sutherland et al. 1980,
 *   The development of mature gait, J Bone Joint Surg 62-A);
 * - the swing foot clears the floor by about 1.3 cm at its lowest in mid-swing (Winter 1992, Foot trajectory in human gait, Phys Ther 72), and the legs bend as a walking leg does: the knee 15 to 20
 *   degrees in the loading response, 55 to 65 at the peak of the swing (Perry & Burnfield), the hip about 30 flexed at the heel strike (Perry & Burnfield; Winter);
 * - the loop has no step: the last frame continues into the first in position and in velocity.
 * The pelvis stands for the centre of mass (its height follows the body's by a constant). Before the fix the pelvis went 3 to 4 times per half stride up and down by centimetres (a joint stopping
 * at each of 8 keys), and fell 4.5 cm in 80 ms at the push-off while the other foot was still in the air (the supporting leg shortening before the other took the load): a step in height at every
 * heel strike.
 */
const BODIES = [
  ['medium man', { stature: 1.756, sex: 'male', age: 30 }],
  ['medium woman', { stature: 1.628, sex: 'female', age: 30 }],
  ['child', { stature: 1.2, sex: 'female', age: childAgeOfStature(1.2) }],
] as const
const FRAMES_PER_SECOND = 60
const GRAVITY = 9.81
/** A foot is on the floor within this, metres (the solved legs reach the floor to a fraction of a millimetre). */
const CONTACT = 0.0005

const walk = DEMO_SEQUENCES.find((s) => s.id === 'walk')!

type Trace = { readonly hipHeight: number; readonly seconds: number; readonly pelvis: number[]; readonly left: number[]; readonly right: number[] }
/** The walk sampled at 60 frames a second over one stride, each frame stood on the floor. */
const traceOf = (body: (typeof BODIES)[number][1]): Trace => {
  const skeleton = buildSkeleton(bodyMeasuresOf(body))
  const compiled = compileSequence(skeleton, walk)
  const pose = createPose(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const pelvis = skeleton.index.get('pelvis')!
  const frames = Math.round(walk.duration * FRAMES_PER_SECOND)
  const out: Trace = { hipHeight: skeleton.measures.hipHeight, seconds: walk.duration, pelvis: [], left: [], right: [] }
  for (let f = 0; f < frames; f++) {
    sampleSequence(compiled, (f / frames) * walk.duration, pose)
    poseSkeleton(skeleton, pose, posed)
    out.pelvis.push(posed.position[pelvis * 3 + 1]!)
    out.left.push(lowestSupport(skeleton, posed, 'L'))
    out.right.push(lowestSupport(skeleton, posed, 'R'))
  }
  return out
}

/** How many maxima a closed series has, ignoring every swing smaller than `threshold` (a zigzag with hysteresis). */
const maximaOf = (series: readonly number[], threshold: number): number => {
  const n = series.length
  // start at the lowest sample so no maximum straddles the start
  const start = series.indexOf(Math.min(...series))
  let low = series[start]!
  let high = low
  let rising = true
  let maxima = 0
  for (let k = 1; k <= n; k++) {
    const v = series[(start + k) % n]!
    if (rising) {
      if (v > high) high = v
      else if (high - v >= threshold) {
        maxima++
        rising = false
        low = v
      }
    } else if (v < low) low = v
    else if (v - low >= threshold) {
      rising = true
      high = v
    }
  }
  return maxima
}

describe.each(BODIES)('walk cycle of the %s', (_name, body) => {
  const trace = traceOf(body)
  const frames = trace.pelvis.length
  const phaseOf = (f: number): number => f / frames

  it('the centre rises and falls 4 to 5 cm in an adult, in proportion to the leg in a woman and a child', () => {
    const excursion = Math.max(...trace.pelvis) - Math.min(...trace.pelvis)
    if (body.stature > 1.7) {
      expect(excursion, 'metres').toBeGreaterThan(0.04)
      expect(excursion, 'metres').toBeLessThan(0.05)
    }
    expect(excursion / trace.hipHeight, 'share of the hip height').toBeGreaterThan(0.042)
    expect(excursion / trace.hipHeight, 'share of the hip height').toBeLessThan(0.054)
  })

  it('has two rises and two falls per stride, the highest point of each half at midstance', () => {
    expect(maximaOf(trace.pelvis, 0.005), 'maxima of the pelvis height').toBe(2)
    for (const half of [0, 1]) {
      let top = half * (frames / 2)
      for (let f = half * (frames / 2); f < (half + 1) * (frames / 2); f++) if (trace.pelvis[f]! > trace.pelvis[top]!) top = f
      // midstance is the middle of the single support, 30% of the stride from the heel strike (Perry & Burnfield); the left heel strikes at 0 and the right at 50%
      expect(phaseOf(top) - half / 2, `phase of the peak of half ${half}`).toBeGreaterThan(0.2)
      expect(phaseOf(top) - half / 2, `phase of the peak of half ${half}`).toBeLessThan(0.4)
    }
  })

  it('has a foot on the floor in every frame, and both for about a fifth of the stride', () => {
    for (let f = 0; f < frames; f++) expect(Math.min(trace.left[f]!, trace.right[f]!), `frame ${f}`).toBeLessThan(CONTACT)
    const both = trace.left.filter((left, f) => left < CONTACT && trace.right[f]! < CONTACT).length / frames
    expect(both, 'share of the stride with both feet down').toBeGreaterThan(0.15)
    expect(both, 'share of the stride with both feet down').toBeLessThan(body.stature > 1.7 ? 0.25 : 0.3)
  })

  it('keeps the swing foot off the floor in mid-swing, in proportion to the leg', () => {
    // the left leg swings from 73% to 87% of the stride, the right half a stride later
    for (const [feet, from] of [[trace.left, 0], [trace.right, 0.5]] as const) {
      let least = Infinity
      for (let f = 0; f < frames; f++) {
        const phase = (phaseOf(f) - from + 1) % 1
        if (phase >= 0.75 && phase <= 0.85) least = Math.min(least, feet[f]!)
      }
      expect(least / trace.hipHeight, 'least height of the swing foot, share of the hip height').toBeGreaterThan(0.01)
    }
  })

  it('bends the hip, the knee and the ankle as a walking leg does', () => {
    const skeleton = buildSkeleton(bodyMeasuresOf(body))
    const compiled = compileSequence(skeleton, walk)
    const pose = createPose(skeleton)
    const hip = poseSlot(skeleton, 'hipL', 'flexion')
    const knee = poseSlot(skeleton, 'kneeL', 'flexion')
    let loadingKnee = 0
    let swingKnee = 0
    let hipAtStrike = 0
    for (let f = 0; f < 200; f++) {
      const phase = f / 200
      sampleSequence(compiled, phase * walk.duration, pose)
      if (phase < 0.3) loadingKnee = Math.max(loadingKnee, pose[knee]!)
      if (phase >= 0.6 && phase <= 0.9) swingKnee = Math.max(swingKnee, pose[knee]!)
      if (phase <= 0.1) hipAtStrike = Math.max(hipAtStrike, pose[hip]!)
    }
    expect(loadingKnee, 'peak knee flexion in the loading response, degrees').toBeLessThan(25)
    expect(swingKnee, 'peak knee flexion in the swing, degrees').toBeGreaterThan(50)
    expect(swingKnee, 'peak knee flexion in the swing, degrees').toBeLessThan(65)
    expect(hipAtStrike, 'hip flexion at the heel strike, degrees').toBeGreaterThan(25)
    expect(hipAtStrike, 'hip flexion at the heel strike, degrees').toBeLessThan(35)
  })

  it('never changes the pelvis speed faster than twice gravity (a body carried by its legs does not jump)', () => {
    const dt = 1 / FRAMES_PER_SECOND
    const velocity = trace.pelvis.map((y, f) => (trace.pelvis[(f + 1) % frames]! - y) / dt)
    const acceleration = velocity.map((v, f) => Math.abs(velocity[(f + 1) % frames]! - v) / dt)
    expect(Math.max(...acceleration) / GRAVITY, 'g').toBeLessThan(2)
  })

  it('continues the last frame into the first, in position and in velocity (every joint and the pelvis)', () => {
    const skeleton = buildSkeleton(bodyMeasuresOf(body))
    const compiled = compileSequence(skeleton, walk)
    const a = createPose(skeleton)
    const b = createPose(skeleton)
    const c = createPose(skeleton)
    const delta = 1e-6
    sampleSequence(compiled, walk.duration - delta, a)
    sampleSequence(compiled, 0, b)
    sampleSequence(compiled, delta, c)
    let worst = 0
    for (let k = 0; k < a.length; k++) {
      // velocity just before the seam against just after it, degrees per second (metres per second for the root)
      worst = Math.max(worst, Math.abs((c[k]! - b[k]!) / delta - (b[k]! - a[k]!) / delta))
    }
    expect(worst, 'step in the speed of a joint at the seam').toBeLessThan(1)
    const dt = 1 / FRAMES_PER_SECOND
    const speedBefore = (trace.pelvis[0]! - trace.pelvis[frames - 1]!) / dt
    const speedAfter = (trace.pelvis[1]! - trace.pelvis[0]!) / dt
    const fastest = Math.max(...trace.pelvis.map((y, f) => Math.abs(trace.pelvis[(f + 1) % frames]! - y) / dt))
    expect(Math.abs(speedAfter - speedBefore) / fastest, 'step in the pelvis speed at the seam, of its fastest').toBeLessThan(0.35)
  })
})
