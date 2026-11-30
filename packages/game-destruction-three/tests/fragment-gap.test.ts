import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { FragmentSystem } from '../src/fragments'
import type { FragmentSystemOptions } from '../src/fragments'

// A sheet of a book between two boards 3 cm apart (the back of the bookcase and a book standing against it): it meets one face and is put out of it by its reach,
// 8 cm along that face's normal. Put there whole it went through the other board (the room's bookcase test, a sheet through `wood_2`): it stays in the gap.

const FRONT = 1
const BACK = 0.97
const sweep: FragmentSystemOptions['sweep'] = (from, direction, distance) => {
  if (direction[0] > 0 && from[0] < FRONT) {
    const t = (FRONT - from[0]) / direction[0]
    return t > distance ? null : { point: [FRONT, from[1] + direction[1] * t, from[2] + direction[2] * t], normal: [-1, 0, 0] }
  }
  if (direction[0] < 0 && from[0] > BACK) {
    const t = (BACK - from[0]) / direction[0]
    return t > distance ? null : { point: [BACK, from[1] + direction[1] * t, from[2] + direction[2] * t], normal: [1, 0, 0] }
  }
  return null
}

describe('a fragment put out of a face it met', () => {
  it('never goes through what stands on that side within its reach: in a gap narrower than itself it stays in the gap', () => {
    const scene = new THREE.Scene()
    const system = new FragmentSystem(THREE, { scene, gravity: 9.8, groundAt: () => 0, life: 0, sweep } as unknown as FragmentSystemOptions)
    const look = system.materialFor('paper', 0xf0ece0, false)
    // a sheet 16 cm long, its length along x, moving at the front board
    const sheet = { id: 'sheet', shape: 'slab', center: [0.985, 1, 0], rotation: [0, 0, 0, 1], velocity: [2, 0, 0], angularVelocity: [0, 0, 0], size: [0.16, 0.004, 0.1], material: 'paper', mass: 0.005 }
    system.spawn(sheet as never, look, 'home', 30)
    const at = new THREE.Vector3()
    for (let frame = 0; frame < 3; frame++) {
      system.update(1 / 60)
      scene.traverse((node) => {
        if ((node as THREE.Mesh).isMesh && node.name === 'fragment') at.copy(node.position)
      })
      expect(at.x).toBeGreaterThan(BACK)
      expect(at.x).toBeLessThan(FRONT)
    }
  })
})
