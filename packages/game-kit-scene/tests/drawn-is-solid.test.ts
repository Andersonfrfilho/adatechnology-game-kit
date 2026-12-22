// @vitest-environment happy-dom
import '../../../test-support/canvas-2d'
import { describe, expect, it } from 'vitest'

import { measureDrawn, problemsOf } from './drawn-is-solid-helper'
import type { DrawnDebt } from './drawn-is-solid-helper'
import { makeHousesRoom } from './houses-scene-helper'

/** What the house draws and the world does not own yet. Each entry only shrinks. */
const HOUSE_DEBT: readonly DrawnDebt[] = [
  { match: /\/lot\//, why: 'what is left unowned on the lot: the top of the wall (R7) and the faces inside the cavities of the barbecue, the kennel and the tub, where a ray 25 cm out starts inside the opposite wall; the objects themselves (barbecue, laundry tub, kennel, meter box, mailbox, bin, clothes line) are pieces of the house now (R16)', groups: 4, atMost: 0.7 },
  { match: /^merge:cloth/, why: 'the laundry hung on the clothes line is a merged mesh of its own (animation/clotheslines.ts), not a part of the line', groups: 2 },
  { match: /\/veg\//, why: 'the lot plants are one merged mesh per group, not world objects (R27 of the lot)', groups: 3 },
  { match: /\/(roof|tN)\/|roof_framing/, why: 'the ceiling slab is drawn over its part (from the ceiling up), the gutter faces along its run are asked from inside its own box, and the roof timber (roof.ts, worked on apart)', groups: 3 },
  { match: /\/fN\/|^part:tank|^part:lid_water/, why: 'wall finishes, frames and the water tank drawn over or beside their parts', groups: 9 },
  { match: /^part:(conduit|boxes|pipe|drain)/, why: 'installations drawn inside walls and thinner than their parts (utilities/, worked on apart)', groups: 10 },
  { match: /^(part|ix|dyn|static|merge):/, why: 'moving parts of the interactive objects of the house find no owner in the destruction world', groups: 33 },
]

/** The same house with no street: the room shows no lot, so the counts differ; same debts, same reasons. */
const ALONE_GROUPS = [0, 0, 2, 3, 9, 10, 31]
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

  it('a shot dents the barbecue, the laundry tub, the kennel, the mailbox and the bin of the lot, and a blast takes them away', async () => {
    const room = await makeHousesRoom({ withStreet: true })
    const world = room.world.destruction.world
    // (x, z) in the room of the lot's objects, seed 1: the house stands turned 180 degrees about its middle (5.5, 5.5)
    const lot: ReadonlyArray<readonly [string, number, number]> = [['bbq', 0, -5.93], ['utility_sink', -3.11, -5.85], ['dog_house', 6.22, -10.63], ['mailbox', -5.45, 11.5], ['wheelie_bin', 0, -10.68]]
    for (const [type, x, z] of lot) {
      const find = () => {
        for (const y of [0.4, 0.7, 1.0, 1.4]) {
          for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
            const hit = world.raycast([x - dx * 1.2, y, z - dz * 1.2], [dx, 0, dz], 1.2)
            if (hit && String(hit.part).startsWith(`lot_object:${type}:`)) return { hit, dx, dz }
          }
        }
        return null
      }
      const found = find()
      expect(found, type).not.toBeNull()
      const { hit, dx, dz } = found!
      const point = hit.point as [number, number, number]
      const shot = world.hitPart(String(hit.object), String(hit.part), { type: 'ballistic', point, direction: [dx, 0, dz], energy: 3500, caliber: 0.0076 } as never)
      expect(shot?.damage, type).toBeGreaterThan(0)
      expect(shot?.events.length, type).toBeGreaterThan(0)
      world.hitPart(String(hit.object), String(hit.part), { type: 'blunt', point, direction: [dx, 0, dz], energy: 5e6, radius: 1.5 } as never)
      for (let frame = 0; frame < 60; frame++) room.step(1)
      expect(find(), type).toBeNull()
    }
  }, 600000)
})
