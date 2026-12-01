import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { FragmentSystem } from '../src/fragments'
import type { FragmentSystemOptions } from '../src/fragments'

/**
 * A wardrobe's side broken by a blow along the floor: its scraps fly off together, and a chip of 15 cm thrown at 3 m/s across the others was stood on the top of each
 * one whose middle it passed over, 20 cm up in a step and 30 cm in all, with nothing under any of them (`property-break`, case 13 of seed 20261128 once the wardrobe's
 * boards give by their frame). The rule that stands a piece on another whose middle is under it is for two that come down one on the other; one that is come to across,
 * both still on their first way through the air, is met by its side.
 */
describe('debris still in the air holds nothing that comes across it', () => {
  it('a chip thrown across four boards falling beside one another goes on falling: it is never stood on the top of one', () => {
    const scene = new THREE.Scene()
    const system = new FragmentSystem(THREE, { scene, gravity: 9.8, groundAt: () => 0, life: 0 } as unknown as FragmentSystemOptions)
    const look = system.materialFor('wood', 0x8a6a4a, false)
    // four boards half a metre long leaning 60 degrees, their middles 1 m up and their tops over 1.2 m, let go in the air
    for (let i = 0; i < 4; i++) {
      system.spawn({ id: `board${i}`, shape: 'slab', center: [0.15 + i * 0.15, 1, 0], rotation: [0, 0, 0.5, Math.sqrt(0.75)], velocity: [0, 0, 0], angularVelocity: [0, 0, 0], size: [0.5, 0.02, 0.3], material: 'wood', mass: 1.5 } as never, look, 'home', 30)
    }
    // the chip, flat, its bottom just over their middles, thrown across them
    system.spawn({ id: 'chip', shape: 'chunk', center: [0.85, 1.05, 0], rotation: [0, 0, 0, 1], velocity: [-3, 0, 0], angularVelocity: [0, 0, 0], size: [0.15, 0.02, 0.16], material: 'wood', mass: 0.2 } as never, look, 'home', 30)
    const chip = scene.children.filter((node) => node.name === 'fragment').at(-1)!
    let top = chip.position.y
    let last = chip.position.y
    let rose = 0
    for (let frame = 0; frame < 20; frame++) {
      system.update(1 / 60)
      rose = Math.max(rose, chip.position.y - last)
      last = chip.position.y
      top = Math.max(top, chip.position.y)
    }
    // it crossed them all
    expect(chip.position.x).toBeLessThan(0.1)
    // thrown level, it only falls: no step takes it up, and it is never above where it was thrown from
    expect(rose).toBeLessThan(1e-3)
    expect(top).toBeLessThan(1.06)
  })
})
