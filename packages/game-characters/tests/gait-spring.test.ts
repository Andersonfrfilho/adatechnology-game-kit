import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src'
import { RUN_PUSH, springLift } from '../src/skeleton/gait-spring'

const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30 }))
const clipOf = (id: string) => pure.bodyAnimationsOf(skeleton).find((clip) => clip.id === id)!

/** The pelvis' height through a cycle at 60 frames a second, and the lowest sole over the floor. */
const heightsOf = (id: string, off = 0) => {
  const clip = clipOf(id)
  const compiled = pure.compileSequence(skeleton, clip)
  const pose = pure.createPose(skeleton)
  const posed = pure.createPosedSkeleton(skeleton)
  const pelvis = skeleton.index.get('pelvis')! * 3 + 1
  const count = Math.round(clip.duration * 60)
  const soles: number[] = []
  const heights = Array.from({ length: count }, (_, i) => {
    pure.sampleSequence(compiled, ((i + off) / count) * clip.duration, pose)
    pure.poseSkeleton(skeleton, pose, posed, pure.standOf(clip))
    soles.push(pure.lowestSupport(skeleton, posed))
    return posed.position[pelvis]!
  })
  return { heights, soles }
}
const jerkOf = (heights: readonly number[]): number =>
  Math.max(...heights.map((h, i) => (heights[(i + 1) % heights.length]! - 2 * h + heights[(i + heights.length - 1) % heights.length]!) * 3600))

describe('the body of a gait does not jolt from one foot to the other', () => {
  // the run threw the whole body, and what the hands held, up at 92 m/s^2 in one frame of every step; the walk's is 8
  it.each(['walk', 'run', 'crouch_run', 'side_run', 'side_run_right'])('%s: never up faster than twice what the legs may push', (id) => {
    for (const off of [0, 0.25, 0.5, 0.75]) expect(jerkOf(heightsOf(id, off).heights)).toBeLessThan(2 * RUN_PUSH)
  })

  it('the runner is in the air only at the change of foot, and by little', () => {
    const { soles } = heightsOf('run')
    expect(Math.min(...soles)).toBeGreaterThan(-1e-6)
    expect(Math.max(...soles)).toBeGreaterThan(0.005)
    expect(Math.max(...soles)).toBeLessThan(0.03)
    expect(soles.filter((sole) => sole < 0.002).length / soles.length).toBeGreaterThan(0.6)
  })
})

it('springLift leaves a curve that turns gently as it is and bridges a corner with the parabola', () => {
  const n = 200
  const gentle = Array.from({ length: n }, (_, i) => 0.01 * Math.sin((2 * Math.PI * i) / n))
  expect(Math.max(...springLift(gentle, 1 / n, 20))).toBeLessThan(1e-9)
  // a V of 1 m/s down and 1 m/s up: bridged from 1/most before the corner to 1/most after it, 1 / (2 most) over it
  const corner = Array.from({ length: n }, (_, i) => Math.abs(i - n / 2) / n)
  expect(Math.max(...springLift(corner, 1 / n, 20))).toBeCloseTo(1 / 40, 4)
})
