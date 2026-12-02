import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { FragmentSystem } from '../src/fragments'
import type { FragmentSystemOptions } from '../src/fragments'

const STEP = 1 / 60
const G = 9.8

/**
 * A long thin slat that comes down on its end spinning about its own length carries next to no energy in that spin (its inertia about its length is that of a stick 1 cm
 * across), and the floor stops it. The floor took that spin off after the foot's speed was read, so the centre got the speed of a turn about the whole lever instead: a
 * slat of a sauna's bench 1.73 m long left the floor at 60 m/s and went 170 m (property-break, seed 20261128, case 158).
 */
describe('a long slat landing on its end with a spin about its own length', () => {
  it.each([5, 12, 20])('tilted %i° from upright: never faster than its fall over gives, and it lies down near where it landed', (degrees) => {
    const scene = new THREE.Scene()
    const system = new FragmentSystem(THREE, { scene, gravity: G, groundAt: () => 0, life: 0 } as unknown as FragmentSystemOptions)
    const look = system.materialFor('wood_soft', 0xb08a5a, false)
    const tilt = (degrees * Math.PI) / 180
    // its length (local x) turned up toward +y, then tilted toward +x by `tilt`
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2 - tilt)
    const axis = new THREE.Vector3(1, 0, 0).applyQuaternion(q)
    const half = 1.73 / 2
    const spin = axis.clone().multiplyScalar(150)
    const slat = system.spawn({
      id: 'slat', shape: 'slab', center: [0, half * Math.cos(tilt) + 0.02, 0], rotation: [q.x, q.y, q.z, q.w], velocity: [0.5, -1, 0], angularVelocity: [spin.x, spin.y, spin.z],
      size: [1.73, 0.01, 0.01], material: 'wood_soft', mass: 0.008,
    } as never, look, 'home', 100) as THREE.Mesh
    // what it has to spend: its speed, its spin, and its centre coming down from upright to the floor
    const spinEnergy = 0.5 * ((0.005 * 0.005 * 2) / 3) * 150 * 150
    const most = Math.sqrt(2 * (0.5 * (0.5 * 0.5 + 1) + spinEnergy + G * half))
    let fastest = 0
    let last = slat.position.clone()
    for (let t = 0; t < 4; t += STEP) {
      system.update(STEP)
      fastest = Math.max(fastest, slat.position.distanceTo(last) / STEP)
      last = slat.position.clone()
    }
    expect(fastest).toBeLessThan(1.2 * most)
    expect(Math.hypot(slat.position.x, slat.position.z)).toBeLessThan(2 * half)
  })
})
