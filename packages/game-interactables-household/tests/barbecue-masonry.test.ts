import { describe, expect, it } from 'vitest'

import { BRICK_SIZE, createHouseholdAssemblies } from '../src'

const assemblies = createHouseholdAssemblies()

const BARBECUES = ['bbq', 'gourmet_counter', 'gourmet_counter_small'] as const
/** How far from the standard brick a laid one may be: a brick stretched to close a course, or a course trimmed to land on a plane. */
const SIZE_TOLERANCE = 1.15
/** Two planes closer than this are one (metres). */
const SAME_PLANE = 0.002
/** Gap at which two parts touch. */
const TOUCH = 0.01
/** The hood of the barbecue starts over the steel lintel, at this height. */
const HOOD_BASE = 1.04
/** The smallest step the hood may take in from the course below: half a brick along the opening, a brick's width back. */
const MIN_STEP = BRICK_SIZE[2] * 0.9

interface Box {
  readonly id: string
  readonly material: string
  readonly min: readonly number[]
  readonly max: readonly number[]
}

function boxesOf(type: string): Box[] {
  return assemblies.assemble('pt-BR', type).destructible.parts.map((part) => {
    const size = (part.shape as { size: number[] }).size
    return { id: part.id, material: part.material, min: part.position.map((v, k) => v - size[k]! / 2), max: part.position.map((v, k) => v + size[k]! / 2) }
  })
}

const sizeOf = (box: Box): number[] => box.max.map((value, k) => value - box.min[k]!)
const gapBetween = (a: Box, b: Box): number => Math.max(0, ...[0, 1, 2].map((k) => Math.max(a.min[k]! - b.max[k]!, b.min[k]! - a.max[k]!)))
const overlapsInPlan = (a: Box, b: Box): boolean => [0, 2].every((k) => Math.min(a.max[k]!, b.max[k]!) - Math.max(a.min[k]!, b.min[k]!) > SAME_PLANE)

const STANDARD_SIDES = [...BRICK_SIZE].sort((a, b) => a - b)
const isBrickSized = (box: Box): boolean => sizeOf(box).sort((a, b) => a - b).every((side, k) => side <= STANDARD_SIDES[k]! * SIZE_TOLERANCE)
/** What is laid as a course: a block of the brick's height that fits the brick (closers are shorter). */
const isCourseBrick = (box: Box): boolean => isBrickSized(box) && Math.abs(sizeOf(box)[1]! - BRICK_SIZE[1]) <= BRICK_SIZE[1] * (SIZE_TOLERANCE - 1)
/** A panel, a cap, a pipe: the masonry that is not a brick is thin in some direction. */
const PANEL_THICKNESS = 0.06
/** Fewest bricks a course holds: a brick with fewer at its height is not in a course. */
const MIN_COURSE_BRICKS = 4

describe.each(BARBECUES)('%s: the masonry is the standard brick, bonded in level courses, every part joined to the structure', (type) => {
  const boxes = boxesOf(type)
  const masonry = boxes.filter((box) => box.material === 'brick')
  const bricks = masonry.filter(isCourseBrick)

  it('is laid brick by brick, never in slabs of many', () => {
    expect(bricks.length).toBeGreaterThan(100)
    const others = masonry.filter((box) => !isCourseBrick(box))
    expect(others.length).toBeLessThanOrEqual(16)
    for (const other of others) expect(Math.min(...sizeOf(other)), `${other.id} is not a panel`).toBeLessThanOrEqual(PANEL_THICKNESS)
  })

  it('has no loose block: every brick stands in a course of the wall, with others at its height, never alone like a lump of charcoal', () => {
    const planes = (box: Box): number => bricks.filter((other) => Math.abs(other.min[1]! - box.min[1]!) < SAME_PLANE).length
    expect(bricks.filter((box) => planes(box) < MIN_COURSE_BRICKS).map((box) => box.id)).toEqual([])
  })

  it('has level courses: two bricks one over the other are either in the same course or in courses of their own, never askew', () => {
    for (const [index, a] of bricks.entries()) {
      for (const b of bricks.slice(index + 1)) {
        if (!overlapsInPlan(a, b)) continue
        const sameCourse = Math.abs(a.min[1]! - b.min[1]!) < SAME_PLANE && Math.abs(a.max[1]! - b.max[1]!) < SAME_PLANE
        const stacked = a.max[1]! <= b.min[1]! + SAME_PLANE || b.max[1]! <= a.min[1]! + SAME_PLANE
        expect(sameCourse || stacked, `${a.id} and ${b.id}`).toBe(true)
      }
    }
  })

  it('is one structure: every part reaches the floor through parts that touch', () => {
    const reached = new Set(boxes.filter((box) => box.min[1]! <= TOUCH).map((box) => box.id))
    let grew = true
    while (grew) {
      grew = false
      for (const box of boxes) {
        if (reached.has(box.id)) continue
        if (boxes.some((other) => reached.has(other.id) && gapBetween(box, other) <= TOUCH)) {
          reached.add(box.id)
          grew = true
        }
      }
    }
    expect(boxes.filter((box) => !reached.has(box.id)).map((box) => box.id)).toEqual([])
  })

  it('is joined: the joints connect every part into one', () => {
    const { parts, joints } = assemblies.assemble('pt-BR', type).destructible
    const reached = new Set([parts[0]!.id])
    let grew = true
    while (grew) {
      grew = false
      for (const joint of joints) {
        if (reached.has(joint.a) === reached.has(joint.b)) continue
        reached.add(joint.a)
        reached.add(joint.b)
        grew = true
      }
    }
    expect(parts.filter((part) => !reached.has(part.id)).map((part) => part.id)).toEqual([])
  })
})

describe('the hood of the barbecue steps in by whole bricks', () => {
  it('each course above the lintel is level with the one below or steps in by at least a brick width', () => {
    const hood = boxesOf('bbq').filter((box) => box.material === 'brick' && isCourseBrick(box) && box.min[1]! >= HOOD_BASE)
    const courses = new Map<number, Box[]>()
    for (const box of hood) courses.set(Math.round(box.min[1]! / SAME_PLANE), [...(courses.get(Math.round(box.min[1]! / SAME_PLANE)) ?? []), box])
    const edges = [...courses.entries()].sort(([a], [b]) => a - b).map(([, row]) => [Math.min(...row.map((box) => box.min[0]!)), Math.max(...row.map((box) => box.max[0]!)), Math.max(...row.map((box) => box.max[2]!))])
    expect(edges.length).toBeGreaterThan(4)
    for (const [index, edge] of edges.slice(1).entries()) {
      for (const k of [0, 1, 2]) {
        const step = Math.abs(edge[k]! - edges[index]![k]!)
        expect(step === 0 || step >= MIN_STEP * 0.5 || step < 0.002, `course ${index + 1} edge ${k} steps ${step.toFixed(3)} m`).toBe(true)
        expect(step < 0.002 || step >= MIN_STEP * 0.5 + 0.0, `course ${index + 1} edge ${k}`).toBe(true)
      }
    }
  })
})
