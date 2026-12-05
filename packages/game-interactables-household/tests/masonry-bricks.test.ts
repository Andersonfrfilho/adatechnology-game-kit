import { describe, expect, it } from 'vitest'

import { BRICK_SIZE, createHouseholdAssemblies } from '../src'
import { DENSITY } from '../src/assembly/materials'

const assemblies = createHouseholdAssemblies()

/** How much longer, wider or taller than the standard brick a laid unit may be: a brick stretched to close a course. */
const SIZE_TOLERANCE = 1.15
/** The heaviest a unit may be, as a share of the standard brick's mass. */
const MASS_TOLERANCE = 1.5
const STANDARD_MASS = BRICK_SIZE[0] * BRICK_SIZE[1] * BRICK_SIZE[2] * DENSITY.brick!

interface Block {
  readonly id: string
  readonly size: readonly number[]
  readonly mass: number
}

function brickParts(type: string): Block[] {
  return assemblies.assemble('pt-BR', type).destructible.parts
    .filter((part) => part.material === 'brick')
    .map((part) => {
      const size = (part.shape as { size: number[] }).size
      return { id: part.id, size, mass: size[0]! * size[1]! * size[2]! * (part.fill ?? 1) * DENSITY.brick! }
    })
}

const isBrick = (block: Block): boolean => {
  const sorted = [...block.size].sort((a, b) => a - b)
  const standard = [...BRICK_SIZE].sort((a, b) => a - b)
  return sorted.every((side, axis) => side <= standard[axis]! * SIZE_TOLERANCE)
}

describe('the masonry of the fireplace, the chimney and the barbecue is laid with the standard brick of the masonry SDK (23 x 7.5 x 11 cm), bonded in courses', () => {
  it.each(['fireplace', 'bbq'])('%s: its brick parts are bricks, never slabs of a whole course or a whole pier', (type) => {
    const blocks = brickParts(type)
    const bricks = blocks.filter(isBrick)
    const slabs = blocks.filter((block) => !isBrick(block))
    expect(bricks.length).toBeGreaterThan(300)
    // what is not a brick is a hearth, a cap, the firebox panels or a tile: a handful of pieces that are a small share of the masonry, none of them a pier
    expect(slabs.length).toBeLessThanOrEqual(16)
    const share = slabs.reduce((sum, slab) => sum + slab.mass, 0) / blocks.reduce((sum, block) => sum + block.mass, 0)
    expect(share).toBeLessThanOrEqual(0.25)
    for (const brick of bricks) expect(brick.mass, brick.id).toBeLessThanOrEqual(STANDARD_MASS * MASS_TOLERANCE)
  })

  it('the typical brick of the fireplace has the standard mass (the rest are closers cut from one)', () => {
    const masses = brickParts('fireplace').filter(isBrick).map((brick) => brick.mass).sort((a, b) => a - b)
    const median = masses[masses.length >> 1]!
    expect(Math.abs(median - STANDARD_MASS) / STANDARD_MASS).toBeLessThanOrEqual(0.25)
  })

  it('the courses are bonded: the vertical joints of one course never fall on those of the course above', () => {
    const parts = assemblies.assemble('pt-BR', 'bbq').destructible.parts.filter((part) => part.material === 'brick' && part.shape.size[0]! >= 0.2 && part.shape.size[0]! <= 0.27 && part.shape.size[2]! <= 0.12)
    // the longest wall of stretchers: the bricks that share one depth, by course
    const byDepth = new Map<number, typeof parts>()
    for (const part of parts) byDepth.set(Math.round(part.position[2]! * 1000), [...(byDepth.get(Math.round(part.position[2]! * 1000)) ?? []), part])
    const wall = [...byDepth.values()].sort((a, b) => b.length - a.length)[0]!
    const joints = new Map<number, Set<number>>()
    for (const part of wall) {
      const course = Math.round(part.position[1]! / BRICK_SIZE[1])
      const set = joints.get(course) ?? new Set<number>()
      set.add(Math.round((part.position[0]! + part.shape.size[0]! / 2) * 100))
      joints.set(course, set)
    }
    const courses = [...joints.keys()].sort((a, b) => a - b)
    expect(courses.length).toBeGreaterThan(3)
    let compared = 0
    for (const course of courses) {
      const above = joints.get(course + 1)
      if (!above) continue
      compared++
      for (const joint of joints.get(course)!) expect(above.has(joint), `course ${course} joint ${joint}`).toBe(false)
    }
    expect(compared).toBeGreaterThan(2)
  })
})
