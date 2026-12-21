import { describe, expect, it } from 'vitest'

import { DEMO_SEQUENCES, compileSequence, samplePose, standOf } from '../src/skeleton/demo-sequences'
import { bodyMeasuresOf } from '../src/skeleton/measures'
import { buildSkeleton, createPose, createPosedSkeleton, lowestSupport, poseSkeleton } from '../src/skeleton/skeleton'

/**
 * The planted foot of the sideways gaits (owner, 2026-12-20: "a perna de base treme" walking sideways and in the side step of the guard), on the pure clip at 60 frames a second, the stance less 7% at
 * each end (the foot landing and lifting): the foot on the floor moves 8 mm at most from one frame to the next (29 to 35 mm before: the ankle's inversion of ±5 degrees could not keep the sole of a wide
 * stance flat, the solve flipped between the sole's edges and the body was stood on whichever was lower), slides 10 mm at most over its stance (47 before) and its sole stays within 10 mm of the floor.
 * The foot is read in the floor's frame: the clip's travel (the stride per cycle) added back. The planted foot points where the pelvis does over the cycle ("o pé pousa torto"): its heading on the
 * floor 18 degrees at most from the line ahead (15 measured, both feet; 19 to 26 before, the two feet unlike).
 */
const BODIES = [
  ['man', { stature: 1.76, sex: 'male', age: 30 }],
  ['child', { stature: 1.17, sex: 'male', age: 6 }],
  ['woman', { stature: 1.63, sex: 'female', age: 30 }],
  ['elder', { stature: 1.68, sex: 'female', age: 75 }],
] as const
const FRAMES = 60
const EDGE = 0.07
const DEG = 180 / Math.PI

describe.each(BODIES)('the planted foot of the sideways gaits of the %s', (_name, measures) => {
  const skeleton = buildSkeleton(bodyMeasuresOf(measures))
  it.each(['side_step', 'side_run'])('%s: no tremble, no slide, the sole on the floor', (id) => {
    const sequence = DEMO_SEQUENCES.find((s) => s.id === id)!
    const side = sequence.side!
    const compiled = compileSequence(skeleton, sequence)
    const pose = createPose(skeleton)
    const posed = createPosedSkeleton(skeleton)
    const stride = side.strideOfHipHeight * skeleton.measures.hipHeight
    const toes = [skeleton.index.get('toesL')! * 3, skeleton.index.get('toesR')! * 3]
    const ankles = [skeleton.index.get('ankleL')! * 3, skeleton.index.get('ankleR')! * 3]
    const n = Math.round(sequence.duration * FRAMES)
    const lands = [0, side.trailLand]
    let step = 0, slide = 0, sole = 0, heading = 0
    let previous: number[][] | null = null
    const first: (number[] | null)[] = [null, null]
    // the second cycle: the first starts from the clip's own first key
    for (let f = 0; f <= n * 2; f++) {
      const phase = (f / n) % 1
      samplePose(compiled, (f / n) * sequence.duration, pose)
      poseSkeleton(skeleton, pose, posed, standOf(sequence))
      const now = ankles.map((a, i) => [posed.position[a]! + (f / n) * stride, posed.position[a + 1]!, lowestSupport(skeleton, posed, i === 0 ? 'L' : 'R')])
      for (const i of [0, 1]) {
        const q = (((phase - lands[i]!) % 1) + 1) % 1
        if (f >= n && q > EDGE && q < side.stance[i]! - EDGE) {
          sole = Math.max(sole, now[i]![2]!)
          const a = ankles[i]!, t = toes[i]!
          heading = Math.max(heading, Math.abs(Math.atan2(posed.position[t]! - posed.position[a]!, posed.position[t + 2]! - posed.position[a + 2]!)) * DEG)
          if (previous) step = Math.max(step, Math.hypot(now[i]![0]! - previous[i]![0]!, now[i]![1]! - previous[i]![1]!))
          first[i] ??= now[i]!
          slide = Math.max(slide, Math.hypot(now[i]![0]! - first[i]![0]!, now[i]![1]! - first[i]![1]!))
        } else first[i] = null
      }
      previous = now
    }
    expect(step).toBeLessThanOrEqual(0.008)
    expect(slide).toBeLessThanOrEqual(0.01)
    expect(sole).toBeLessThanOrEqual(0.01)
    expect(heading).toBeLessThanOrEqual(18)
  }, 60000)
})
