import { skeleton as pure } from '@adatechnology/game-characters'
import { describe, expect, it } from 'vitest'

import { createAvatarVaults, tuckArm } from '../src/avatar/avatar-vault'

const body = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1 }))
const WALL = { height: 0.95, depth: 0.2 }

describe('over a low wall with something in a hand', () => {
  it('that hand stays off the wall and by the chest, the other bears on it as it did', () => {
    const vault = createAvatarVaults(body)(WALL)!
    const { from, to } = vault.span(vault.front)
    const pose = pure.createPose(body)
    const posed = pure.createPosedSkeleton(body)
    const at = (joint: string): readonly number[] => [0, 1, 2].map((n) => posed.position[body.index.get(joint)! * 3 + n]!)
    let isBorne = false
    for (let time = from; time < to; time += 0.05) {
      vault.sample(time, pose)
      pure.poseSkeleton(body, pose, posed, false)
      const [left, right] = [at('wristL'), at('wristR')]
      const wasOn = Math.abs(right[1]! - WALL.height) < 0.12
      tuckArm(body, pose, 'R', 1)
      pure.poseSkeleton(body, pose, posed, false)
      expect(Math.hypot(...at('wristL').map((one, n) => one - left[n]!))).toBeLessThan(1e-9)
      const chest = at('thoracic')
      expect(Math.hypot(...at('wristR').map((one, n) => one - chest[n]!))).toBeLessThan(0.42)
      if (!wasOn) continue
      isBorne = true
      expect(at('wristR')[1]! - WALL.height).toBeGreaterThan(0.05)
    }
    expect(isBorne).toBe(true)
  })
})
