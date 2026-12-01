import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createStepToward } from '../src/step-toward'
import type { Player } from '../src/player'

/** A body on the floor that a wall at z = `wall` stops (a counter in front of it). */
function body(wall: number): { player: Player; camera: THREE.PerspectiveCamera } {
  const camera = new THREE.PerspectiveCamera()
  const state = { x: 0, z: 1.5, yaw: 0, pitch: 0 }
  camera.position.set(0, 1.6, state.z)
  const player = {
    get x() {
      return state.x
    },
    get z() {
      return state.z
    },
    get yaw() {
      return state.yaw
    },
    get pitch() {
      return state.pitch
    },
    moveBy(dx: number, dz: number) {
      state.x += dx
      state.z = Math.max(wall, state.z + dz)
      camera.position.set(state.x, 1.6, state.z)
    },
    setPose(_eye: readonly [number, number, number], yaw: number, pitch: number) {
      state.yaw = yaw
      state.pitch = pitch
    },
  } as unknown as Player
  return { player, camera }
}

describe('the body steps up to what a use reaches for', () => {
  it('walks toward the point and stops where the counter stops it, looking down at the point', () => {
    const { player, camera } = body(0.5)
    const step = createStepToward({ player, camera })
    let done = false
    for (let t = 0; t < 3 && !done; t += 1 / 60) done = step([0, 0.95, 0], 1 / 60)
    expect(done).toBe(true)
    expect(player.z).toBeCloseTo(0.5, 3)
    expect(player.pitch).toBeLessThan(-0.5)
  })

  it('stops short of the point itself when nothing is in the way: the hand is over it', () => {
    const { player, camera } = body(-5)
    const step = createStepToward({ player, camera })
    for (let t = 0; t < 3; t += 1 / 60) if (step([0, 0.95, 0], 1 / 60)) break
    expect(player.z).toBeCloseTo(0.3, 2)
  })
})
