import { UNDEAD_MANNEQUIN_LOOKS, undeadCrowdPack } from '@adatechnology/game-characters-undead'
import type { Vec3 } from '@adatechnology/game-contracts'
import { createCrowd, shootBodies } from '@adatechnology/game-crowd'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequinHorde } from '../src'

const FRAME = { camera: { x: 0, z: 8 }, viewYaw: 0 }

// Owner, 2026-12-28: a round that goes through one of them goes on into the one behind.
describe('a round through the bodies as they are drawn', () => {
  it('who dies of it changes the rows in the middle of the shot, and the one behind is still met on its own skin', async () => {
    const crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: true }), seed: 17, capacity: 4 })
    const walker = crowd.typeIndex('walker')
    for (const z of [0, -1.5, -3]) crowd.spawn(0, z, walker)
    const horde = createMannequinHorde({ THREE, scene: new THREE.Group(), crowd, looks: [UNDEAD_MANNEQUIN_LOOKS[0]!], drawDistance: 200, nearAll: 200, fullRate: 200 })
    await horde.warm()
    crowd.store.yaw.fill(0)
    for (let n = 0; n < 3; n++) horde.update(1 / 60, FRAME)

    const skull = (agent: number): Vec3 => {
      const { start, end } = horde.bodyVolumes(agent)!.find(({ region, fatalHit }) => region === 0 && fatalHit !== false)!
      return [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2, (start[2] + end[2]) / 2]
    }
    // from the skull of the first to the last's, whose row of the store is the one that moves
    const [first, last] = [skull(0), skull(2)]
    const way = new THREE.Vector3(...last).sub(new THREE.Vector3(...first)).normalize()
    const lastIdentity = crowd.store.identity[2]!
    const met: number[] = []
    const { hits } = shootBodies(crowd, { origin: new THREE.Vector3(...first).addScaledVector(way, -2).toArray(), direction: way.toArray(), energy: 2100, mass: 8, caliberMm: 7.9 }, {
      bodyVolumes: (agent) => horde.bodyVolumes(agent),
      bodyHit: (agent, origin, direction) => horde.bodyHit(agent, origin, direction),
      onBody: ({ hit }) => {
        met.push(crowd.store.identity[hit!.agent]!)
        expect(horde.wound(hit!.agent, { origin: new THREE.Vector3(...first).addScaledVector(way, -2).toArray(), direction: way.toArray(), radius: 0.02 })).not.toBeNull()
      },
    })
    expect(hits[0]).toMatchObject({ region: 0, died: true })
    expect(met.at(-1)).toBe(lastIdentity)
    expect(hits.at(-1)).toMatchObject({ region: 0, died: true })
    horde.dispose()
  }, 60000)
})
