import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/** The step of a blow (`skeleton/strike-step.ts`): the way for a limb of any reach, shared out to the contact at any frame rate, and the feet that stay on the floor under the body that goes. */
const BODIES = {
  short: { stature: 1.55, sex: 'female', age: 30 },
  tall: { stature: 1.95, sex: 'male', age: 30 },
  elder: { stature: 1.66, sex: 'male', age: 75 },
} as const
/** A foot on the floor slides less than this over the whole blow (metres), its toes within `ON_FLOOR` of where they stand. */
const SLIDE = 0.02
const ON_FLOOR = 0.004

describe('strikeStepOf', () => {
  it('is what the target lacks along the floor, the reach a parameter (an arm, or an arm and a blade)', () => {
    expect(pure.strikeStepOf([0, 1.4, 0.1], 0.6, [0, 1.4, 1])).toBeCloseTo(0.3, 9)
    expect(pure.strikeStepOf([0, 1.4, 0.1], 0.6, [0, 1.76, 1])).toBeCloseTo(0.9 - 0.48, 9)
    expect(pure.strikeStepOf([0, 1.4, 0.1], 1.2, [0, 1.4, 1])).toBe(0)
    // a part that hurts 0.3 m past the knuckles (a blade): 0.3 m less to go, and the place it stops at is 0.3 m farther
    const fist = pure.strikeStepOf([0, 1.4, 0], 0.6, [0, 1.4, 1.1]), blade = pure.strikeStepOf([0, 1.4, 0], 0.6 + 0.3, [0, 1.4, 1.1])
    expect(fist - blade).toBeCloseTo(0.3, 9)
    expect(blade).toBeCloseTo(0.2, 9)
    // too near: the body is never moved back
    expect(pure.strikeStepOf([0, 1.4, 0], 0.6, [0, 1.4, 0.2])).toBe(0)
  })
})

describe('strikeRoomStepOf', () => {
  it('steps in from past the room, back from inside it, and stays between the two', () => {
    const room = { least: 0.8, most: 1 }
    expect(pure.strikeRoomStepOf(1.3, room)).toBeCloseTo(0.3, 9)
    expect(pure.strikeRoomStepOf(0.5, room)).toBeCloseTo(-0.3, 9)
    expect(pure.strikeRoomStepOf(0.9, room)).toBeCloseTo(0, 9)
  })
})

describe('createStrikeStep', () => {
  /** Goes to a target `far` away that gives ground at `back` m/s, `seconds` to be there; where the body and what it lacks end. */
  const run = (far: number, back: number, fps: number, seconds = 0.4) => {
    const step = pure.createStrikeStep()
    step.begin()
    let at = 0, fastest = 0
    for (let i = 1; i <= Math.round(seconds * fps); i++) {
      const t = i / fps
      const go = step.advance(far + back * t - at, t / seconds, 1 / fps)
      at += go
      fastest = Math.max(fastest, go * fps)
    }
    return { at, lacks: far + back * seconds - at, fastest }
  }
  it.each([30, 60, 144])('is there on time at %i frames a second, on a target that gives ground too', (fps) => {
    expect(run(0.3, 0, fps).lacks).toBeCloseTo(0, 6)
    expect(run(0.15, 0.4, fps).lacks).toBeLessThan(0.01)
    expect(run(0.3, 0, fps).fastest).toBeLessThan(1.6)
  })
  it('never past its longest step, and not at all once cancelled', () => {
    expect(run(0.9, 0, 60).at).toBeCloseTo(pure.STRIKE_STEP.max, 9)
    const step = pure.createStrikeStep()
    step.begin(0.2)
    step.advance(0.2, 0.5, 1 / 60)
    step.cancel()
    expect(step.spare).toBe(0)
    expect(step.advance(0.2, 1, 1 / 60)).toBe(0)
  })
})

describe('createStepFeet', () => {
  it.each(Object.keys(BODIES) as (keyof typeof BODIES)[])('keeps the feet of the %s body on the floor through a punch, whatever the step and the frame rate', (name) => {
    const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf(BODIES[name]))
    const toes = [skeleton.index.get('toesL')! * 3, skeleton.index.get('toesR')! * 3]
    for (const id of ['jab', 'punch_right', 'hook'])
      for (const far of [0, 0.2, pure.STRIKE_STEP.max])
        for (const fps of [30, 60]) {
          const clip = pure.compileSequence(skeleton, pure.bodyAnimationsOf(skeleton).find((a) => a.id === id)!)
          const key = (label: string): number => clip.sequence.keys.find((k) => k.label === label)!.t
          const start = key('setup'), contact = key('contact') - start
          const pose = pure.createPose(skeleton), posed = pure.createPosedSkeleton(skeleton)
          pure.poseSkeleton(skeleton, pose, posed, true)
          const feet = pure.createStepFeet(skeleton)
          feet.begin(posed, { x: 0, z: 0, yaw: 0 }, [0, 1])
          const slid = [0, 0]
          let before: (readonly [number, number, number])[] | null = null
          const what = `${name}, ${id}, ${far} m, ${fps} fps`
          for (let i = 1; i <= 1.4 * fps; i++) {
            const t = i / fps
            // the body goes to its place by the contact, from the rest into the punch
            const u = Math.min(1, t / (contact - pure.STRIKE_STEP.ready))
            const at = far * u * u * (3 - 2 * u)
            pure.samplePose(clip, Math.min(clip.sequence.duration - 1e-6, start + t), pose)
            const into = Math.min(1, t / 0.08)
            for (let k = 0; k < pose.length; k++) pose[k] = pose[k]! * into
            feet.lay(pose, true, { x: 0, z: at, yaw: 0 }, { x: 0, z: far, yaw: 0 }, contact - t, 1 / fps)
            pure.poseSkeleton(skeleton, pose, posed, true)
            const p = posed.position
            const now = toes.map((j) => [p[j]!, p[j + 1]! - skeleton.reference[j + 1]!, p[j + 2]! + at] as const)
            if (before) for (const k of [0, 1]) if (Math.max(now[k]![1], before[k]![1]) < ON_FLOOR) slid[k]! += Math.hypot(now[k]![0] - before[k]![0], now[k]![2] - before[k]![2])
            before = now
          }
          expect(Math.max(...slid), what).toBeLessThan(SLIDE)
          expect(feet.active, what).toBe(false)
          // it took the step: both feet are under the body in its new place
          expect(Math.max(before![0]![2], before![1]![2]), what).toBeGreaterThan(far)
        }
  })

  it.each([30, 60])('the foot a kick stands on goes on with its step when the clip heaves it a little on the way (%i fps)', (fps) => {
    const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf(Object.values(BODIES)[0]!))
    const toes = skeleton.index.get('toesL')! * 3
    const pose = pure.createPose(skeleton), posed = pure.createPosedSkeleton(skeleton)
    pure.poseSkeleton(skeleton, pose, posed, false)
    const from = posed.position[toes + 2]!
    const feet = pure.createStepFeet(skeleton)
    const far = 0.46, wait = 0.28
    feet.begin(posed, { x: 0, z: 0, yaw: 0 }, [0, 1], 'L')
    for (let i = 1; i <= wait * fps; i++) {
      const t = i / fps, u = t / wait, at = far * u * u * (3 - 2 * u)
      pose.fill(0)
      // a kick's clip coming in has the toes of both feet 2.7 cm off the floor for a moment, the step already begun
      if (i === 2) pose[1] = 0.027
      feet.lay(pose, false, { x: 0, z: at, yaw: 0 }, { x: 0, z: far, yaw: 0 }, (wait - t) / pure.STRIKE_STEP.landed + 1e-3, 1 / fps)
    }
    pure.poseSkeleton(skeleton, pose, posed, false)
    expect(posed.position[toes + 2]! + far).toBeCloseTo(from + far, 2)
  })
})
