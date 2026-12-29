import { describe, expect, it } from 'vitest'
import { skeleton as pure } from '../src/index'

const body = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1 }))
const walk = pure.compileSequence(body, pure.DEMO_SEQUENCES.find(({ id }) => id === 'walk')!)
const lay = pure.createLimpLayer(body)
const headAside = (limp: pure.Limp | null, phase: number): number => {
  const pose = pure.createPose(body)
  const posed = pure.createPosedSkeleton(body)
  pure.samplePose(walk, phase * walk.sequence.duration, pose)
  if (limp) lay(pose, limp, phase)
  pure.poseSkeleton(body, pose, posed, true)
  return posed.position[body.index.get('head')! * 3]! - posed.position[body.index.get('pelvis')! * 3]!
}

describe('a leg that hurts', () => {
  it.each([['L', 0.3, 1], ['R', 0.8, -1]] as const)('the trunk goes over it while it carries: %s', (side, carries, way) => {
    expect((headAside({ side, share: 1 }, carries) - headAside(null, carries)) * way).toBeGreaterThan(0.08)
    expect(Math.abs(headAside({ side, share: 1 }, carries + 0.5) - headAside(null, carries + 0.5))).toBeLessThan(0.05)
  })
  it('walks slower, and gets off it faster than off the other', () => {
    const limp = { side: 'L', share: 1 } as const
    const speeds = Array.from({ length: 40 }, (_, k) => pure.limpSpeedOf(limp, 'walk', k / 40))
    expect(speeds.reduce((sum, speed) => sum + speed, 0) / 40).toBeCloseTo(pure.LIMP_SPEED.walk, 2)
    expect(speeds[8]!).toBeGreaterThan(speeds[28]! * 1.3)
    expect(pure.limpSpeedOf({ side: 'R', share: 0 }, 'run', 0.2)).toBe(1)
  })
  it.each(['walk', 'run', 'crouch_walk'])('asks no joint for more than it has: %s', (id) => {
    const gait = pure.compileSequence(body, pure.DEMO_SEQUENCES.find((one) => one.id === id)!)
    const { min, max } = pure.limitsOf(body)
    const own = pure.createPose(body)
    const pose = pure.createPose(body)
    for (const side of ['L', 'R'] as const)
      for (let k = 0; k < 60; k++) {
        pure.samplePose(gait, (k / 60) * gait.sequence.duration, own)
        pose.set(own)
        lay(pose, { side, share: 1 }, k / 60)
        // what the gait itself asks is the gait's
        for (let slot = 0; slot < pose.length; slot++) {
          expect(pose[slot]!).toBeLessThanOrEqual(Math.max(max[slot]!, own[slot]!) + 1e-9)
          expect(pose[slot]!).toBeGreaterThanOrEqual(Math.min(min[slot]!, own[slot]!) - 1e-9)
        }
      }
  })
})
