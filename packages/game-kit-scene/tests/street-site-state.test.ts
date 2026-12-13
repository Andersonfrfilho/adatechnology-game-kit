import type * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { makeHousesRoom } from './houses-scene-helper'

type Room = Awaited<ReturnType<typeof makeHousesRoom>>

const solidOf = (room: Room, prefix: string) => room.site!.solids!().find((solid) => String(solid.key).startsWith(prefix))!

/** A charge at the foot of the thing: whatever way it gives (broken, collapsed, split off as a loose piece), it is no longer in its place. */
function fell(room: Room, [x, , z]: readonly number[]): void {
  room.world.destruction.world.explode([x! + 0.4, 0.5, z!], { energy: 4e7, radius: 3 })
  room.step(90)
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
  it.each(['tree:', 'net:'])('a %s brought down is a way through', async (kind) => {
    const room = await makeHousesRoom({ withStreet: true })
    const solid = solidOf(room, kind)
    const [x, , z] = solid.center
    expect(room.blocked(x, z, 0.1)).toBe(true)
    fell(room, solid.center)
    expect(room.site!.solids!().map((entry) => entry.key)).not.toContain(solid.key)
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
    fell(room, solidOf(room, 'net:').center)
    expect(hidden.size).toBeGreaterThan(0)
    room.site!.setLevel(2)
    expect([...hidden]).toEqual([])
  }, 600000)
})
