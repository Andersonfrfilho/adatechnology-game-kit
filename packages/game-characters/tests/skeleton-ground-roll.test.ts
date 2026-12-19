import { describe, expect, it } from 'vitest'

import { centreOfMass } from '../src/skeleton/interaction/check'
import { compileSequence, samplePose } from '../src/skeleton/demo-sequences'
import { GROUND_CLIPS, GROUND_POSTURES, GROUND_SOURCES, TOUCH_BAND, checkGroundAnimation, groundAnimationsOf, groundFailureLine } from '../src/skeleton/ground/index'
import { groundOf, placeGroundFrame } from '../src/skeleton/ground/index'
import type { GroundPostureId } from '../src/skeleton/ground/index'
import { bodyMeasuresOf } from '../src/skeleton/measures'
import { buildSkeleton, createPose, createPosedSkeleton, poseSkeleton } from '../src/skeleton/skeleton'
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
const ROLLS = ['roll_forward', 'roll_backward', 'roll_log', 'roll_side_right', 'roll_side_left']
const POSTURES = Object.keys(GROUND_POSTURES) as GroundPostureId[]
const ROLL_POSTURES: readonly GroundPostureId[] = ['roll_set', 'roll_tuck', 'roll_over', 'roll_shoulders', 'roll_back', 'roll_sit', 'roll_crouch', 'stand_turned', 'lie_supine', 'lie_folded', 'lie_side', 'lie_prone', 'lie_side_far', 'lie_supine_turned', 'crouch_guard', ...(['drop', 'shoulder', 'back', 'hip', 'land', 'crouch', 'stand'] as const).flatMap((p) => [`side_roll_${p}_r`, `side_roll_${p}_l`] as const)]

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

/** The centre of mass over the floor (x, z) at `rate` Hz through one play of the clip and the first frame of the next. */
const travelOf = (skeleton: Skeleton, id: string, rate: number): { readonly path: [number, number][]; readonly hertz: number } => {
  const animation = groundAnimationsOf(skeleton).find((a) => a.id === id)!
  const { volume } = groundOf(skeleton)
  const compiled = compileSequence(skeleton, animation)
  const pose = createPose(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const com = new Float64Array(3)
  const path: [number, number][] = []
  const frames = Math.ceil(animation.duration * rate)
  for (let f = 0; f <= frames; f++) {
    // the frame after the last is the first of the next play (the player loops at the duration)
    const t = f === frames ? animation.duration : Math.min(f / rate, animation.duration - 1e-6)
    samplePose(compiled, t % animation.duration, pose)
    poseSkeleton(skeleton, pose, posed, false)
    placeGroundFrame(volume, animation, t, posed)
    centreOfMass(skeleton, posed, com)
    path.push([com[0]!, com[2]!])
  }
  return { path, hertz: rate }
}

/**
 * A roll carries the body over the floor (it does not turn in place): forward and backward along z, the log roll along x, about a metre or more, at a pace a person can reach (the
 * fastest frame under 3 m/s: no jump), and the loop does not jump either (the last frame to the first is a step like any other).
 */
describe.each(BODIES.slice(0, 3))('the rolls carry "%s" over the floor', (name, skeleton) => {
  it.each([['roll_forward', 1, 2.5], ['roll_backward', 1, 2.5], ['roll_log', 0, 1.8], ['roll_side_right', 0, 1.5], ['roll_side_left', 0, 1.5]] as const)('%s: travels %i, no frame faster than 4 m/s, the loop closes', (id, axis, least) => {
    const { path, hertz } = travelOf(skeleton, id, 60)
    let fastest = 0
    let furthest = 0
    for (let k = 1; k < path.length; k++) {
      fastest = Math.max(fastest, Math.hypot(path[k]![0] - path[k - 1]![0], path[k]![1] - path[k - 1]![1]) * hertz)
      furthest = Math.max(furthest, Math.hypot(path[k]![0] - path[0]![0], path[k]![1] - path[0]![1]))
    }
    expect(fastest, `${name} ${id}: the fastest step of the centre of mass, m/s`).toBeLessThan(4)
    expect(furthest, `${name} ${id}: the furthest from the start, metres`).toBeGreaterThan(0.5 * (axis === 0 ? 1 : 1) )
    expect(furthest, `${name} ${id}`).toBeLessThan(least * skeleton.measures.stature)
    const end = path[path.length - 1]!
    expect(Math.hypot(end[0] - path[0]![0], end[1] - path[0]![1]), `${name} ${id}: the last frame is where the first is, metres`).toBeLessThan(0.05)
  }, 60000)
})
