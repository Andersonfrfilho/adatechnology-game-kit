import { describe, expect, it } from 'vitest'

import { create, createRecorder, POOL, poolLayout } from '../src'
import type { Primitive } from '../src'
import { itemFor, stubDocument } from './helpers'

const props = create(undefined, { document: stubDocument() })
type Box = Extract<Primitive, { kind: 'box' }>

/** The pool drawn at `w` by `d` metres of water: its boxes and its water. */
const draw = (w: number, d: number): { boxes: Box[]; water: Extract<Primitive, { kind: 'plane' }>[] } => {
  const { api, primitives } = createRecorder()
  props.builders.pool(itemFor(w, d, 0.1), api)
  return {
    boxes: primitives.filter((p): p is Box => p.kind === 'box'),
    water: primitives.filter((p): p is Extract<Primitive, { kind: 'plane' }> => p.kind === 'plane' && p.material === 'water'),
  }
}
const EDGE = 1e-9
/** Whether the point is in the box or on its face (two boxes meeting on a seam leave no hole between them). */
const inside = (b: Box, x: number, y: number, z: number): boolean =>
  b.ry === 0 && b.rx === 0 && b.rz === 0 && x >= b.x - b.w / 2 - EDGE && x <= b.x + b.w / 2 + EDGE && y >= b.y - EDGE && y <= b.y + b.h + EDGE && z >= b.z - b.d / 2 - EDGE && z <= b.z + b.d / 2 + EDGE

// the sizes of the residential catalogue (pool, pool_large, pool_small, pool_medium) and the props' own
const SIZES: Array<[number, number]> = [[7, 3.5], [9, 4.5], [5, 2.6], [6, 3], [4.5, 2.8]]

describe.each(SIZES)('the pool of %s x %s m is dug into the ground', (w, d) => {
  const { boxes, water } = draw(w, d)
  const layout = poolLayout(w, d)

  it('its water lies under the coping and 1.4 m over the floor, not on the ground', () => {
    expect(water).toHaveLength(1)
    const copingTop = Math.max(...boxes.filter((b) => b.material === 'plain').map((b) => b.y + b.h))
    expect(copingTop).toBeCloseTo(POOL.copingThickness, 6)
    expect(water[0]!.y).toBeCloseTo(copingTop - POOL.freeboard, 6)
    expect(water[0]!.y).toBeLessThan(0)
    // the floor's tiles: the box under the whole water
    const floor = boxes.find((b) => Math.abs(b.w - w) < 1e-9 && Math.abs(b.d - d) < 1e-9)
    expect(floor).toBeDefined()
    expect(water[0]!.y - (floor!.y + floor!.h)).toBeCloseTo(POOL.waterDepth, 6)
    expect(Math.min(...boxes.map((b) => b.y))).toBeCloseTo(layout.bottom, 6)
  })

  it('has a floor and four walls with no hole into the ground: behind every point of the water`s sides and bottom there is the shell', () => {
    const behind = 0.005
    const holes: string[] = []
    const check = (x: number, y: number, z: number): void => {
      if (!boxes.some((b) => inside(b, x, y, z))) holes.push(`${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}`)
    }
    for (let i = 0; i <= 20; i++) {
      for (let j = 1; j < 20; j++) {
        const y = layout.floor + ((-layout.floor) * j) / 20
        check(-w / 2 + (w * i) / 20, y, -d / 2 - behind)
        check(-w / 2 + (w * i) / 20, y, d / 2 + behind)
        check(-w / 2 - behind, y, -d / 2 + (d * i) / 20)
        check(w / 2 + behind, y, -d / 2 + (d * i) / 20)
        check(-w / 2 + (w * i) / 20, layout.floor - behind, -d / 2 + (d * j) / 20)
      }
    }
    expect(holes).toEqual([])
    // and the concrete goes on under the tiles down to the bottom of the cut
    for (const [x, z] of [[0, 0], [w / 2 + 0.1, 0], [0, -d / 2 - 0.1]] as const) expect(boxes.some((b) => inside(b, x, layout.bottom + 0.01, z))).toBe(true)
  })

  it('the coping covers the edge of the cut: it reaches past the pit onto the deck', () => {
    const [x0, z0, x1, z1] = layout.pit
    const coping = boxes.filter((b) => b.y === 0 && Math.abs(b.h - POOL.copingThickness) < 1e-9)
    for (const [x, z] of [[x1 + 0.2, 0], [x0 - 0.2, 0], [0, z1 + 0.2], [0, z0 - 0.2], [x1 + 0.2, z1 + 0.2]] as const) expect(coping.some((b) => inside(b, x, 0.02, z))).toBe(true)
  })

  it('has a ladder set in the deck whose rails go down into the water, with treads under the water', () => {
    const steel = boxes.filter((b) => b.material === 'metal')
    const { ladder } = layout
    for (const s of [-1, 1]) {
      const x = ladder.x + s * ladder.halfWidth
      const rail = steel.filter((b) => Math.abs(b.x - x) < 1e-9)
      // the post's foot is in the deck, outside the water, under the coping's top
      const post = rail.find((b) => b.z > d / 2 && b.y < POOL.copingThickness)
      expect(post).toBeDefined()
      // the leg goes from over the coping to under the water, in the water
      const leg = rail.find((b) => Math.abs(b.z) < d / 2 && b.y < layout.water - 1 && b.y + b.h > POOL.copingThickness)
      expect(leg).toBeDefined()
    }
    const treads = steel.filter((b) => Math.abs(b.x - ladder.x) < 1e-9 && b.h < 0.05)
    expect(treads.length).toBeGreaterThanOrEqual(3)
    for (const tread of treads) expect(tread.y + tread.h).toBeLessThan(layout.water)
    expect(Math.min(...treads.map((t) => t.y))).toBeLessThan(layout.floor + 0.5)
    expect(ladder.foot[1]).toBeCloseTo(layout.floor, 6)
    expect(ladder.exit[1]).toBeCloseTo(POOL.copingThickness, 6)
    expect(ladder.exit[2]).toBeGreaterThan(layout.pit[3])
  })
})
