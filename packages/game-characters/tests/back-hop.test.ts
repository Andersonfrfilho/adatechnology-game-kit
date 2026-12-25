import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * A fighter's hop back (`skeleton/back-hop.ts`), measured on the posed body at 30 and 60 frames a second: the feet, the centre of mass, the joints, the way.
 */
const BODIES = {
  man: { stature: 1.76, sex: 'male', age: 30 },
  woman: { stature: 1.6, sex: 'female', age: 30 },
  tall: { stature: 1.95, sex: 'male', age: 30 },
  elder: { stature: 1.66, sex: 'male', age: 75 },
  child: { stature: 1.2, sex: 'male', age: 7 },
} as const
type Name = keyof typeof BODIES
const NAMES = Object.keys(BODIES) as Name[]
/** Metres. */
const SLIDE = 0.01
const WAY = 0.02
const UNDER = 0.001
/** Degrees a second of any joint: 40 a frame at 30 a second, and 2.5 between two samples 1/480 s apart (where a joint that jumps shows, whatever its size). */
const FASTEST = 1200
/** What the floor gives along it, a share of what it gives up (a shoe on a dry floor). */
const GRIP = 0.9

const bodies = new Map(NAMES.map((name) => {
  const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf(BODIES[name]))
  const clip = pure.BODY_ANIMATIONS.find((animation) => animation.id === 'fight_guard')!
  const guards = (['L', 'R'] as const).map((lead) => {
    const pose = pure.createPose(skeleton)
    pure.samplePose(pure.compileSequence(skeleton, pure.fightGuardOf(clip, lead)), 0, pose)
    return pose
  })
  return [name, { skeleton, guards }] as const
}))

type Frame = { readonly t: number; readonly pose: Float64Array; readonly mass: readonly [number, number, number]; readonly toes: readonly (readonly [number, number, number])[]; readonly sole: readonly [number, number]; readonly clamped: number }
/** The hop as it is drawn: every frame of it, in the frame of the floor. */
const play = (name: Name, distance: number | undefined, fps: number, lead: 0 | 1 = 0) => {
  const { skeleton, guards } = bodies.get(name)!
  const hop = pure.createBackHop({ skeleton, guard: guards[lead]!, distance })
  const posed = pure.createPosedSkeleton(skeleton)
  const com = new Float64Array(3)
  const at = (t: number): Frame => {
    const pose = pure.createPose(skeleton)
    hop.poseAt(t, pose)
    posed.clamped.fill(0)
    const clamped = pure.poseSkeleton(skeleton, pose, posed, false)
    const back = hop.placeAt(t)
    pure.interaction.centreOfMass(skeleton, posed, com)
    const toes = (['toesL', 'toesR'] as const).map((id) => {
      const j = skeleton.index.get(id)! * 3
      return [posed.position[j]!, posed.position[j + 1]!, posed.position[j + 2]! - back] as const
    })
    return { t, pose, mass: [com[0]!, com[1]!, com[2]! - back], toes, sole: [pure.lowestSupport(skeleton, posed, 'L'), pure.lowestSupport(skeleton, posed, 'R')], clamped }
  }
  const frames: Frame[] = []
  for (let i = 0; i / fps < hop.plan.times.end + 1 / fps; i++) frames.push(at(i / fps))
  return { hop, skeleton, guard: guards[lead]!, frames, at }
}
const CASES = NAMES.flatMap((name) => [undefined, 0.25, 9].flatMap((distance) => [30, 60].map((fps) => [name, distance, fps] as const)))

describe('createBackHop', () => {
  it.each(CASES)('%s, %s m, %i fps: the feet stay where they stand and never go under the floor, and leave it only in the flight', (name, distance, fps) => {
    const { hop, frames, at } = play(name, distance, fps)
    const { takeoff, landing, end } = hop.plan.times
    const first = frames[0]!
    for (const frame of [...frames, at(takeoff), at(landing)]) {
      for (const k of [0, 1] as const) {
        expect(frame.sole[k], `sole ${k} at ${frame.t}`).toBeGreaterThan(-UNDER)
        const flying = frame.t > takeoff && frame.t < landing
        if (flying) continue
        const stood = first.toes[k]!
        const gone = frame.t >= landing ? hop.plan.distance : 0
        expect(Math.hypot(frame.toes[k]![0] - stood[0], frame.toes[k]![2] + gone - stood[2]), `foot ${k} at ${frame.t}`).toBeLessThan(SLIDE)
        expect(frame.sole[k], `sole ${k} at ${frame.t}`).toBeLessThan(0.005)
      }
    }
    const middle = at((takeoff + landing) / 2)
    for (const k of [0, 1] as const) expect(middle.sole[k]).toBeGreaterThan(0.015)
    expect(end).toBeLessThan(1.1)
  })

  it.each(NAMES)('%s: the centre of mass falls with gravity in the air and keeps its way, and the floor only pushes the body up the rest of the time', (name) => {
    const { hop, at } = play(name, undefined, 60)
    const { takeoff, landing, end } = hop.plan.times
    const h = 0.004
    const pull = (t: number): readonly [number, number, number] => {
      const [a, b, c] = [at(t - h), at(t), at(t + h)]
      return [0, 1, 2].map((k) => (a.mass[k]! + c.mass[k]! - 2 * b.mass[k]!) / (h * h)) as [number, number, number]
    }
    for (let t = takeoff + h; t <= landing - h; t += 0.01) {
      const [x, y, z] = pull(t)
      expect(Math.abs(y + pure.GRAVITY), `up at ${t}`).toBeLessThan(0.3)
      expect(Math.hypot(x, z), `along at ${t}`).toBeLessThan(0.3)
    }
    for (let t = 2 * h; t < end - h; t += 0.01) if (t < takeoff - h || t > landing + h) {
      const [x, y, z] = pull(t)
      const press = y + pure.GRAVITY
      expect(press, `up at ${t}`).toBeGreaterThan(-0.3)
      if (press > 3) expect(Math.hypot(x, z) / press, `along at ${t}`).toBeLessThan(GRIP)
    }
  })

  it.each(CASES)('%s, %s m, %i fps: no joint past its range, none that jumps', (name, distance, fps) => {
    const { frames, skeleton } = play(name, distance, fps)
    const speed = (i: number, slot: number): number => (frames[i]!.pose[slot]! - frames[i - 1]!.pose[slot]!) * fps
    frames.forEach((frame) => expect(frame.clamped, `clamped at ${frame.t}`).toBe(0))
    for (let slot = 3; slot < skeleton.poseSize; slot++)
      for (let i = 1; i < frames.length; i++) expect(Math.abs(speed(i, slot)), `slot ${slot} at ${frames[i]!.t}`).toBeLessThan(FASTEST)
    // the same hop looked at finely: between two samples 1/480 s apart a joint that jumped would still go as far
    if (fps === 60) {
      const fine = play(name, distance, 480).frames
      for (let slot = 3; slot < skeleton.poseSize; slot++)
        for (let i = 1; i < fine.length; i++) expect(Math.abs(fine[i]!.pose[slot]! - fine[i - 1]!.pose[slot]!), `slot ${slot} at ${fine[i]!.t}`).toBeLessThan(FASTEST / 480)
    }
  })

  it.each(NAMES)('%s: goes as far as asked, and no farther than the body makes', (name) => {
    const { skeleton } = bodies.get(name)!
    const longest = pure.backHopLongestOf(skeleton.measures)
    for (const asked of [0.25, 0.35, undefined, longest, 9]) {
      const { frames, hop } = play(name, asked, 60)
      const wanted = Math.min(asked ?? pure.BACK_HOP.distance, longest)
      const last = frames[frames.length - 1]!
      expect(Math.abs(hop.placeAt(hop.plan.times.end) - wanted)).toBeLessThan(1e-9)
      for (const k of [0, 1]) expect(Math.abs(frames[0]!.toes[k]![2] - last.toes[k]![2] - wanted)).toBeLessThan(WAY)
      expect(Math.abs(frames[0]!.mass[2] - last.mass[2] - wanted)).toBeLessThan(WAY)
    }
    // the default is within every one of these bodies
    expect(longest).toBeGreaterThanOrEqual(pure.BACK_HOP.distance)
    expect(pure.backHopPlanOf({ body: skeleton.measures, distance: 0.6, most: 0.3 }).distance).toBe(0.3)
  })

  it.each([0, 1] as const)('begins and ends on the guard it was given, orthodox or southpaw (%i)', (lead) => {
    for (const name of NAMES) {
      const { hop, guard, skeleton, at } = play(name, undefined, 60, lead)
      const stood = pure.createPosedSkeleton(skeleton)
      pure.poseSkeleton(skeleton, guard, stood, true)
      const drawn = pure.createPosedSkeleton(skeleton)
      for (const t of [0, 1e-4, hop.plan.times.end - 1e-4, hop.plan.times.end, 5]) {
        pure.poseSkeleton(skeleton, at(t).pose, drawn, false)
        for (let k = 0; k < stood.position.length; k++) expect(Math.abs(drawn.position[k]! - stood.position[k]!), `${name} ${t} ${k}`).toBeLessThan(0.001)
      }
      expect(hop.plan.times.ready).toBeLessThan(hop.plan.times.end)
    }
  })

  it('is quicker and shorter for a small body, shorter for an old one, and the same whatever the order it is asked in', () => {
    const plan = (name: Name) => pure.backHopPlanOf({ body: bodies.get(name)!.skeleton.measures })
    expect(plan('child').times.end).toBeLessThan(plan('man').times.end)
    const longest = (name: Name): number => pure.backHopLongestOf(bodies.get(name)!.skeleton.measures)
    expect(longest('child')).toBeLessThan(longest('elder'))
    expect(longest('elder')).toBeLessThan(longest('man'))
    const { at } = play('man', undefined, 60)
    const before = Array.from(at(0.4).pose)
    at(0.1)
    expect(Array.from(at(0.4).pose)).toEqual(before)
  })
})
