import { undeadCrowdPack } from '@adatechnology/game-characters-undead'
import type { RayHit, Vec3 } from '@adatechnology/game-contracts'
import { describe, expect, it } from 'vitest'

import { CROWD_BODY, createCrowd, createNavGrid, rayHitCrowd, shootCrowd, shootThrough } from '../src'
import type { CrowdPack } from '../src'

const pack = undeadCrowdPack() as unknown as CrowdPack

/** A crowd of walkers standing in a row along +x at z = 0, `count` of them, 3 m apart from x = 10. */
const rowOf = (count: number) => {
  const crowd = createCrowd({ pack, seed: 3, grid: createNavGrid({ size: 160, border: false }), capacity: 32 })
  const walker = crowd.typeIndex('walker')
  for (let k = 0; k < count; k++) crowd.spawn(10 + k * 3, 0, walker)
  return crowd
}
const EAST: Vec3 = [1, 0, 0]
/** A 5.45x39 round of an AK-12 at the muzzle, joules (`game-weapons`). */
const RIFLE = { energy: 1400, caliberId: '545x39' }

describe('rayHitCrowd', () => {
  it('meets the first body along the ray, at its surface, and none behind the origin or past the reach', () => {
    const crowd = rowOf(3)
    const hit = rayHitCrowd(crowd.store, [0, 1.2, 0], EAST)
    expect(hit).not.toBeNull()
    expect(crowd.store.x[hit!.agent]).toBe(10)
    expect(hit!.distance).toBeCloseTo(10 - CROWD_BODY.radius, 5)
    expect(rayHitCrowd(crowd.store, [0, 1.2, 0], [-1, 0, 0])).toBeNull()
    expect(rayHitCrowd(crowd.store, [0, 1.2, 0], EAST, { maxDistance: 9 })).toBeNull()
  })

  it('a ray over the heads or beside the bodies meets none; the region follows the height it meets them at', () => {
    const crowd = rowOf(1)
    expect(rayHitCrowd(crowd.store, [0, 2.5, 0], EAST)).toBeNull()
    expect(rayHitCrowd(crowd.store, [0, 1.2, 1], EAST)).toBeNull()
    const height = CROWD_BODY.standing * crowd.store.height[0]!
    expect(rayHitCrowd(crowd.store, [0, height * 0.93, 0], EAST)?.region).toBe(0)
    expect(rayHitCrowd(crowd.store, [0, height * 0.7, 0], EAST)?.region).toBe(1)
    expect([4, 5]).toContain(rayHitCrowd(crowd.store, [0, height * 0.3, 0], EAST)?.region)
  })

  it('stands the bodies on the ground the host gives', () => {
    const crowd = rowOf(1)
    expect(rayHitCrowd(crowd.store, [0, 1.2, 0], EAST, { groundAt: () => 5 })).toBeNull()
    expect(rayHitCrowd(crowd.store, [0, 6.2, 0], EAST, { groundAt: () => 5 })).not.toBeNull()
  })
})

describe('shootCrowd', () => {
  it('a rifle round in the head kills: the agent leaves the crowd as a corpse', () => {
    const crowd = rowOf(2)
    const height = CROWD_BODY.standing * crowd.store.height[0]!
    const hit = shootCrowd(crowd, { origin: [0, height * 0.94, 0], direction: EAST, ...RIFLE })
    expect(hit?.region).toBe(0)
    expect(hit?.died).toBe(true)
    expect(crowd.store.n).toBe(1)
    expect(crowd.stats.kills).toBe(1)
    expect(crowd.corpses.entries.length).toBe(1)
  })

  it('the points follow the energy left at the distance: a spent round hurts less', () => {
    const fresh = rowOf(1)
    const spent = rowOf(1)
    const a = shootCrowd(fresh, { origin: [0, 1.2, 0], direction: EAST, ...RIFLE })
    const b = shootCrowd(spent, { origin: [0, 1.2, 0], direction: EAST, ...RIFLE, energyAt: () => RIFLE.energy / 4 })
    expect(a!.amount).toBeGreaterThan(b!.amount)
    expect(fresh.store.hp[0]!).toBeLessThan(spent.store.hp[0]!)
  })
})

describe('shootThrough', () => {
  const worldWith = (wall: number | null) => {
    const shots: number[] = []
    return {
      shots,
      raycast: (origin: Vec3, direction: Vec3): RayHit | null => (wall === null ? null : { object: 'wall', part: 'p', point: [origin[0] + direction[0] * wall, origin[1], origin[2]], normal: [-1, 0, 0], distance: wall }),
      shoot: (_o: Vec3, _d: Vec3, energy: number) => void shots.push(energy),
    }
  }

  it('a body before the wall takes the round and the round stops there', () => {
    const crowd = rowOf(1)
    const world = worldWith(20)
    expect(shootThrough(crowd, world, { origin: [0, 1.2, 0], direction: EAST, caliber: 5.6, ...RIFLE })).not.toBeNull()
    expect(world.shots).toEqual([])
  })

  it('a wall before the body takes the round: the body is not hurt and the world is shot', () => {
    const crowd = rowOf(1)
    const world = worldWith(5)
    const hp = crowd.store.hp[0]
    expect(shootThrough(crowd, world, { origin: [0, 1.2, 0], direction: EAST, caliber: 5.6, ...RIFLE })).toBeNull()
    expect(crowd.store.hp[0]).toBe(hp)
    expect(world.shots).toEqual([RIFLE.energy])
  })
})
