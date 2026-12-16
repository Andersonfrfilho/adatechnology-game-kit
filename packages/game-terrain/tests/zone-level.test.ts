import { describe, expect, it } from 'vitest'

import { createTerrain } from '../src'
import type { GroundLayout } from '../src'

const bounds = [-5, -5, 5, 5] as const
const ground = (layout: GroundLayout, baseHeight?: (x: number, z: number) => number) =>
  createTerrain({ bounds: [...bounds], cellSize: 0.1, layout, ...(baseHeight ? { baseHeight } : {}) })

describe('zone level: a zone of the ground declares its own height', () => {
  const lowered: GroundLayout = { surface: 'concrete_slab', zones: [{ rect: [-2, -2, 2, 2], surface: 'asphalt', level: -0.12 }] }

  it('heightAt, the ray and the height grid read the level inside the zone and 0 outside it', () => {
    const terrain = ground(lowered)
    expect(terrain.heightAt(0, 0)).toBeCloseTo(-0.12, 5)
    expect(terrain.heightAt(1.97, -1.93)).toBeCloseTo(-0.12, 5)
    expect(terrain.heightAt(3, 0)).toBeCloseTo(0, 5)
    expect(terrain.raycast([0.03, 2, 0.04], [0, -1, 0], 10)!.point[1]).toBeCloseTo(-0.12, 2)
    const grid = new Float64Array(3)
    terrain.heightGrid(new Float64Array([-1, 0, 4]), new Float64Array([0]), grid)
    expect(Array.from(grid)).toEqual([-1, 0, 4].map((x) => terrain.heightAt(x, 0)))
  })

  it('the step falls in the one cell outside the zone', () => {
    const terrain = ground(lowered)
    expect(terrain.heightAt(2.05, 0)).toBeCloseTo(-0.06, 4)
    expect(terrain.heightAt(2.1, 0)).toBeCloseTo(0, 5)
  })

  it('with levelTo the level varies linearly along the axis', () => {
    const terrain = ground({ surface: 'concrete_slab', zones: [{ rect: [-2, -1, 2, 1], surface: 'concrete_slab', level: 0, levelTo: -0.12, along: 'x' }] })
    expect(terrain.heightAt(-2, 0)).toBeCloseTo(0, 4)
    expect(terrain.heightAt(2, 0)).toBeCloseTo(-0.12, 4)
    expect(terrain.heightAt(0, 0)).toBeCloseTo(-0.06, 4)
    expect(terrain.heightAt(0, 0.9)).toBeCloseTo(-0.06, 4)
  })

  it('a dig in the zone is measured from the zone level, and the layout can be changed back', () => {
    const terrain = ground({ ...lowered, excavations: [{ rect: [-0.5, -0.5, 0.5, 0.5], depth: 0.3 }] })
    expect(terrain.heightAt(0, 0)).toBeCloseTo(-0.42, 4)
    expect(terrain.heightAt(1.5, 0)).toBeCloseTo(-0.12, 4)
    terrain.setLayout({ surface: 'concrete_slab' })
    expect(terrain.heightAt(0, 0)).toBeCloseTo(0, 5)
    expect(terrain.heightAt(1.5, 0)).toBeCloseTo(0, 5)
  })

  it('a level is an offset over the host base height', () => {
    const terrain = ground(lowered, (x) => 0.5 + x * 0)
    expect(terrain.heightAt(0, 0)).toBeCloseTo(0.38, 4)
    expect(terrain.heightAt(4, 0)).toBeCloseTo(0.5, 4)
  })

  it('a leveled chunk is not drawn as the flat pristine one', () => {
    const flat = ground({ surface: 'concrete_slab' })
    const leveled = ground(lowered)
    const chunkAt = (terrain: ReturnType<typeof ground>, index: number) => terrain.chunk(index)
    expect(chunkAt(flat, 0).pristine).toBe(true)
    const pristine = Array.from({ length: 16 }, (_, index) => chunkAt(leveled, index).pristine)
    expect(pristine.some((value) => !value)).toBe(true)
  })

  it('without a level the ground is the same as before: same heights, same pristine chunks', () => {
    const plain = ground({ surface: 'concrete_slab', zones: [{ rect: [-2, -2, 2, 2], surface: 'asphalt' }] })
    const zero = ground({ surface: 'concrete_slab', zones: [{ rect: [-2, -2, 2, 2], surface: 'asphalt', level: 0 }] })
    for (const [x, z] of [[0, 0], [2.04, 1], [3, 3], [-4.9, 4.9]] as const) expect(zero.heightAt(x, z)).toBe(plain.heightAt(x, z))
    expect(plain.heightAt(0, 0)).toBe(0)
    expect(Array.from({ length: 4 }, (_, index) => plain.chunk(index).pristine)).toEqual(Array.from({ length: 4 }, (_, index) => ground({ surface: 'concrete_slab' }).chunk(index).pristine))
  })
})
