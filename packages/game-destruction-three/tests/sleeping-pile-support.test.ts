import * as THREE from 'three'
import { afterEach, describe, expect, it } from 'vitest'

import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import type { PhysicsWorld } from '@adatechnology/game-physics'
import { PieceSystem } from '../src/pieces'

/**
 * A book lying on a board at 40 degrees, steeper than its friction (0.3) holds, held there by a chock that grips the board. Held, the pile sleeps and is left asleep
 * (waking the book woke it over and over); the chock gone, the book wakes and comes down (§12: nothing stays on a support that is no longer there).
 */
const ANGLE = (40 * Math.PI) / 180
const UP_X = Math.cos(ANGLE)
const UP_Y = Math.sin(ANGLE)

const engine = await createJoltEngine()
const worlds: PhysicsWorld[] = []
afterEach(() => {
  for (const world of worlds.splice(0)) world.dispose()
})

const pileOnSlope = () => {
  const world = engine.createWorld({ fixedStep: 1 / 120, velocityIterations: 20, sleepSpeed: 0.08 })
  worlds.push(world)
  const system = new PieceSystem(THREE, { groundAt: () => 0, gravity: 9.81, onHardLanding: () => undefined, scene: new THREE.Scene(), physics: world })
  /** A point of the board's frame: `u` up the slope, `n` out of its face. */
  const at = (u: number, n: number): [number, number] => [u * UP_X - n * UP_Y, 1.2 + u * UP_Y + n * UP_X]
  const put = (id: string, u: number, n: number, half: [number, number, number], mass: number, friction: number) => {
    const root = new THREE.Object3D()
    const [x, y] = at(u, n)
    root.position.set(x, y, 0)
    root.rotation.z = ANGLE
    const body = system.create(id, root, half, new THREE.Vector3(), mass)
    body.friction = { static: friction, dynamic: friction * 0.9 }
    return { root, body }
  }
  const board = put('board', 0, 0, [1, 0.05, 0.5], 60, 2)
  // the board is held between three fixed blocks, under it and at both ends
  for (const [u, n, alongHalf, outHalf] of [[0, -0.1501, 1, 0.1], [-1.1001, 0, 0.1, 0.05], [1.1001, 0, 0.1, 0.05]] as const) {
    const [x, y] = at(u, n)
    world.createBody({ shape: { kind: 'box', half: [alongHalf, outHalf, 0.5], convexRadius: 0 }, motion: 'static', position: [x, y, 0], rotation: [0, 0, Math.sin(ANGLE / 2), Math.cos(ANGLE / 2)], user: 0 })
  }
  const chock = put('chock', -0.6, 0.1505, [0.1, 0.1, 0.2], 40, 3)
  const book = put('book', -0.28, 0.0705, [0.2, 0.02, 0.15], 1, 0.08)
  const run = (seconds: number, each?: () => void): void => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      system.update(1 / 60)
      each?.()
    }
  }
  // settled, then taken at a moment the three sleep at once: a pile woken over and over sleeps only for moments at a time
  run(8)
  const asleep = (): boolean => board.body.sleeping && chock.body.sleeping && book.body.sleeping
  for (let t = 0; t < 2 && !asleep(); t += 1 / 60) system.update(1 / 60)
  expect(asleep(), 'the pile is asleep on the slope').toBe(true)
  return { system, chock, book, run }
}

describe('a sleeping pile on a slope its friction does not hold', () => {
  it('held by its chock, is not woken again', () => {
    const { book, run } = pileOnSlope()
    const before = book.root.position.clone()
    let wakes = 0
    let asleep = true
    run(4, () => {
      if (asleep && !book.body.sleeping) wakes++
      asleep = book.body.sleeping
    })
    expect(wakes).toBe(0)
    expect(book.root.position.distanceTo(before)).toBeLessThan(0.01)
  })

  const gone: Array<[string, (pile: ReturnType<typeof pileOnSlope>) => void]> = [
    ['removed', ({ system }) => system.remove('chock')],
    ['taken in the hand', ({ chock }) => {
      chock.body.held = true
      chock.root.position.x -= 5
    }],
    ['pushed off', ({ chock }) => {
      chock.body.sleeping = false
      chock.body.velocity[2] = 6
      chock.body.velocity[1] = 2
    }],
  ]
  for (const [how, take] of gone) {
    it(`the chock ${how}, the book wakes and comes down off the board`, () => {
      const pile = pileOnSlope()
      const before = pile.book.root.position.clone()
      take(pile)
      pile.run(4)
      expect(before.x - pile.book.root.position.x).toBeGreaterThan(1)
      // it lies on the ground, not in the air
      expect(new THREE.Box3().setFromCenterAndSize(pile.book.root.position, new THREE.Vector3()).min.y).toBeLessThan(0.25)
    })
  }
})
