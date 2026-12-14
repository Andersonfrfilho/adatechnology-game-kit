// @vitest-environment happy-dom
import '../../../test-support/canvas-2d'
import type * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { makeHousesRoom } from './houses-scene-helper'

type Room = Awaited<ReturnType<typeof makeHousesRoom>>

const solidOf = (room: Room, prefix: string) => room.site!.solids!().find((solid) => String(solid.key).startsWith(prefix))!

/** Blows on the part that holds the thing up, until it is not whole. */
function fell(room: Room, id: string, part: string): void {
  const { world } = room.world.destruction
  const [x, , z] = room.site!.solids!().find((solid) => solid.key === id)!.center
  for (let blow = 0; blow < 40; blow++) {
    const status = world.part(id, part)?.status
    if (status !== 'intact' && status !== 'damaged') break
    world.hitPart(id, part, { type: 'blunt', point: [x, 0.5, z], direction: [1, 0, 0], energy: 2e6, mass: 2000 })
    room.step(2)
  }
  room.step(5)
}

/** The index arrays of the merged trees, as drawn now. */
function mergedIndices(room: Room): number[][] {
  const out: number[][] = []
  for (const root of room.site!.drawn()!.furniture) {
    if (root.name !== 'street:trees') continue
    root.traverse((object) => {
      const index = (object as THREE.Mesh).geometry?.index
      if (index) out.push(Array.from(index.array))
    })
  }
  return out
}

describe('the street of the houses room, after something happens to it', () => {
  it.each([
    ['tree:', 'trunk'],
    ['net:', 'mast'],
  ])('a %s brought down is a way through', async (kind, part) => {
    const room = await makeHousesRoom({ withStreet: true })
    const solid = solidOf(room, kind)
    const [x, , z] = solid.center
    expect(room.blocked(x, z, 0.1)).toBe(true)
    fell(room, String(solid.key), part)
    expect(room.site!.solids!().map((entry) => entry.key)).not.toContain(solid.key)
  }, 600000)

  it.each(['collapsed', 'melted', 'ashes'] as const)('a pole whose mast is %s is a way through', async (status) => {
    const room = await makeHousesRoom({ withStreet: true })
    const { world } = room.world.destruction
    const solid = solidOf(room, 'net:')
    const id = String(solid.key)
    const [x, , z] = solid.center
    const entry = world.serializeObject(id)!
    entry.state.parts.find((part) => part.id === 'mast')!.status = status
    world.loadObject(entry)
    // the world's own events of the pole, from a blast up by its crossarm that the mast takes: what the street hears
    world.explode([x + 1, 8, z], 5e6, 4)
    room.step(10)
    expect(world.part(id, 'mast')?.status).toBe(status)
    expect(room.site!.solids!().map((found) => found.key)).not.toContain(solid.key)
  }, 600000)

  it('a tree shot at, taken down with its stage and stood again is drawn again', async () => {
    const room = await makeHousesRoom({ withStreet: true })
    const before = mergedIndices(room)
    expect(before.length).toBeGreaterThan(0)
    const [x, , z] = solidOf(room, 'tree:').center
    const hit = room.world.destruction.world.raycast([x, 0.7, z - 3], [0, 0, 1], 3.5)!
    room.world.destruction.world.hit(hit.object, { type: 'ballistic', point: hit.point, direction: [0, 0, 1], energy: 500, caliber: 9, mass: 0.008 })
    room.step(5)
    expect(mergedIndices(room)).not.toEqual(before)
    room.site!.setLevel(2)
    room.site!.setLevel(99)
    expect(mergedIndices(room)).toEqual(before)
  }, 600000)

  it('the obstacles asked every step are one list, rebuilt only when something happens to them', async () => {
    const room = await makeHousesRoom({ withStreet: true })
    const list = room.site!.solids!()
    const drawings = vi.spyOn(room.site!.drawn()!.networks, 'poleDrawing')
    for (let index = 0; index < 100; index++) room.site!.collide!(0, 0, 0.3)
    expect(room.site!.solids!()).toBe(list)
    expect(drawings).not.toHaveBeenCalled()
  }, 600000)

  it('the wires of a touched pole are drawn again after the poles are taken down', async () => {
    const room = await makeHousesRoom({ withStreet: true })
    const networks = room.site!.drawn()!.networks
    const hidden = new Set<string>()
    const setSpanVisible = networks.setSpanVisible.bind(networks)
    vi.spyOn(networks, 'setSpanVisible').mockImplementation((id, visible) => {
      if (visible) hidden.delete(id)
      else hidden.add(id)
      setSpanVisible(id, visible)
    })
    fell(room, String(solidOf(room, 'net:').key), 'mast')
    expect(hidden.size).toBeGreaterThan(0)
    room.site!.setLevel(2)
    expect([...hidden]).toEqual([])
  }, 600000)
})
