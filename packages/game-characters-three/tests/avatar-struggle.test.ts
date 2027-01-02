import { describe, expect, it } from 'vitest'
import { skeleton as pure } from '@adatechnology/game-characters'

import type { MannequinAvatar } from '../src/avatar/mannequin-avatar'
import { createAvatarStruggle } from '../src/test-area/avatar-struggle'

type Action = NonNullable<Parameters<MannequinAvatar['setAction']>[0]>

/** A person held by one that bites works at it with one hand and then the other, and lets go once it is over: every joint it names exists. */
describe('the struggle of a person held', () => {
  const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1 }))
  let action: Action | null = null
  const struggle = createAvatarStruggle({ skeleton, setAction: (next: Action | null) => void (action = next) } as Parameters<typeof createAvatarStruggle>[0])
  const pose = new Float64Array(skeleton.poseSize)
  const elbow = (side: 'L' | 'R'): number => pose[pure.poseSlot(skeleton, `elbow${side}`, 'flexion')]!
  const run = (seconds: number, each?: () => void): void => {
    for (let t = 0; t < seconds && action; t += 1 / 60) {
      action(pose, 1 / 60)
      each?.()
    }
  }
  it('pushes with each hand by turns', () => {
    let apart = 0
    let other = 0
    run(3, () => {
      apart = Math.max(apart, elbow('L') - elbow('R'))
      other = Math.max(other, elbow('R') - elbow('L'))
    })
    expect(apart).toBeGreaterThan(20)
    expect(other).toBeGreaterThan(20)
  })
  it('pushes from rest to rest, never at a jerk', () => {
    const [elbows, steps]: [number[], number[]] = [[], []]
    run(3, () => elbows.push(elbow('L')))
    elbows.forEach((now, k) => k > 0 && steps.push(now - elbows[k - 1]!))
    expect(Math.max(...steps.slice(1).map((step, k) => Math.abs(step - steps[k]!)))).toBeLessThan(2)
  })
  it('hands the body back when it is over', () => {
    struggle.end()
    run(1)
    expect(action).toBeNull()
  })
  it('is dragged to how a pack has it, its arms no longer its own', () => {
    const [two, three] = [2, 3].map((count) => pure.packPoseOf(skeleton, count)) as [Float64Array, Float64Array]
    const held = createAvatarStruggle({ skeleton, setAction: (next: Action | null) => void (action = next) } as Parameters<typeof createAvatarStruggle>[0], { pose: two, side: 'L', isPinned: true })
    run(1)
    const slot = pure.poseSlot(skeleton, 'thoracic', 'flexion')
    expect(pose[slot]).toBeCloseTo(two[slot]!, 5)
    held.to(three)
    let most = 0
    let last = pose[slot]!
    run(1, () => {
      most = Math.max(most, Math.abs(pose[slot]! - last))
      last = pose[slot]!
    })
    expect(last).toBeCloseTo(three[slot]!, 5)
    // it goes over to it, it does not jump
    expect(most).toBeLessThan(1)
    expect(elbow('L')).toBeCloseTo(three[pure.poseSlot(skeleton, 'elbowL', 'flexion')]!, 5)
    expect(action!(pose, 1 / 60).takesArms).toBe(true)
  })
})

describe('held from behind', () => {
  const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1 }))
  const at = (pose: Float64Array, joint: string): readonly number[] => {
    const posed = pure.createPosedSkeleton(skeleton)
    pure.poseSkeleton(skeleton, pose, posed, true)
    return [0, 1, 2].map((n) => posed.position[skeleton.index.get(joint)! * 3 + n]!)
  }
  for (const side of ['L', 'R'] as const) {
    it(`the ${side} elbow goes back past the body, never at a jump, and is there when it is said to land`, () => {
      let action: Action | null = null
      const hold = pure.biteHoldOf(skeleton, skeleton, 'nape', side)
      const struggle = createAvatarStruggle({ skeleton, setAction: (next: Action | null) => void (action = next) } as Parameters<typeof createAvatarStruggle>[0], { pose: hold.victim, side, isBehind: true })
      const pose = pure.createPose(skeleton)
      for (let n = 0; n < 40; n++) action!(pose, 1 / 60)
      let before = at(pose, `elbow${side}`)
      const limits = pure.limitsOf(skeleton)
      const lands = struggle.breakBack(side)
      let farthest = Infinity
      let landed = Infinity
      let jumped = 0
      for (let time = 1 / 60; time <= lands + 0.15; time += 1 / 60) {
        action!(pose, 1 / 60)
        for (let slot = 0; slot < pose.length; slot++) {
          expect(pose[slot]!).toBeLessThanOrEqual(limits.max[slot]! + 1e-6)
          expect(pose[slot]!).toBeGreaterThanOrEqual(limits.min[slot]! - 1e-6)
        }
        const now = at(pose, `elbow${side}`)
        jumped = Math.max(jumped, Math.hypot(...now.map((one, n) => one - before[n]!)))
        before = now
        const behind = now[2]! - at(pose, 'thoracic')[2]!
        farthest = Math.min(farthest, behind)
        if (Math.abs(time - lands) < 0.01) landed = behind
      }
      expect(landed).toBeLessThan(-0.2)
      expect(landed - farthest).toBeLessThan(0.05)
      // an elbow thrown hard: some 10 m/s at the most
      expect(jumped).toBeLessThan(0.17)
    })
  }
})
