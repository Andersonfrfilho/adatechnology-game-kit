import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import type { SeamWorld } from '@adatechnology/game-physics'

import { createDestructionRenderer } from '../src/renderer'
import { FakeWorld, partState } from './fake-world'
import { physicsOption } from './setup-physics'

type Statics = { bodies: Map<string, { held: Map<string, { solid: { half: number[]; center: number[] } }> }> }

/** A wall 4 m long drawn by a mesh of its own, as the wall of the houses is (`wallPiece`). */
const stage = () => {
  const scene = new THREE.Scene()
  const world = new FakeWorld()
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption() as SeamWorld, scene, world: world.asWorld() })
  const statics = (): Statics => (renderer as unknown as { pieceSys: { engine: { statics: Statics } } }).pieceSys.engine.statics
  world.addObject('wall', [partState('wall', 'brick', { mass: 900 })])
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(4, 2.5, 0.15))
  mesh.position.y = 1.25
  const root = new THREE.Group()
  root.add(mesh)
  scene.add(root)
  root.updateMatrixWorld(true)
  renderer.bind('wall', root, { parts: { wall: mesh } })
  const run = (seconds: number): void => {
    for (let t = 0; t < seconds; t += 1 / 60) renderer.update(1 / 60)
  }
  const held = () => [...(statics().bodies.get('wall')?.held.values() ?? [])].map((h) => h.solid)
  /** What the breach of a house wall does: the plain wall collapses to a point and the boxes of what stands (here the wall with a gap in the middle) are listed for its range. */
  const takeOver = (solids: ReadonlyArray<{ center: [number, number, number]; half: [number, number, number] }>) => {
    const position = mesh.geometry.getAttribute('position') as THREE.BufferAttribute
    const array = position.array as Float32Array
    mesh.userData._p0 = array.slice()
    mesh.userData.collapsedRanges = [[0, position.count]]
    for (let i = 3; i < array.length; i++) array[i] = array[i % 3]!
    position.needsUpdate = true
    mesh.userData.drawnSolids = [{ v0: 0, v1: position.count, solids: solids.map((s) => ({ ...s, rotation: [0, 0, 0, 1], kind: 'box' })) }]
    mesh.userData.drawnSolidsVersion = 1
    world.emit({ type: 'chip', object: 'wall', part: 'wall', center: [0, 1.25, 0], size: [0.2, 0.2, 0.15], rotation: [0, 0, 0, 1], fragments: [] } as never)
  }
  return { run, held, takeOver }
}

describe('a wall another drawing took over (the breach of a house wall) still has its body in the engine', () => {
  it('is the boxes that drawing says stand, not nothing: a body thrown at the wall after one shot no longer goes through it', () => {
    const { run, held, takeOver } = stage()
    run(0.5)
    expect(held().length).toBe(1)
    // the wall with a gap 20 cm wide in its middle: the two halves either side of it
    takeOver([{ center: [-1.05, 0, 0], half: [0.95, 1.25, 0.075] }, { center: [1.05, 0, 0], half: [0.95, 1.25, 0.075] }])
    run(0.5)
    const solids = held()
    expect(solids.length).toBe(2)
    expect(solids.map((s) => Math.round(s.center[0]! * 100)).sort((a, b) => a - b)).toEqual([-105, 105])
    expect(solids.every((s) => Math.abs(s.center[1]! - 1.25) < 1e-6 && Math.abs(s.half[0]! - 0.95) < 1e-6)).toBe(true)
  })
})
