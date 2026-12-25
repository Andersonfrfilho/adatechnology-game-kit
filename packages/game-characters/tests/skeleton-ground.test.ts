import { describe, expect, it } from 'vitest'

import { ANIMATION_CATEGORIES } from '../src/skeleton/animation-catalogue'
import {
  GROUND_CLIPS,
  GROUND_CYCLES,
  GROUND_POSTURES,
  GROUND_SOURCES,
  STABLE,
  TOUCH_BAND,
  SLIDE,
  checkGroundAnimation,
  groundAnimationsOf,
  groundBody,
  groundFailureLine,
  groundOf,
  groundVolumeOf,
  lowestOf,
  meets,
  solveGroundKey,
  timeScaleOf,
} from '../src/skeleton/ground/index'
import type { GroundPostureId } from '../src/skeleton/ground/index'
import { bodyMeasuresOf } from '../src/skeleton/measures'
import { buildSkeleton, createPose, createPosedSkeleton, poseSkeleton } from '../src/skeleton/skeleton'
import type { Skeleton } from '../src/skeleton/skeleton'

/**
 * The body on the floor (PR 1: crouch, kneel, sit). Every ground clip is solved per body by inverse kinematics against the floor plane and checked all along at 30 Hz: no part
 * of the body's volume under the floor, no angle clamped to its range, and in every held posture each declared contact touching (within `TOUCH_BAND`) with the centre of mass
 * inside the support polygon of the parts that touch. The whole grid of the mannequin room is checked in `game-characters-three/tests/mannequin-ground.test.ts`; here, the
 * bodies at the ends of the range the solver has to cover.
 */
const BODIES: readonly [string, Skeleton][] = [
  ['man', buildSkeleton(bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30 }))],
  ['woman', buildSkeleton(bodyMeasuresOf({ stature: 1.63, sex: 'female', age: 30 }))],
  ['child', buildSkeleton(bodyMeasuresOf({ stature: 1.17, sex: 'male', age: 6 }))],
  ['elder', buildSkeleton(bodyMeasuresOf({ stature: 1.68, sex: 'female', age: 75 }))],
  ['tall', buildSkeleton(bodyMeasuresOf({ stature: 1.9, sex: 'male', age: 30 }))],
  ['heavy', buildSkeleton(bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1.35 }))],
]
const POSTURES = Object.keys(GROUND_POSTURES) as GroundPostureId[]
const PR1: readonly GroundPostureId[] = ['crouch_half', 'squat_full', 'stand_on_balls', 'stand_lift_r', 'kneel_one', 'kneel_lift_l', 'kneel_both']

describe('ground clips: the catalogue', () => {
  it('every clip is in the ground category, names both locales, cites a source of GROUND_SOURCES and plays only postures that exist', () => {
    expect(ANIMATION_CATEGORIES.ground).toEqual({ en: 'Ground', 'pt-BR': 'Chão' })
    const [, skeleton] = BODIES[0]!
    const animations = groundAnimationsOf(skeleton)
    expect(animations.map((a) => a.id)).toEqual([...GROUND_CLIPS, ...GROUND_CYCLES].map((c) => c.id))
    for (const def of GROUND_CLIPS) {
      expect(def.name.en.length, def.id).toBeGreaterThan(0)
      expect(def.name['pt-BR'].length, def.id).toBeGreaterThan(0)
      expect(def.sources.length, def.id).toBeGreaterThan(0)
      for (const source of def.sources) expect(GROUND_SOURCES[source], `${def.id} ${source}`).toBeTruthy()
      for (const key of def.keys(skeleton.measures)) expect(POSTURES, `${def.id} ${key.posture}`).toContain(key.posture)
    }
    for (const animation of animations) {
      expect(animation.category).toBe('ground')
      expect(animation.floor).toBe('body')
    }
  })

  it('a body that never plays a ground clip solves nothing (the catalogue is cheap to list)', () => {
    const skeleton = buildSkeleton(bodyMeasuresOf({ stature: 1.7, sex: 'female', age: 40 }))
    const started = performance.now()
    const animations = groundAnimationsOf(skeleton)
    expect(animations.map((a) => a.id).length).toBe(GROUND_CLIPS.length + GROUND_CYCLES.length)
    expect(performance.now() - started).toBeLessThan(50)
  })
})

describe.each(BODIES)('ground clips on "%s"', (name, skeleton) => {
  it('every posture of PR 1 (and the steps between them) meets its contacts and its balance (a variant of it)', () => {
    const { posture } = groundOf(skeleton)
    for (const id of PR1) {
      const solved = posture(id)
      expect(solved.met, `${name} ${id}: gap ${(solved.gap * 100).toFixed(1)} cm, off ${(solved.offBalance * 100).toFixed(1)} cm`).toBe(true)
      expect(solved.gap, `${name} ${id}`).toBeLessThanOrEqual(TOUCH_BAND)
      expect(solved.offBalance, `${name} ${id}`).toBeLessThanOrEqual(-STABLE)
    }
  })

  it('every clip, sampled at 30 Hz: nothing under the floor, nothing clamped, the held postures touching and balanced', async () => {
    const failures: ReturnType<typeof checkGroundAnimation> = []
    for (const animation of groundAnimationsOf(skeleton)) {
      failures.push(...checkGroundAnimation(skeleton, animation))
      await new Promise((resolve) => setImmediate(resolve)) // over a minute a body on the CI: it must not starve the test runner
    }
    expect(failures.slice(0, 5).map((f) => groundFailureLine(name, f))).toEqual([])
    // every clip of the body is solved here the first time, the crawl cycles (a gait of 32 keys solved three times) among them: seconds, not the default 5
  }, 240_000)

  it('the clips run at real time: an older body takes longer (Schwickert 2016), a younger one the reference', () => {
    const scale = timeScaleOf(skeleton.measures)
    const clip = groundAnimationsOf(skeleton).find((a) => a.id === 'crouch_half')!
    const base = GROUND_CLIPS.find((c) => c.id === 'crouch_half')!.keys(skeleton.measures).reduce((sum, key) => sum + key.after + (key.hold ?? 0), 0)
    expect(clip.duration).toBeCloseTo(base * scale, 6)
  })
})

describe('ground: the body chooses', () => {
  it('heels down only where the ankle lets the shank lean far enough to stand STABLE inside the feet, on the balls of the feet where it does not (Yamasaki 2010)', () => {
    for (const [name, skeleton] of BODIES) {
      const ground = groundOf(skeleton)
      const [heelsDown] = GROUND_POSTURES.squat_full(skeleton.measures)
      const down = solveGroundKey(ground.volume, heelsDown!)
      const chosen = ground.posture('squat_full')
      expect(chosen.variant, `${name}: heels down ${(down.offBalance * 100).toFixed(2)} cm off the support`).toBe(meets(heelsDown!, down) ? 0 : 1)
      expect(chosen.offBalance, name).toBeLessThanOrEqual(-STABLE)
    }
  })

  it('time scale: 1 up to 50 years, the ratio of the medians (5.7 / 3.7 s) from 60 on', () => {
    expect(timeScaleOf({ age: 6 })).toBe(1)
    expect(timeScaleOf({ age: 50 })).toBe(1)
    expect(timeScaleOf({ age: 55 })).toBeCloseTo(1 + (5.7 / 3.7 - 1) / 2, 9)
    expect(timeScaleOf({ age: 80 })).toBeCloseTo(5.7 / 3.7, 9)
  })

  it('the feet stay put through a crouch: the clip as played holds them, the plain blend (no in-betweens, no per-frame anchor) slides them past SLIDE', () => {
    let unanchoredWorst = 0
    for (const [name, skeleton] of BODIES.slice(0, 3)) {
      const clip = groundAnimationsOf(skeleton).find((a) => a.id === 'squat_full')!
      expect(checkGroundAnimation(skeleton, clip).filter((f) => f.check === 'slide'), name).toEqual([])
      // the clip as it was before the fix: the postures blended straight, no in-betweens, no anchor held per frame
      const unanchored = { ...clip, keys: clip.keys.filter((k) => !k.between).map((k) => ({ ...k, anchor: null })) }
      for (const f of checkGroundAnimation(skeleton, unanchored)) if (f.check === 'slide') unanchoredWorst = Math.max(unanchoredWorst, f.value)
    }
    expect(unanchoredWorst).toBeGreaterThan(SLIDE)
  })

  it('groundBody puts the lowest point of the volume on the floor, whatever the pose', () => {
    const [, skeleton] = BODIES[0]!
    const volume = groundVolumeOf(skeleton)
    const posed = createPosedSkeleton(skeleton)
    const pose = createPose(skeleton)
    pose[1] = 2
    poseSkeleton(skeleton, pose, posed, false)
    groundBody(volume, posed)
    expect(lowestOf(volume, posed)).toBeCloseTo(0, 9)
  })
})
