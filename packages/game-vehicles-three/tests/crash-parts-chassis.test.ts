import { describe, expect, it } from 'vitest'

import type { BodyId, SeamWorld, ShapeDesc } from '@adatechnology/game-physics'

import { createChassisHulls } from '../src/crash-parts-chassis'
import type { VehicleColliders, VehicleHull } from '../src/colliders'

const cube = (x: number): Float32Array => Float32Array.from([x, 0, 0, x + 1, 0, 0, x, 1, 0, x, 0, 1, x + 1, 1, 1])
const hullOf = (key: string, x: number): VehicleHull => ({ id: 'hood', key, points: cube(x) })

/** A world that only records the shapes the chassis is given. */
function recordingWorld(): { world: SeamWorld; shapes: ShapeDesc[] } {
  const shapes: ShapeDesc[] = []
  const world = { setShape: (_id: BodyId, shape: ShapeDesc) => void shapes.push(shape), setChildShape: () => undefined } as unknown as SeamWorld
  return { world, shapes }
}

function collidersOf(hulls: { now: VehicleHull[] }): VehicleColliders {
  return { pieces: () => [], isPending: () => false, hulls: () => hulls.now, isHullPending: () => false, drawnPointsOf: () => [] }
}

// a dent can move a part's triangles into a cell of their own: the drawing then has a hull the compound was not made with. A compound cannot gain a child,
// so that hull had no collision at all (`unplaced`, family_hatch into a wall, 2026-12-04): the body is given a new compound with it
describe('the chassis hulls after a dent that made a new hull', () => {
  it('give the body a new compound with the new hull, and leave none out', () => {
    const drawing = { now: [hullOf('hood#1', 0)] }
    const chassisHulls = createChassisHulls(collidersOf(drawing), new Map([['hood', 3]]))
    const first = chassisHulls.shape()
    expect(first.kind === 'compound' && first.children.length).toBe(1)
    drawing.now = [drawing.now[0]!, hullOf('hood#2', 2)]
    const recorded = recordingWorld()
    const done = chassisHulls.settle(recorded.world, 1 as BodyId, () => false)
    expect(done.unplaced).toBe(0)
    expect(done.regrown).toBe(1)
    expect(recorded.shapes).toHaveLength(1)
    const regrown = recorded.shapes[0]!
    expect(regrown.kind === 'compound' && regrown.children.map((child) => child.tag)).toEqual([3, 3])
    expect(chassisHulls.count()).toBe(2)
  })

  it('a new hull that touches something waits, held, for the next settle', () => {
    const drawing = { now: [hullOf('hood#1', 0)] }
    const chassisHulls = createChassisHulls(collidersOf(drawing), new Map([['hood', 3]]))
    chassisHulls.shape()
    const grown = hullOf('hood#2', 2)
    drawing.now = [drawing.now[0]!, grown]
    const recorded = recordingWorld()
    const done = chassisHulls.settle(recorded.world, 1 as BodyId, (points) => points === grown.points)
    expect(done.regrown).toBe(0)
    expect(done.held).toBe(1)
    expect(recorded.shapes).toHaveLength(0)
    expect(chassisHulls.settle(recorded.world, 1 as BodyId, () => false).regrown).toBe(1)
  })
})
