import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import type { BodyId, SeamWorld } from '@adatechnology/game-physics'

import { createDestructionRenderer } from '../src/renderer'
import { FakeWorld, partState } from './fake-world'
import { physicsOption } from './setup-physics'

// The engine's net puts back over the ground a loose piece that went under it: lying on the ground, as it would have landed, never higher. Put back at the length of its
// diagonal over the ground (a crown 6.8 m up, property-break fruit_tree 2026-12-07), it falls again from there: energy the net made.

const STEP = 1 / 60
const BOARD: readonly [number, number, number] = [1.2, 0.1, 1.2]
const SUNK = -3
const IDENTITY: readonly [number, number, number, number] = [0, 0, 0, 1]

type BoardOnTheGround = { renderer: ReturnType<typeof createDestructionRenderer>; board: THREE.Group; physics: SeamWorld }

/** A board lying on the ground as a loose piece. */
const boardOnTheGround = (): BoardOnTheGround => {
  const scene = new THREE.Scene()
  const world = new FakeWorld()
  const board = new THREE.Group()
  const physics = physicsOption()
  const renderer = createDestructionRenderer(THREE, { physics, scene, world: world.asWorld(), groundAt: () => 0 })
  world.addObject('board', [partState('body', 'wood_hard', { mass: 20 })])
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...BOARD))
  board.add(mesh)
  board.position.set(0, BOARD[1] / 2, 0)
  scene.add(board)
  board.updateMatrixWorld(true)
  renderer.bind('board', board, { parts: { body: mesh } })
  renderer.makePiece('board')
  for (let t = 0; t < 1; t += STEP) renderer.update(STEP)
  return { renderer, board, physics }
}

/** The board's body: the one moving body round where it lies (the ground and the static world weigh nothing finite). */
const boardBody = (physics: SeamWorld, board: THREE.Group): BodyId => {
  const found: BodyId[] = []
  physics.overlapSphere([board.position.x, board.position.y, board.position.z], 0.2, found)
  const body = found.find((id) => Number.isFinite(physics.massOf(id)))
  if (body === undefined) throw new Error('no body under the board')
  return body
}

const HALF_TURN_ON_EDGE: readonly [number, number, number, number] = [0, 0, Math.SQRT1_2, Math.SQRT1_2]

describe('the net under the ground makes no energy', () => {
  // lying flat it reaches down its half thickness; turned on its edge, half its width: never its half diagonal (0.85 m)
  it.each([
    ['lying flat', IDENTITY, BOARD[1] / 2],
    ['turned on its edge', HALF_TURN_ON_EDGE, BOARD[0] / 2],
  ] as const)('a board put back from under the ground %s lies on the ground, no higher than its box reaches down', (_, turn, down) => {
    const { renderer, board, physics } = boardOnTheGround()
    for (let t = 0; t < 2; t += STEP) renderer.update(STEP)
    const body = boardBody(physics, board)
    physics.wake(body)
    renderer.update(STEP)
    physics.setPose(body, [0, SUNK, 0], turn, true)
    let highest = -Infinity
    for (let t = 0; t < 2; t += STEP) {
      renderer.update(STEP)
      highest = Math.max(highest, board.position.y)
    }
    expect(highest, 'put back lying on the ground, not over it').toBeLessThan(down + 0.02)
  })
})
