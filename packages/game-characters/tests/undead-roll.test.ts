import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

const bodyOf = (stature: number, sex: 'male' | 'female', build: number): pure.Skeleton => pure.buildSkeleton(pure.bodyMeasuresOf({ stature, sex, age: 30, build }))
const poseOf = (skeleton: pure.Skeleton, id: string, isLast: boolean): pure.MixablePose => {
  const clip = pure.ground.groundAnimationsOf(skeleton).find((one) => one.id === id)!
  // at its very end the clip is at its beginning again
  const at = isLast ? clip.duration - 1e-6 : 0
  const posed = pure.createPosedSkeleton(skeleton)
  const pose = pure.createPose(skeleton)
  pure.samplePose(pure.compileSequence(skeleton, clip), at, pose)
  pure.poseSkeleton(skeleton, pose, posed, false)
  pure.ground.placeGroundFrame(pure.ground.groundOf(skeleton).volume, clip, at, posed)
  return pure.mixablePoseOf(skeleton, posed)
}
const SIDES = ['back', 'left', 'right', 'front', 'hurled'] as const
const PER_SECOND = 30

describe.each([['average', 1.76, 'male', 1], ['short', 1.58, 'female', 1], ['tall', 1.88, 'male', 1]] as const)('the roll of a hard fall: %s', (_, stature, sex, build) => {
  const body = bodyOf(stature, sex, build)
  const lying = {
    back: pure.limpFaceUp(body, poseOf(body, 'knockout_back', true)), left: pure.limpOnSide(body, poseOf(body, 'knockout_left', true), 'L'),
    right: pure.limpOnSide(body, poseOf(body, 'knockout_right', true), 'R'), prone: pure.limpFaceDown(body, poseOf(body, 'prone_idle', false)),
  }
  const { volume } = pure.ground.groundOf(body)
  it.each(SIDES)('from its %s it is on the floor all the way, in it nowhere, and no part of it jumps', (side) => {
    const roll = pure.UNDEAD_ROLLS[side]
    const { frames, duration } = pure.undeadRollFramesOf(body, pure.undeadStancesOf(body)[0]!, lying, side, PER_SECOND)
    expect(duration).toBe(roll.seconds)
    const root = body.index.get('pelvis')! * 3
    const goneAt = (k: number): number => roll.ahead * roll.alongAt((k / (frames.length - 1)) * duration)
    let fastest = 0
    frames.forEach((frame, k) => {
      const low = pure.ground.lowestOf(volume, frame)
      expect(low).toBeGreaterThan(-0.002)
      // only the one hurled leaves the floor, and it is back on it when it lands
      if (side !== 'hurled' || (k / (frames.length - 1)) * duration > roll.down) expect(low).toBeLessThan(0.002)
      expect(Math.hypot(frame.position[root]!, frame.position[root + 2]!)).toBeLessThan(1e-6)
      const was = frames[k - 1]
      if (!was) return
      for (let at = 0; at < frame.position.length; at += 3) fastest = Math.max(fastest, PER_SECOND * Math.hypot(frame.position[at]! - was.position[at]!, frame.position[at + 1]! - was.position[at + 1]!, frame.position[at + 2]! + goneAt(k) - was.position[at + 2]! - goneAt(k - 1)))
    })
    expect(fastest).toBeLessThan(12)
  })
  it.each(SIDES)('from its %s it ends as the crowd says it lies', (side) => {
    const roll = pure.UNDEAD_ROLLS[side]
    const last = pure.undeadRollFramesOf(body, pure.undeadStancesOf(body)[0]!, lying, side, PER_SECOND).frames.at(-1)!
    const end = lying[roll.lies]
    const [head, root] = [body.index.get('head')! * 3, body.index.get('pelvis')! * 3]
    const [x, z] = [end.position[head]! - end.position[root]!, end.position[head + 2]! - end.position[root + 2]!]
    const [c, s] = [Math.cos(roll.turn), Math.sin(roll.turn)]
    expect(last.position[head]).toBeCloseTo(c * x + s * z, 2)
    expect(last.position[head + 2]).toBeCloseTo(c * z - s * x, 2)
    expect(last.position[head + 1]).toBeCloseTo(end.position[head + 1]!, 1)
  })
})
