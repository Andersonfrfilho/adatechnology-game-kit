import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import type { RoomAvatar } from '../src/avatar'
import { createEyePlacement } from '../src/eye-placement'

/** A player whose body holds its eyes at 1.6 m, lower than the 1.7 m a script asks for (the cheek on a stock). */
const placed = () => {
  const camera = new THREE.Object3D()
  const at = { x: 0, z: 0 }
  const player = { get x() { return at.x }, get z() { return at.z }, walkIntent: [0, 0] as const, turns: 0, look: (eye: readonly number[]) => { at.x = eye[0]!; at.z = eye[2]! }, moveBy: (dx: number, dz: number) => { at.x += dx; at.z += dz } }
  const root = new THREE.Object3D()
  const avatar = { root, eye: (out = new THREE.Vector3()) => out.set(at.x, 1.6, at.z) } as unknown as RoomAvatar
  return { camera, eye: createEyePlacement({ THREE, player, avatar: () => avatar, rayWorld: () => null, camera }) }
}

describe('where the eye goes when a script places the player', () => {
  it('a view asked for is kept, and the body below it is out of the picture', () => {
    const { camera, eye } = placed()
    eye.lookAt([2, 1.7, 3], [2, 1.7, 0])
    eye.placeEye(true)
    expect(camera.position.y).toBeCloseTo(1.7)
    expect(eye.inBody()).toBe(true)
  })
  it('a player put in place sees from their own eyes, with their body and what it holds', () => {
    const { camera, eye } = placed()
    eye.lookAt([2, 1.7, 3], [2, 1.7, 0])
    eye.standAt([4, 1.7, 5], [4, 1.7, 0])
    eye.placeEye(true)
    expect(camera.position.toArray()).toEqual([4, 1.6, 5])
    expect(eye.inBody()).toBe(false)
  })
})
