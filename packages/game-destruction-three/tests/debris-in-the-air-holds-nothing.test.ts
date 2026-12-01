import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { FragmentSystem } from '../src/fragments'
import type { Fragment } from '@adatechnology/game-destruction'

/**
 * A wardrobe's side broken by a blow along the floor: its scraps fly off together, and a chip of 15 cm thrown at 3 m/s across the others was stood on the top of each
 * one whose middle it passed over, 20 cm up in a step and 30 cm in all, with nothing under any of them (`property-break`, case 13 of seed 20261128 once the wardrobe's
 * boards give by their frame). A fragment is lifted only onto a piece it was already over (#719): one it comes to sideways is the side of it. These cases hold both
 * sides of that rule on debris that is all still in the air.
 */
const STEP = 1 / 60
const FLAT: [number, number, number, number] = [0, 0, 0, 1]

function stage(): { system: FragmentSystem; throwIn: (fragment: Pick<Fragment, 'id' | 'shape' | 'center' | 'size' | 'mass'> & Partial<Fragment>) => THREE.Mesh; run: (frames: number, each?: () => void) => void } {
  const scene = new THREE.Scene()
  const system = new FragmentSystem(THREE, { scene, gravity: 9.8, groundAt: () => 0, life: 0, max: 30 })
  const look = system.materialFor('wood', 0x8a6a4a, false)
  const throwIn = (fragment: Pick<Fragment, 'id' | 'shape' | 'center' | 'size' | 'mass'> & Partial<Fragment>): THREE.Mesh => {
    const mesh = system.spawn({ rotation: FLAT, velocity: [0, 0, 0], angularVelocity: [0, 0, 0], material: 'wood', part: 'side', ...fragment }, look, 'home', 30)
    if (!mesh) throw new Error(`${fragment.id} was not made`)
    return mesh
  }
  const run = (frames: number, each?: () => void): void => {
    for (let frame = 0; frame < frames; frame++) {
      system.update(STEP)
      each?.()
    }
  }
  return { system, throwIn, run }
}

describe('debris still in the air holds nothing that comes across it', () => {
  it('a chip thrown at four boards falling beside one another meets the side of the first: it is never stood on the top of one', () => {
    const { throwIn, run } = stage()
    // four boards half a metre long leaning 60 degrees, their middles 1 m up and their tops over 1.2 m, let go in the air
    for (let i = 0; i < 4; i++) throwIn({ id: `board${i}`, shape: 'slab', center: [0.15 + i * 0.15, 1, 0], rotation: [0, 0, 0.5, Math.sqrt(0.75)], size: [0.5, 0.02, 0.3], mass: 1.5 })
    // the chip, flat, its bottom just over their middles, thrown across them
    const chip = throwIn({ id: 'chip', shape: 'chunk', center: [0.85, 1.05, 0], velocity: [-3, 0, 0], size: [0.15, 0.02, 0.16], mass: 0.2 })
    let top = chip.position.y
    let last = chip.position.y
    let rose = 0
    run(20, () => {
      rose = Math.max(rose, chip.position.y - last)
      last = chip.position.y
      top = Math.max(top, chip.position.y)
    })
    // it met the side of the first board (the nearest stands from x 0.48 to 0.72) and did not go through it
    expect(chip.position.x).toBeGreaterThan(0.6)
    // thrown level, it only falls: no step takes it up, and it is never above where it was thrown from
    expect(rose).toBeLessThan(1e-3)
    expect(top).toBeLessThan(1.06)
  })
})

describe('debris that comes down on other debris ends on it, not in it', () => {
  it('a chip dropped on a board lying on the floor comes to rest on its top', () => {
    const { throwIn, run } = stage()
    const board = throwIn({ id: 'board', shape: 'slab', center: [0, 0.05, 0], size: [0.5, 0.1, 0.3], mass: 6 })
    run(30)
    const chip = throwIn({ id: 'chip', shape: 'chunk', center: [0, 0.6, 0], size: [0.15, 0.02, 0.16], mass: 0.2 })
    run(120)
    const boardTop = new THREE.Box3().setFromObject(board).max.y
    const chipBottom = new THREE.Box3().setFromObject(chip).min.y
    expect(boardTop).toBeGreaterThan(0.09)
    expect(chipBottom).toBeGreaterThan(boardTop - 2e-3)
    expect(chipBottom).toBeLessThan(boardTop + 0.01)
  })

  it('two let go one over the other, both in the air, land one on the other: the upper closes on the lower straight down', () => {
    const { throwIn, run } = stage()
    const lower = throwIn({ id: 'lower', shape: 'slab', center: [0, 0.6, 0], size: [0.5, 0.1, 0.3], mass: 6 })
    // thrown down after it, 2 m/s faster
    const upper = throwIn({ id: 'upper', shape: 'chunk', center: [0, 0.9, 0], velocity: [0, -2, 0], size: [0.15, 0.04, 0.16], mass: 0.4 })
    let sunk = 0
    run(120, () => {
      sunk = Math.max(sunk, new THREE.Box3().setFromObject(lower).max.y - new THREE.Box3().setFromObject(upper).min.y)
    })
    const lowerTop = new THREE.Box3().setFromObject(lower).max.y
    const upperBottom = new THREE.Box3().setFromObject(upper).min.y
    expect(upperBottom).toBeGreaterThan(lowerTop - 2e-3)
    expect(upperBottom).toBeLessThan(lowerTop + 0.01)
    // and it was never inside it on the way
    expect(sunk).toBeLessThan(0.02)
  })
})
