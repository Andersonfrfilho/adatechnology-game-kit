import { describe, expect, it } from 'vitest'
import { createDestruction } from '../src'

/**
 * A round crosses a solid part along the ray inside it, not its nominal thickness: edge-on into a board (along its depth) it meets the whole depth. In the old
 * code a 96 J arrow went 0.28 m through a shelf board edge-on, charged only the board's 18 mm, and came out with 80 J.
 */
const ARROW = { energy: 96, caliber: 7, penetration: { steel: 0.5, concrete: 5, brick: 15, wood: 100 } }
const board = (): ReturnType<typeof createDestruction> => {
  const world = createDestruction()
  world.add({ parts: [{ id: 'board', material: 'wood_soft', shape: { kind: 'box', size: [0.8, 0.018, 0.28] }, position: [0, 1, 0], anchored: true }] })
  return world
}

describe('a round is charged the path it runs inside a solid part', () => {
  it('a 96 J arrow edge-on into a 0.28 m board stops inside it', () => {
    const [hit] = board().shoot([0, 1, 1], [0, 0, -1], ARROW.energy, ARROW.caliber, 'player', { penetration: ARROW.penetration })
    expect(hit?.part).toBe('board')
    expect(hit?.penetrated).toBe(false)
  })

  it('the same arrow square to the board face crosses its 18 mm', () => {
    const [hit] = board().shoot([0, 2, 0], [0, -1, 0], ARROW.energy, ARROW.caliber, 'player', { penetration: ARROW.penetration })
    expect(hit?.penetrated).toBe(true)
  })

  it('a rifle round (2 500 J) edge-on along 0.28 m of soft wood is charged the 0.28 m: it keeps less than it does through the 18 mm', () => {
    const along = board().shoot([0, 1, 1], [0, 0, -1], 2500, 7.62, 'player')[0]!
    const across = board().shoot([0, 2, 0], [0, -1, 0], 2500, 7.62, 'player')[0]!
    expect(across.penetrated).toBe(true)
    expect(along.exitEnergy).toBeLessThan(across.exitEnergy)
  })
})
