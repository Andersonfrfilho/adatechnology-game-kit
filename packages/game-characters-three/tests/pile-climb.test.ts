import { CELL, STATE, createNavGrid } from '@adatechnology/game-crowd'
import { describe, expect, it } from 'vitest'

import { CLIMB_WAYS, createPileClimb } from '../src/runtime/pile-climb'
import type { HordeCrowd } from '../src/runtime/mannequin-horde'

const STEP = 0.48
/** One of them a hand from a high wall, in a cell where the steps stand `pile` m high. */
const standing = (pile: number, own: { state: number; y: number; speed: number }, isClimber = true) => {
  const grid = createNavGrid({ size: 20 })
  grid.fillRect(-3, 1, 3, 1.5, CELL.SOLID, 2.7)
  const cell = grid.cellOf(0.2, 0.8)
  const heights = new Float32Array(grid.n * grid.n)
  heights[cell] = pile
  const one = (value: number) => Float32Array.of(value)
  const store = { capacity: 1, n: 1, type: one(0), state: one(own.state), x: one(0.2), z: one(0.8), y: one(own.y), yaw: one(0), crawl: one(0), renderSpeed: one(own.speed), stepCell: one(own.state === STATE.PILE_STEP ? cell : -1) }
  const climb = createPileClimb({ store, grid, pile: heights, numbers: { pileStep: STEP }, pack: { types: [{ traits: isClimber ? { scales: {} } : {} }] } } as unknown as HordeCrowd)
  return CLIMB_WAYS[climb.wayOf(0, -1, 1 / 60)] ?? null
}

describe('what a body of the pile at a wall does', () => {
  it('is folded under the others at the bottom, and reaches up the wall on top', () => {
    expect(standing(STEP * 3, { state: STATE.PILE_STEP, y: 0, speed: 0 })).toBe('crushed')
    expect(standing(STEP * 3, { state: STATE.PILE_STEP, y: STEP * 2, speed: 0 })).toBe('reaches')
  })

  it('goes over the backs of the others on all fours, and claws at the wall where it stops', () => {
    expect(standing(STEP * 2, { state: STATE.CHASE, y: STEP, speed: 1.5 })).toBe('scrambles')
    expect(standing(0, { state: STATE.CHASE, y: 0, speed: 0 })).toBe('reaches')
  })

  it('is none of it for one that runs on the floor, nor for a kind that does not climb', () => {
    expect(standing(0, { state: STATE.CHASE, y: 0, speed: 3 })).toBe(null)
    expect(standing(STEP * 2, { state: STATE.CHASE, y: STEP, speed: 1.5 }, false)).toBe(null)
  })
})
