import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * An aim a little past the arm is reached by the shoulder blade, which slides forward before the elbow locks: the hips of a player who walks round to the side of its fist hold that shoulder back on every other
 * step, and the cross stopped 6.5 cm short of the head it was aimed at. One within reach leaves the blade as the clip has it.
 */
const FRAME = 1 / 60
/** How far the hips are turned back on the fist's side by a side step, degrees. */
const HIPS = 11
const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30 }))

/** The cross of `hand` in the guard's own stance (its shoulder 6 cm lower than walking, the aim as much lower), over hips turned back, at an aim (`+x` to the far side of the body), each frame of it to the contact: how far the knuckles end from it and how far the blade slid. */
const crossOf = (hand: pure.Side, [x, y, z]: readonly [number, number, number]) => {
  const own = hand === 'L' ? 1 : -1
  const animation = pure.handedAnimationOf(pure.bodyAnimationsOf(skeleton).find(({ id }) => id === 'punch_right')!, hand === 'R' ? 'L' : 'R')
  const clip = pure.compileSequence(skeleton, animation)
  const at = (label: string): number => animation.keys.find((key) => key.label === label)!.t
  const [start, contact] = [at('setup'), at('contact')]
  const pose = pure.createPose(skeleton)
  const posed = pure.createPosedSkeleton(skeleton)
  const place = (joint: string): Float64Array => posed.position.slice(skeleton.index.get(joint)! * 3, skeleton.index.get(joint)! * 3 + 3)
  const pelvis = pure.poseSlot(skeleton, 'pelvis', 'twist')
  const blade = pure.poseSlot(skeleton, `clavicle${hand}`, 'protraction')
  const show = (time: number): void => {
    pure.samplePose(clip, time, pose)
    pose[pelvis] = own * HIPS
    pure.poseSkeleton(skeleton, pose, posed, true)
  }
  show(start)
  const guard = place(`middleMCP${hand}`)
  show(contact)
  const fist: pure.StrikeFist = { hand, guard, knuckle: place(`middleMCP${hand}`), shoulder: place(`shoulder${hand}`) }
  const aim = [-own * x, y, z] as const
  const arms = pure.createFightArms(skeleton)
  arms.begin(fist)
  let slid = 0
  for (let time = 0; start + time <= contact + FRAME / 2; time += FRAME) {
    const share = Math.min(1, time / (contact - start))
    show(start + time)
    const clipHas = pose[blade]!
    arms.aim(pose, true, aim, share * share * (3 - 2 * share), 1, FRAME)
    slid = pose[blade]! - clipHas
  }
  pure.poseSkeleton(skeleton, pose, posed, true)
  const now = place(`middleMCP${hand}`)
  return { off: Math.hypot(now[0]! - aim[0], now[1]! - aim[1], now[2]! - aim[2]), slid }
}

describe.each(['L', 'R'] as const)('the cross of the %s hand, the hips turned back', (hand) => {
  it('at a head just past the arm: the knuckles get there, the blade slid forward', () => {
    const { off, slid } = crossOf(hand, [0.363, 1.437, 0.493])
    expect(off).toBeLessThan(0.02)
    expect(slid).toBeGreaterThan(0)
  })

  it('at one within the arm: the blade stays', () => {
    expect(crossOf(hand, [0.1, 1.45, 0.5]).slid).toBe(0)
  })

  it('at one the slide would not bring near: the blade stays, the arm points at it', () => {
    expect(crossOf(hand, [0.363, 1.437, 1.2]).slid).toBe(0)
  })
})
