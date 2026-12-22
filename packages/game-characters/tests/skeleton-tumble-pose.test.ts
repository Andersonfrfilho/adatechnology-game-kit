import { describe, expect, it } from 'vitest'

import { skeleton as sk } from '../src'

const skeleton = sk.buildSkeleton(sk.bodyMeasuresOf({ sex: 'male', stature: 1.75, age: 30 }))
const posed = sk.createPosedSkeleton(skeleton)
sk.poseSkeleton(skeleton, sk.createPose(skeleton), posed)
const standing = sk.mixablePoseOf(skeleton, posed)
const at = (pose: sk.MixablePose, id: string): readonly number[] => [0, 1, 2].map((k) => pose.position[skeleton.index.get(id)! * 3 + k]!)

describe('a body turned in the air', () => {
  it('keeps every bone as long as it was, its pelvis at the height asked', () => {
    const out = sk.createMixablePose(skeleton)
    sk.tumblePose(skeleton, standing, 1.1, -2.3, 3, out)
    expect(at(out, 'pelvis')[1]).toBeCloseTo(3, 9)
    for (let i = 1; i < skeleton.count; i++) {
      const p = skeleton.parent[i]!
      const length = (pose: sk.MixablePose): number => Math.hypot(...[0, 1, 2].map((k) => pose.position[i * 3 + k]! - pose.position[p * 3 + k]!))
      expect(length(out)).toBeCloseTo(length(standing), 9)
    }
  })

  it('half a turn of pitch puts the head under the pelvis, a quarter backwards lays it behind', () => {
    const out = sk.createMixablePose(skeleton)
    sk.tumblePose(skeleton, standing, Math.PI, 0, 3, out)
    expect(at(out, 'head')[1]).toBeLessThan(2.5)
    sk.tumblePose(skeleton, standing, -Math.PI / 2, 0, 3, out)
    expect(at(out, 'head')[1]).toBeCloseTo(3, 0)
    expect(at(out, 'head')[2]).toBeLessThan(-0.4)
  })

  it('never goes under the floor: asked lower than it reaches, it rests on it', () => {
    const out = sk.createMixablePose(skeleton)
    sk.tumblePose(skeleton, standing, Math.PI, 0, 0.1, out)
    expect(out.low).toBeCloseTo(0, 9)
    expect(at(out, 'head')[1]).toBeGreaterThan(0)
  })
})
