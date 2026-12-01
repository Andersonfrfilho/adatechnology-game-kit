import { describe, expect, it } from 'vitest'

import { createDestruction } from '../src'
import type { DestructibleSpec, DestructionWorld, RayHit, Vec3 } from '../src'

const can = (): DestructibleSpec => ({ name: 'can', parts: [{ id: 'body', material: 'aluminium', shape: { kind: 'box', size: [0.2, 0.2, 0.2] }, position: [0, 0, 0] }] })
const slab = (): DestructibleSpec => ({ name: 'slab', parts: [{ id: 'top', material: 'concrete', shape: { kind: 'box', size: [40, 0.2, 40] }, position: [0, 0, 0] }] })

/** A row of cans 1.5 m apart along x (a room of many small things) and a slab under them (a big thing, more cells than the grid keeps it in). */
function room(): { world: DestructionWorld; cans: string[] } {
  const world = createDestruction()
  world.add(slab(), { position: [0, -0.1, 0] })
  const cans: string[] = []
  for (let i = 0; i < 20; i++) cans.push(world.add(can(), { position: [-15 + i * 1.5, 0.5, 0] }))
  return { world, cans }
}

/** The same ray, short (the air's step: the ray grid) and long enough that it scans every object: the same answer. */
function bothWays(world: DestructionWorld, origin: Vec3, direction: Vec3, length: number): [RayHit | null, RayHit | null] {
  const short = world.raycast(origin, direction, length)
  const long = world.raycast(origin, direction, 1e4)
  return [short, long && long.distance <= length ? long : null]
}

describe('the ray grid: a short ray asks only the objects near it', () => {
  it('meets what a scan of every object meets, along every way from every can', () => {
    const { world } = room()
    const ways: Vec3[] = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, -1, 0], [0.6, -0.8, 0], [-0.6, 0, 0.8]]
    let met = 0
    for (let x = -16; x <= 16; x += 0.37) {
      for (const way of ways) {
        const [short, long] = bothWays(world, [x, 0.5, 0], way, 0.9)
        expect(short?.object ?? null).toBe(long?.object ?? null)
        expect(short?.distance ?? null).toBe(long?.distance ?? null)
        if (short) met++
      }
    }
    expect(met).toBeGreaterThan(50)
  })

  it('follows an object the host moves: a short ray meets it where it is now, not where it was', () => {
    const { world, cans } = room()
    const moved = cans[0]!
    expect(world.raycast([-15, 0.5, -0.5], [0, 0, 1], 0.9)?.object).toBe(moved)
    world.setTransform(moved, [12.75, 0.5, 5], [0, 0, 0, 1])
    expect(world.raycast([-15, 0.5, -0.5], [0, 0, 1], 0.9)?.object ?? null).not.toBe(moved)
    expect(world.raycast([12.75, 0.5, 4.5], [0, 0, 1], 0.9)?.object).toBe(moved)
  })

  it('follows a part the host poses away from its object', () => {
    const { world, cans } = room()
    const posed = cans[3]!
    world.setPartPose(posed, 'body', [0, 0, 6])
    expect(world.raycast([-10.5, 0.5, 5.5], [0, 0, 1], 0.9)?.object).toBe(posed)
  })

  it('forgets an object the host removes, and asks one it adds', () => {
    const { world, cans } = room()
    world.remove(cans[5]!)
    expect(world.raycast([-7.5, 0.5, -0.5], [0, 0, 1], 0.9)?.object ?? null).toBeNull()
    const added = world.add(can(), { position: [-7.5, 0.5, 0] })
    expect(world.raycast([-7.5, 0.5, -0.5], [0, 0, 1], 0.9)?.object).toBe(added)
  })
})
