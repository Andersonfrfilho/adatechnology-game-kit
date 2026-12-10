import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { IDLE_UPDATES } from '../src/engine-ground-follow'
import { createDestructionRenderer } from '../src/renderer'
import { FakeWorld, partState } from './fake-world'
import { physicsOption } from './setup-physics'

const DT = 1 / 60

// cleanup-check frame-cost: `room.clear()` left the ground its pieces claimed to be swept IDLE_UPDATES later with `overlapShape`, inside the window of the next item
describe('renderer.clear() gives back the ground the pieces claimed', () => {
  it('a tile laid through a piece is gone after clear(), and nothing is asked of the engine about it afterwards', () => {
    const scene = new THREE.Scene()
    const world = new FakeWorld()
    const physics = physicsOption()
    let queries = 0
    const overlapShape = physics.overlapShape.bind(physics)
    physics.overlapShape = (...args: Parameters<typeof overlapShape>) => {
      queries++
      return overlapShape(...args)
    }
    const renderer = createDestructionRenderer(THREE, { physics, scene, world: world.asWorld() })
    world.addObject('crate', [partState('body', 'wood', { mass: 2 })])
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.3), new THREE.MeshLambertMaterial())
    const root = new THREE.Group()
    root.add(mesh)
    root.position.set(0, 0.1, 0)
    scene.add(root)
    root.updateMatrixWorld(true)
    renderer.bind('crate', root, { parts: { body: mesh } })
    renderer.makePiece('crate')
    for (let i = 0; i < 60; i++) renderer.update(DT)
    expect(renderer.groundTileAt(0, 0).kind).not.toBe('none')

    renderer.unbind('crate')
    renderer.clear()
    expect(renderer.groundTileAt(0, 0).kind).toBe('none')
    queries = 0
    for (let i = 0; i < IDLE_UPDATES + 30; i++) renderer.update(DT)
    expect(queries).toBe(0)
  })
})
