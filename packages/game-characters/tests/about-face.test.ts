import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

// Owner, 2026-12-25: back pressed twice while aiming turns the body about: head, trunk, hips, the feet in steps. The rule and the pose, with no weapon, key or camera.
const FRAME = 1 / 60
const { ABOUT_FACE } = pure
const LEFT = 1, RIGHT = -1

describe('the rule of the about-face', () => {
  it('starts on the second of two quick presses the body could turn at, and only then', () => {
    const face = pure.createAboutFace()
    expect(face.press(1, true, LEFT)).toBe(false)
    expect(face.press(1 + ABOUT_FACE.doubleTap + 0.01, true, LEFT)).toBe(false)
    expect(face.press(1.5, false, LEFT)).toBe(false)
    // the one refused is forgotten: this is a first press again
    expect(face.press(1.6, true, LEFT)).toBe(false)
    expect(face.active).toBe(false)
    expect(face.press(1.7, true, LEFT)).toBe(true)
    expect(face.active).toBe(true)
    // on the way, a third and a fourth do not start it over
    face.step(0.5)
    const { share } = face
    expect(face.press(1.8, true, RIGHT)).toBe(false)
    expect(face.press(1.9, true, RIGHT)).toBe(false)
    expect([face.share, face.side]).toEqual([share, LEFT])
  })

  it.each([LEFT, RIGHT] as const)('turns the view half round to the side %i in all, at any frame rate, the view ahead of the trunk and the trunk of the hips', (side) => {
    for (const dt of [1 / 144, FRAME, 1 / 20, 2]) {
      const face = pure.createAboutFace()
      face.press(0, true, side)
      face.press(0.1, true, side)
      let turned = 0
      while (face.active) {
        turned += face.step(dt)
        expect(face.view * side).toBeGreaterThanOrEqual(face.trunk * side - 1e-9)
        expect(face.trunk * side).toBeGreaterThanOrEqual(face.hips * side - 1e-9)
        if (face.guarding) expect(face.share).toBeLessThan(ABOUT_FACE.guardUntil)
      }
      expect(turned).toBeCloseTo(side * Math.PI, 9)
      expect([face.guarding, face.step(dt)]).toEqual([false, 0])
    }
  })

  it('takes longer by what the feet need to gather, at no jump of pace', () => {
    const face = pure.createAboutFace()
    face.press(0, true, LEFT)
    face.press(0.1, true, LEFT)
    const shortest = ABOUT_FACE.steps[0] * ABOUT_FACE.seconds
    face.gather(shortest + 0.2)
    let frames = 0, last = 0, pace = 0, turned = 0
    while (face.active) {
      turned += face.step(FRAME)
      frames++
      const now = (face.share - last) / FRAME
      if (frames > 1 && face.active) expect(now - pace, `at ${face.share.toFixed(2)}`).toBeLessThan(0.2 / ABOUT_FACE.seconds)
      pace = now
      last = face.share
    }
    expect(frames * FRAME).toBeCloseTo(ABOUT_FACE.seconds + 0.2, 1)
    expect(turned).toBeCloseTo(Math.PI, 9)
  })

  it('takes other numbers, and stops where it is when it is called off', () => {
    const face = pure.createAboutFace({ ...ABOUT_FACE, doubleTap: 1, seconds: 2 })
    face.press(0, true, LEFT)
    expect(face.press(0.9, true, LEFT)).toBe(true)
    face.step(1)
    expect(face.share).toBeCloseTo(0.5)
    face.cancel()
    expect([face.active, face.step(FRAME)]).toEqual([false, 0])
  })
})

/** The foot that stands moves no farther than this over its stand, metres. */
const SLID = 0.006
/** The feet's middle lines come no nearer than this: half a shoe each. */
const APART = 0.075
/** Degrees a joint may be asked past its range. */
const PAST = 1
/** The fastest a part of the legs goes, metres a second (as kneeling, `handgun-kneel.test.ts`). */
const FASTEST = 7
/** The most the head is pushed, metres a second squared, the stop of a walk with it; and the most its turn changes pace in a frame, degrees a second. */
const PUSHED = 35
const JERKED = 60
/** The lowest of the soles is no farther than this from the floor, metres. */
const OFF_FLOOR = 0.015
/** How much the body gives each time a foot takes its weight, metres, at the least. */
const GIVES = 0.008
const PHASES = 12

type Start = { readonly name: string; readonly clip: string | null; readonly phase: number; /** Metres a second, ahead. */ readonly speed: number; readonly crouched: boolean }
const STARTS: readonly Start[] = [
  { name: 'standing', clip: null, phase: 0, speed: 0, crouched: false },
  { name: 'crouched', clip: 'crouch_idle', phase: 0, speed: 0, crouched: true },
  ...Array.from({ length: PHASES }, (_, k) => [
    { name: `walking, ${k}/${PHASES} of the stride`, clip: 'walk', phase: k / PHASES, speed: 1.2, crouched: false },
    { name: `walking back, ${k}/${PHASES} of the stride`, clip: 'walk', phase: k / PHASES, speed: -1.2, crouched: false },
  ]).flat(),
  ...[0, 1, 2, 3].map((k) => ({ name: `walking back crouched, ${k}/4 of the stride`, clip: 'crouch_walk', phase: k / 4, speed: -0.8, crouched: true })),
]
/** Seconds the clip a walk was in takes to be gone. */
const FADE = 0.2

const turnOf = (sex: 'male' | 'female', side: 1 | -1, { clip, phase, speed, crouched }: Start, rules: pure.AboutFaceRules = ABOUT_FACE) => {
  const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ sex, stature: sex === 'male' ? 1.76 : 1.63, age: 30 }))
  const sampled = (id: string | null, at: number): Float64Array => {
    const pose = pure.createPose(skeleton)
    if (!id) return pose
    const sequence = pure.compileSequence(skeleton, pure.bodyAnimationsOf(skeleton).find((one) => one.id === id)!)
    pure.samplePose(sequence, at * sequence.sequence.duration, pose)
    return pose
  }
  const start = sampled(clip, phase), rest = sampled(crouched ? 'crouch_idle' : null, 0)
  const body = pure.createAboutFaceBody(skeleton, rules), face = pure.createAboutFace(rules), posed = pure.createPosedSkeleton(skeleton)
  pure.poseSkeleton(skeleton, start, posed, true)
  face.press(0, true, side)
  face.press(0.1, true, side)
  face.gather(body.begin(posed.angles.slice(), side, crouched, { x: 0, z: speed }))
  const pose = start.slice()
  const joint = (id: string): number => skeleton.index.get(id)!
  /** In the frame the body stood in as it started. */
  const place = (id: string): [number, number, number] => {
    const at = joint(id) * 3, cos = Math.cos(face.trunk), sin = Math.sin(face.trunk)
    const x = posed.position[at]!, z = posed.position[at + 2]!
    return [x * cos + z * sin, posed.position[at + 1]!, -x * sin + z * cos]
  }
  /** Which way the head looks, radians, turned with the body. */
  const looks = (): number => {
    const at = joint('head') * 4, [x, y, z, w] = posed.orientation.subarray(at, at + 4) as unknown as [number, number, number, number]
    return Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)) + face.trunk
  }
  const step = (): void => {
    face.step(FRAME)
    const faded = Math.min(1, face.elapsed / FADE)
    for (let i = 0; i < pose.length; i++) pose[i] = start[i]! + (rest[i]! - start[i]!) * faded
    body.lay(pose, face)
    pure.poseSkeleton(skeleton, pose, posed, false)
  }
  return { skeleton, face, pose, posed, joint, place, looks, step }
}
const apart = (one: readonly number[], other: readonly number[]): number => Math.hypot(one[0]! - other[0]!, one[1]! - other[1]!, one[2]! - other[2]!)

describe('the body of the about-face', () => {
  const bodies = (['male', 'female'] as const).flatMap((sex) => ([LEFT, RIGHT] as const).map((side) => ({ sex, side })))
  it.each(STARTS)('$name: the standing foot stays, the feet clear each other, no joint past its range or thrown', (from) => {
    for (const { sex, side } of bodies) {
      const { skeleton, face, pose, posed, joint, place, step } = turnOf(sex, side, from)
      const sole = (id: 'L' | 'R'): [number, number][] => {
        const [ax, , az] = place(`ankle${id}`), [tx, , tz] = place(`toes${id}`)
        const long = Math.hypot(tx - ax, tz - az), ux = (tx - ax) / long, uz = (tz - az) / long
        return Array.from({ length: 9 }, (_, i) => [ax + ux * (0.025 * i - 0.05), az + uz * (0.025 * i - 0.05)])
      }
      const { steps } = ABOUT_FACE
      const inner = side > 0 ? 'L' : 'R', outer = side > 0 ? 'R' : 'L'
      const stands = [[inner, steps[0], steps[1]], [outer, steps[1], steps[2]], [inner, steps[2], steps[3]]] as const
      const planted = new Map<number, [number, number, number]>()
      const legs = ['toesL', 'toesR', 'ankleL', 'ankleR', 'kneeL', 'kneeR', 'pelvis']
      const last = new Map(legs.map((id) => [id, place(id)]))
      let head = place('head'), went = [0, 0, from.speed]
      while (face.active) {
        step()
        const when = `${sex}, side ${side}, at ${face.share.toFixed(2)}`
        for (let j = 0; j < skeleton.count; j++) for (let a = 0; a < skeleton.slotCount[j]!; a++) {
          const slot = skeleton.slot[j]! + a
          expect(Math.abs(posed.angles[slot]! - pose[slot]!), `${skeleton.defs[j]!.id} ${when}`).toBeLessThan(PAST)
        }
        expect(Math.abs(pure.lowestSupport(skeleton, posed)), `the soles ${when}`).toBeLessThan(OFF_FLOOR)
        stands.forEach(([foot, since, until], index) => {
          if (face.share < since + 0.005 || face.share > until - 0.005) return
          const now = place(`toes${foot}`)
          if (!planted.has(index)) planted.set(index, now)
          const [x, , z] = planted.get(index)!
          expect(Math.hypot(now[0] - x, now[2] - z), `foot ${foot} ${when}`).toBeLessThan(SLID)
        })
        const left = sole('L'), right = sole('R')
        expect(Math.min(...left.flatMap(([x, z]) => right.map(([u, v]) => Math.hypot(x - u, z - v)))), `the feet ${when}`).toBeGreaterThan(APART)
        for (const id of legs) {
          const now = place(id)
          expect(apart(now, last.get(id)!) / FRAME, `${id} ${when}`).toBeLessThan(FASTEST)
          last.set(id, now)
        }
        const now = place('head'), goes = now.map((at, axis) => (at - head[axis]!) / FRAME)
        expect(apart(goes, went) / FRAME, `the head ${when}`).toBeLessThan(PUSHED)
        head = now
        went = goes
      }
      // round: each foot where the other way of standing has it
      if (!from.crouched) for (const id of ['L', 'R']) {
        const at = joint(`toes${id}`) * 3
        expect(Math.hypot(posed.position[at]! - skeleton.reference[at]!, posed.position[at + 2]! - skeleton.reference[at + 2]!)).toBeLessThan(0.005)
      }
    }
  })

  // the numbers of before, where the head came to the most it turns: cut off there it lost 113 degrees a second in one frame
  it.each([['as it is', ABOUT_FACE], ['the trunk far behind', { ...ABOUT_FACE, view: { from: 0.03, to: 0.68 }, trunk: { from: 0.15, to: 0.8 } }]] as const)('the head never checks, %s', (_name, rules) => {
    for (const { sex, side } of bodies) {
      const { face, looks, step } = turnOf(sex, side, STARTS[0]!, rules)
      let last = looks(), pace = 0
      while (face.active) {
        step()
        const now = looks(), by = Math.atan2(Math.sin(now - last), Math.cos(now - last)) / FRAME * (180 / Math.PI)
        expect(Math.abs(by - pace), `${sex} ${side} at ${face.share.toFixed(2)}`).toBeLessThan(JERKED)
        pace = by
        last = now
      }
    }
  })

  it('gives under each of the three feet that land', () => {
    for (const { sex, side } of bodies) {
      const { face, place, step } = turnOf(sex, side, STARTS[0]!)
      const heights: [number, number][] = []
      while (face.active) {
        step()
        heights.push([face.share, place('pelvis')[1]])
      }
      const between = (from: number, to: number): number[] => heights.filter(([share]) => share >= from && share <= to).map(([, height]) => height)
      for (const lands of ABOUT_FACE.steps.slice(1)) {
        const lowest = Math.min(...between(lands - 0.02, lands + 0.06))
        expect(Math.max(...between(lands - 0.1, lands)) - lowest, `${sex} ${side}: down at ${lands}`).toBeGreaterThan(GIVES)
        expect(Math.max(...between(lands, lands + 0.13)) - lowest, `${sex} ${side}: up after ${lands}`).toBeGreaterThan(GIVES)
      }
    }
  })
})
