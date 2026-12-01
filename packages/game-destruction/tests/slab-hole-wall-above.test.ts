import { describe, expect, it } from 'vitest'

import { createDestruction } from '../src'
import type { DestructibleSpec } from '../src'

/**
 * A brick wall standing on a floor slab between two walls: its bed joint is made too strong for any blow to open, so the only thing that can take its bricks
 * down is losing what they stand on (CLAUDE.md §12: nothing stays in the air over a hole).
 */
const spec = (): DestructibleSpec => ({
  parts: [
    { id: 'ground', material: 'concrete', shape: { kind: 'box', size: [8, 0.5, 8] }, position: [0, -0.25, 0], anchored: true, hp: 1e12, structure: { role: 'foundation' } },
    { id: 'left', material: 'brick', shape: { kind: 'box', size: [0.15, 2.8, 3] }, position: [-1.5, 1.4, 0], structure: { role: 'wall' } },
    { id: 'right', material: 'brick', shape: { kind: 'box', size: [0.15, 2.8, 3] }, position: [1.5, 1.4, 0], structure: { role: 'wall' } },
    { id: 'slab', material: 'concrete', shape: { kind: 'box', size: [3.2, 0.13, 3] }, position: [0, 2.865, 0], structure: { role: 'slab' }, reinforcement: { material: 'steel', spacing: 0.15, diameter: 0.008 }, units: { size: [0.1, 0.1, 0.13], bond: 'stack', mortar: 'concrete' } },
    { id: 'wall', material: 'brick', shape: { kind: 'box', size: [2.4, 2.4, 0.11] }, position: [0, 4.13, 0], structure: { role: 'partition' }, units: { size: [0.23, 0.075, 0.11], bond: 'running', mortar: 'plaster' } },
  ],
  joints: [
    { a: 'left', b: 'ground', kind: 'mortar', bears: 'a_on_b' }, { a: 'right', b: 'ground', kind: 'mortar', bears: 'a_on_b' },
    { a: 'slab', b: 'left', kind: 'rebar', bears: 'a_on_b' }, { a: 'slab', b: 'right', kind: 'rebar', bears: 'a_on_b' },
    { a: 'wall', b: 'slab', kind: 'mortar', bears: 'a_on_b', strength: 1e12 },
  ],
})

/** Opens the slab with blows from below at `z` (the wall stands along x at z = 0) and returns the wall's state and its chip events. */
function openUnder(z: number) {
  const world = createDestruction({ seed: 1 })
  const chips: string[] = []
  world.on('chip', (e) => { if (e.type === 'chip' && e.part === 'wall') chips.push(e.part) })
  const id = world.add(spec())
  for (let k = 0; k < 8 && !world.part(id, 'slab')?.opening; k++) world.hitPart(id, 'slab', { type: 'blunt', point: [0, 2.8, z], direction: [0, 1, 0], energy: 2e4, radius: 0.3, source: 'test' })
  for (let t = 0; t < 2; t += 0.1) world.update(0.1)
  return { slab: world.part(id, 'slab'), wall: world.part(id, 'wall'), chips }
}

describe('a wall standing on a slab over a hole opened under it', () => {
  it('loses the bricks that stood over the hole, by their bed alone: the rest of it stands', () => {
    const { slab, wall, chips } = openUnder(0)
    expect(slab?.opening).toBeDefined()
    expect(wall?.status).not.toBe('broken')
    expect(chips.length).toBeGreaterThan(0)
    expect(wall?.chipped?.length ?? 0).toBeGreaterThan(0)
  })

  it('keeps every brick when the hole opens beside it, not under it', () => {
    const { slab, wall, chips } = openUnder(0.9)
    expect(slab?.opening).toBeDefined()
    expect(chips).toEqual([])
    expect(wall?.chipped ?? []).toEqual([])
  })
})
