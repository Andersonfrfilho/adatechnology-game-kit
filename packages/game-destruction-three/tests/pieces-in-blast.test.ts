import * as THREE from 'three'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import { createBlastQuery } from '@adatechnology/game-physics'
import type { PhysicsWorld } from '@adatechnology/game-physics'
import { describe, expect, it } from 'vitest'

import { PieceSystem } from '../src/pieces'

const POINT: [number, number, number] = [0, 0.3, 0]
const RADIUS = 6

/** A ground and a wall (layer static), pieces at the given x, the last of them still with no body. */
const scene = async (): Promise<{ world: PhysicsWorld; system: PieceSystem }> => {
  const world = (await createJoltEngine()).createWorld({ fixedStep: 1 / 120, velocityIterations: 20, sleepAfter: 0.5, sleepSpeed: 0.08 })
  world.createBody({ shape: { kind: 'box', half: [50, 0.5, 50] }, motion: 'static', position: [0, -0.5, 0], user: 0 })
  world.createBody({ shape: { kind: 'box', half: [0.1, 1.5, 3] }, motion: 'static', position: [3, 1.5, 0], user: 0 })
  const system = new PieceSystem(THREE, { groundAt: () => 0, gravity: 9.81, onHardLanding: () => undefined, scene: new THREE.Scene(), physics: world })
  const at = [1, 2, 5, 9, 20]
  at.forEach((x, i) => {
    const root = new THREE.Object3D()
    root.position.set(x, 0.1, i % 2 ? 1 : -1)
    const piece = system.create(`piece-${i}`, root, [0.1, 0.1, 0.1], new THREE.Vector3(), 1)
    piece.sleeping = true
  })
  system.update(0.05)
  return { world, system }
}

describe('piecesInBlast', () => {
  it('finds the pieces the whole overlap of the blast found (every body of the fan, ground and walls too), in the order of the list', async () => {
    const { world, system } = await scene()
    const query = createBlastQuery(world)
    const ran = query.run({ origin: POINT, radius: RADIUS })
    const bodies = new Set<number>(Array.from(ran.bodies.slice(0, ran.bodyCount)))
    // the pieces as the whole overlap saw them
    const expected = system.list.filter((piece) => {
      const engine = (system as unknown as { engine: { hasBody(p: unknown): boolean; pieceOfBody(b: number): unknown } }).engine
      return !engine.hasBody(piece) || [...bodies].some((b) => engine.pieceOfBody(b) === piece)
    })
    const found = system.piecesInBlast(query, POINT, RADIUS)
    expect(found).toEqual(expected)
    // the pieces within the radius are in, the ones at x = 9 and x = 20 are not
    expect(found.map((piece) => piece.objectId)).toEqual(['piece-0', 'piece-1', 'piece-2'])
    world.dispose()
  })
})
