import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { FragmentSystem } from '../src/fragments'
import type { FragmentSystemOptions } from '../src/fragments'

const STEP = 1 / 60

const chunk = (id: string, center: number[], size: number[], velocity: number[]) => ({
  id, shape: 'slab', center, rotation: [0, 0, 0, 1], velocity, angularVelocity: [0, 0, 0], size, material: 'wood', mass: 0.05,
})

/**
 * A chip that comes sideways to an awake piece of debris standing beside it is at its side, not on it. The pile took the top of an awake piece whose middle was below
 * the chip's bottom as what holds it up, wherever the chip came from: a scrap falling past the awake debris of a broken sofa was set on the top of each piece it met
 * and climbed them top after top, 0.3 to 1.3 m up (property-break, seed 20261128).
 */
describe('a chip thrown sideways against an awake piece standing beside it', () => {
  it('is not set on its top: it meets its side and comes down beside it', () => {
    const scene = new THREE.Scene()
    const system = new FragmentSystem(THREE, { scene, gravity: 9.8, groundAt: () => 0, life: 0 } as unknown as FragmentSystemOptions)
    const look = system.materialFor('wood', 0x8a6a40, false)
    // a post 30 cm high (awake: just made), and a chip 10 cm to its side whose bottom is above the post's middle, thrown at it at 2 m/s
    system.spawn(chunk('post', [0, 0.15, 0], [0.05, 0.3, 0.05], [0, 0, 0]) as never, look, 'home', 100)
    const chip = system.spawn(chunk('chip', [-0.1, 0.2, 0], [0.04, 0.01, 0.04], [2, 0, 0]) as never, look, 'home', 100) as THREE.Mesh
    let highest = chip.position.y
    for (let t = 0; t < 2; t += STEP) {
      system.update(STEP)
      highest = Math.max(highest, chip.position.y)
    }
    // it never went up (nothing threw it up), and it ends on the floor, not on the post's top
    expect(highest).toBeLessThan(0.2 + 0.005)
    expect(chip.position.y).toBeLessThan(0.05)
  })
})
