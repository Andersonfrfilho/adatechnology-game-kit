import { checkSpec } from '@adatechnology/game-contracts'
import type { DestructibleSpec, PartShape, PartSpec } from '@adatechnology/game-contracts'
import { describe, expect, it } from 'vitest'

import { createDestruction, MATERIALS, partVolume, projectedArea } from '../src'
import { aabbOf, distanceToShape, rayShape, shapeArea, shapeBound, shapeDims, surfacePoint } from '../src/math'
import { rayShapeInto } from '../src/ray-into'

/** Half of a 1 x 1 m sheet 7 cm thick cut along its diagonal (x + z = 0): the corner at (0.5, 0.5) is gone. */
const HALF: PartShape = { kind: 'prism', outline: [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5]], height: 0.07 }
/** The same triangle the other way round. */
const HALF_CW: PartShape = { kind: 'prism', outline: [[-0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]], height: 0.07 }

describe('a prism part is the slab its outline draws, not the box around it', () => {
  for (const [name, shape] of [['counter-clockwise', HALF], ['clockwise', HALF_CW]] as const) {
    it(`${name}: a ray straight down meets it inside the outline and passes the cut corner`, () => {
      const hit = rayShape(shape, [-0.2, 1, -0.2], [0, -1, 0])
      expect(hit?.t0).toBeCloseTo(1 - 0.035, 9)
      expect(hit?.t1).toBeCloseTo(1 + 0.035, 9)
      expect(hit?.n0).toEqual([0, 1, 0])
      expect(hit?.n1).toEqual([0, -1, 0])
      expect(rayShape(shape, [0.3, 1, 0.3], [0, -1, 0])).toBeNull()
    })

    it(`${name}: a ray across meets the cut edge with that edge's normal`, () => {
      const hit = rayShape(shape, [2, 0, -0.25], [-1, 0, 0])!
      expect(hit.t0).toBeCloseTo(1.75, 9)
      expect(hit.n0[0]).toBeCloseTo(Math.SQRT1_2, 9)
      expect(hit.n0[2]).toBeCloseTo(Math.SQRT1_2, 9)
      expect(hit.t1).toBeCloseTo(2.5, 9)
      expect(hit.n1[0]).toBe(-1)
      expect(Math.abs(hit.n1[2])).toBe(0)
      // the pooled version answers the same
      const out = { t0: 0, t1: 0, n0: [0, 0, 0] as [number, number, number] }
      expect(rayShapeInto(shape, [2, 0, -0.25], [-1, 0, 0], out)).toBe(true)
      expect(out.t0).toBeCloseTo(hit.t0, 12)
      expect(out.t1).toBeCloseTo(hit.t1, 12)
      expect(out.n0[0]).toBeCloseTo(hit.n0[0], 12)
      expect(rayShapeInto(shape, [0.3, 1, 0.3], [0, -1, 0], out)).toBe(false)
    })

    it(`${name}: distance, nearest surface, volume, area and bounds follow the outline`, () => {
      expect(distanceToShape(shape, [0.5, 0, 0.5])).toBeCloseTo(Math.SQRT1_2, 9)
      expect(distanceToShape(shape, [0.5, 1, 0.5])).toBeCloseTo(Math.hypot(Math.SQRT1_2, 1 - 0.035), 9)
      expect(distanceToShape(shape, [-0.2, 0, -0.2])).toBe(0)
      const top = surfacePoint(shape, [-0.2, 0.01, -0.2])
      expect(top.point[1]).toBeCloseTo(0.035, 9)
      expect(top.normal).toEqual([0, 1, 0])
      const edge = surfacePoint(shape, [0.5, 0, 0.5])
      expect(edge.point[0]).toBeCloseTo(0, 9)
      expect(edge.point[2]).toBeCloseTo(0, 9)
      expect(partVolume(shape)).toBeCloseTo(0.5 * 0.07, 12)
      expect(shapeArea(shape)).toBeCloseTo(2 * 0.5 + (1 + 1 + Math.SQRT2) * 0.07, 9)
      expect(shapeDims(shape)).toEqual([1, 0.07, 1])
      expect(shapeBound(shape)).toBeCloseTo(Math.hypot(0.5, 0.035, 0.5), 9)
      expect(projectedArea(shape, [0, 1, 0])).toBeCloseTo(0.5, 9)
      expect(projectedArea(shape, [1, 0, 0])).toBeCloseTo(1 * 0.07, 9)
      const turned = aabbOf(shape, [0, 0, 0], [0, 0, 0, 1])
      expect(turned.min[1]).toBeCloseTo(-0.035, 9)
      expect(turned.max[0]).toBeCloseTo(0.5, 9)
    })
  }

  it('the contract takes a convex outline and refuses a bent one or one in a line', () => {
    const spec = (outline: ReadonlyArray<readonly [number, number]>): DestructibleSpec => ({ parts: [{ id: 'p', material: 'ceramic', shape: { kind: 'prism', outline, height: 0.07 }, position: [0, 0, 0] }] })
    expect(checkSpec(spec([[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5]])).ok).toBe(true)
    expect(checkSpec(spec([[0, 0], [1, 0], [0.2, 0.2], [0, 1]])).ok).toBe(false)
    expect(checkSpec(spec([[0, 0], [1, 0], [2, 0]])).ok).toBe(false)
  })
})

/** A sheet of clay tiles laid on a 45° slope: the half on the slope of `shape`, held on its eave. */
const tiles = (shape: PartShape): DestructibleSpec => ({
  name: 'tiles',
  parts: [{ id: 'tiles', material: 'ceramic', shape, position: [0, 3, 0], rotation: [0, 0, Math.PI / 4], anchored: true } satisfies PartSpec],
})
const BOX: PartShape = { kind: 'box', size: [1, 0.07, 1] }
/** A world point of the sheet's own (x, y, z), the sheet tilted 45° about z at (0, 3, 0). */
const onSheet = (x: number, y: number, z: number): [number, number, number] => [x * Math.SQRT1_2 - y * Math.SQRT1_2, 3 + x * Math.SQRT1_2 + y * Math.SQRT1_2, z]

describe('in the world, a prism part is met, hit and weighed as its outline', () => {
  it('a ray down meets the tilted sheet where it is and passes where its corner was cut', () => {
    const world = createDestruction({ seed: 1 })
    world.add(tiles(HALF), { id: 't' })
    const inside = onSheet(-0.2, 0, -0.2)
    expect(world.raycast([inside[0], 10, inside[2]], [0, -1, 0])?.part).toBe('tiles')
    const cut = onSheet(0.3, 0, 0.3)
    expect(world.raycast([cut[0], 10, cut[2]], [0, -1, 0])).toBeNull()
    const box = createDestruction({ seed: 1 })
    box.add(tiles(BOX), { id: 't' })
    expect(box.raycast([cut[0], 10, cut[2]], [0, -1, 0])?.part).toBe('tiles')
  })

  it('it weighs its own volume of its material, not its box', () => {
    const world = createDestruction({ seed: 1 })
    world.add(tiles(HALF), { id: 't' })
    expect(world.part('t', 'tiles')?.mass).toBeCloseTo(MATERIALS.find((m) => m.id === 'ceramic')!.density * 0.5 * 0.07, 6)
  })

  it('a charge over the cut corner reaches it less than it reaches the whole box, and the same bytes give the same world', () => {
    const blast = (shape: PartShape) => {
      const world = createDestruction({ seed: 7 })
      world.add(tiles(shape), { id: 't' })
      const at = onSheet(0.45, 0.25, 0.45)
      world.explode(at, 20000, 3)
      const part = world.part('t', 'tiles')!
      return { kept: part.hp / part.maxHp, bytes: JSON.stringify(world.serialize()) }
    }
    const half = blast(HALF), whole = blast(BOX)
    expect(half.kept).toBeGreaterThan(whole.kept)
    expect(blast(HALF).bytes).toBe(half.bytes)
  })

  it('it breaks within its outline: no fragment is born in the corner that was cut off', () => {
    const world = createDestruction({ seed: 3 })
    world.add(tiles(HALF), { id: 't' })
    const centres: [number, number, number][] = []
    world.on('fracture', (e) => {
      if (e.type === 'fracture') for (const f of e.fragments ?? []) centres.push(f.center)
    })
    world.explode(onSheet(-0.2, 0.2, -0.2), 400000, 4)
    expect(centres.length).toBeGreaterThan(0)
    // back into the sheet's own frame: turned -45° about z about (0, 3, 0)
    for (const [x, y, z] of centres) {
      const lx = x * Math.SQRT1_2 + (y - 3) * Math.SQRT1_2
      expect(lx + z, `${lx.toFixed(3)}, ${z.toFixed(3)}`).toBeLessThanOrEqual(1e-9)
    }
  })
})
