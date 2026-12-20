import { describe, expect, it } from 'vitest'

import { createDestruction } from '../src'
import type { DestructionEvent } from '../src'

/** The cage of a cast member as the houses lay it (`MEMBER_CAGE` of game-floorplan-structure): 10 mm bars 10 cm apart. */
const CAGE = { material: 'steel', spacing: 0.1, diameter: 0.01 } as const
const UNITS = { size: [0.1, 0.1, 0.2] as [number, number, number], bond: 'stack' as const, mortar: 'concrete' }
const G = 9.81

describe('the way what a blow crushes out of a cast member goes (cellFragments)', () => {
  it('a pillar crushed at its foot throws nothing up along it: every piece leaves through its faces, the blow\'s way, and none rises over its top', () => {
    for (const energy of [6e4, 2e5, 1e6]) {
      const world = createDestruction({ seed: 3 })
      const id = world.add({
        parts: [
          { id: 'footing', material: 'concrete', shape: { kind: 'box', size: [0.8, 0.3, 0.8] }, position: [0, -0.15, 0], anchored: true, structure: { role: 'foundation' } },
          { id: 'pillar', material: 'concrete', shape: { kind: 'box', size: [0.2, 2.4, 0.2] }, position: [0, 1.2, 0], structure: { role: 'column' }, reinforcement: { ...CAGE }, units: UNITS },
        ],
        joints: [{ a: 'pillar', b: 'footing', kind: 'rebar', bears: 'a_on_b' }],
      })
      const events: DestructionEvent[] = []
      world.on('*', (e) => events.push(e))
      // a level blow (a car's bumper) at the foot of the pillar
      world.hit(id, { type: 'blunt', point: [0, 0.3, -0.1], direction: [0, 0, 1], energy, radius: 0.2, part: 'pillar' })
      const pieces = events.flatMap((e) => (e.type === 'chip' && e.part.startsWith('pillar') ? e.fragments : []))
      expect(pieces.length, `${energy / 1000} kJ: the blow crushed the pillar's concrete`).toBeGreaterThan(0)
      for (const f of pieces) {
        // the blow is level: it gives nothing up, and the pillar's concrete above confines what it crushes
        expect(f.velocity[1], `${energy / 1000} kJ: ${f.id} is not thrown up`).toBeLessThanOrEqual(1e-9)
        expect(f.center[1] + Math.max(0, f.velocity[1]) ** 2 / (2 * G), `${energy / 1000} kJ: ${f.id} rises no higher than the pillar`).toBeLessThanOrEqual(2.4)
        expect(f.velocity[2], `${energy / 1000} kJ: ${f.id} is not driven back against the blow`).toBeGreaterThanOrEqual(-1e-9)
      }
    }
  })

  it('a bond beam struck level throws nothing up or down out of it: what the blow crushes leaves level through its sides, never into the wall under it', () => {
    // a lot wall's beam (20 cm high on a 13 cm wall) sits on the wall's blocks, thrown at the same blow: a block of its underside sent down was driven into the wall block under it,
    // and the two, born touching, pushed the beam's whole stack up (lot-wall, 2.4 m over a 2.1 m wall)
    for (const energy of [6e4, 2e5, 1e6]) {
      const world = createDestruction({ seed: 3 })
      const id = world.add({
        parts: [
          { id: 'wall', material: 'concrete', shape: { kind: 'box', size: [3.4, 1.8, 0.13] }, position: [0, 0.9, 0], anchored: true },
          { id: 'bond_beam', material: 'concrete', shape: { kind: 'box', size: [3.4, 0.2, 0.13] }, position: [0, 1.9, 0], structure: { role: 'beam' }, reinforcement: { ...CAGE }, units: UNITS },
        ],
        joints: [{ a: 'bond_beam', b: 'wall', kind: 'rebar', bears: 'a_on_b' }],
      })
      const events: DestructionEvent[] = []
      world.on('*', (e) => events.push(e))
      // struck in the middle of its section with no way of its own (the house's `strike`): what is crushed below the blow is over the wall, not out of a free face
      world.hit(id, { type: 'blunt', point: [0, 1.9, 0], energy, radius: 0.35, part: 'bond_beam' })
      const pieces = events.flatMap((e) => (e.type === 'chip' && e.part.startsWith('bond_beam') ? e.fragments : []))
      expect(pieces.length, `${energy / 1000} kJ: the blow crushed the beam's concrete`).toBeGreaterThan(0)
      for (const f of pieces) {
        expect(Math.abs(f.velocity[1]), `${energy / 1000} kJ: ${f.id} leaves level`).toBeLessThanOrEqual(1e-9)
      }
    }
  })
})
