import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createDestruction } from '@adatechnology/game-destruction'
import type { DestructibleSpec } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '../src/renderer'
import { physicsOption } from './setup-physics'

const wallSpec = (): DestructibleSpec => ({
  name: 'wall',
  fixed: true,
  parts: [{ id: 'wall', material: 'brick', shape: { kind: 'box', size: [4, 2.5, 0.15] }, position: [0, 1.25, 0], anchored: true }],
})

/** A wall drawn by its own mesh, as `wallPiece` draws it; `takeOver` does what the breach of a house wall does once a brick is out (`floorplan-three` breach). */
const build = () => {
  const world = createDestruction({ seed: 5 })
  world.add(wallSpec(), { id: 'wall' })
  const scene = new THREE.Scene()
  const root = new THREE.Group()
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(4, 2.5, 0.15), new THREE.MeshStandardMaterial())
  mesh.position.y = 1.25
  root.add(mesh)
  scene.add(root)
  root.updateMatrixWorld(true)
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world, eventBudgetMs: Infinity })
  renderer.bind('wall', root, { parts: { wall: mesh } })
  const takeOver = () => {
    const position = mesh.geometry.getAttribute('position') as THREE.BufferAttribute
    const array = position.array as Float32Array
    mesh.userData._p0 = array.slice()
    mesh.userData.collapsedRanges = [[0, position.count]]
    for (let i = 3; i < array.length; i++) array[i] = array[i % 3]!
    position.needsUpdate = true
  }
  const shoot = (x: number) => world.shoot([x, 1.2, 5], [0, 0, -1], 1800, 9, 'test').filter((h) => h.object === 'wall').length
  return { shoot, takeOver }
}

describe('a round on a part another drawing took over', () => {
  it('still meets the wall: the breach draws it again with its gaps, so the collapsed plain mesh is not where the wall is', () => {
    const { shoot, takeOver } = build()
    expect(shoot(-1)).toBe(1)
    takeOver()
    expect(shoot(1)).toBe(1)
  })
})
