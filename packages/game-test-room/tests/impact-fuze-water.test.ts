import { describe, expect, it } from 'vitest'
import { TERRAIN_AREA_GROUND, createTerrainTestModule } from '@adatechnology/game-terrain-three'
import type { HostEvent } from '@adatechnology/game-contracts'
import type { Vec3 } from '@adatechnology/game-destruction'
import { makeRoom } from './helpers'

const FRAME = 1 / 60

/** Water is no hard target: a round with an impact fuze (a rocket, a 40 mm grenade) goes into it with a splash and goes off on what it meets under it. */
describe('an impact-fuzed round fired into the pond goes into the water', { timeout: 60000 }, () => {
  for (const weapon of ['rpg_7', 'carl_gustaf_m4', 'm72_law', 'm203']) {
    it(`${weapon}: the blast is under the water, not on its surface`, () => {
      const room = makeRoom()
      const explosions: Extract<HostEvent, { type: 'explosion' }>[] = []
      room.loadModule({ id: 'spy', name: 'spy', group: 'spy', items: () => [], attach: (host) => host.on((event) => event.type === 'explosion' && explosions.push(event)) })
      room.loadModule(createTerrainTestModule())
      room.openArea('terrain')
      for (let elapsed = 0; elapsed < 3; elapsed += FRAME) room.update(FRAME)
      const [x0, z0, x1, z1] = (TERRAIN_AREA_GROUND.zones ?? []).find((lot) => lot.surface === 'pond')!.rect
      const centre: Vec3 = [(x0 + x1) / 2, 0, (z0 + z1) / 2]
      const water = room.terrain.waterAt(centre[0], centre[2])!
      expect(water.depth).toBeGreaterThan(1)
      room.setTool(weapon)
      for (let elapsed = 0; elapsed < 1.5; elapsed += FRAME) room.update(FRAME)
      room.tool.refill()
      room.look([centre[0], water.level + 1.7, centre[2] + 3], [centre[0], water.level, centre[2]])
      expect(room.use()).toBe('ok')
      for (let elapsed = 0; elapsed < 4 && explosions.length === 0; elapsed += FRAME) room.update(FRAME)
      const blast = explosions[0]
      expect(blast, weapon).toBeDefined()
      // it went in: the burst is well under the surface, and the water takes it as an underwater blast (a column of white water, no fireball on top)
      expect(blast!.point[1], weapon).toBeLessThan(water.level - 0.5)
      const report = room.log.entries({ type: 'water_blast' }).at(-1)?.data
      expect(report?.underwater, weapon).toBe(true)
    })
  }
})
