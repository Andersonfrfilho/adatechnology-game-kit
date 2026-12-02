import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { FragmentSystem } from '../src/fragments'
import type { FragmentSystemOptions } from '../src/fragments'

const STEP = 1 / 60
const G = 9.8

/**
 * A chip on the floor comes to rest: its spin about the line from its foot to its centre (`restOn`'s twist) is held by what it rests on as the rest of its turn is, and the turn
 * that lays it down from a face it would not stand on is not taken off again. A chip of a nightstand lying on its face kept the level share of that twist and rocked on its face
 * for good; held whole, the turn that laid a chip down was taken off each step after it had moved its centre, and the chip slid on at 1 m/s for good (broken-catalogue-settles).
 */
describe('a chip on the floor', () => {
  const run = (rotation: THREE.Quaternion, spin: [number, number, number], lift: number) => {
    const scene = new THREE.Scene()
    const system = new FragmentSystem(THREE, { scene, gravity: G, groundAt: () => 0, life: 0 } as unknown as FragmentSystemOptions)
    const look = system.materialFor('wood_soft', 0xb08a5a, false)
    const chip = system.spawn({
      id: 'chip', shape: 'chunk', center: [0, lift, 0], rotation: [rotation.x, rotation.y, rotation.z, rotation.w], velocity: [0.3, 0, 0.1], angularVelocity: spin,
      size: [0.04, 0.028, 0.022], material: 'wood_soft', mass: 0.01,
    } as never, look, 'home', 100) as THREE.Mesh
    for (let t = 0; t < 4; t += STEP) system.update(STEP)
    const at = chip.position.clone()
    const turned = chip.quaternion.clone()
    for (let t = 0; t < 1; t += STEP) system.update(STEP)
    return { moved: chip.position.distanceTo(at), turned: chip.quaternion.angleTo(turned), far: Math.hypot(chip.position.x, chip.position.z) }
  }

  it('lying on its face with a spin that has a level share: still a second later, near where it landed', () => {
    const { moved, turned, far } = run(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.4), [8, 6, -5], 0.011)
    expect(moved).toBeLessThan(0.001)
    expect(turned).toBeLessThan(0.01)
    expect(far).toBeLessThan(0.5)
  })

  it('standing on its end: laid down, then still, never sliding off', () => {
    const { moved, turned, far } = run(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2 - 0.02), [0, 2, 0], 0.021)
    expect(moved).toBeLessThan(0.001)
    expect(turned).toBeLessThan(0.01)
    expect(far).toBeLessThan(0.5)
  })
})
