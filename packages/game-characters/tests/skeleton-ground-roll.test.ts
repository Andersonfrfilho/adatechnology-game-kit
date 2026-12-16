import { describe, expect, it } from 'vitest'

import { GROUND_CLIPS, GROUND_POSTURES, GROUND_SOURCES, TOUCH_BAND, checkGroundAnimation, groundAnimationsOf, groundFailureLine, groundOf } from '../src/skeleton/ground/index'
import type { GroundPostureId } from '../src/skeleton/ground/index'
import { bodyMeasuresOf } from '../src/skeleton/measures'
import { buildSkeleton } from '../src/skeleton/skeleton'
import type { Skeleton } from '../src/skeleton/skeleton'

/**
 * The rolls (forward, backward, and the log roll sideways on the floor), on the bodies at the ends of the range. The body rests on the floor in every frame (the volume's lowest
 * point within `TOUCH_BAND` of the floor or some part touching: the `support` check), nothing of it under the floor, no angle clamped. Sources: Lockhart R et al., Int J Environ Res
 * Public Health 2022;19(7):4259, doi:10.3390/ijerph19074259 (the roll as a fall technique: no angles or times in it); the angles and the durations are declared in code as design choices.
 */
const BODIES: readonly [string, Skeleton][] = [
  ['man', buildSkeleton(bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30 }))],
  ['woman', buildSkeleton(bodyMeasuresOf({ stature: 1.63, sex: 'female', age: 30 }))],
  ['child', buildSkeleton(bodyMeasuresOf({ stature: 1.17, sex: 'male', age: 6 }))],
  ['elder', buildSkeleton(bodyMeasuresOf({ stature: 1.68, sex: 'female', age: 75 }))],
  ['tall', buildSkeleton(bodyMeasuresOf({ stature: 1.9, sex: 'male', age: 30 }))],
  ['heavy', buildSkeleton(bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1.35 }))],
]
const ROLLS = ['roll_forward', 'roll_backward', 'roll_log']
const POSTURES = Object.keys(GROUND_POSTURES) as GroundPostureId[]
const ROLL_POSTURES: readonly GroundPostureId[] = ['roll_set', 'roll_tuck', 'roll_over', 'roll_shoulders', 'roll_back', 'roll_sit', 'roll_crouch', 'stand_turned', 'lie_supine', 'lie_side', 'lie_prone', 'lie_side_far', 'lie_supine_turned']

describe('the rolls in the catalogue', () => {
  it('are in the ground category, named in both languages, sourced, captioned and made of postures that exist', () => {
    const [, skeleton] = BODIES[0]!
    const animations = groundAnimationsOf(skeleton)
    for (const id of ROLLS) {
      const def = GROUND_CLIPS.find((c) => c.id === id)!
      expect(def, id).toBeTruthy()
      expect(def.name.en.trim(), id).not.toBe('')
      expect(def.name['pt-BR'].trim(), id).not.toBe('')
      for (const source of def.sources) expect(GROUND_SOURCES[source], `${id} ${source}`).toBeTruthy()
      for (const key of def.keys(skeleton.measures)) {
        expect(POSTURES, `${id} ${key.posture}`).toContain(key.posture)
        expect(key.after, `${id} ${key.posture}: declared seconds`).toBeGreaterThanOrEqual(0)
      }
      const animation = animations.find((a) => a.id === id)!
      expect(animation.category, id).toBe('ground')
      expect(animation.loop, id).toBe(true)
      expect(animation.duration, `${id}: a roll lasts 1 to 8 s`).toBeGreaterThan(1)
      expect(animation.duration, `${id}: a roll lasts 1 to 8 s`).toBeLessThan(8)
    }
  })
})

describe.each(BODIES)('the rolls on "%s"', (name, skeleton) => {
  it('every posture of the rolls meets its declared contacts', () => {
    const { posture } = groundOf(skeleton)
    for (const id of ROLL_POSTURES) {
      const solved = posture(id)
      expect(solved.met, `${name} ${id}: gap ${(solved.gap * 100).toFixed(1)} cm`).toBe(true)
      expect(solved.gap, `${name} ${id}`).toBeLessThanOrEqual(TOUCH_BAND)
    }
  })

  it.each(ROLLS)('%s, sampled at 30 Hz: nothing under the floor, nothing clamped, the body resting on the floor in every frame, the held postures touching', (id) => {
    const animation = groundAnimationsOf(skeleton).find((a) => a.id === id)!
    const failures = checkGroundAnimation(skeleton, animation)
    expect(failures.slice(0, 5).map((f) => groundFailureLine(name, f))).toEqual([])
  }, 60000)
})
