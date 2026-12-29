import { undeadCrowdPack } from '@adatechnology/game-characters-undead'
import type { RayHit, Vec3 } from '@adatechnology/game-contracts'
import { describe, expect, it } from 'vitest'

import { CROWD_BODY, createCrowd, createNavGrid, energyPast, rayHitCrowd, shootBodies, shootCrowd, shootThrough } from '../src'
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

  it('hits a visible arm outside the old body cylinder, but skips that volume when the arm is missing', () => {
    const crowd = rowOf(1)
    const bodyVolumes = () => [{ region: 3 as const, start: [10, 1.2, 0.55] as Vec3, end: [10, 1.2, 0.8] as Vec3, radius: 0.1 }]
    const hit = rayHitCrowd(crowd.store, [0, 1.2, 0.55], EAST, { bodyVolumes })
    expect(hit?.region).toBe(3)
    crowd.store.missing[0] = 4
    expect(rayHitCrowd(crowd.store, [0, 1.2, 0.55], EAST, { bodyVolumes })).toBeNull()
  })

  it('can hit a crawler cranium at ground height and carries the explicit fatal marker', () => {
    const crowd = rowOf(1)
    crowd.store.crawl[0] = 1
    const bodyVolumes = () => [{ region: 0 as const, start: [10, 0.28, 1.2] as Vec3, end: [10.18, 0.28, 1.2] as Vec3, radius: 0.11, fatalHit: true }]
    const hit = rayHitCrowd(crowd.store, [0, 0.28, 1.2], EAST, { bodyVolumes })
    expect(hit?.region).toBe(0)
    expect(hit?.fatalHit).toBe(true)
    crowd.store.missing[0] = 1
    expect(rayHitCrowd(crowd.store, [0, 0.28, 1.2], EAST, { bodyVolumes })).toBeNull()
    crowd.store.missing[0] = 512
    const jawVolume = () => [{ region: 0 as const, start: [10, 0.28, 0] as Vec3, end: [10.18, 0.28, 0] as Vec3, radius: 0.11, fatalHit: false }]
    expect(rayHitCrowd(crowd.store, [0, 0.28, 0], EAST, { bodyVolumes: jawVolume })).toBeNull()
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

  it('a body before the wall takes the round, and the wall gets what is left of it', () => {
    const crowd = rowOf(1)
    const world = worldWith(20)
    expect(shootThrough(crowd, world, { origin: [0, 1.2, 0], direction: EAST, caliber: 5.6, mass: 3.4, ...RIFLE })).not.toBeNull()
    expect(world.shots).toHaveLength(1)
    expect(world.shots[0]!).toBeGreaterThan(0)
    expect(world.shots[0]!).toBeLessThan(RIFLE.energy)
  })

  it('a spent round stays in the body: the wall behind gets nothing', () => {
    const crowd = rowOf(1)
    const world = worldWith(20)
    expect(shootThrough(crowd, world, { origin: [0, 1.2, 0], direction: EAST, caliber: 9, energy: 90 })).not.toBeNull()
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

// Owner, 2026-12-28: a round that goes through one of them goes on into the one behind.
describe('shootBodies', () => {
  const PISTOL = { origin: [0, 1.2, 0] as Vec3, direction: EAST, energy: 480, mass: 8, caliberMm: 9 }
  const PELLET = { ...PISTOL, energy: 230, mass: 3.5, caliberMm: 8.4 }

  it('a 9 mm goes through the first and into the one behind, who takes less', () => {
    const crowd = rowOf(2)
    const { hits } = shootBodies(crowd, PISTOL)
    expect(hits.map(({ distance }) => Math.round(distance))).toEqual([10, 13])
    expect(hits[1]!.amount).toBeLessThan(hits[0]!.amount)
    expect(hits[1]!.amount).toBeGreaterThan(0)
  })

  it('it stops after a few: no round crosses a whole file', () => {
    const { hits, left } = shootBodies(rowOf(8), PISTOL)
    expect(hits.length).toBeGreaterThanOrEqual(2)
    expect(hits.length).toBeLessThanOrEqual(4)
    expect(left).toBe(0)
  })

  it('the first dies of it and leaves its row: the one behind is hit all the same, once each', () => {
    const crowd = rowOf(3)
    const height = CROWD_BODY.standing * Math.min(...crowd.store.height.subarray(0, 3))
    const met: number[] = []
    const { hits } = shootBodies(crowd, { ...PISTOL, origin: [0, height * 0.94, 0] }, { onBody: ({ hit }) => void met.push(crowd.store.identity[hit!.agent]!) })
    expect(hits[0]!.died).toBe(true)
    expect(hits.length).toBeGreaterThan(1)
    expect(new Set(met).size).toBe(met.length)
    expect(crowd.store.n).toBe(3 - hits.filter(({ died }) => died).length)
  })

  it('a wall, a vest and a body on the floor in between', () => {
    expect(shootBodies(rowOf(2), PISTOL, { maxDistance: 11.5 }).hits).toHaveLength(1)
    expect(shootBodies(rowOf(2), PISTOL, { isStoppedBy: () => true })).toMatchObject({ hits: { length: 1 }, left: 0 })
    const energies: number[] = []
    const { hits } = shootBodies(rowOf(2), PISTOL, { obstacleAt: (from, to) => (from < 11.5 && to > 11.5 ? { distance: 11.5, region: 1 } : null), onBody: ({ energy }) => void energies.push(energy) })
    expect(energies).toHaveLength(3)
    expect([...energies].sort((a, b) => b - a)).toEqual(energies)
    expect(hits).toHaveLength(2)
  })

  it('measures the way through on the skin drawn: grazed, it takes less', () => {
    const thin = (metres: number) => ({ bodyHit: (_: number, origin: Vec3, direction: Vec3) => ({ region: 1 as const, distance: direction[0] > 0 ? 9.9 - origin[0] : origin[0] - (9.9 + metres) }) })
    expect(shootBodies(rowOf(1), PISTOL, thin(0.05)).left).toBeGreaterThan(shootBodies(rowOf(1), PISTOL, thin(0.25)).left)
  })

  it('a pellet leaves a trunk with little, a rifle round with most; more flesh takes more', () => {
    const pellet = energyPast(PELLET.energy, 1, 0.23, PELLET.mass, PELLET.caliberMm)
    expect(pellet / PELLET.energy).toBeLessThan(0.3)
    expect(energyPast(1400, 1, 0.23, 3.4, 5.6) / 1400).toBeGreaterThan(0.4)
    expect(energyPast(480, 1, 0.23, 8, 9)).toBeLessThan(energyPast(480, 2, 0.09, 8, 9))
  })
})
