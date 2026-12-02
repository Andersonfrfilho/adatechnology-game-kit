import * as GameInteractables from '@adatechnology/game-interactables'
import * as GameInteractablesHousehold from '@adatechnology/game-interactables-household'
import * as GameInteractablesThree from '@adatechnology/game-interactables-three'
import { describe, expect, it } from 'vitest'

import type { House, HouseBoxCollider } from '../src'
import { houseOf, planOf } from './helpers/houses'

/** The shower stall doors of a house: the colliders its walk-in pieces gave their doors. */
const stallDoors = (house: House): HouseBoxCollider[] => house.colliders.filter((c): c is HouseBoxCollider => c.type === 'walk_in_door')

/** The first townhouse (it has a bathroom with a shower stall) whose plan lays a stall. */
function townhouseWithStall(): House {
  for (let seed = 1; seed <= 6; seed++) {
    const { house } = houseOf(planOf('sobrado', seed))
    if (stallDoors(house).length > 0) return house
  }
  throw new Error('no townhouse with a shower stall in seeds 1 to 6')
}

describe('a shower stall of a house is walked into', () => {
  const house = townhouseWithStall()
  const door = stallDoors(house)[0]!
  const width = Math.max(door.x1 - door.x0, door.z1 - door.z0)
  const middle: [number, number] = [(door.x0 + door.x1) / 2, (door.z0 + door.z1) / 2]

  it('has a door wider than a body (0.6 m across in the test room, 2 cm kept off each side)', () => {
    expect(width).toBeGreaterThanOrEqual(0.7)
  })

  it('collides by its glass, not its footprint: the door stops the body while shut and lets it through once opened by E', () => {
    const across = door.x1 - door.x0 > door.z1 - door.z0 ? 'x' : 'z'
    // two steps through the doorway, half a metre to each side of the door line
    const sides = [-0.5, 0.5].map((d): [number, number] => (across === 'x' ? [middle[0], middle[1] + d] : [middle[0] + d, middle[1]]))
    const inside = sides.find(([x, z]) => house.collide(x, z, door.f, { radius: 0.3 }) === false)
    expect(inside, 'both sides of the door are free floor').toBeDefined()
    expect(house.collide(middle[0], middle[1], door.f, { radius: 0.3 })).toBe(true)
    const anchor = door.anchor as [number, number, number]
    const eye = { x: anchor[0] + (across === 'z' ? 0.8 : 0), y: anchor[1] + 0.6, z: anchor[2] + (across === 'x' ? 0.8 : 0), floor: door.f, yaw: 0, pitch: 0 }
    eye.yaw = Math.atan2(anchor[0] - eye.x, anchor[2] - eye.z)
    expect(house.target(eye)?.text).toMatch(/shower door/)
    house.interact(eye)
    for (let i = 0; i < 4; i++) house.update(1, 1000 * (i + 1))
    expect(door.off).toBe(true)
    expect(house.collide(middle[0], middle[1], door.f, { radius: 0.3 })).toBe(false)
  })
})

describe('a shower stall the interactables kit draws in a house is walked into', () => {
  const kit = { GameInteractables, GameInteractablesHousehold, GameInteractablesThree }
  const { house } = houseOf(planOf('sobrado', 1), { interactives: kit })
  const iv = house.interactives!
  const door = (): ReturnType<typeof iv.solidColliders>[number] | undefined => iv.solidColliders().find((c) => c.id.endsWith('glass_door'))

  it('collides by the walls and the glass of the stall, never by its footprint, and by its door only while it is shut', () => {
    const shut = door()
    expect(shut, 'the stall of the kit gives its door as a collider').toBeDefined()
    const d = shut!
    expect(Math.max(d.hw, d.hd) * 2).toBeGreaterThanOrEqual(0.7)
    expect(house.collide(d.cx, d.cz, d.floor, { radius: 0.3 })).toBe(true)
    // no footprint box of the stall is left among the furniture colliders: its middle is free floor
    const stall = iv.entries.get(d.object)!
    expect(house.colliders.some((c) => c.type === 'furniture' && c.item === stall.entry.type)).toBe(false)
    iv.world.setPart(d.object, 'glass_door', 1, true)
    expect(door()).toBeUndefined()
    expect(house.collide(d.cx, d.cz, d.floor, { radius: 0.3 })).toBe(false)
    // and the body stands in the middle of the stall, between its walls and its glass
    const at = iv.world.get(d.object)!.transform
    expect(house.collide(at.x, at.z, d.floor, { radius: 0.3 })).toBe(false)
  })
})
