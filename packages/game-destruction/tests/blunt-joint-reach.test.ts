import { describe, expect, it } from 'vitest'
import { createDestruction } from '../src'
import type { DestructibleSpec } from '../src'

// A blow is taken where it lands and its push leaves from there: a branch sawn off a yellow ipe slid down the trunk, its 415 J knock 2.4 m up the trunk wore every joint of
// the trunk by the same 124 J, and the crown 6 m up and every other branch fell off with it (team golden `veg_saw_cuts_branch`, 2026-12-07).

/** A 9 m trunk anchored in the ground, a branch on a stem joint near its foot, one at its middle and its crown on top. */
const tree = (): DestructibleSpec => ({
  name: 'tree',
  parts: [
    { id: 'trunk', material: 'green_wood', shape: { kind: 'cylinder', radius: 0.15, height: 9 }, position: [0, 4.5, 0], anchored: true },
    { id: 'low_branch', material: 'green_wood', shape: { kind: 'box', size: [1.2, 0.1, 0.1] }, position: [0.75, 1, 0] },
    { id: 'middle_branch', material: 'green_wood', shape: { kind: 'box', size: [1.2, 0.1, 0.1] }, position: [-0.75, 4.5, 0] },
    { id: 'crown', material: 'green_wood', shape: { kind: 'box', size: [1, 1, 1] }, position: [0, 9.5, 0] },
  ],
  joints: [
    { id: 'trunk~low_branch', a: 'trunk', b: 'low_branch', kind: 'stem' },
    { id: 'trunk~middle_branch', a: 'trunk', b: 'middle_branch', kind: 'stem' },
    { id: 'trunk~crown', a: 'trunk', b: 'crown', kind: 'stem' },
  ],
})

const knock = (point: readonly [number, number, number], energy: number): Record<string, { open: boolean; hp: number; maxHp: number }> => {
  const world = createDestruction()
  const id = world.add(tree())
  world.hitPart(id, 'trunk', { type: 'blunt', point: [...point], direction: [-1, 0, 0], energy, radius: 0.1 })
  return Object.fromEntries(world.state(id)!.joints.map((joint) => [joint.id, joint]))
}

describe('a blunt blow wears the joints near where it lands', () => {
  it('a 415 J knock at the foot of the trunk opens the branch beside it and leaves the crown 8 m up and the middle branch on', () => {
    const joints = knock([0.15, 1, 0], 415)
    expect(joints['trunk~low_branch']!.open).toBe(true)
    expect(joints['trunk~middle_branch']!.open).toBe(false)
    expect(joints['trunk~crown']!.open).toBe(false)
    expect(joints['trunk~crown']!.hp).toBeGreaterThan(joints['trunk~crown']!.maxHp * 0.9)
  })

  it('the same knock at the top of the trunk opens the crown and leaves the branches on', () => {
    const joints = knock([0.15, 8.8, 0], 415)
    expect(joints['trunk~crown']!.open).toBe(true)
    expect(joints['trunk~low_branch']!.open).toBe(false)
    expect(joints['trunk~middle_branch']!.open).toBe(false)
  })

  it('the joints farther from the blow take less of it', () => {
    const joints = knock([0.15, 1, 0], 60)
    const worn = (id: string): number => joints[id]!.maxHp - joints[id]!.hp
    expect(worn('trunk~middle_branch')).toBeLessThan(worn('trunk~low_branch'))
    expect(worn('trunk~crown')).toBeLessThan(worn('trunk~middle_branch'))
  })
})
