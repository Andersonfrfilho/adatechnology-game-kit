import { describe, expect, it } from 'vitest'

import { createDestruction } from '../src'
import type { DestructibleSpec } from '../src'

/** An M67: 200 kJ, 0.24 kg of TNT. */
const M67_ENERGY = 200000
const M67_RADIUS = 15

/**
 * A timber rafter 5 m long bolted to a post at each end (a roof's frame between the wall plate and the ridge), and a row of tile patches resting on it along its
 * length, as the roof of a house lays them.
 */
const rafter = (): DestructibleSpec => ({
  name: 'rafter',
  parts: [
    { id: 'post_eave', material: 'concrete', shape: { kind: 'box', size: [0.2, 3, 0.2] }, position: [0, 1.5, 0], anchored: true, structure: { role: 'column' } },
    { id: 'post_ridge', material: 'concrete', shape: { kind: 'box', size: [0.2, 3, 0.2] }, position: [5, 1.5, 0], anchored: true, structure: { role: 'column' } },
    { id: 'rafter', material: 'wood_soft', shape: { kind: 'box', size: [5, 0.15, 0.08] }, position: [2.5, 3.075, 0], structure: { role: 'beam' } },
    ...[0.5, 1.5, 2.5, 3.5, 4.5].map((x, k) => ({ id: `tiles_${k}`, material: 'ceramic', shape: { kind: 'box' as const, size: [1, 0.05, 0.6] as [number, number, number] }, position: [x, 3.175, 0] as [number, number, number], structure: { role: 'roof' as const } })),
  ],
  joints: [
    { id: 'bolt_eave', a: 'rafter', b: 'post_eave', kind: 'bolt', bears: 'a_on_b' },
    { id: 'bolt_ridge', a: 'rafter', b: 'post_ridge', kind: 'bolt', bears: 'a_on_b' },
    ...[0, 1, 2, 3, 4].map((k) => ({ id: `rest_${k}`, a: `tiles_${k}`, b: 'rafter', kind: 'resting' as const, bears: 'a_on_b' as const })),
  ],
})

describe('a blast shakes loose the joints near it, not the far ends of a long member', () => {
  it('a grenade a metre over the middle of a rafter leaves its bolts at both ends whole: the rafter stays up', () => {
    const world = createDestruction({ seed: 1 })
    const id = world.add(rafter(), { id: 'rafter' })
    world.explode([2.5, 4.2, 0], M67_ENERGY, M67_RADIUS, 'test', { charge: { tnt: 0.24 } })
    world.update(1 / 60)
    const state = world.state(id)!
    const joint = (jointId: string) => state.joints.find((j) => j.id === jointId)!
    // (the wave that reaches the posts themselves, a couple of metres off, barely touches their bolts)
    for (const far of ['bolt_eave', 'bolt_ridge']) {
      expect(joint(far).open, far).toBe(false)
      expect(joint(far).hp, far).toBeGreaterThan(0.9 * joint(far).maxHp)
    }
    expect(state.parts.find((p) => p.id === 'rafter')!.status).not.toBe('collapsed')
  })

  it('the same grenade by one end of the rafter wears the bolt there and leaves the one at the other end all but whole', () => {
    const world = createDestruction({ seed: 1 })
    const id = world.add(rafter(), { id: 'rafter' })
    world.explode([4.6, 4.2, 0], M67_ENERGY, M67_RADIUS, 'test', { charge: { tnt: 0.24 } })
    const state = world.state(id)!
    const joint = (jointId: string) => state.joints.find((j) => j.id === jointId)!
    expect(joint('bolt_ridge').hp).toBeLessThan(joint('bolt_ridge').maxHp)
    expect(joint('bolt_eave').hp).toBeGreaterThan(0.9 * joint('bolt_eave').maxHp)
  })
})
