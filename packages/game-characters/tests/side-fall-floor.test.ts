import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * A body down on its side lies on the floor, it does not float (owner, 2026-12-21: "na sala eu caí de lado e parece que fiquei flutuando", with the crowd). Every side fall (a sweep, a shove,
 * a bump, a knockout, thrown to the left or the right), sampled as the rooms play it (`fallMotionOf`, the body put on the floor by `placeGroundFrame`) from `SETTLED` s after the impact (its rebound
 * gone) to the end of the lying: the lowest point of the body on the floor (within a micrometre) and the hip it lies on (pelvis, buttocks, thighs) at most `HIP_ABOVE` over it. The
 * shove's roll after the impact turned the propped body about its hand and held the hip 8 to 13 cm up for half a second (the floating): a propped body no longer rolls (`FALL_ROCK.prop`). Measured in the browser on
 * 2026-12-21 (`quedas.mjs`, scenes `flutua-*`, the drawn mesh): the skin of the pelvis 1.2 to 1.5 cm over the floor at rest, the hand or the arm on it, alone and in a street of 12 walkers.
 */
const MAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
/** The most the hip a body lies on may be over the floor, metres (more reads as floating). */
const HIP_ABOVE = 0.02
/** Seconds after the impact the body has settled (the rebound, `FALL_REBOUND`, just gone: the bug peaked right after it). */
const SETTLED = 0.2
const HIP = ['pelvis', 'buttockL', 'buttockR', 'thighL', 'thighR'].map((part) => pure.ground.GROUND_PARTS.indexOf(part as (typeof pure.ground.GROUND_PARTS)[number]))
const ALL = pure.ground.GROUND_PARTS.map((_, i) => i)
const SIDES = [
  ['sweep', [0, 1]],
  ['shove', [-1, 0]],
  ['shove', [1, 0]],
  ['bump', [1, 0.2]],
  ['bump', [-1, 0.2]],
  ['knockout', [1, -0.2]],
  ['knockout', [-1, -0.2]],
] as const

describe('a body down on its side lies on the floor', () => {
  it.each(SIDES)('%s thrown %j: settled after the impact and through the lying, the body on the floor and the hip within 2 cm of it', (cause, direction) => {
    const { volume } = pure.ground.groundOf(MAN)
    const posed = pure.createPosedSkeleton(MAN)
    const pose = new Float64Array(MAN.poseSize)
    const out = new Float64Array(3)
    for (const seed of [0.11, 0.37, 0.62, 0.89]) {
      const plan = pure.fallOf(MAN, { cause, direction, energy: 1 }, seed, 'complete')!
      const animation = pure.ground.groundAnimationsOf(MAN).find((a) => a.id === plan.down)!
      const motion = pure.fallMotionOf(MAN, plan, undefined, true, seed)
      let worst = 0
      for (let i = 0; i <= 20; i++) {
        const seconds = motion.duration + SETTLED + (i / 20) * (plan.lie - SETTLED)
        const t = motion.sample(seconds, pose)
        pure.poseSkeleton(MAN, pose, posed, false)
        pure.ground.placeGroundFrame(volume, animation, t, posed)
        expect(Math.abs(pure.ground.lowestOfParts(volume, posed, ALL, out)), `${plan.down} at ${seconds.toFixed(2)} s: the lowest point`).toBeLessThan(1e-6)
        worst = Math.max(worst, pure.ground.lowestOfParts(volume, posed, HIP, out))
      }
      expect(worst, `${plan.down} (seed ${seed}): the hip over the floor while lying`).toBeLessThanOrEqual(HIP_ABOVE)
    }
  }, 120000)
})
