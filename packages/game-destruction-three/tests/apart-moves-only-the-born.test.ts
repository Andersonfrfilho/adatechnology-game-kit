import * as THREE from 'three'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import { describe, expect, it } from 'vitest'

import { PieceSystem } from '../src/pieces'

/**
 * A piece born inside another (a splinter of a shelf made inside a book, debris let go in a pile) is put apart from it by the kit (`PieceSystem.apartDeep`). The
 * kit put both apart, and the one that stood there already was moved by it into whatever stood beside it: a book riding a falling bookcase was moved 4 cm into the
 * side of the case. Only what was born in the overlap is moved.
 */
describe('a piece born inside another is put apart from it', () => {
  it('the piece that stood there already is not moved by it', async () => {
    const engine = await createJoltEngine()
    const world = engine.createWorld({ fixedStep: 1 / 120, velocityIterations: 20, sleepAfter: 0.5, sleepSpeed: 0.08 })
    const system = new PieceSystem(THREE, { groundAt: () => 0, gravity: 9.81, onHardLanding: () => undefined, scene: new THREE.Scene(), physics: world })
    const bookRoot = new THREE.Object3D()
    bookRoot.position.set(0, 0.075, 0)
    const book = system.create('book', bookRoot, [0.1, 0.075, 0.02], new THREE.Vector3(), 0.6)
    system.update(1 / 60)
    expect(book.sleeping).toBe(false)
    const before = bookRoot.position.x
    // a splinter made 3 cm into the book's side, as heavy as the book
    const splinterRoot = new THREE.Object3D()
    splinterRoot.position.set(0.12, 0.075, 0)
    system.create('splinter', splinterRoot, [0.05, 0.05, 0.02], new THREE.Vector3(), 0.6)
    for (let i = 0; i < 30; i++) system.update(1 / 60)
    // the splinter was moved out of the book, and the book stayed where it stood (it was moved 7 mm the other way)
    expect(Math.abs(bookRoot.position.x - before)).toBeLessThan(0.001)
    expect(splinterRoot.position.x).toBeGreaterThan(0.13)
    world.dispose()
  })
})
