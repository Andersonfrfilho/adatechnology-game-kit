import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { FragmentSystem } from '../src/fragments'
import type { FragmentSystemOptions } from '../src/fragments'

const STEP = 1 / 60
const LEDGE_TOP = 0.6

/**
 * A splinter thrown upright and sideways along the edge of a ledge (a roof slab, a shelf) has its middle above the ledge's top and its foot below it: the ledge is in its way,
 * not under it. Read as the floor under its middle it set the splinter on the top, half its own length up in one step (property-break, seed 20261128, case 55: a sauna's
 * 1 m strip, 0.33 m above anything its own motion could carry it).
 */
describe('a splinter flung upright against the side of a ledge', () => {
  it('meets the side and falls beside the ledge, never set on its top', () => {
    const scene = new THREE.Scene()
    // a ledge over z < 0 whose top is 0.6 m, the floor elsewhere
    const surfaceAt = (_x: number, _y: number, z: number): number => (z < 0 ? LEDGE_TOP : 0)
    const system = new FragmentSystem(THREE, { scene, gravity: 9.8, groundAt: (_x: number, z: number) => surfaceAt(0, 0, z), surfaceAt, life: 0 } as unknown as FragmentSystemOptions)
    const look = system.materialFor('wood', 0x8a6a40, false)
    // 1 m long, standing, its middle at 0.8 m (foot at 0.3 m, under the ledge's top), thrown along -z at 15 m/s from 0.1 m before the edge
    const splinter = system.spawn({ id: 'splinter', shape: 'slab', center: [0, 0.8, 0.1], rotation: [0, 0, 0, 1], velocity: [0, 0, -15], angularVelocity: [0, 0, 0], size: [0.012, 1, 0.005], material: 'wood', mass: 0.02 } as never, look, 'home', 100) as THREE.Mesh
    let highest = splinter.position.y
    for (let t = 0; t < 2; t += STEP) {
      system.update(STEP)
      highest = Math.max(highest, splinter.position.y)
    }
    expect(highest).toBeLessThan(0.8 + 0.01)
    expect(splinter.position.z).toBeGreaterThan(-0.2)
  })
})
