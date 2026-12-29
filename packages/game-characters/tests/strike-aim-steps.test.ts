import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * No frame of an aimed blow leaps (review, 2026-12-25: the trunk that comes round for a fist left behind the chest's plane turned 30 degrees from one frame to the next, and the arm solved twice in the frame
 * changed posture, the fist 0.9 m away). Each blow whole, at 60 frames a second, by the fight's own arms (`createFightArms`), at aims in front of the body: how far the trunk, the joints of the arm and the
 * knuckles go in one frame. The limits are what the blows did before the trunk came round, a twentieth over; those of an aim at the height of the head and over it are the arm's own (its solve changes
 * posture near the end of its reach upward, most of all on the shorter body): they only go down.
 */
const FRAME = 1 / 60
const BODIES = { 'a man of 1.76 m': { sex: 'male', stature: 1.76, age: 30 }, 'a woman of 1.60 m': { sex: 'female', stature: 1.6, age: 30 } } as const
/** The most in one frame: the trunk's twist and any joint of the arm (degrees), the knuckles (metres). */
type Steps = { trunk: number; joint: number; fist: number }
const LIMITS: Readonly<Record<string, { readonly body: Steps; readonly head: Steps }>> = {
  jab: { body: { trunk: 5.5, joint: 40, fist: 0.105 }, head: { trunk: 5.5, joint: 112, fist: 0.39 } },
  punch_right: { body: { trunk: 10.1, joint: 74, fist: 0.19 }, head: { trunk: 11.5, joint: 170, fist: 0.55 } },
  hook: { body: { trunk: 11, joint: 40, fist: 0.14 }, head: { trunk: 11, joint: 54, fist: 0.14 } },
  uppercut: { body: { trunk: 2.1, joint: 50, fist: 0.23 }, head: { trunk: 2.1, joint: 199, fist: 0.63 } },
  shove_two_hands: { body: { trunk: 5.5, joint: 46, fist: 0.076 }, head: { trunk: 5.5, joint: 41, fist: 0.085 } },
}
const ACROSS = [-0.2, -0.1, 0.1, 0.2] as const
const AHEAD = [0.4, 0.5, 0.7] as const
const HEIGHTS = { body: [1.05, 1.3], head: [1.5, 1.6] } as const
const ARM = [['shoulder', 'flexion'], ['shoulder', 'abduction'], ['shoulder', 'internalRotation'], ['elbow', 'flexion'], ['forearm', 'pronation'], ['wrist', 'flexion'], ['wrist', 'radialDeviation']] as const

const smoothstep = (x: number): number => x * x * (3 - 2 * x)
const clamp01 = (x: number): number => Math.min(1, Math.max(0, x))
/** The weight of the aim, as the fighting layer gives it: up to the whole at the contact, and back to nothing. */
const weightOf = (time: number, contact: number, end: number): number => (time <= contact ? smoothstep(clamp01(time / contact)) : 1 - smoothstep(clamp01((time - contact) / (end - contact))))

const skeletons = Object.fromEntries(Object.entries(BODIES).map(([name, body]) => [name, pure.buildSkeleton(pure.bodyMeasuresOf(body))]))
const cases = Object.keys(BODIES).flatMap((body) => Object.keys(LIMITS).flatMap((strike) => (['L', 'R'] as const).map((lead) => [body, strike, lead] as const)))

/** Plays `strike` of the guard led by `lead` at each aim of `heights`: the longest steps, and how far from its aim the fist was at most at the contact. */
const play = (bodyName: string, strike: string, lead: pure.Side, heights: readonly number[]): { most: Steps; miss: number } => {
  const skeleton = skeletons[bodyName]!
  const animation = pure.handedAnimationOf(pure.bodyAnimationsOf(skeleton).find(({ id }) => id === strike)!, lead)
  const clip = pure.compileSequence(skeleton, animation)
  const at = (label: string): number => animation.keys.find((key) => key.label === label)!.t
  const [start, contact, end] = [at('setup'), at('contact'), animation.duration]
  const pose = pure.createPose(skeleton)
  const posed = pure.createPosedSkeleton(skeleton)
  const place = (joint: string): Float64Array => posed.position.slice(skeleton.index.get(joint)! * 3, skeleton.index.get(joint)! * 3 + 3)
  const between = (a: ArrayLike<number>, b: ArrayLike<number>): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!)
  const knucklesAt = (time: number): Readonly<Record<pure.Side, Float64Array>> => {
    pure.samplePose(clip, time, pose)
    pure.poseSkeleton(skeleton, pose, posed, true)
    return { L: place('middleMCPL'), R: place('middleMCPR') }
  }
  const guard = knucklesAt(start)
  const hit = knucklesAt(contact)
  const hand = between(guard.L, hit.L) > between(guard.R, hit.R) ? 'L' : 'R'
  const both = strike === 'shove_two_hands'
  const fist: pure.StrikeFist = { hand, guard: guard[hand], knuckle: hit[hand], shoulder: place(`shoulder${hand}`), ...(both ? { other: hit[hand === 'L' ? 'R' : 'L'] } : {}) }
  const twists = ['thoracic', 'lumbar'].map((joint) => pure.poseSlot(skeleton, joint, 'twist'))
  const joints = ARM.map(([joint, axis]) => pure.poseSlot(skeleton, `${joint}${hand}`, axis))
  const most: Steps = { trunk: 0, joint: 0, fist: 0 }
  let miss = 0
  for (const x of ACROSS) for (const y of heights) for (const z of AHEAD) {
    const arms = pure.createFightArms(skeleton)
    arms.begin(fist)
    let last: { trunk: number; joints: readonly number[]; fist: Float64Array } | null = null
    for (let time = 0; start + time <= end; time += FRAME) {
      pure.samplePose(clip, start + time, pose)
      arms.aim(pose, true, [x, y, z], weightOf(time, contact - start, end - start), 1, FRAME)
      pure.poseSkeleton(skeleton, pose, posed, true)
      const now = { trunk: twists.reduce((sum, slot) => sum + pose[slot]!, 0), joints: joints.map((slot) => pose[slot]!), fist: place(`middleMCP${hand}`) }
      if (last) {
        const before = last
        most.trunk = Math.max(most.trunk, Math.abs(now.trunk - before.trunk))
        most.joint = Math.max(most.joint, ...now.joints.map((angle, k) => Math.abs(angle - before.joints[k]!)))
        most.fist = Math.max(most.fist, between(now.fist, before.fist))
      }
      if (Math.abs(start + time - contact) < FRAME / 2) miss = Math.max(miss, between(now.fist, [x, y, z]))
      last = now
    }
  }
  return { most, miss }
}

describe.each(cases)('%s, %s of the guard led by %s', (body, strike, lead) => {
  it.each(['body', 'head'] as const)('aimed at the height of the %s: no frame leaps', (height) => {
    const { most, miss } = play(body, strike, lead, HEIGHTS[height])
    const limit = LIMITS[strike]![height]
    expect(most.trunk, 'the trunk, degrees').toBeLessThan(limit.trunk)
    expect(most.joint, 'a joint of the arm, degrees').toBeLessThan(limit.joint)
    expect(most.fist, 'the knuckles, metres').toBeLessThan(limit.fist)
    // the hook, whose hips turn the most: every aim at the height of the trunk is got to (one in five was missed by 5 to 19 cm with the arm alone pushed forward)
    if (strike === 'hook' && height === 'body') expect(miss, 'the hook from its aim at the contact, metres').toBeLessThan(0.035)
  })
})
