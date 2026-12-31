import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * A body that goes down for a blow while it still steps in: the foot on its way passes under a pelvis already low, where the leg has no joints for the place and the way the step gives it. Whatever the body, the blow and the
 * leg that steps, the foot goes on as the step has it, near its place, and never crosses over in one frame (it did by 0.43 m, up to 0.78 m from its place: a jab at a body lying, 2026-12-31).
 */
const BODIES = {
  short: { stature: 1.55, sex: 'female', age: 30 },
  tall: { stature: 1.95, sex: 'male', age: 30 },
  child: { stature: 1.28, sex: 'male', age: 8 },
  elder: { stature: 1.66, sex: 'male', age: 75 },
} as const
const BLOWS = [['jab', 'L'], ['punch_right', 'R']] as const
const LEGS = ['L', 'R'] as const
const HZ = 60
const CONTACT = 0.6
/** The step: when the foot is off the floor (seconds), how far its hip and its knee swing, and how far out it goes (degrees). */
const STEP = { from: 0.1, to: 0.55, back: -15, ahead: 60, knee: 55, out: 25 } as const
/** The most a foot goes in a frame over what its step does (3 m/s, a leg's own), and the farthest its ball is drawn from where the step has it, metres. */
const OVER_STEP = 3 / HZ
const FROM_PLACE = 0.03

const smooth = (x: number): number => x * x * (3 - 2 * x)
const FEET = ['ankle', 'toes'] as const

describe.each(Object.entries(BODIES))('the %s body steps in as it goes down', (_name, input) => {
  const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf(input))
  const animations = pure.bodyAnimationsOf(skeleton)
  const cases = BLOWS.flatMap(([id, hand]) => LEGS.map((leg) => [id, hand, leg] as const))
  it.each(cases)('%s (%s), the %s leg on its way', (id, hand, leg) => {
    const animation = animations.find((one) => one.id === id)!
    const contactPose = pure.createPose(skeleton)
    pure.samplePose(pure.compileSequence(skeleton, animation), animation.events.find(({ type }) => type === 'impact')!.t, contactPose)
    const knuckle = `middleMCP${hand}`
    const at = skeleton.index.get(knuckle)! * 3
    const stoop = pure.createStrikeStoop(skeleton)
    const { reference } = skeleton
    stoop.begin({ point: { joint: knuckle, at: [reference[at]!, reference[at + 1]!, reference[at + 2]!] }, contactPose, target: [0, 0.18, 0.4 * input.stature], contactIn: CONTACT, recoverIn: 0.4 })
    const [flexion, abduction, knee] = [pure.poseSlot(skeleton, `hip${leg}`, 'flexion'), pure.poseSlot(skeleton, `hip${leg}`, 'abduction'), pure.poseSlot(skeleton, `knee${leg}`, 'flexion')]
    const pose = pure.createPose(skeleton)
    const stepped = pure.createPosedSkeleton(skeleton), drawn = pure.createPosedSkeleton(skeleton)
    const joints = LEGS.flatMap((side) => FEET.map((part) => skeleton.index.get(`${part}${side}`)! * 3))
    const read = (posed: pure.PosedSkeleton): number[][] => joints.map((j) => [0, 1, 2].map((k) => posed.position[j + k]!))
    const apart = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!)
    let last: { readonly own: number[][]; readonly shown: number[][] } | null = null
    let over = 0
    let far = 0
    for (let frame = 0; frame < HZ * 1.5; frame++) {
      const u = Math.max(0, Math.min(1, (frame / HZ - STEP.from) / (STEP.to - STEP.from)))
      const lift = Math.sin(Math.PI * u) ** 2
      pose.set(contactPose)
      pose[flexion] = pose[flexion]! + (STEP.back + (STEP.ahead - STEP.back) * smooth(u)) * lift
      pose[abduction] = pose[abduction]! + STEP.out * lift
      pose[knee] = pose[knee]! + STEP.knee * lift
      pure.poseSkeleton(skeleton, pose, stepped, true)
      if (frame > 0) stoop.step(1 / HZ)
      stoop.apply(pose, true)
      pure.poseSkeleton(skeleton, pose, drawn, true)
      const own = read(stepped), shown = read(drawn)
      for (let k = 0; k < joints.length; k++) {
        if (last) over = Math.max(over, apart(shown[k]!, last.shown[k]!) - apart(own[k]!, last.own[k]!))
        // (over the floor: the sole that is lowest stands the whole body on it)
        if (k % 2 === 1) far = Math.max(far, Math.hypot(shown[k]![0]! - own[k]![0]!, shown[k]![2]! - own[k]![2]!))
      }
      last = { own, shown }
    }
    expect(over, 'a foot crosses over in one frame').toBeLessThan(OVER_STEP)
    expect(far, 'a foot is drawn off its place').toBeLessThan(FROM_PLACE)
  })
})
