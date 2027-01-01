import { CELL, STATE, SWARM_PHASE, createNavGrid } from '@adatechnology/game-crowd'
import { describe, expect, it } from 'vitest'

import { CLIMB_WAYS, createPileClimb } from '../src/runtime/pile-climb'
import type { HordeCrowd } from '../src/runtime/horde-crowd'

const STEP = 0.48
/** One of them a hand from a high wall, in a cell where the steps stand `pile` m high. */
const placed = (pile: number, own: { state: number; y: number; speed: number }, isClimber = true, lies = 0) => {
  const grid = createNavGrid({ size: 20 })
  grid.fillRect(-3, 1, 3, 1.5, CELL.SOLID, 2.7)
  const cell = grid.cellOf(0.2, 0.8)
  const heights = new Float32Array(grid.n * grid.n)
  heights[cell] = pile
  const one = (value: number) => Float32Array.of(value)
  const store = { capacity: 1, n: 1, type: one(0), state: one(own.state), x: one(0.2), z: one(0.8), y: one(own.y), yaw: one(0), crawl: one(0), renderSpeed: one(own.speed), stepCell: one(own.state === STATE.PILE_STEP ? cell : -1) }
  const mound = new Float32Array(grid.n * grid.n)
  mound[cell] = lies * 1000
  const climb = createPileClimb({ store, grid, mound, pile: heights, numbers: { pileStep: STEP }, pack: { types: [{ traits: isClimber ? { scales: {} } : {} }] } } as unknown as HordeCrowd)
  return { climb, store }
}
const standing = (...of: Parameters<typeof placed>) => CLIMB_WAYS[placed(...of).climb.wayOf(0, -1, 1 / 60)] ?? null

describe('what a body of the pile at a wall does', () => {
  it('is folded under the others at the bottom, and reaches up the wall on top', () => {
    expect(standing(STEP * 3, { state: STATE.PILE_STEP, y: 0, speed: 0 })).toBe('crushed')
    expect(standing(STEP * 3, { state: STATE.PILE_STEP, y: STEP * 2, speed: 0 })).toBe('reaches')
  })

  it('goes over the backs of the others on all fours, and claws at the wall where it stops', () => {
    expect(standing(STEP * 2, { state: STATE.CHASE, y: STEP, speed: 1.5 })).toBe('scrambles')
    expect(standing(0, { state: STATE.CHASE, y: 0, speed: 0 })).toBe('reaches')
  })

  it('keeps at what it does while its speed goes up and down about a stop', () => {
    const { climb, store } = placed(STEP * 2, { state: STATE.CHASE, y: STEP, speed: 1.5 })
    let [was, changes] = [-1, 0]
    for (let k = 0; k < 180; k++) {
      store.renderSpeed[0] = 0.45 + 0.17 * Math.sin(k * 1.7)
      const way = climb.wayOf(0, was, 1 / 60)
      if (way !== was) changes++
      was = way
    }
    expect(changes).toBeLessThan(4)
  })

  it('stays on all fours from the others onto those that lie there, and does not start on those alone', () => {
    const { climb } = placed(0, { state: STATE.CHASE, y: 0.4, speed: 1.5 }, true, 0.4)
    const scrambles = CLIMB_WAYS.indexOf('scrambles')
    expect(climb.wayOf(0, scrambles, 1 / 60)).toBe(scrambles)
    expect(standing(0, { state: STATE.CHASE, y: 0.4, speed: 1.5 }, true, 0.4)).toBe(null)
  })

  it('keeps on all fours while it still comes down with nothing under it, and gets up where it stays', () => {
    const { climb, store } = placed(0, { state: STATE.CHASE, y: 1.2, speed: 1.5 })
    const scrambles = CLIMB_WAYS.indexOf('scrambles')
    climb.wayOf(0, scrambles, 1 / 60)
    for (let k = 0; k < 40; k++) {
      store.y[0]! -= 0.02
      expect(climb.wayOf(0, scrambles, 1 / 60)).toBe(scrambles)
    }
    let was = scrambles
    for (let k = 0; k < 30; k++) was = climb.wayOf(0, was, 1 / 60)
    expect(was).toBe(-1)
  })

  it('is drawn as high as it stands: on a slab or on the pile, and not twice on those that lie there', () => {
    const on = (y: number, pile: number, lies: number, hasGround: boolean) => placed(pile, { state: STATE.CHASE, y, speed: 1 }, true, lies).climb.standsAt(0, hasGround)
    expect(on(3, 0, 0, false)).toBe(3)
    expect(on(3, 0, 0, true)).toBe(0)
    expect(on(STEP, STEP, 0, true)).toBeCloseTo(STEP)
    expect(on(0.4, 0, 0.4, false)).toBe(0)
  })

  it('is none of it for one that runs on the floor, nor for a kind that does not climb', () => {
    expect(standing(0, { state: STATE.CHASE, y: 0, speed: 3 })).toBe(null)
    expect(standing(STEP * 2, { state: STATE.CHASE, y: STEP, speed: 1.5 }, false)).toBe(null)
  })

  it('goes up a tower hand over hand, holds there in more than one way, and goes over a sill on all fours', () => {
    const grid = createNavGrid({ size: 20 })
    const capacity = 40
    const of = (value: number) => new Float32Array(capacity).fill(value)
    const store = { capacity, n: capacity, type: of(0), state: of(STATE.CHASE), x: of(0), z: of(0), y: of(2), yaw: of(0), crawl: of(0), renderSpeed: of(0), stepCell: of(-1), identity: Uint32Array.from({ length: capacity }, (_, i) => 50 + i * 13) }
    const swarms = { phase: new Uint8Array(capacity).fill(SWARM_PHASE.CLIMBS), carries: of(0) }
    const led = { has: (i: number) => i === 0, over: new Uint8Array(capacity) }
    const climb = createPileClimb({ store, grid, pile: new Float32Array(grid.n * grid.n), numbers: { pileStep: STEP }, swarms, led, pack: { types: [{ traits: { scales: {} } }] } } as unknown as HordeCrowd)
    const ways = () => Array.from({ length: capacity - 1 }, (_, k) => CLIMB_WAYS[climb.wayOf(k + 1, -1, 1)])
    expect(new Set(ways())).toEqual(new Set(['clambers']))
    swarms.phase.fill(SWARM_PHASE.HOLDS)
    expect(new Set(ways())).toEqual(new Set(['clings', 'clutches', 'reaches']))
    swarms.phase[0] = SWARM_PHASE.NONE
    expect(climb.wayOf(0, -1, 1)).toBe(-1)
    expect(climb.standsAt(0, true)).toBe(2)
    led.over[0] = 1
    expect(CLIMB_WAYS[climb.wayOf(0, -1, 1)]).toBe('scrambles')
  })
})
