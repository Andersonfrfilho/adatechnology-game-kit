import { UNDEAD_MANNEQUIN_LOOKS, undeadCrowdPack } from '@adatechnology/game-characters-undead'
import type { Vec3 } from '@adatechnology/game-contracts'
import { CHEST_SIDE_BITS, LIMB_CUT_BITS, createCrowd } from '@adatechnology/game-crowd'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequinHorde } from '../src'

const FRAME = { camera: { x: 0, z: 8 }, viewYaw: 0 }

// Owner, 2026-12-28: rounds in the foot alone take the foot off, not the thigh.
describe('a limb drawn in pieces', () => {
  it.each([2, 3, 4, 5] as const)('limb %i: a ray meets each piece as itself, and none that is off', async (region) => {
    const crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: true }), seed: 17, capacity: 2 })
    const agent = crowd.spawn(0, 0, crowd.typeIndex('walker'))
    const horde = createMannequinHorde({ THREE, scene: new THREE.Group(), crowd, looks: [UNDEAD_MANNEQUIN_LOOKS[0]!], drawDistance: 200, nearAll: 200, fullRate: 200 })
    await horde.warm()
    for (let n = 0; n < 3; n++) horde.update(1 / 60, FRAME)

    // through the middle of the piece, from its own side of the body
    const rays = ([0, 1, 2] as const).map((segment) => {
      const { start, end } = horde.bodyVolumes(agent)!.find((volume) => volume.region === region && (volume.segment ?? 0) === segment)!
      const share = segment === 0 ? 0.3 : segment === 1 ? 0.7 : 0.5
      const middle = start.map((value, axis) => value + share * (end[axis]! - value))
      const { yaw } = horde.aimBodyOf(agent)!.frame
      const side = region % 2 === 0 ? 1 : -1
      const direction: Vec3 = [-side * Math.cos(yaw), 0, side * Math.sin(yaw)]
      return { origin: middle.map((value, axis) => value - direction[axis]! * 0.6) as unknown as Vec3, direction }
    })
    const isMet = (segment: 0 | 1 | 2): boolean => {
      const { origin, direction } = rays[segment]!
      const hit = horde.bodyHit(agent, origin, direction)
      return hit?.region === region && hit.segment === segment && hit.distance < 0.75
    }
    const metWith = (missing: number): boolean[] => {
      crowd.store.missing[agent] = missing
      horde.update(0, FRAME)
      return ([0, 1, 2] as const).map(isMet)
    }
    const [whole, lower, last] = LIMB_CUT_BITS[region]
    expect(metWith(0)).toEqual([true, true, true])
    expect(metWith(last)).toEqual([true, true, false])
    expect(metWith(lower)).toEqual([true, false, false])
    expect(metWith(whole | last).slice(1)).toEqual([false, false])
    horde.dispose()
  }, 90000)
})

// Owner, 2026-12-28: a whole side of the chest can come off with its arm.
describe('a side of the chest', () => {
  it('is met as itself, goes with its arm, leaves the other side whole, and is where it bleeds from', async () => {
    const crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: true }), seed: 17, capacity: 2 })
    const agent = crowd.spawn(0, 0, crowd.typeIndex('walker'))
    const torn: (() => Vec3 | null)[] = []
    const horde = createMannequinHorde({ THREE, scene: new THREE.Group(), crowd, looks: [UNDEAD_MANNEQUIN_LOOKS[0]!], drawDistance: 200, nearAll: 200, fullRate: 200, onPart: (_, at) => void torn.push(at) })
    await horde.warm()
    for (let n = 0; n < 3; n++) horde.update(1 / 60, FRAME)
    const { yaw } = horde.aimBodyOf(agent)!.frame
    const { start } = horde.bodyVolumes(agent)!.filter((volume) => volume.region === 1)[1]!
    /** Straight from the front, `across` to its left of the middle of the chest. */
    const met = (across: number): string => {
      const direction: Vec3 = [-Math.sin(yaw), 0, -Math.cos(yaw)]
      const origin: Vec3 = [start[0] + Math.cos(yaw) * across - direction[0], start[1] + 0.13, start[2] - Math.sin(yaw) * across - direction[2]]
      const hit = horde.bodyHit(agent, origin, direction)
      return hit ? `${hit.region}:${hit.segment}` : 'none'
    }
    expect([met(0.1), met(-0.1)]).toEqual(['1:1', '1:2'])
    expect(horde.openEndOf(agent, 2)).toBe(null)
    crowd.store.missing[agent] = CHEST_SIDE_BITS[0]
    horde.update(1 / 60, FRAME)
    expect(met(0.1)).toBe('none')
    expect(met(-0.1)).toBe('1:2')
    const { point, direction } = horde.openEndOf(agent, 2)!
    expect(Math.hypot(point[0] - start[0], point[2] - start[2])).toBeLessThan(0.3)
    expect(direction[0] * Math.cos(yaw) - direction[2] * Math.sin(yaw)).toBeGreaterThan(0.3)
    expect(horde.openEndOf(agent, 3)).toBe(null)
    // what came off is on the floor in a second
    expect(torn).toHaveLength(1)
    for (let n = 0; n < 60; n++) horde.update(1 / 60, FRAME)
    expect(torn[0]!()![1]).toBeLessThan(0.15)
    horde.dispose()
  }, 90000)
})

// Owner, 2026-12-28: shot in the eyes from the side they go blind; from the front it goes on into the brain.
describe('the eyes in the way of a round', () => {
  it('from the front it kills, from the side across the face it only takes them', async () => {
    const crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: true }), seed: 17, capacity: 2 })
    const agent = crowd.spawn(0, 0, crowd.typeIndex('walker'))
    const horde = createMannequinHorde({ THREE, scene: new THREE.Group(), crowd, looks: [UNDEAD_MANNEQUIN_LOOKS[0]!], drawDistance: 200, nearAll: 200, fullRate: 200 })
    await horde.warm()
    for (let n = 0; n < 3; n++) horde.update(1 / 60, FRAME)
    const { yaw } = horde.aimBodyOf(agent)!.frame
    const { start, end } = horde.bodyVolumes(agent)!.find(({ region }) => region === 0)!
    const middle = start.map((value, axis) => (value + end[axis]!) / 2)
    const forward: Vec3 = [Math.sin(yaw), 0, Math.cos(yaw)]
    const left: Vec3 = [Math.cos(yaw), 0, -Math.sin(yaw)]
    /** Every line of a net over the head that meets an eye, going `way`, spread along `across`. */
    const through = (way: Vec3, across: Vec3) => {
      const found = []
      for (let u = -0.16; u <= 0.16; u += 0.01) for (let v = -0.16; v <= 0.16; v += 0.01) {
        const hit = horde.bodyHit(agent, middle.map((value, axis) => value + across[axis]! * u + (axis === 1 ? v : 0) - way[axis]! * 0.8) as unknown as Vec3, way)
        if (hit?.eyes) found.push(hit)
      }
      return found
    }
    const back = forward.map((value) => -value) as unknown as Vec3
    const front = through(back, left)
    const side = through(left.map((value) => -value) as unknown as Vec3, forward)
    expect(front.length).toBeGreaterThan(4)
    const spared = front.filter(({ fatalHit }) => fatalHit === false).length
    expect(spared / front.length).toBeLessThan(0.2)
    expect(side.length).toBeGreaterThan(2)
    expect(side.filter(({ fatalHit }) => fatalHit === false).length / side.length).toBeGreaterThan(0.8)
    horde.dispose()
  }, 90000)
})
