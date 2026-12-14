import { describe, expect, it } from 'vitest'

import { createDestruction } from '../src'
import type { DestructibleSpec, JointSpec, PartSpec } from '../src'

/**
 * A loose piece of brickwork (bricks as parts on mortar joints, as the household's barbecues, fireplaces and gourmet counters are laid) that lands hard does not
 * land as one slab: the mortar holds next to nothing in tension, so the blow that stops the piece pulls its bricks apart at their joints. A piece set down gently
 * keeps its bond. The masonry's data are real: clay brick on M5 mortar, flexural bond 0.1 MPa and modulus 2.35 GPa (Eurocode 6).
 */
const BRICK: readonly [number, number, number] = [0.23, 0.075, 0.11]
const GAP = 0.01
const G = 9.81

/** A panel of `courses` courses of `perCourse` bricks laid in running bond in the x-y plane, its foot at y = 0, every touching pair on mortar. */
function panel(courses: number, perCourse: number): { parts: PartSpec[]; joints: JointSpec[] } {
  const parts: PartSpec[] = []
  for (let row = 0; row < courses; row++) {
    const shift = row % 2 === 1 ? (BRICK[0] + GAP) / 2 : 0
    for (let i = 0; i < perCourse; i++) {
      parts.push({
        id: `b_${row}_${i}`, material: 'brick', shape: { kind: 'box', size: [...BRICK] }, position: [i * (BRICK[0] + GAP) + shift, row * (BRICK[1] + GAP) + BRICK[1] / 2, 0],
        units: { size: [...BRICK], bond: 'running', mortar: 'mortar' },
      })
    }
  }
  const joints: JointSpec[] = []
  const touch = (a: PartSpec, b: PartSpec) => [0, 1, 2].every((k) => Math.abs(a.position[k] - b.position[k]) <= BRICK[k] + GAP + 1e-6)
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) if (touch(parts[i], parts[j])) joints.push({ a: parts[i].id, b: parts[j].id, kind: 'mortar' })
  return { parts, joints }
}

/** The panel loose in the world, landing on its foot after a fall of `height` m: the host's contact stops the piece's own motion. */
function land(height: number): { pieces: number; parts: number } {
  const world = createDestruction({ seed: 7 })
  const spec = panel(6, 4)
  const id = world.add(spec, { id: 'panel' })
  const state = world.state(id)!
  const mass = state.parts.reduce((sum, p) => sum + p.mass, 0)
  world.stopMotion(id, mass * G * height, [0, -1, 0], 'fall')
  world.update(0.016)
  const after = world.state(id)!
  return { pieces: after.groups.length, parts: spec.parts.length }
}

describe('laid masonry landing hard comes apart at its mortar', () => {
  it('a panel of 24 bricks dropped from 1 m lands as bricks and small clumps, not as one slab', () => {
    const { pieces, parts } = land(1)
    expect(pieces).toBeGreaterThanOrEqual(parts / 2)
  })

  it('a panel dropped from 0.5 m (a toppled breast lands about this hard) breaks up too', () => {
    expect(land(0.5).pieces).toBeGreaterThanOrEqual(12)
  })

  it('a panel set down gently (0.5 mm) keeps its bond', () => {
    expect(land(0.0005).pieces).toBe(1)
  })

  it('a panel still anchored (standing on its footing) is not stopped as a loose body', () => {
    const world = createDestruction({ seed: 7 })
    const spec = panel(6, 4)
    for (const part of spec.parts.slice(0, 4)) part.anchored = true
    const id = world.add(spec, { id: 'panel' })
    world.stopMotion(id, 5000, [0, -1, 0], 'fall')
    expect(world.state(id)!.groups.length).toBe(1)
  })

  it('a piece cut off a wall of brick parts takes its anchored course with it and still comes apart where it lands', () => {
    const world = createDestruction({ seed: 7 })
    const brick = (column: number, row: number): string => `brick_${row}_${column}`
    const spec: DestructibleSpec = { name: 'brick wall', parts: [], joints: [] }
    for (let row = 0; row < 4; row++)
      for (let column = 0; column < 4; column++) {
        spec.parts.push({ id: brick(column, row), material: 'brick', shape: { kind: 'box', size: [1.25, 0.5, 0.2] }, position: [column * 1.25, 0.25 + row * 0.5, 0], anchored: row === 0 })
        if (column > 0) spec.joints!.push({ a: brick(column - 1, row), b: brick(column, row), kind: 'mortar' })
        if (row > 0) spec.joints!.push({ a: brick(column, row - 1), b: brick(column, row), kind: 'mortar' })
      }
    const id = world.add(spec, { id: 'wall' })
    // the two middle columns go: the right one is cut off with its own anchored brick
    for (let row = 0; row < 4; row++) for (const column of [1, 2]) world.hitPart(id, brick(column, row), { type: 'explosive', point: [column * 1.25, 0.25 + row * 0.5, 0], energy: 1e7, radius: 0.05 })
    const piece = world.splitGroup(id, 1)
    expect(world.anchoredParts(piece).length).toBeGreaterThan(0)
    world.stopMotion(piece, 5000, [0, -1, 0], 'fall')
    expect(world.state(piece)!.groups.length).toBeGreaterThan(1)
  })
})
