import { describe, expect, it } from 'vitest'

import type { ShapeDesc, Vec3 } from '@adatechnology/game-physics'
import { createJoltEngine } from '../src/index'

/** A 2 x 2 m floor of two triangles in world space at height `y`, centred on `x`. */
const floor = (x: number, y: number): ShapeDesc => ({
  kind: 'trimesh',
  vertices: new Float32Array([x - 1, y, -1, x + 1, y, -1, x + 1, y, 1, x - 1, y, 1]),
  indices: new Uint32Array([0, 2, 1, 0, 3, 2]),
})

const ORIGIN: Vec3 = [0, 0, 0]

describe("a fixed object's parts as children of one static compound (the parts of a house in a few bodies)", () => {
  it('a ray names the child it hits by its tag, a child added later is hit where it was put, and a child taken out is no longer hit', async () => {
    const world = (await createJoltEngine()).createWorld()
    // triangles in world space (the body at the origin) and a box placed in the body's frame
    const body = world.createBody({
      shape: { kind: 'compound', mutable: true, children: [{ shape: floor(0, 1), position: ORIGIN, tag: 0 }, { shape: { kind: 'box', half: [0.5, 0.5, 0.5] }, position: [4, 0.5, 0], tag: 1 }] },
      motion: 'static',
      position: ORIGIN,
      layer: 'static',
      user: 0,
    })
    const down = (x: number): { tag: number; distance: number } | null => {
      const hit = world.rayFirst([x, 5, 0], [0, -1, 0], 10, { layers: ['static'] })
      return hit ? { tag: hit.tag, distance: hit.distance } : null
    }
    expect(down(0)?.tag).toBe(0)
    expect(down(0)?.distance).toBeCloseTo(4, 3)
    expect(down(4)?.tag).toBe(1)
    expect(down(4)?.distance).toBeCloseTo(4, 3)
    const added = world.addChildShape(body, floor(8, 2), { position: ORIGIN }, 7)
    expect(added).toBe(2)
    expect(down(8)?.tag).toBe(7)
    expect(down(8)?.distance).toBeCloseTo(3, 3)
    world.setChildShape(body, 0, null)
    expect(down(0)).toBeNull()
    // the others stay where they were and keep their tags
    expect(down(4)?.tag).toBe(1)
    expect(down(8)?.tag).toBe(7)
    world.setChildShape(body, added, null)
    expect(down(8)).toBeNull()
    expect(world.addChildShape(body, floor(8, 2), { position: ORIGIN }, 9)).toBe(3)
    world.dispose()
  })

  it('a box dropped on a child added later lands on it, and contacts name that child', async () => {
    const world = (await createJoltEngine()).createWorld({ fixedStep: 1 / 120 })
    const body = world.createBody({ shape: { kind: 'compound', mutable: true, children: [{ shape: floor(0, 0), position: ORIGIN, tag: 0 }] }, motion: 'static', position: ORIGIN, layer: 'static', user: 0 })
    world.addChildShape(body, floor(5, 1), { position: ORIGIN }, 3)
    const box = world.createBody({ shape: { kind: 'box', half: [0.2, 0.2, 0.2] }, motion: 'dynamic', mass: 2, position: [5, 2, 0], user: 1 })
    const tags = new Set<number>()
    const pose = new Float64Array(7)
    for (let i = 0; i < 120; i++) {
      world.step(1 / 120)
      const c = world.contacts
      for (let r = 0; r < c.count; r++) {
        if (c.a[r] === body) tags.add(c.tagA[r]!)
        if (c.b[r] === body) tags.add(c.tagB[r]!)
      }
    }
    world.readPose(box, pose, 0)
    expect(pose[1]).toBeCloseTo(1.2, 1)
    expect([...tags]).toEqual([3])
    world.dispose()
  })
})
