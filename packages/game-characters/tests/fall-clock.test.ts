import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src'

/**
 * A fall goes no faster than a body can (owner, 2026-12-28: "a queda de nocaute é rápida demais para um corpo real"; `fall-clock.ts`): the head under the tip of a rod toppling about its feet
 * (sqrt(3 g stature)), the pelvis no faster than a free fall from where it stood, and no stop half way down. As played, whatever the body and the seed.
 */
const G = 9.81
const HZ = 120
const BODIES = {
  man: { stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' },
  woman: { stature: 1.63, sex: 'female', age: 30, build: 1, muscularity: 'medium' },
  elder: { stature: 1.68, sex: 'male', age: 72, build: 1, muscularity: 'weak' },
  child: { stature: 1.25, sex: 'male', age: 8, build: 1, muscularity: 'medium' },
} as const
const SIDES = { back: [0, -1], left: [1, 0], right: [-1, 0] } as const
const SEEDS = [0.02, 0.5, 0.98]

describe('the clock of a fall', () => {
  it.each(Object.keys(BODIES) as (keyof typeof BODIES)[])('a knockout of the %s goes down as a body does: the head, the pelvis, and never stopping on the way', (name) => {
    const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf(BODIES[name]))
    const stature = skeleton.measures.stature
    const volume = pure.ground.groundOf(skeleton).volume
    const head = skeleton.index.get('head')! * 3
    const pelvis = skeleton.index.get('pelvis')! * 3 + 1
    const pose = pure.createPose(skeleton)
    const posed = pure.createPosedSkeleton(skeleton)
    for (const [side, direction] of Object.entries(SIDES)) {
      for (const seed of SEEDS) {
        const at = `${side}, seed ${seed}`
        const plan = pure.fallOf(skeleton, { cause: 'knockout', direction, energy: 1 }, seed)!
        const animation = pure.ground.groundAnimationsOf(skeleton).find((entry) => entry.id === plan.down)!
        const motion = pure.fallMotionOf(skeleton, plan, undefined, true, seed)
        let before: Float64Array | null = null
        let stood = 0
        let fastestHead = 0
        let fastestPelvis = 0
        for (let k = 0; k <= motion.settle * HZ; k++) {
          const t = motion.sample(k / HZ, pose)
          pure.poseSkeleton(skeleton, pose, posed, false)
          pure.ground.placeGroundFrame(volume, animation, t, posed)
          const now = Float64Array.from(posed.position)
          if (before) {
            fastestHead = Math.max(fastestHead, Math.hypot(now[head]! - before[head]!, now[head + 1]! - before[head + 1]!, now[head + 2]! - before[head + 2]!) * HZ)
            const drop = (before[pelvis]! - now[pelvis]!) * HZ
            const height = now[pelvis]!
            // from 1 m/s on it only goes faster until it is by the floor (a fifth of the stature), less a quarter where one posture gives way to the next
            if (height > 0.2 * stature && fastestPelvis > 1) expect(drop, `${at}: the pelvis at ${height.toFixed(2)} m, ${(k / HZ).toFixed(2)} s`).toBeGreaterThan(0.75 * fastestPelvis)
            if (stood - height > 0.02) expect(drop, `${at}: the pelvis at ${(k / HZ).toFixed(2)} s`).toBeLessThan(Math.sqrt(2 * G * (stood - height)))
            fastestPelvis = Math.max(fastestPelvis, drop)
          } else stood = now[pelvis]!
          before = now
        }
        expect(fastestHead, `${at}: the head`).toBeLessThan(0.9 * Math.sqrt(3 * G * stature))
      }
    }
  }, 60_000)

  it.each(Object.keys(BODIES) as (keyof typeof BODIES)[])('knocked out in a crouch to a side, the head of the %s only goes down, no faster than a body falls, and it ends by its feet', (name) => {
    const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf(BODIES[name]))
    const stature = skeleton.measures.stature
    const volume = pure.ground.groundOf(skeleton).volume
    const at = (joint: string): number => skeleton.index.get(joint)! * 3
    const pose = pure.createPose(skeleton)
    const posed = pure.createPosedSkeleton(skeleton)
    for (const side of ['left', 'right'] as const) {
      const down = pure.KNOCKOUT_CROUCHED_CLIPS[side]
      const plan = { ...pure.fallOf(skeleton, { cause: 'knockout', direction: SIDES[side], energy: 1 })!, down, rate: pure.fallRateOf(skeleton, down) }
      const animation = pure.ground.groundAnimationsOf(skeleton).find((entry) => entry.id === down)!
      const motion = pure.fallMotionOf(skeleton, plan)
      const frames: Float64Array[] = []
      for (let k = 0; k <= motion.duration * HZ; k++) {
        const t = motion.sample(k / HZ, pose)
        pure.poseSkeleton(skeleton, pose, posed, false)
        pure.ground.placeGroundFrame(volume, animation, t, posed)
        frames.push(Float64Array.from(posed.position))
      }
      const head = at('head')
      const pelvis = at('pelvis')
      const first = frames[0]!
      const last = frames.at(-1)!
      let lowest = Infinity
      frames.forEach((now, k) => {
        expect(now[head + 1]!, `${side}: the head at ${(k / HZ).toFixed(2)} s`).toBeLessThan(lowest + 0.01)
        lowest = Math.min(lowest, now[head + 1]!)
        const before = frames[k - 1]
        if (before) expect(Math.hypot(now[head]! - before[head]!, now[head + 1]! - before[head + 1]!, now[head + 2]! - before[head + 2]!) * HZ, `${side}: the head's speed`).toBeLessThan(0.9 * Math.sqrt(3 * G * stature))
      })
      expect(last[pelvis + 1]!, `${side}: the pelvis down`).toBeLessThan(0.15 * stature)
      // to the side it is thrown, over its feet: the end of the standing fall put the hips 41 % of the stature away
      const aside = (last[pelvis]! - first[pelvis]!) * SIDES[side][0]
      expect(aside).toBeGreaterThan(0.1 * stature)
      expect(aside).toBeLessThan(0.32 * stature)
    }
  }, 60_000)
})
