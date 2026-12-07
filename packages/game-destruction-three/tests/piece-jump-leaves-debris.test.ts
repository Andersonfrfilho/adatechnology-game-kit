import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import type { BodyId, SeamWorld } from '@adatechnology/game-physics'

import { createDestructionRenderer } from '../src/renderer'
import { FakeWorld, partState } from './fake-world'
import { physicsOption } from './setup-physics'

// A loose piece the engine's net puts back over the ground (it went under it) jumps there: what lay on it is not thrown with it. A crown put back 6.8 m up flung the
// splinters on it 9 km (property-break, fruit_tree, 2026-12-07).

const STEP = 1 / 60
const BOARD: readonly [number, number, number] = [1.2, 0.1, 1.2]
const SUNK = -3
const IDENTITY: readonly [number, number, number, number] = [0, 0, 0, 1]

type SplinterOnABoard = { renderer: ReturnType<typeof createDestructionRenderer>; board: THREE.Group; physics: SeamWorld; splinterY: () => number }

/** A board lying on the ground, a splinter lying on the board; the stand-in world's rays meet the board's top over it. */
const splinterOnABoard = (): SplinterOnABoard => {
  const scene = new THREE.Scene()
  const world = new FakeWorld()
  const board = new THREE.Group()
  const raycast = (from: readonly number[], direction: readonly number[], length: number): { object: string; part: string; point: number[]; normal: number[]; distance: number } | null => {
    const top = board.position.y + BOARD[1] / 2
    const [x = 0, y = 0, z = 0] = from
    if (direction[1] !== -1 || Math.abs(x - board.position.x) > BOARD[0] / 2 || Math.abs(z - board.position.z) > BOARD[2] / 2 || y < top || y - top > length) return null
    return { object: 'board', part: 'body', point: [x, top, z], normal: [0, 1, 0], distance: y - top }
  }
  const raycastInto = (from: readonly number[], direction: readonly number[], length: number, out: object): boolean => {
    const hit = raycast(from, direction, length)
    if (hit) Object.assign(out, hit)
    return hit !== null
  }
  Object.assign(world, { raycast, raycastInto })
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
  world.addObject('shelf', [partState('top', 'wood_hard', { mass: 5 })])
  const splinter = { id: 'splinter', part: 'top', material: 'wood_hard', shape: 'splinter', center: [0.1, 0.2, 0], size: [0.06, 0.012, 0.02], rotation: [0, 0, 0, 1], velocity: [0, 0, 0], angularVelocity: [0, 0, 0], mass: 0.01 }
  world.emit({ type: 'fracture', object: 'shelf', part: 'top', point: [0.1, 0.2, 0], style: 'splinter', fragments: [splinter] } as never)
  const splinterY = (): number => {
    let y = Number.NaN
    scene.traverse((node) => {
      if (node.name === 'fragment') y = node.position.y
    })
    return y
  }
  return { renderer, board, physics, splinterY }
}

/** The board's body: the one moving body round where it lies (the ground and the static world weigh nothing finite). */
const boardBody = (physics: SeamWorld, board: THREE.Group): BodyId => {
  const found: BodyId[] = []
  physics.overlapSphere([board.position.x, board.position.y, board.position.z], 0.2, found)
  const body = found.find((id) => Number.isFinite(physics.massOf(id)))
  if (body === undefined) throw new Error('no body under the board')
  return body
}

describe('a loose piece that the net puts back over the ground leaves the debris on it', () => {
  it('a splinter lying on a board is not thrown up when the board is put back from under the ground', () => {
    const { renderer, board, physics, splinterY } = splinterOnABoard()
    for (let t = 0; t < 2; t += STEP) renderer.update(STEP)
    const resting = splinterY()
    // lying on the board's top (0.1 m)
    expect(resting).toBeGreaterThan(0.09)
    expect(resting).toBeLessThan(0.13)
    // the board goes under the ground in one step (what a fast fall through a thin ground does): the net puts it back over the ground
    // awake first (a piece falls through awake, its root drawn as it moves): asleep, its root keeps the matrix it fell asleep with until it wakes
    const body = boardBody(physics, board)
    physics.wake(body)
    renderer.update(STEP)
    physics.setPose(body, [0, SUNK, 0], IDENTITY, true)
    let highest = -Infinity
    for (let t = 0; t < 2; t += STEP) {
      renderer.update(STEP)
      highest = Math.max(highest, splinterY())
    }
    // the net did put it back: the board is back on the ground, lying (the move the splinter must not take)
    expect(board.position.y, 'the board is back on the ground').toBeGreaterThan(BOARD[1] / 2 - 0.02)
    expect(board.position.y, 'the board is back on the ground').toBeLessThan(BOARD[1] / 2 + 0.02)
    expect(highest - resting, 'the splinter is not thrown up with the board').toBeLessThan(0.02)
  })
})
