import { createPhysicsLoop } from '@adatechnology/game-physics'
import type { PhysicsWorld } from '@adatechnology/game-physics'
import { skeleton } from '@adatechnology/game-characters'
import { describe, expect, it, vi } from 'vitest'

import { BALANCE, BALANCE_DEFAULTS, CELL, FALL_SIDE, createAgentBodies, createCrowd, createNavGrid } from '../../src'
import type { Crowd, NavGrid } from '../../src'
import { STEP, packWithBalance, physicsOptions } from './scenes'

/** A body that got up stands where its rise left it, facing the way it faces there: the exits are data (`getUpExits`), the grid has the last word. */
const SIDES = Object.keys(FALL_SIDE) as (keyof typeof FALL_SIDE)[]
const CONTEXT = { bandCentre: [0, 0] as const }

const newCrowd = (grid: NavGrid = createNavGrid({ size: 64 })): Crowd => createCrowd({ pack: packWithBalance(), seed: 4, grid, capacity: 4, flow: { cellsPerStep: 20000, clock: () => 0 }, physics: physicsOptions({ personality: false }) })

/** An agent at `(x, z)` turned `yaw`, in the last step of its rise from `side`. */
const rising = (crowd: Crowd, side: keyof typeof FALL_SIDE, x: number, z: number, yaw: number): number => {
  const i = crowd.spawn(x, z, 0)
  const { store } = crowd
  store.yaw[i] = store.renderYaw[i] = yaw
  store.fallSide[i] = FALL_SIDE[side]
  store.balance[i] = BALANCE.GETTING_UP
  store.balanceTimer[i] = skeleton.knockoutRiseSecondsOf()
  return i
}

describe('an agent that has risen', () => {
  it.each(SIDES)('from the %s: stands at the exit of its rise, turned as it leaves it', (side) => {
    for (const yaw of [0, 1, -2.5]) {
      const crowd = newCrowd()
      const i = rising(crowd, side, 3, -5, yaw)
      crowd.update(STEP, CONTEXT)
      const { store } = crowd
      const exit = BALANCE_DEFAULTS.getUpExits[side]
      expect(store.balance[i]).toBe(BALANCE.STANDING)
      expect(store.x[i]).toBeCloseTo(3 + Math.cos(yaw) * exit.x + Math.sin(yaw) * exit.z, 5)
      expect(store.z[i]).toBeCloseTo(-5 - Math.sin(yaw) * exit.x + Math.cos(yaw) * exit.z, 5)
      expect(store.renderYaw[i]).toBeCloseTo(yaw + exit.turn, 5)
      expect(store.yaw[i]).toBe(store.renderYaw[i])
      crowd.dispose()
    }
  })

  it('never stands inside a solid cell, whichever way it lies beside a wall', () => {
    for (const side of SIDES)
      for (let k = 0; k < 16; k++) {
        const grid = createNavGrid({ size: 64 })
        grid.fillRect(-4, 1, 4, 1.5, CELL.SOLID, 3)
        const crowd = newCrowd(grid)
        const i = rising(crowd, side, 0, 0.9, (k * Math.PI) / 8)
        crowd.update(STEP, CONTEXT)
        expect(crowd.store.balance[i]).toBe(BALANCE.STANDING)
        expect(grid.blocked(crowd.store.x[i]!, crowd.store.z[i]!), `${side} ${k}`).toBe(false)
        expect(crowd.store.z[i]!).toBeLessThan(1)
        crowd.dispose()
      }
  })

  it('is placed there in the engine, not driven there: half a metre in a step would throw what is on the way', () => {
    const crowd = newCrowd()
    const setPose = vi.fn()
    const moveKinematic = vi.fn()
    const world = { createBody: () => 0, removeBody: vi.fn(), has: () => true, setPose, setVelocity: vi.fn(), moveKinematic } as unknown as PhysicsWorld
    let beforeStep: (h: number) => void = () => undefined
    const loop = { world, add: (system: { beforeStep(h: number): void }) => ((beforeStep = system.beforeStep), () => undefined) } as unknown as ReturnType<typeof createPhysicsLoop>
    const agents = createAgentBodies(loop, crowd)
    rising(crowd, 'back', 0, 0, 0)
    beforeStep(STEP)
    beforeStep(STEP)
    beforeStep(STEP)
    setPose.mockClear()
    moveKinematic.mockClear()
    crowd.update(STEP, CONTEXT)
    beforeStep(STEP)
    expect(moveKinematic).not.toHaveBeenCalled()
    expect(setPose).toHaveBeenCalledTimes(1)
    agents.dispose()
    crowd.dispose()
  })
})
