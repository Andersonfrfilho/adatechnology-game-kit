import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { createDestruction } from '@adatechnology/game-destruction'
import type { DestructibleSpec, Vec3 } from '@adatechnology/game-destruction'

import { flyingBodyHit } from '../src/flying-body'

/** The padrão de entrada of the whole house, as the furniture area lays it, where it stands there. */
const house = JSON.parse(readFileSync(join(process.cwd(), '../game-destruction/tests/fixtures/service-entrance-house.json'), 'utf8')) as { position: Vec3; spec: DestructibleSpec }

/** The charges as game-weapons gives them (`explosives.json`), as `member-blast-local.test.ts` of game-destruction passes them: the arsenal's energy, radius and the TNT of the charge. */
const C4 = { energy: 345600, radius: 18, tnt: 0.76 }
const GRENADE_40MM = { energy: 102400, radius: 12, charge: { tnt: 0.045, casing: { mass: 0.09, material: 'steel', fragments: 250, chargeMass: 0.032, gurneyVelocity: 2700 } } }

/** What a charge against the base of the pole (on the face toward the player, as the test places it) leaves: the ray of sight and the flying body, fired along the pole's depth at bar height. */
const blowAtBase = (charge: { energy: number; radius: number; charge?: object }) => {
  const P = house.position
  const world = createDestruction({ seed: 3 })
  world.add(house.spec, { id: 'pole', position: P })
  world.explode([P[0], 0.19, P[2] - 0.16], charge.energy, charge.radius, 'player', { charge: charge.charge ?? { tnt: (charge as typeof C4).tnt } } as never)
  for (let t = 0; t < 0.5; t += 1 / 60) world.update(1 / 60)
  const origin: Vec3 = [P[0], 0.15, P[2] - 20]
  return { P, sight: world.raycast(origin, [0, 0, 1], 25), body: flyingBodyHit(world, origin, [0, 0, 1], 25) }
}

describe('a body flying through the room (a thrown piece, a grenade) meets a pillar where it was blown open', () => {
  // The owner's decision (2026-12-20, "accept the physics"): a 40 mm grenade crushes the corner of a pillar and does not cut it through; what cuts it is a block of C4 or an RPG
  // warhead against it (`pillar-gunfire` of game-floorplan-three, `member-blast-local` of game-destruction). The cut this test needs is the C4's.
  it('after a block of C4 cut the base of the pole, a body flown at it strikes the bars across the cut, where a ray of sight passes through the gap', () => {
    const { P, sight, body } = blowAtBase(C4)
    expect(sight === null || sight.point[2] > P[2] + 0.1, 'a ray of sight goes through the cut').toBe(true)
    expect(body?.object).toBe('pole')
    expect(body!.point[2]).toBeLessThan(P[2] + 0.16)
  })

  it('a 40 mm grenade on the same place crushes the corner and opens no gap: the ray of sight is stopped by the pole', () => {
    const { P, sight } = blowAtBase(GRENADE_40MM)
    expect(sight, 'the pole still stops the ray').not.toBeNull()
    expect(sight!.point[2], 'stopped within the pole, not past it').toBeLessThanOrEqual(P[2] + 0.1)
  })
})
