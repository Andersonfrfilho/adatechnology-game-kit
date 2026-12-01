import { describe, expect, it } from 'vitest'

import { createDestruction } from '../src'

// CLAUDE.md §12: a brick wall standing on a floor slab does not stay whole in the air over the hole a grenade opens under it
describe('a wall standing on a slab over the hole a blast opens in it', () => {
  it('an M67 15 cm under the slab opens it, and the wall over the hole does not stay whole', () => {
  const world = createDestruction({ seed: 1 })
  const ev: { type: string; part?: string }[] = []
  world.on('*', (e) => ev.push(e as never))
  const id = world.add({
    parts: [
      { id: 'ground', material: 'concrete', shape: { kind: 'box', size: [8, 0.5, 8] }, position: [0, -0.25, 0], anchored: true, hp: 1e12, structure: { role: 'foundation' } },
      { id: 'wl', material: 'brick', shape: { kind: 'box', size: [0.15, 2.8, 3] }, position: [-1.5, 1.4, 0], structure: { role: 'wall' } },
      { id: 'wr', material: 'brick', shape: { kind: 'box', size: [0.15, 2.8, 3] }, position: [1.5, 1.4, 0], structure: { role: 'wall' } },
      { id: 'slab', material: 'concrete', shape: { kind: 'box', size: [3.2, 0.13, 3] }, position: [0, 2.865, 0], structure: { role: 'slab' }, reinforcement: { material: 'steel', spacing: 0.15, diameter: 0.008 }, units: { size: [0.1, 0.1, 0.13], bond: 'stack', mortar: 'concrete' } },
      { id: 'wall', material: 'brick', shape: { kind: 'box', size: [2.4, 2.4, 0.11] }, position: [0, 4.13, 0], structure: { role: 'partition' }, units: { size: [0.23, 0.075, 0.11], bond: 'running', mortar: 'plaster' } },
    ],
    joints: [
      { a: 'wl', b: 'ground', kind: 'mortar', bears: 'a_on_b' }, { a: 'wr', b: 'ground', kind: 'mortar', bears: 'a_on_b' },
      { a: 'slab', b: 'wl', kind: 'rebar', bears: 'a_on_b' }, { a: 'slab', b: 'wr', kind: 'rebar', bears: 'a_on_b' },
      { a: 'wall', b: 'slab', kind: 'mortar', bears: 'a_on_b' },
    ],
  })
  world.explode([0, 2.8 - 0.15, 0], 200_000, 15, undefined, { charge: { tnt: 0.24 } })
  for (let t = 0; t < 4; t += 0.1) world.update(0.1)
  const part = (pid: string) => world.state(id)!.parts.find((x) => x.id === pid)
  expect(part('slab')?.opening).toBeDefined()
  const wall = part('wall')
  expect(wall === undefined || wall.status !== 'intact' || (wall.chipped?.length ?? 0) > 0).toBe(true)
  expect(ev.some((e) => e.part === 'wall' && (e.type === 'chip' || e.type === 'fracture'))).toBe(true)
  })
})
