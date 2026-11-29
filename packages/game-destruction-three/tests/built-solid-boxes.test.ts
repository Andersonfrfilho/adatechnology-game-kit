import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import type { SeamWorld } from '@adatechnology/game-physics'

import { createDestructionRenderer } from '../src/renderer'
import { FakeWorld, partState } from './fake-world'
import { physicsOption } from './setup-physics'

/**
 * Two tiled walls of a shower stall drawn as one mesh (the mesh api merges what touches): the back wall and the left wall, an L of boards 3 cm thick round a stall
 * 0.9 m across. The mesh says what it was built from (`userData.solids`, spec 019).
 */
const stall = () => {
  const scene = new THREE.Scene()
  const world = new FakeWorld()
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption() as SeamWorld, scene, world: world.asWorld() })
  const back = new THREE.BoxGeometry(0.9, 2, 0.03).translate(0, 1, -0.435)
  const left = new THREE.BoxGeometry(0.03, 2, 0.87).translate(-0.435, 1, 0.015)
  const geometry = new THREE.BufferGeometry()
  const positions = [...back.getAttribute('position').array, ...left.getAttribute('position').array]
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  const mesh = new THREE.Mesh(geometry)
  mesh.userData.solids = [
    { kind: 'box', center: [0, 1, -0.435], half: [0.45, 1, 0.015], rotation: [0, 0, 0, 1] },
    { kind: 'box', center: [-0.435, 1, 0.015], half: [0.015, 1, 0.435], rotation: [0, 0, 0, 1] },
  ]
  const root = new THREE.Group()
  root.add(mesh)
  root.position.set(0, 0, -2)
  scene.add(root)
  root.updateMatrixWorld(true)
  world.addObject('stall', [partState('walls', 'ceramic', { mass: 60 })])
  renderer.bind('stall', root, { parts: { walls: mesh } })
  return renderer
}

describe('what a fixed mesh that says its solids stands as', () => {
  it('is the boards it was built from, never the box of the air between them: a body stands inside the L', () => {
    const renderer = stall()
    renderer.update(1 / 60)
    // the middle of the stall is clear; against the back wall it is not
    expect(renderer.solidsNear(0, -2, 0.3)).toEqual([])
    expect(renderer.solidsNear(0, -2.3, 0.3).length).toBeGreaterThan(0)
    expect(renderer.shownBoxes('stall').length).toBe(2)
  })
})
