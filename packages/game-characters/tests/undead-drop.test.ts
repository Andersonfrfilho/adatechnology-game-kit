import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

const PER_SECOND = 30
const bodyOf = (stature: number, sex: 'male' | 'female'): pure.Skeleton => pure.buildSkeleton(pure.bodyMeasuresOf({ stature, sex, age: 30, build: 1 }))
const poseOf = (skeleton: pure.Skeleton, id: string, isLast: boolean): pure.MixablePose => {
  const clip = pure.ground.groundAnimationsOf(skeleton).find((one) => one.id === id)!
  const at = isLast ? clip.duration - 1e-6 : 0
  const posed = pure.createPosedSkeleton(skeleton)
  const pose = pure.createPose(skeleton)
  pure.samplePose(pure.compileSequence(skeleton, clip), at, pose)
  pure.poseSkeleton(skeleton, pose, posed, false)
  pure.ground.placeGroundFrame(pure.ground.groundOf(skeleton).volume, clip, at, posed)
  return pure.mixablePoseOf(skeleton, posed)
}
const NUMBERS = pure.UNDEAD_DROPS.map((_, n) => n)

describe.each([['average', 1.76, 'male'], ['short', 1.58, 'female'], ['tall', 1.88, 'male']] as const)('the ways a body switched off goes down: %s', (_, stature, sex) => {
  const body = bodyOf(stature, sex)
  const lying = {
    back: pure.limpFaceUp(body, poseOf(body, 'knockout_back', true)), left: pure.limpOnSide(body, poseOf(body, 'knockout_left', true), 'L'),
    right: pure.limpOnSide(body, poseOf(body, 'knockout_right', true), 'R'), prone: pure.limpFaceDown(body, poseOf(body, 'prone_idle', false)),
  }
  const { volume } = pure.ground.groundOf(body)
  const root = body.index.get('pelvis')! * 3
  const chest = body.index.get('thoracic')! * 3
  const head = body.index.get('head')! * 3
  const rolls = NUMBERS.map((n) => pure.undeadDropFramesOf(body, pure.undeadStancesOf(body)[0]!, lying, n, PER_SECOND))

  it.each(NUMBERS)('%i: on the floor all the way, in it nowhere, and no part of it jumps', (n) => {
    const { frames, duration } = rolls[n]!
    const drop = pure.UNDEAD_DROPS[n]!
    let fastest = 0
    frames.forEach((frame, k) => {
      expect(Math.abs(pure.ground.lowestOf(volume, frame))).toBeLessThan(0.002)
      const was = frames[k - 1]
      if (!was) return
      const gone = drop.alongAt((k / (frames.length - 1)) * duration) - drop.alongAt(((k - 1) / (frames.length - 1)) * duration)
      for (let at = 0; at < frame.position.length; at += 3) {
        fastest = Math.max(fastest, PER_SECOND * Math.hypot(frame.position[at]! - was.position[at]!, frame.position[at + 1]! - was.position[at + 1]!, frame.position[at + 2]! - was.position[at + 2]! + gone))
      }
    })
    expect(fastest).toBeLessThan(9)
  })

  it.each(NUMBERS)('%i: ends flat, its trunk as low as one that lies on that side', (n) => {
    const last = rolls[n]!.frames.at(-1)!
    const rest = lying[pure.UNDEAD_DROPS[n]!.lies]
    for (const at of [root, chest]) expect(last.position[at + 1]!).toBeLessThan(rest.position[at + 1]! + 0.05)
  })

  it('leaves no two bodies lying alike', () => {
    const ends = rolls.map(({ frames }) => frames.at(-1)!)
    const apart = (a: pure.MixablePose, b: pure.MixablePose): number => {
      let sum = 0
      for (let at = 0; at < a.position.length; at += 3) sum += Math.hypot(a.position[at]! - b.position[at]!, a.position[at + 1]! - b.position[at + 1]!, a.position[at + 2]! - b.position[at + 2]!)
      return sum / (a.position.length / 3)
    }
    ends.forEach((one, n) => ends.slice(n + 1).forEach((other) => expect(apart(one, other)).toBeGreaterThan(0.08)))
    const ways = ends.map((end) => Math.round((Math.atan2(end.position[head]! - end.position[root]!, end.position[head + 2]! - end.position[root + 2]!) * 180) / Math.PI / 20))
    expect(new Set(ways).size).toBeGreaterThan(7)
  })
})
