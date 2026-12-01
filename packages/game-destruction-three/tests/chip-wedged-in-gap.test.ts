import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { FragmentSystem } from '../src/fragments'
import type { FragmentSystemOptions } from '../src/fragments'

const STEP = 1 / 60
/** The two sides of the gap (m, x): 3.9 cm apart, as between two broken boards of a shelf (10 to 40 cm up), the right one leaning a little (its face turned 10° up). */
const LEFT = 0.118
const RIGHT = 0.157

/**
 * A chip caught between two sides closer than it is wide touches both: it is wedged there and held by the two. Put out of one face by its reach, it was in the other, put
 * out of that one into the first, every step, falling and never down: in the air for good (broken-catalogue-settles, the shelf unit).
 */
describe('a chip caught between two sides closer than it is wide', () => {
  it('is wedged there, not thrown from one to the other: it comes down and lies still', () => {
    const scene = new THREE.Scene()
    const sweep = (from: readonly [number, number, number], d: readonly [number, number, number], distance: number) => {
      const side = d[0] < 0 ? LEFT : d[0] > 0 ? RIGHT : null
      if (side === null) return null
      const t = (side - from[0]) / d[0]
      const y = from[1] + d[1] * t
      // the boards stand from 10 to 40 cm up
      if (t < 0 || t > distance || y < 0.1 || y > 0.4) return null
      return { point: [side, from[1] + d[1] * t, from[2] + d[2] * t], normal: d[0] < 0 ? [1, 0, 0] : [-0.985, 0.172, 0] }
    }
    const system = new FragmentSystem(THREE, { scene, gravity: 9.8, groundAt: () => 0, sweep, life: 0 } as unknown as FragmentSystemOptions)
    const look = system.materialFor('wood_soft', 0xb08a5a, false)
    // 5.7 x 3 x 6.3 cm, between the two at 20 cm, going toward one of them
    const chip = system.spawn({
      id: 'chip', shape: 'chunk', center: [0.137, 0.2, 0], rotation: [0, 0, 0, 1], velocity: [-0.1, -0.4, 0], angularVelocity: [0, 0, 0],
      size: [0.057, 0.03, 0.063], material: 'wood_soft', mass: 0.03,
    } as never, look, 'home', 100) as THREE.Mesh
    for (let t = 0; t < 3; t += STEP) system.update(STEP)
    const at = chip.position.clone()
    for (let t = 0; t < 1; t += STEP) system.update(STEP)
    expect(chip.position.distanceTo(at)).toBeLessThan(0.001)
  })
})
