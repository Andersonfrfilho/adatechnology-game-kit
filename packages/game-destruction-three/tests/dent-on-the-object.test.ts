import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createVfx } from '@adatechnology/game-vfx'
import { createDestructionRenderer } from '../src/renderer'
import { FakeWorld, partState } from './fake-world'
import { physicsOption } from './setup-physics'

/** A book (20 x 15 x 4 cm, its covers on x = ±2 cm) bound to a renderer; its mesh and the vertices it had. */
function book(): { world: FakeWorld; renderer: ReturnType<typeof createDestructionRenderer>; root: THREE.Group; mesh: THREE.Mesh; before: Float32Array } {
  const scene = new THREE.Scene()
  const world = new FakeWorld()
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld(), onSound: () => {}, vfx: createVfx() })
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, 0.15, 4, 10, 8), new THREE.MeshStandardMaterial())
  const root = new THREE.Group()
  root.add(mesh)
  scene.add(root)
  root.updateMatrixWorld(true)
  world.addObject('book', [partState('block', 'wood')], [['block']])
  renderer.bind('book', root, { parts: { block: mesh } })
  const before = new Float32Array((mesh.geometry.getAttribute('position') as THREE.BufferAttribute).array as ArrayLike<number>)
  return { world, renderer, root, mesh, before }
}

/** How far the vertices on the plane x = `x` of the mesh moved, at most, and how far the deepest one went in x. */
function movedOn(mesh: THREE.Mesh, before: Float32Array, x: number): { moved: number; x: number } {
  const after = (mesh.geometry.getAttribute('position') as THREE.BufferAttribute).array
  let moved = 0
  let least = x
  for (let i = 0; i < before.length; i += 3) {
    if (Math.abs(before[i]! - x) > 1e-6) continue
    moved = Math.max(moved, Math.hypot(after[i]! - before[i]!, after[i + 1]! - before[i + 1]!, after[i + 2]! - before[i + 2]!))
    least = Math.min(least, after[i]!)
  }
  return { moved, x: least }
}

describe('a dent on a thick part', () => {
  // A dent pushed in along the struck face's normal every vertex within its reach, the far face too: a dent wider than the book (`dentReach` widens it to reach the
  // corners of a box) pushed the far cover 2 cm out of the book's body, and the drawn book went into the case lying on it.
  it('goes into the struck face and leaves the far face where it is', () => {
    const { world, renderer, mesh, before } = book()
    world.emit({ type: 'dent', object: 'book', part: 'block', worldPoint: [0.02, 0, 0], dent: { point: [0.02, 0, 0], normal: [1, 0, 0], radius: 0.08, depth: 0.012 } })
    renderer.update(0.016)
    expect(movedOn(mesh, before, 0.02).x).toBeLessThan(0.02 - 0.005)
    expect(movedOn(mesh, before, -0.02).moved).toBe(0)
  })
})

describe('a dent made while the object moves', () => {
  // The renderer draws a mark a frame or more after the world made it, and an object that moved meanwhile (a book thrown off a falling bookcase) took it at the world
  // point it no longer stood at: the dent was put where it is on the object when it was made.
  it('is drawn where it was made on the object, not where that point is in the world now', () => {
    const { world, renderer, root, mesh, before } = book()
    world.emit({ type: 'dent', object: 'book', part: 'block', worldPoint: [0.02, 0, 0], dent: { point: [0.02, 0, 0], normal: [1, 0, 0], radius: 0.03, depth: 0.01 } })
    // before the renderer draws it, the book is thrown 30 cm and turned a quarter about its height
    root.position.set(0.3, 0, 0)
    root.rotation.set(0, Math.PI / 2, 0)
    root.updateMatrixWorld(true)
    renderer.update(0.016)
    expect(movedOn(mesh, before, 0.02).x).toBeLessThan(0.02 - 0.005)
  })
})
