import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createDestruction } from '@adatechnology/game-destruction'

import { createDestructionRenderer } from '../src/renderer'
import { physicsOption } from './setup-physics'

describe('what a host hangs on a part and marks as no part is drawn, never bound', () => {
  it('a wire fixed on a post (destructionIgnore) neither joins the post nor makes the piece it comes off with as long as itself', () => {
    const world = createDestruction({ seed: 1 })
    const scene = new THREE.Scene()
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world, eventBudgetMs: Infinity })
    world.add({ name: 'post', parts: [{ id: 'post', material: 'wood_soft', shape: { kind: 'box', size: [0.1, 1, 0.1] }, position: [0, 0.5, 0], mass: 4 }] }, { id: 'post', position: [0, 0, 0] })
    const root = new THREE.Group()
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1, 0.1))
    post.position.set(0, 0.5, 0)
    // a wire from the head of the post 8 m away, drawn as a child of the post's mesh
    const wire = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 8))
    wire.position.set(0, 0.5, 4)
    wire.userData.destructionIgnore = true
    post.add(wire)
    root.add(post)
    scene.add(root)
    root.updateMatrixWorld(true)
    renderer.bind('post', root, { parts: { post } })
    const piece = renderer.makePiece('post')
    expect(piece.halfExtents[2], 'the piece is as deep as the post, not as the wire').toBeLessThan(0.1)
    expect(renderer.shownBoxes('post').every((box) => box[5]! - box[2]! < 0.2)).toBe(true)
    renderer.dispose()
  })
})
