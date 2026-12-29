import { describe, expect, it } from 'vitest'
import { skeleton as pure } from '@adatechnology/game-characters'
import type { AvatarActionSource } from '../src/avatar/mannequin-avatar'
import { createAvatarSickness } from '../src/test-area/avatar-sickness'

const TIMES = { feverSeconds: 30, deliriumSeconds: 70, deathSeconds: 120 }
const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1 }))

describe('the sickness of a person bitten in a limb', () => {
  const bed = (id: string) => {
    let source: AvatarActionSource | null = null
    const sickness = createAvatarSickness({ skeleton, locomotion: { id, rate: 1 } as never, setAction: (next) => void (source = next) }, { site: 'leg', side: 'L' }, TIMES)
    return { sickness, step: (pose: Float64Array, dt: number) => source!(pose, dt), isOn: () => source !== null }
  }
  it('comes over it slowly, bends it more and more, and never jumps, not even put forward', () => {
    const { sickness, step, isOn } = bed('idle')
    const pose = pure.createPose(skeleton)
    const chest = pure.poseSlot(skeleton, 'thoracic', 'flexion')
    const was = pure.createPose(skeleton)
    const { min, max } = pure.limitsOf(skeleton)
    const bent: number[] = []
    let worst = 0
    for (let frame = 0; frame < 60 * 40; frame++) {
      const seconds = frame / 60
      sickness.at(seconds < 20 ? seconds : 20 + (seconds - 20) * 12)
      const { weight } = step(pose, 1 / 60)
      if (frame === 0) expect(weight).toBeLessThan(0.05)
      else for (let k = 6; k < pose.length; k++) worst = Math.max(worst, Math.abs(pose[k]! - was[k]!))
      for (let k = 6; k < pose.length; k++) if (max[k]! > min[k]!) expect(pose[k]! >= min[k]! - 1e-9 && pose[k]! <= max[k]! + 1e-9).toBe(true)
      was.set(pose)
      if (frame === 60 * 8 || frame === 60 * 24) bent.push(pose[chest]!)
    }
    expect(bent[1]!).toBeGreaterThan(bent[0]!)
    expect(worst).toBeLessThan(6)
    sickness.end()
    expect(isOn()).toBe(false)
  })
  it('lets a walking body walk', () => {
    const { step } = bed('walk')
    const pose = pure.createPose(skeleton)
    let weight = 0
    for (let frame = 0; frame < 240; frame++) weight = step(pose, 1 / 60).weight
    expect(weight).toBeLessThan(0.4)
  })
})
