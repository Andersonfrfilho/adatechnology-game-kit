import * as THREE from 'three'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import { describe, expect, it } from 'vitest'

import { PieceSystem } from '../src/pieces'

const STEP = 1 / 60
const HALF: [number, number, number] = [0.077, 0.025, 0.65]

/**
 * A piece born inside two others a board's width apart has no room along the ground: put apart from one it goes into the other, and the kit pushed it, a little each step,
 * for good, the pose it wrote waking the body in the engine every time (a floor's board born between two that stood in its row, case 158 of property-break). A pair that is not apart in
 * the time its depth needs at `SEPARATE_SPEED` is pinned, and goes to the engine, which lifts the new board out over them: it comes to rest.
 */
describe('a piece born between two it cannot be put apart from by the ground comes to rest', () => {
  it('a board born in the gap between two boards laid side by side sleeps within seconds', async () => {
    const engine = await createJoltEngine()
    const world = engine.createWorld({ fixedStep: 1 / 120, velocityIterations: 20, sleepAfter: 0.5, sleepSpeed: 0.08 })
    const system = new PieceSystem(THREE, { groundAt: () => 0, gravity: 9.81, onHardLanding: () => undefined, scene: new THREE.Scene(), physics: world })
    const board = (id: string, x: number): { root: THREE.Object3D; body: ReturnType<PieceSystem['create']> } => {
      const root = new THREE.Object3D()
      root.position.set(x, HALF[1], 0)
      return { root, body: system.create(id, root, HALF, new THREE.Vector3(), 7.5) }
    }
    const left = board('left', 0)
    const right = board('right', 2 * HALF[0])
    for (let t = 0; t < 2; t += STEP) system.update(STEP)
    // born half way between them: a board's width from neither
    const between = board('between', HALF[0])
    let marked = 0
    for (let t = 0; t < 8; t += STEP) { system.update(STEP); if ((system as unknown as { apartKeys: Set<string> }).apartKeys.size > 0) marked = t }
    // pinned, it is the engine's within the time its depth needs; kept marked it was pushed on for longer
    expect(marked).toBeLessThan(0.4)
    expect(between.body.sleeping).toBe(true)
    expect(left.body.sleeping).toBe(true)
    expect(right.body.sleeping).toBe(true)
    world.dispose()
  })
})
