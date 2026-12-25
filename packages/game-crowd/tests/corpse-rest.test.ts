import { undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { describe, expect, it } from 'vitest'

import { CELL, CROWD_DEFAULTS, createCrowd, createNavGrid, deathSlideOf, relocateCorpse } from '../src'
import type { Crowd, CrowdPack, NavGrid } from '../src'

/** A dead body has one place: where its death's slide ends on the crowd's grid. The view, the mound and the drawing read it. */
const pack = undeadCrowdPack() as unknown as CrowdPack
const SPEED = 4.6
const WAY = deathSlideOf(SPEED, CROWD_DEFAULTS.numbers.corpseLandingSeconds, Number.POSITIVE_INFINITY).distance

const newCrowd = (grid: NavGrid = createNavGrid({ size: 128 }), numbers = {}): Crowd => createCrowd({ pack, seed: 3, grid, capacity: 8, numbers })

/** An agent at the origin, running along +z, killed. */
const killRunning = (crowd: Crowd): void => {
  const i = crowd.spawn(0, 0)
  crowd.store.vx[i] = 0
  crowd.store.vz[i] = SPEED
  crowd.kill(i)
}

describe('where a body that dies running lies', () => {
  it('is where its slide ends, with the way back to where it died', () => {
    const crowd = newCrowd()
    killRunning(crowd)
    const { data } = crowd.corpses.entries[0]!
    expect(data.z).toBeCloseTo(WAY, 6)
    expect(data.x).toBeCloseTo(0, 6)
    expect(data.slid).toBeCloseTo(WAY, 6)
  })

  it('stops at the first blocked cell: dying 1 m from a wall, running at it, the body does not pass it', () => {
    const grid = createNavGrid({ size: 128 })
    grid.fillRect(-4, 1, 4, 1.5, CELL.SOLID, 3)
    const crowd = newCrowd(grid)
    killRunning(crowd)
    const { data } = crowd.corpses.entries[0]!
    expect(data.z).toBeLessThan(1)
    expect(data.z).toBeGreaterThanOrEqual(0.9 - 1e-9)
    expect(data.slid).toBeCloseTo(data.z, 9)
  })

  it('is what the view is asked about: dead out of view, lying in view, it does not sink', () => {
    const crowd = newCrowd(undefined, { corpsesMax: 0 })
    killRunning(crowd)
    for (let step = 0; step < 600; step++) crowd.updateCorpses(1 / 60, (_x, z) => z > 1)
    expect(crowd.corpses.entries.map((entry) => [entry.sinking, entry.sink])).toEqual([[false, 0]])
  })

  it('a body a blast moved lies there, with no slide left in it', () => {
    const crowd = newCrowd()
    killRunning(crowd)
    relocateCorpse(crowd, { id: crowd.corpses.entries[0]!.id, x: 5, z: 6, yaw: 0 })
    expect(crowd.corpses.entries[0]!.data).toMatchObject({ x: 5, z: 6, slid: 0 })
  })
})
