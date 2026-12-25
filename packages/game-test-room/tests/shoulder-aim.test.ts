import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { THIRD_PERSON_DEFAULTS, shoulderAimed, thirdPersonPose } from '../src/avatar'
import { createShotBlock } from '../src/shot-block'

const STANDING = { x: 0, z: 0, feet: 0, yaw: 0, pitch: 0, crouch: false }
const nothing = (): null => null

describe('the shoulder view of an aimed weapon', () => {
  it('comes in close over the same shoulder and goes back out', () => {
    for (const side of [0.9, -0.9]) {
      const wide = { ...THIRD_PERSON_DEFAULTS, side }, into = { ...wide }
      const far = thirdPersonPose(STANDING, shoulderAimed(wide, 0, into), nothing)
      const near = thirdPersonPose(STANDING, shoulderAimed(wide, 1, into), nothing)
      expect(far.position[2]).toBeCloseTo(3.8, 1)
      expect(near.position[2]).toBeLessThan(1.4)
      expect(Math.sign(near.position[0])).toBe(Math.sign(side))
      expect(Math.abs(near.position[0])).toBeGreaterThan(0.35)
      expect(near.direction).toEqual(far.direction)
      expect(wide.back).toBe(3.8)
    }
  })

  it('keeps off a wall beside the left shoulder as it does beside the right', () => {
    const wallAt = (sign: number) => (origin: readonly number[], direction: readonly number[], max: number) => (direction[0]! * sign > 0.99 && 0.6 - origin[0]! * sign < max ? 0.6 - origin[0]! * sign : null)
    const right = thirdPersonPose(STANDING, { ...THIRD_PERSON_DEFAULTS, side: 0.9 }, wallAt(1))
    const left = thirdPersonPose(STANDING, { ...THIRD_PERSON_DEFAULTS, side: -0.9 }, wallAt(-1))
    expect(right.position[0]).toBeLessThan(0.6)
    expect(left.position[0]).toBeCloseTo(-right.position[0], 6)
  })
})

describe('what stops a shot before the crosshair', () => {
  const eye = new THREE.Vector3(0, 1.7, 0)
  const camera = new THREE.PerspectiveCamera(60, 1.5, 0.05, 100)
  camera.position.set(0.5, 1.75, 1.3)
  camera.updateMatrixWorld(true)
  const blockOf = (distance: number | null) => createShotBlock({ THREE, target: () => [0.5, 1.75, -10], ray: () => (distance === null ? null : { distance }) })(eye, camera)

  it('is marked where the shot would hit, beside the crosshair', () => {
    const at = blockOf(2)!
    expect(at.x).toBeLessThan(0.47)
    expect(at.x).toBeGreaterThan(0)
    expect(at.y).toBeCloseTo(0.5, 1)
  })
  it('is not marked when the shot gets there', () => {
    expect(blockOf(null)).toBeNull()
    expect(blockOf(9.9)).toBeNull()
  })
})
