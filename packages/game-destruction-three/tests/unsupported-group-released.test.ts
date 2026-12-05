import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { markKitOrigin } from '@adatechnology/game-contracts'
import { createDestruction } from '@adatechnology/game-destruction'
import type { DestructibleSpec } from '@adatechnology/game-destruction'

import { createDestructionRenderer } from '../src/renderer'
import { physicsOption } from './setup-physics'

const DT = 1 / 60

/** A mirror on a wall: a plywood back screwed to it, the glass and a frame bar clipped to the back. */
const mirrorSpec = (): DestructibleSpec => ({
  name: 'mirror',
  fixed: true,
  parts: [
    { id: 'back', material: 'plywood', shape: { kind: 'box', size: [0.6, 0.9, 0.02] }, position: [0, 1.35, -0.01], mass: 1, anchored: true },
    { id: 'glass', material: 'glass', shape: { kind: 'box', size: [0.56, 0.86, 0.006] }, position: [0, 1.35, 0.002], mass: 2 },
    { id: 'frame', material: 'steel', shape: { kind: 'box', size: [0.6, 0.02, 0.02] }, position: [0, 1.79, 0.005], mass: 0.4 },
  ],
  joints: [
    { a: 'back', b: 'glass', kind: 'clip' },
    { a: 'back', b: 'frame', kind: 'clip' },
    { a: 'glass', b: 'frame', kind: 'glue' },
  ],
})

// the wall mirror: the back board breaks and what is left (glass and frame, joined to each other) hangs from nothing. The room says aloud a group the engine had to be told
// about by its own check after the break (`brokenChecked` with `released`): the engine lets it go by itself as the break reaches it
describe('what a break leaves with no support is let go by the engine itself', () => {
  it('the frame and glass of a mirror whose back broke are a piece in the same update, and the break check had nothing to release', () => {
    const world = createDestruction({ seed: 5 })
    world.add(mirrorSpec(), { id: 'mirror' })
    const scene = new THREE.Scene()
    const root = markKitOrigin(new THREE.Group(), { owner: 'test', kind: 'furniture', id: 'mirror' })
    const mesh = (size: [number, number, number], at: [number, number, number]): THREE.Mesh => {
      const one = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial())
      one.position.set(...at)
      root.add(one)
      return one
    }
    const parts = { back: mesh([0.6, 0.9, 0.02], [0, 1.35, -0.01]), glass: mesh([0.56, 0.86, 0.006], [0, 1.35, 0.002]), frame: mesh([0.6, 0.02, 0.02], [0, 1.79, 0.005]) }
    scene.add(root)
    root.updateMatrixWorld(true)
    const checked: Array<readonly [string, boolean]> = []
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world, onBrokenChecked: (id, released) => checked.push([id, released]) })
    renderer.bind('mirror', root, { parts })
    for (let i = 0; i < 30; i++) {
      world.update(DT)
      renderer.update(DT)
    }
    expect(renderer.piece('mirror')).toBeNull()
    // the whole break lands inside one frame, as a shot or a blast gives it
    for (let blow = 0; blow < 60 && world.part('mirror', 'back')?.status !== 'broken'; blow++) {
      world.hitPart('mirror', 'back', { type: 'blunt', point: [0, 1.35, -0.01], direction: [0, 0, 1], energy: 1500, radius: 0.05, caliber: 9, source: 'test' })
    }
    expect(world.part('mirror', 'back')?.status).toBe('broken')
    world.update(DT)
    renderer.update(DT)
    expect(world.fixedInPlace('mirror')).toBe(false)
    expect(renderer.piece('mirror')).not.toBeNull()
    expect(checked.length).toBeGreaterThan(0)
    expect(checked.every(([, released]) => !released)).toBe(true)
  })
})
