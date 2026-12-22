// @vitest-environment happy-dom
import '../../../test-support/canvas-2d'
import { describe, expect, it } from 'vitest'

import { measureDrawn, problemsOf } from './drawn-is-solid-helper'
import type { DrawnDebt } from './drawn-is-solid-helper'
import { makeHousesRoom } from './houses-scene-helper'

/** What the house draws and the world does not own yet. Each entry only shrinks. */
const HOUSE_DEBT: readonly DrawnDebt[] = [
  { match: /\/lot\/|^merge:cloth/, why: 'lot items (barbecue, laundry sink, kennel, clothes line, service post) and the top of the wall have no part (R7, R16)', groups: 6 },
  { match: /\/veg\//, why: 'the lot plants are one merged mesh per group, not world objects (R27 of the lot)', groups: 3 },
  { match: /\/(roof|tN)\/|roof_framing/, why: 'the ceiling slab is drawn over its part (from the ceiling up), the gutter faces along its run are asked from inside its own box, and the roof timber (roof.ts, worked on apart)', groups: 3 },
  { match: /\/fN\/|^part:tank|^part:lid_water/, why: 'wall finishes, frames and the water tank drawn over or beside their parts', groups: 9 },
  { match: /^part:(conduit|boxes|pipe|drain)/, why: 'installations drawn inside walls and thinner than their parts (utilities/, worked on apart)', groups: 10 },
  { match: /^(part|ix|dyn|static|merge):/, why: 'moving parts of the interactive objects of the house find no owner in the destruction world', groups: 34 },
]

/** The same house with no street: the room shows no lot, so the counts differ; same debts, same reasons. */
const ALONE_GROUPS = [0, 2, 3, 9, 10, 31]
const HOUSE_ALONE_DEBT: readonly DrawnDebt[] = HOUSE_DEBT.map((debt, index) => ({ ...debt, groups: ALONE_GROUPS[index]! }))

/** What the street draws that is no object of the world yet, and is not of this fix. */
const STREET_DEBT: readonly DrawnDebt[] = [
  { match: /^network:(mv|lv|telecom|drops)$/, why: 'a wire is no object of the world: it is cut through its pole or insulator', groups: 4 },
  { match: /^network:surface|^street:(kerb|beds|parking)$/, why: 'covers, boxes, kerbs (and their gutter), bed stones and bay paint are no objects of the world (the road lies 12 cm under y = 0 now: what stands on it below the measure\'s ground skin is the ground\'s, and one group of the four has no point left over it)', groups: 2 },
  { match: /^vehicle:/, why: 'the hulls of a standing vehicle leave out the wheels (the constraint owns them) and enclose the cabin: the same in the vehicles room and the district (the parked ones stand on the road, 12 cm under y = 0, so the lowest of their faces is under the measure\'s ground skin: one group less)', groups: 6, atMost: 0.2 },
  { match: /^street:trees$/, why: 'the drawn faces of a crown lie inside the coarse hulls of its parts, where a ray starting inside finds nothing', groups: 1, atMost: 0.35 },
]

describe('what is drawn is solid: the houses room', () => {
  it('a ray and a walking body find every drawn thing, but for the listed debt', async () => {
    const room = await makeHousesRoom({ withStreet: true })
    const measure = measureDrawn({ roots: room.roots(), world: room.world.destruction.world, blocked: room.blocked })
    expect(problemsOf(measure, [...STREET_DEBT, ...HOUSE_DEBT])).toEqual({ broken: [], paid: [] })
  }, 600000)

  it('the house alone, with no street, owes the same house debt', async () => {
    const room = await makeHousesRoom({ withStreet: false })
    const measure = measureDrawn({ roots: room.roots(), world: room.world.destruction.world, blocked: room.blocked })
    expect(problemsOf(measure, HOUSE_ALONE_DEBT)).toEqual({ broken: [], paid: [] })
  }, 600000)

  it('a shot from outside stops on a parked car, a pole and a tree, and the car stops a walking body', async () => {
    const room = await makeHousesRoom({ withStreet: true })
    const solids = room.site!.solids!()
    const firstShot = (kind: string) => {
      const solid = solids.find((candidate) => String(candidate.key).startsWith(kind))!
      const [x, , z] = solid.center
      expect(room.blocked(x, z, 0.15)).toBe(true)
      // across the street from the road side, at the height of a car door
      return room.world.destruction.world.raycast([x, 0.7, z - 3], [0, 0, 1], 3.5)?.object
    }
    expect(firstShot('car:')).toMatch(/^parked:/)
    expect(firstShot('net:')).toMatch(/^net:/)
    expect(firstShot('tree:')).toMatch(/^tree:/)
  }, 600000)
})
