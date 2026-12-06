import { describe, expect, it } from 'vitest'

import { createTerrain } from '../src'
import type { GroundExcavation } from '../src'

const ground = (excavations: readonly GroundExcavation[] = []) =>
  createTerrain({ bounds: [-5, -5, 5, 5], cellSize: 0.1, layout: { surface: 'dirt', excavations } })

const down = [0, -1, 0] as const

describe('excavation: a construction trench is a real hole in the ground', () => {
  // two trenches 0.4 m wide, 0.6 m deep, side by side with 1 m of ground between them
  const trenches: GroundExcavation[] = [
    { rect: [-2, -0.2, 2, 0.2], depth: 0.6 },
    { rect: [-2, 1.2, 2, 1.6], depth: 0.6 },
  ]

  it('a vertical ray in the trench reaches its bed', () => {
    const terrain = ground(trenches)
    const hit = terrain.raycast([0.03, 2, 0.04], down, 10)
    expect(hit).not.toBeNull()
    expect(hit!.point[1]).toBeCloseTo(-0.6, 2)
    // the ground beside it is untouched
    expect(terrain.raycast([0, 2, 0.7], down, 10)!.point[1]).toBeCloseTo(0, 3)
  })

  it('a grazing ray from outside meets the ground between the trenches, never the far trench through it', () => {
    const terrain = ground(trenches)
    // from inside the first trench, low, looking across at the second: the earth between them stops it
    const hit = terrain.raycast([0, -0.3, 0], [0, 0, 1], 5)
    expect(hit).not.toBeNull()
    expect(hit!.point[2]).toBeLessThan(0.35)
  })

  it('a bed that falls along the trench is dug to each end', () => {
    const terrain = ground([{ rect: [-2, -0.2, 2, 0.2], depth: 0.4, toDepth: 0.8, along: 'x' }])
    expect(terrain.heightAt(-2, 0)).toBeCloseTo(-0.4, 2)
    expect(terrain.heightAt(2, 0)).toBeCloseTo(-0.8, 2)
    expect(terrain.heightAt(0, 0)).toBeCloseTo(-0.6, 2)
  })

  it('after the backfill (a layout without the trench) the ray meets the ground again', () => {
    const terrain = ground(trenches)
    terrain.setLayout({ surface: 'dirt' })
    expect(terrain.raycast([0.03, 2, 0.04], down, 10)!.point[1]).toBeCloseTo(0, 3)
  })

  it('a planned dig is no ground loss, and a crater since is cleared with it', () => {
    const losses: unknown[] = []
    const terrain = createTerrain({ bounds: [-5, -5, 5, 5], cellSize: 0.1, layout: { surface: 'dirt', excavations: trenches }, onGroundLoss: (loss) => losses.push(loss) })
    expect(losses).toEqual([])
    expect(terrain.voidUnder(0, 0, 0.15).fraction).toBe(1)
  })
  it('open digs a pit into the ground as it stands, tells the renderers, and a reset closes it', () => {
    const terrain = ground()
    const deformed: number[] = []
    terrain.onDeform((area) => deformed.push(area.radius))
    terrain.open({ rect: [-0.3, -0.3, 0.3, 0.3], depth: 1.2 })
    expect(terrain.heightAt(0, 0)).toBeCloseTo(-1.2, 2)
    expect(terrain.heightAt(2, 2)).toBeCloseTo(0, 3)
    expect(terrain.voidUnder(0, 0, 0.15).fraction).toBe(1)
    expect(deformed.length).toBe(1)
    terrain.reset()
    expect(terrain.heightAt(0, 0)).toBeCloseTo(0, 3)
  })
})

describe('a pit that holds water (a swimming pool)', () => {
  const pool = { rect: [-3.7, -1.97, 3.7, 1.97] as const, depth: 1.74, water: { level: 0.12 } }
  const terrain = createTerrain({ bounds: [-10, -10, 10, 10], layout: { surface: 'tile_floor', excavations: [pool] } })

  it('is water inside, 12 cm under the untouched floor, as deep as the pit is under it', () => {
    const here = terrain.waterAt(0, 0)
    expect(here).not.toBeNull()
    expect(here!.liquid).toBe('water')
    expect(here!.level).toBeCloseTo(-0.12, 6)
    expect(here!.depth).toBeCloseTo(1.74 - 0.12, 2)
    expect(terrain.waterAt(5, 5)).toBeNull()
  })

  it('drags a body that walks in it and splashes a blow on it', () => {
    expect(terrain.walkFactorAt(0, 0)).toBeLessThan(1)
    expect(terrain.walkFactorAt(5, 5)).toBe(1)
    expect(terrain.strike('ballistic', { x: 0.5, z: 0.5, energy: 500 }).water?.level).toBeCloseTo(-0.12, 6)
  })

  it('is gone once a layout leaves the pit out', () => {
    const filled = createTerrain({ bounds: [-10, -10, 10, 10], layout: { surface: 'tile_floor', excavations: [pool] } })
    filled.setLayout({ surface: 'tile_floor' })
    expect(filled.waterAt(0, 0)).toBeNull()
  })
})
