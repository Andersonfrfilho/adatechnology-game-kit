import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { createDestruction } from '@adatechnology/game-destruction'
import type { DestructibleSpec, Vec3 } from '@adatechnology/game-destruction'

import { flyingBodyHit } from '../src/flying-body'

/** The padrão de entrada of the whole house, as the furniture area lays it, where it stands there. */
const house = JSON.parse(readFileSync(join(process.cwd(), '../game-destruction/tests/fixtures/service-entrance-house.json'), 'utf8')) as { position: Vec3; spec: DestructibleSpec }

describe('a body flying through the room (a thrown piece, a grenade) meets a pillar where it was blown open', () => {
  it('after a 40 mm round opened the base of the pole, a body flown at it strikes the bars across the cut, where a ray of sight passes through the gap', () => {
    const P = house.position
    const world = createDestruction({ seed: 3 })
    world.add(house.spec, { id: 'pole', position: P })
    world.explode([P[0], 0.19, P[2] - 0.16], 102400, 12, 'player', { charge: { tnt: 0.045, casing: { mass: 0.09, material: 'steel', fragments: 250, chargeMass: 0.032, gurneyVelocity: 2700 } } } as never)
    for (let t = 0; t < 0.5; t += 1 / 60) world.update(1 / 60)
    const origin: Vec3 = [P[0], 0.15, P[2] - 20]
    const sight = world.raycast(origin, [0, 0, 1], 25)
    const body = flyingBodyHit(world, origin, [0, 0, 1], 25)
    expect(sight === null || sight.point[2] > P[2] + 0.1, 'a ray of sight goes through the cut').toBe(true)
    expect(body?.object).toBe('pole')
    expect(body!.point[2]).toBeLessThan(P[2] + 0.16)
  })
})
