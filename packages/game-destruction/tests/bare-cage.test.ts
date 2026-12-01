import { describe, expect, it } from 'vitest'

import { createDestruction } from '../src'
import type { DestructibleSpec, DestructionEvent, PartSpec } from '../src'

const cage = (side: number) => ({ reinforcement: { material: 'steel', spacing: 0.1, diameter: 0.01 }, units: { size: [0.1, 0.1, side] as [number, number, number], bond: 'stack' as const, mortar: 'concrete' }, structure: { role: 'column' as const } })

/** A pole standing on a block of reinforced concrete 30 cm across and 25 cm tall set in the ground (a footing, a plinth): the block is no member, it is a plate of its own. */
const onPlinth = (): DestructibleSpec => {
  const parts: PartSpec[] = [{ id: 'plinth', material: 'concrete', shape: { kind: 'box', size: [0.3, 0.25, 0.3] }, position: [0, 0.125, 0], mass: 18, anchored: true, ...cage(0.3) }]
  const joints = []
  let below = 'plinth'
  for (let i = 0; i < 6; i++) {
    const id = `shaft_${i}`
    parts.push({ id, material: 'concrete', shape: { kind: 'box', size: [0.26, 0.7, 0.26] }, position: [0, 0.25 + 0.7 * (i + 0.5), 0], mass: 26, ...cage(0.26) })
    joints.push({ a: below, b: id, kind: 'rebar' as const })
    below = id
  }
  return { name: 'pole', fixed: true, parts, joints }
}

describe('a bare cage does not stop a round, but the round cuts the bars it meets', () => {
  it('rifle rounds on a plinth strip its concrete, then cut its bars one by one; with them all cut the cage is gone and the pole on it comes down', () => {
    const world = createDestruction({ seed: 3 })
    world.add(onPlinth(), { id: 'pole', position: [3.7, 0, -12.3] })
    const events: DestructionEvent[] = []
    world.on('*', (e) => events.push(e))
    let stripped = -1
    for (let i = 0; i < 200 && !events.some((e) => e.type === 'collapse'); i++) {
      // across the plinth, at the heights of its bars, from the side
      world.shoot([3.7 + 0.1 * ((i % 3) - 1), 0.12 + 0.006 * (i % 4), -12.3 - 3], [0, 0, 1], 2000, 7.62, 'test')
      for (let t = 0; t < 0.05; t += 1 / 60) world.update(1 / 60)
      if (stripped < 0 && world.part('pole', 'plinth')?.stripped) stripped = i
    }
    expect(stripped, 'the concrete of the plinth is gone: it is a bare cage').toBeGreaterThanOrEqual(0)
    expect(events.some((e) => e.type === 'debris' && e.kind === 'sparks' && e.part === 'plinth'), 'the rounds cut its bars, with sparks').toBe(true)
    expect(events.some((e) => e.type === 'collapse'), 'what stood on the cage comes down').toBe(true)
  })
})
