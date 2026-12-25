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

describe('the body of the about-face', () => {
  it.each((['male', 'female'] as const).flatMap((sex) => [LEFT, RIGHT].flatMap((side) => [false, true].map((crouched) => ({ sex, side: side as 1 | -1, crouched })))))('$sex, side $side, crouched $crouched: the standing foot stays, the feet clear each other, the joints in their range', ({ sex, side, crouched }) => {
    const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ sex, stature: sex === 'male' ? 1.76 : 1.63, age: 30 }))
    const start = pure.createPose(skeleton)
    if (crouched) pure.samplePose(pure.compileSequence(skeleton, pure.bodyAnimationsOf(skeleton).find((one) => one.id === 'crouch_idle')!), 0, start)
    const body = pure.createAboutFaceBody(skeleton), face = pure.createAboutFace(), posed = pure.createPosedSkeleton(skeleton)
    face.press(0, true, side)
    face.press(0.1, true, side)
    body.begin(crouched)
    const pose = start.slice()
    const joint = (id: string): number => skeleton.index.get(id)!
    const place = (id: string): [number, number, number] => {
      const at = joint(id) * 3, cos = Math.cos(face.trunk), sin = Math.sin(face.trunk)
      const x = posed.position[at]!, z = posed.position[at + 2]!
      return [x * cos + z * sin, posed.position[at + 1]!, -x * sin + z * cos]
    }
    const sole = (id: 'L' | 'R'): [number, number][] => {
      const [ax, , az] = place(`ankle${id}`), [tx, , tz] = place(`toes${id}`)
      const long = Math.hypot(tx - ax, tz - az), ux = (tx - ax) / long, uz = (tz - az) / long
      return Array.from({ length: 9 }, (_, i) => [ax + ux * (0.025 * i - 0.05), az + uz * (0.025 * i - 0.05)])
    }
    const { steps } = ABOUT_FACE
    const inner = side > 0 ? 'L' : 'R', outer = side > 0 ? 'R' : 'L'
    const stands = [[inner, steps[0], steps[1]], [outer, steps[1], steps[2]], [inner, steps[2], steps[3]]] as const
    const planted = new Map<number, [number, number, number]>()
    const last = new Map<string, [number, number, number]>()
    while (face.active) {
      face.step(FRAME)
      pose.set(start)
      body.lay(pose, face, true)
      pure.poseSkeleton(skeleton, pose, posed, true)
      const when = `at ${face.share.toFixed(2)}`
      for (let j = 0; j < skeleton.count; j++) for (let a = 0; a < skeleton.slotCount[j]!; a++) {
        const slot = skeleton.slot[j]! + a
        expect(Math.abs(posed.angles[slot]! - pose[slot]!), `${skeleton.defs[j]!.id} ${when}`).toBeLessThan(PAST)
      }
      stands.forEach(([foot, from, to], index) => {
        if (face.share < from + 0.005 || face.share > to - 0.005) return
        const now = place(`toes${foot}`)
        if (!planted.has(index)) planted.set(index, now)
        const [x, , z] = planted.get(index)!
        expect(Math.hypot(now[0] - x, now[2] - z), `foot ${foot} ${when}`).toBeLessThan(SLID)
      })
      const left = sole('L'), right = sole('R')
      expect(Math.min(...left.flatMap(([x, z]) => right.map(([u, v]) => Math.hypot(x - u, z - v)))), `the feet ${when}`).toBeGreaterThan(APART)
      for (const id of ['toesL', 'toesR', 'kneeL', 'kneeR', 'pelvis']) {
        const now = place(id), before = last.get(id)
        if (before) expect(Math.hypot(now[0] - before[0], now[1] - before[1], now[2] - before[2]) / FRAME, `${id} ${when}`).toBeLessThan(FASTEST)
        last.set(id, now)
      }
    }
    // round: each foot where the other way of standing has it
    for (const id of ['L', 'R']) {
      const at = joint(`toes${id}`) * 3
      if (!crouched) expect(Math.hypot(posed.position[at]! - skeleton.reference[at]!, posed.position[at + 2]! - skeleton.reference[at + 2]!)).toBeLessThan(0.005)
    }
  })
})
