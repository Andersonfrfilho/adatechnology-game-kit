import { undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { skeleton } from '@adatechnology/game-characters'
import { describe, expect, it } from 'vitest'

import { BALANCE, CELL, FALL_SIDE, createCrowd, createNavGrid, fallSideOf } from '../src'
import type { Crowd, CrowdPack, NavGrid } from '../src'
import { STEP, physicsOptions } from './physics/scenes'

/** A body goes down where it has room (owner: nothing goes through a wall): to the side it is thrown to when it can lie there, else to one where it can. */
const pack = undeadCrowdPack() as unknown as CrowdPack
/** The sides a throw takes a body to (nothing but a low wall lays one on its face). */
const SIDES = ['back', 'left', 'right'] as const
const TURNS = Array.from({ length: 8 }, (_, k) => (k * Math.PI) / 4)
const PUSH = 3

const walled = (): NavGrid => {
  const grid = createNavGrid({ size: 64 })
  grid.fillRect(-6, 1, 6, 1.5, CELL.SOLID, 3)
  return grid
}
const standing = (grid: NavGrid, yaw: number, z = 0.4): Crowd => {
  const crowd = createCrowd({ pack, seed: 3, grid, capacity: 4, flow: { cellsPerStep: 20000, clock: () => 0 }, physics: physicsOptions({ personality: false }) })
  const i = crowd.spawn(0, z, crowd.typeIndex('walker'))
  const { store } = crowd
  store.yaw[i] = store.renderYaw[i] = yaw
  store.height[i] = 1
  store.crawl[i] = 0
  return crowd
}
/** How many points of the body lying on `side` at `(x, z)` are in something solid. */
const pointsInside = (grid: NavGrid, side: number, x: number, z: number, yaw: number): number => {
  const points = skeleton.KNOCKOUT_BODIES[SIDES.find((name) => FALL_SIDE[name] === side)!].fall.at(-1)!
  let inside = 0
  for (let k = 1; k < points.length; k += 3) {
    const [px, pz] = [points[k]!, points[k + 2]!]
    if (grid.blocked(x + Math.cos(yaw) * px + Math.sin(yaw) * pz, z + Math.cos(yaw) * pz - Math.sin(yaw) * px)) inside++
  }
  return inside
}
/** Each side's push, in the world, of a body turned `yaw`. */
const pushTo = (side: (typeof SIDES)[number], yaw: number): { x: number; z: number } => {
  const [x, z] = { back: [0, -PUSH], left: [PUSH, 0], right: [-PUSH, 0] }[side] as [number, number]
  return { x: Math.cos(yaw) * x + Math.sin(yaw) * z, z: Math.cos(yaw) * z - Math.sin(yaw) * x }
}

describe('the side a body goes down to', () => {
  it('is the one it is thrown to where nothing is in the way', () => {
    for (const yaw of TURNS)
      for (const side of SIDES) {
        const crowd = standing(createNavGrid({ size: 64 }), yaw)
        crowd.knockDown(0, pushTo(side, yaw))
        crowd.update(STEP, { bandCentre: [0, 0] })
        expect(crowd.store.balance[0]).toBe(BALANCE.FALLEN)
        expect(crowd.store.fallSide[0]).toBe(FALL_SIDE[side])
        crowd.dispose()
      }
  })

  it.each(['knocked down', 'killed on its feet'])('%s 0.6 m from a wall, is one where no part of it is in the wall', (how) => {
    let turned = 0
    for (const yaw of TURNS)
      for (const side of SIDES) {
        const grid = walled()
        const crowd = standing(grid, yaw)
        const { store } = crowd
        const push = pushTo(side, yaw)
        if (how === 'knocked down') {
          crowd.knockDown(0, push)
          crowd.update(STEP, { bandCentre: [0, 0] })
          expect(store.balance[0]).toBe(BALANCE.FALLEN)
          expect(pointsInside(grid, store.fallSide[0]!, store.x[0]!, store.z[0]!, yaw), `${side}, turned ${yaw}`).toBe(0)
          if (store.fallSide[0] !== FALL_SIDE[side]) turned++
        } else {
          // no speed to slide with: it dies where it stands
          const thrownTo = fallSideOf(0, 0, yaw, store.identity[0]!)
          crowd.kill(0)
          const { data } = crowd.corpses.entries[0]!
          expect(pointsInside(grid, data.side!, data.x, data.z, yaw), `turned ${yaw}`).toBe(0)
          if (data.side !== thrownTo) turned++
        }
        crowd.dispose()
      }
    expect(turned).toBeGreaterThan(0)
  })

  it('with no room on any side, is the one with the least of the body in the wall', () => {
    for (const yaw of TURNS)
      for (const side of SIDES) {
        const grid = walled()
        grid.fillRect(-6, -0.5, 6, 0, CELL.SOLID, 3)
        grid.fillRect(-1, -0.5, -0.5, 1.5, CELL.SOLID, 3)
        grid.fillRect(0.5, -0.5, 1, 1.5, CELL.SOLID, 3)
        const crowd = standing(grid, yaw)
        const { store } = crowd
        crowd.knockDown(0, pushTo(side, yaw))
        crowd.update(STEP, { bandCentre: [0, 0] })
        const insideOf = (one: number): number => pointsInside(grid, one, store.x[0]!, store.z[0]!, yaw)
        // the crowd looks all along the body, this only at its joints: a joint apart
        expect(insideOf(store.fallSide[0]!)).toBeLessThanOrEqual(Math.min(...SIDES.map((name) => insideOf(FALL_SIDE[name]))) + 1)
        crowd.dispose()
      }
  })

  it.each([
    ['a low block it flies over is not in its way: the side it is thrown to', 0.6, true],
    ['a wall it does not clear is: another side, before it', 12, false],
  ])('thrown by a blast, %s', (_name, height, isOver) => {
    /** Facing the blast and thrown back by it, to -z and 5.5 m up, over or into a block `block` metres high that starts 2 m behind it and is 3 m deep (0: none). */
    const thrown = (block: number) => {
      const grid = createNavGrid({ size: 64 })
      if (block > 0) grid.fillRect(-6, -5, 6, -2, CELL.SOLID, block)
      const crowd = standing(grid, 0, 0)
      const { store } = crowd
      store.hp[0] = store.headHp[0] = store.armHp[0] = store.armHp[1] = store.legHp[0] = store.legHp[1] = 1e6
      crowd.blast({ point: [0, 0.3, 1.5], energy: 453000, radius: 60 })
      crowd.update(STEP, { bandCentre: [0, 0] })
      expect(store.balance[0]).toBe(BALANCE.THROWN)
      const side = store.fallSide[0]!
      for (let step = 0; step < 240 && store.balance[0] === BALANCE.THROWN; step++) crowd.update(STEP, { bandCentre: [0, 0] })
      expect(store.balance[0]).toBe(BALANCE.FALLEN)
      const z = store.z[0]!
      crowd.dispose()
      return { side, z }
    }
    expect(thrown(0).side).toBe(FALL_SIDE.back)
    const { side, z } = thrown(height)
    expect(z < -5).toBe(isOver)
    expect(side === FALL_SIDE.back).toBe(isOver)
  })
})
