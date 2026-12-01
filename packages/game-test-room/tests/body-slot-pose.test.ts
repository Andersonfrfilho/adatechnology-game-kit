import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { bodySlotPose } from '../src/carry-poses'

describe('bodySlotPose', () => {
  it('answers a rotation (a unit quaternion) for a socket on a body whose parts are scaled unevenly and turned', () => {
    // a chest scaled wider than deep, turned, with the socket turned on it: its world matrix is sheared, and the turn read from it must still be a rotation
    const chest = new THREE.Object3D()
    chest.scale.set(1.12, 0.94, 0.86)
    chest.rotation.set(0.3, 0.8, -0.2)
    const socket = new THREE.Object3D()
    socket.rotation.set(-0.7, 0.4, 1.1)
    chest.add(socket)
    const pose = bodySlotPose(socket)!
    expect(Math.hypot(...pose.quaternion)).toBeCloseTo(1, 9)
    // and its forward (+z) is the socket's, as drawn
    const drawn = new THREE.Vector3(0, 0, 1).transformDirection(socket.matrixWorld)
    const answered = new THREE.Vector3(0, 0, 1).applyQuaternion(new THREE.Quaternion(...pose.quaternion))
    expect(answered.angleTo(drawn)).toBeLessThan(0.08)
  })
})
