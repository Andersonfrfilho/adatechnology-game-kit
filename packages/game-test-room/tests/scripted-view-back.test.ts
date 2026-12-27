/**
 * A scripted first-person view goes with the body's eyes through a blow and comes back after it: it arrives, at the very point asked, and stays. What only came nearer each frame moved
 * the camera for good, and whatever is worked out ahead for the view as it is (a blow's decision) was worked out again every frame.
 */
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import type { RoomAvatar } from '../src/avatar'
import { createEyePlacement } from '../src/eye-placement'

const DT = 1 / 60

describe('a scripted view after a blow', () => {
  it('is back at the point asked, to the bit, within a second', () => {
    const root = new THREE.Group()
    const moved = new THREE.Vector3()
    let striking = false
    const avatar = {
      root,
      eye: (out = new THREE.Vector3()) => out.set(0, 1.7, 0).add(moved),
      striking: () => striking,
    } as unknown as RoomAvatar
    const camera = new THREE.Object3D()
    const player = { x: 0, z: 0, walkIntent: [0, 0] as [number, number], turns: 0, look: () => {}, moveBy: () => {} }
    const view = createEyePlacement({ THREE, player, avatar: () => avatar, rayWorld: () => null, camera, firstPerson: () => true })
    view.lookAt([0, 1.7, 0], [0, 1.7, -5])
    view.placeEye(true, DT)

    striking = true
    moved.set(0.12, -0.05, -0.2)
    view.placeEye(true, DT)
    expect(camera.position.toArray()).toEqual([0.12, 1.65, -0.2].map((value) => expect.closeTo(value, 9)))

    striking = false
    moved.set(0, 0, 0)
    view.placeEye(true, DT)
    expect(camera.position.x, 'it comes back over frames, not in one').toBeGreaterThan(0.05)
    for (let frame = 0; frame < 60; frame++) view.placeEye(true, DT)
    expect(camera.position.toArray()).toEqual([0, 1.7, 0])
  })
})
