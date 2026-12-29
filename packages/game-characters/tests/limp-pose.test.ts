import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/** A body thrown by a blast has no tone: its joints swing, each inside its range, and it is as its fall says when it leaves the ground and when it lands (`share` 0). */
const MAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
const standing = (): pure.MixablePose => {
  const posed = pure.createPosedSkeleton(MAN)
  pure.poseSkeleton(MAN, pure.createPose(MAN), posed)
  return pure.mixablePoseOf(MAN, posed)
}
const farthest = (a: pure.MixablePose, b: pure.MixablePose): number => a.position.reduce((most, value, k) => Math.max(most, Math.abs(value - b.position[k]!)), 0)

describe('a limp body in the air', () => {
  const from = standing()
  const out = pure.createMixablePose(MAN)

  it('is the pose it came from with nothing of it shown', () => {
    pure.limpPose(MAN, from, 0.6, 0.3, 0, out)
    expect(farthest(out, from)).toBeLessThan(1e-6)
  })

  it('moves every moment, keeps its bones and its hinges only fold', () => {
    const before = pure.createMixablePose(MAN)
    pure.limpPose(MAN, from, 0, 0.3, 1, before)
    const [elbow, wrist] = [MAN.index.get('elbowL')! * 3, MAN.index.get('wristL')! * 3]
    const bone = (pose: pure.MixablePose): number => Math.hypot(...[0, 1, 2].map((k) => pose.position[wrist + k]! - pose.position[elbow + k]!))
    let moved = 0
    for (let t = 0.05; t < 1.5; t += 0.05) {
      pure.limpPose(MAN, from, t, 0.3, 1, out)
      moved = Math.max(moved, farthest(out, before))
      expect(bone(out)).toBeCloseTo(bone(from), 6)
      for (const hinge of ['elbowL', 'elbowR', 'kneeL', 'kneeR']) expect(out.angles[MAN.slot[MAN.index.get(hinge)!]!]!).toBeGreaterThanOrEqual(0)
    }
    expect(moved).toBeGreaterThan(0.35)
  })

  it('no two bodies swing alike', () => {
    const other = pure.createMixablePose(MAN)
    pure.limpPose(MAN, from, 0.5, 0.2, 1, out)
    pure.limpPose(MAN, from, 0.5, 0.7, 1, other)
    expect(farthest(out, other)).toBeGreaterThan(0.1)
  })
})
