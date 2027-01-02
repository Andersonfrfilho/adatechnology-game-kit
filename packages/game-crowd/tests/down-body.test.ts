import { undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { skeleton } from '@adatechnology/game-characters'
import type { Vec3 } from '@adatechnology/game-contracts'
import { describe, expect, it } from 'vitest'

import { BALANCE, FALL_SIDE, createCrowd, createNavGrid, createSurvivors, downBodyOf, rayHitCrowd, relocateCorpse } from '../src'
import type { Crowd, CrowdPack, Region } from '../src'
import { STEP, physicsOptions } from './physics/scenes'

/** A body knocked down is hit, aimed at and stood on where it lies, not where it stood (owner: "o tiro acerta o que é desenhado"). */
const pack = undeadCrowdPack() as unknown as CrowdPack
const SIDES = Object.keys(FALL_SIDE) as (keyof typeof FALL_SIDE)[]
const BODIES = { ...skeleton.KNOCKOUT_BODIES, front: skeleton.PRONE_BODY }
const YAWS = [0, 0.7, 2.4, -1.9]
const LYING = 5
const [X, Z] = [3.2, -4.1]

const lyingCrowd = (side: keyof typeof FALL_SIDE, yaw: number, height = 1): Crowd => {
  const crowd = createCrowd({ pack, seed: 3, grid: createNavGrid({ size: 64, border: false }), capacity: 8, physics: physicsOptions({ personality: false }) })
  const i = crowd.spawn(X, Z, crowd.typeIndex('walker'))
  const { store } = crowd
  store.yaw[i] = store.renderYaw[i] = yaw
  store.height[i] = height
  store.crawl[i] = 0
  store.balance[i] = BALANCE.FALLEN
  store.balanceTimer[i] = LYING
  store.fallSide[i] = FALL_SIDE[side]
  return crowd
}
/** Point `id` of the body in the world. */
const partOf = (crowd: Crowd, id: (typeof skeleton.KNOCKOUT_BODY_POINTS)[number]): Vec3 => {
  const points = new Float64Array(skeleton.KNOCKOUT_BODY_POINTS.length * 3)
  downBodyOf(crowd.store, 0, crowd.downBodies, points)
  const at = skeleton.KNOCKOUT_BODY_POINTS.indexOf(id) * 3
  return [X + points[at]!, points[at + 1]!, Z + points[at + 2]!]
}
/** A round down onto `at`, 12 degrees off the vertical (no other part of the body is on its way), coming from `bearing`. */
const shotAt = (crowd: Crowd, at: Vec3, bearing: number): Region | null => {
  const direction: Vec3 = [Math.sin(bearing) * 0.2, -Math.sqrt(0.96), Math.cos(bearing) * 0.2]
  return rayHitCrowd(crowd.store, [at[0] - direction[0] * 4, at[1] - direction[1] * 4, at[2] - direction[2] * 4], direction)?.region ?? null
}

describe.each(SIDES)('a round at a body lying as the knockout to the %s leaves it', (side) => {
  it('meets the head, the pelvis and the shins where they are, whichever way it faces and however tall it is', () => {
    for (const yaw of YAWS)
      for (const height of [0.6, 1, 1.1]) {
        const crowd = lyingCrowd(side, yaw, height)
        for (let bearing = 0; bearing < 6; bearing++) {
          expect(shotAt(crowd, partOf(crowd, 'head'), bearing), `head, ${yaw}, ${height}, from ${bearing}`).toBe(0)
          // a hand, a forearm or a thigh may lie over the trunk on the way of the round: never the head
          expect([1, 2, 3, 4, 5], `pelvis, from ${bearing}`).toContain(shotAt(crowd, partOf(crowd, 'pelvis'), bearing))
          expect([4, 5]).toContain(shotAt(crowd, partOf(crowd, 'ankleL'), bearing))
        }
        crowd.dispose()
      }
  })

  it('meets nothing where no part of it is: past the head, past the feet and beside the hips', () => {
    for (const yaw of YAWS) {
      const crowd = lyingCrowd(side, yaw)
      const [head, pelvis] = [partOf(crowd, 'head'), partOf(crowd, 'pelvis')]
      const long = Math.hypot(head[0] - pelvis[0], head[2] - pelvis[2])
      const [ux, uz] = [(head[0] - pelvis[0]) / long, (head[2] - pelvis[2]) / long]
      const beside = (along: number, across: number): Vec3 => [pelvis[0] + ux * along - uz * across, 0.05, pelvis[2] + uz * along + ux * across]
      for (const [along, across] of [[long + 0.35, 0], [-1.35, 0], [0, 0.75], [0, -0.75]] as const) {
        // level, across the body past its ends and along it beside the hips: only what is there is in the way
        const at = beside(along, across)
        const direction: Vec3 = across === 0 ? [-uz, 0, ux] : [ux, 0, uz]
        expect(rayHitCrowd(crowd.store, [at[0] - direction[0] * 4, at[1], at[2] - direction[2] * 4], direction), `${along}, ${across}`).toBeNull()
      }
      crowd.dispose()
    }
  })

  it('follows the body down and up again: the head is met at every instant of the fall and of the rise', () => {
    for (const [balance, track] of [[BALANCE.FALLEN, 'fall'], [BALANCE.GETTING_UP, 'rise']] as const) {
      const rows = BODIES[side][track]
      const last = rows[rows.length - 1]![0]!
      for (let seconds = 0; seconds <= last; seconds += last / 40) {
        const crowd = lyingCrowd(side, 0.7)
        crowd.store.balance[0] = balance
        crowd.store.balanceTimer[0] = seconds
        // from above the crown, along the trunk: nothing of the body is before the head
        const [head, neck] = [partOf(crowd, 'head'), partOf(crowd, 'neck')]
        const long = Math.hypot(...head.map((v, k) => neck[k]! - v))
        const direction = head.map((v, k) => (neck[k]! - v) / long) as unknown as Vec3
        if (Math.hypot(direction[0], direction[2]) > 0.05) expect(rayHitCrowd(crowd.store, head.map((v, k) => v - direction[k]!) as unknown as Vec3, direction)?.region, `${track} ${seconds.toFixed(2)}`).toBe(0)
        crowd.dispose()
      }
    }
  })

  it('makes its heap where it lies, and as a corpse too; one the engine carried is in the middle of its place', () => {
    const crowd = lyingCrowd(side, 0.7)
    const pelvis = partOf(crowd, 'pelvis')
    const moundAt = (x: number, z: number): number => crowd.mound[crowd.grid.cellOf(x, z)]!
    crowd.store.balanceTimer[0] = 0
    crowd.update(STEP, { bandCentre: [0, 0] })
    expect(moundAt(pelvis[0], pelvis[2])).toBeGreaterThan(0)
    crowd.kill(0)
    crowd.update(STEP, { bandCentre: [0, 0] })
    expect(crowd.corpses.count).toBe(1)
    expect(moundAt(pelvis[0], pelvis[2])).toBeGreaterThan(0)
    relocateCorpse(crowd, { id: crowd.corpses.entries[0]!.id, x: 10.2, z: 10.2, yaw: 0 })
    crowd.update(STEP, { bandCentre: [0, 0] })
    expect(moundAt(10.2, 10.2)).toBeGreaterThan(0)
    expect(moundAt(pelvis[0], pelvis[2])).toBe(0)
    crowd.dispose()
  })

  it('is what a survivor aims at', () => {
    const crowd = lyingCrowd(side, 0.7)
    let met = 0
    let fired = 0
    const gun = { ammo: 30, reserve: 0, reloading: false, release: () => undefined, update: () => undefined, reload: () => false, trigger: (origin: Vec3, direction: Vec3) => ({ shots: [{ origin, direction }], status: 'fired' }) }
    const survivors = createSurvivors<{ origin: Vec3; direction: Vec3 }>(crowd, {
      members: [{ id: 'a', x: X, z: Z + 8, yaw: Math.PI, gun, auto: true }],
      shoot: (_survivor, shot) => {
        fired++
        if (rayHitCrowd(crowd.store, shot.origin, shot.direction)) met++
      },
    })
    for (let step = 0; step < 240; step++) survivors.update(STEP)
    expect(fired).toBeGreaterThan(0)
    expect(met).toBe(fired)
    crowd.dispose()
  })
})
