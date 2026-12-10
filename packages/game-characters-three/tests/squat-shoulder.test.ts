import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { squatShoulder } from '@adatechnology/game-contracts'

import { createPlayerAvatar } from '../src'

// The squat the body draws is the one the reach plans with (`BODY_SQUAT` of game-contracts, `planReach` of game-player): the shoulder goes where `squatShoulder` says, so the
// hand sent to a low point gets there; and the feet stay on the floor (the shins lean back over flat shoes).

describe('the squat of a hand reaching low', () => {
  it('puts the shoulder where the plan says, at every depth, the feet on the floor', () => {
    const avatar = createPlayerAvatar(THREE)
    const shoulder = avatar.rig.arms[1]!.g as unknown as THREE.Object3D
    const legs = avatar.rig.legs.map((leg) => leg.g as unknown as THREE.Object3D)
    const pose = (squat: number) => {
      for (let k = 0; k < 240; k++) avatar.update(1 / 60, { squat })
      avatar.root.updateMatrixWorld(true)
      let sole = Infinity
      for (const leg of legs) sole = Math.min(sole, new THREE.Box3().setFromObject(leg).min.y)
      return { shoulder: shoulder.getWorldPosition(new THREE.Vector3()), sole }
    }
    const standing = pose(0)
    for (const depth of [0.25, 0.5, 0.75, 0.9]) {
      const { shoulder: at, sole } = pose(depth)
      const [down, forward] = squatShoulder(depth)
      expect(standing.shoulder.y - at.y, `down at ${depth}`).toBeCloseTo(down, 1)
      expect(Math.abs(standing.shoulder.y - at.y - down), `down at ${depth}`).toBeLessThan(0.02)
      expect(Math.abs(at.z - standing.shoulder.z - forward), `forward at ${depth}`).toBeLessThan(0.02)
      expect(sole, `the feet on the floor at ${depth}`).toBeGreaterThan(standing.sole - 0.03)
    }
  })
})
