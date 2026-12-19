import { describe, expect, it } from 'vitest'

import { createDestruction } from '../src'
import type { DestructibleSpec, DestructionEvent, PartSpec } from '../src'

const REBAR = { material: 'steel', spacing: 0.15, diameter: 0.01 } as const
const pillar = (id: string, x: number): PartSpec => ({ id, material: 'concrete', shape: { kind: 'box', size: [0.2, 2.2, 0.14] }, position: [x, 1.1, 0], structure: { role: 'column' }, reinforcement: REBAR })

/** A 10 m garden wall of confined masonry, as a lot's boundary is built: brick on a ground beam, pillars cast in it, a bond beam over all, one bed joint each. */
const gardenWall = (): DestructibleSpec => ({
  parts: [
    { id: 'ground_beam', material: 'concrete', shape: { kind: 'box', size: [10.4, 0.3, 0.2] }, position: [0, -0.15, 0], anchored: true, structure: { role: 'foundation' } },
    { id: 'wall', material: 'brick', shape: { kind: 'box', size: [10, 2.2, 0.14] }, position: [0, 1.1, 0], thickness: 0.14, structure: { role: 'wall' }, units: { size: [0.19, 0.19, 0.14], bond: 'running', mortar: 'plaster' }, breach: {} },
    pillar('pillar_a', -4.9), pillar('pillar_b', -1.6), pillar('pillar_c', 1.6), pillar('pillar_d', 4.9),
    { id: 'bond_beam', material: 'concrete', shape: { kind: 'box', size: [10, 0.2, 0.14] }, position: [0, 2.3, 0], structure: { role: 'beam' }, reinforcement: REBAR },
  ],
  joints: [
    { a: 'wall', b: 'ground_beam', kind: 'mortar', bears: 'a_on_b' },
    { a: 'bond_beam', b: 'wall', kind: 'mortar', bears: 'a_on_b' },
    ...['pillar_a', 'pillar_b', 'pillar_c', 'pillar_d'].flatMap((p) => [{ a: p, b: 'ground_beam', kind: 'rebar' as const, bears: 'a_on_b' as const }, { a: 'bond_beam', b: p, kind: 'rebar' as const, bears: 'a_on_b' as const }]),
  ],
})

describe('a blow breaks the stretch of a long joint where it lands, not the joint', () => {
  it('a fallen pole knocking the end of a 10 m garden wall twice breaks the wall there: its bed and its bond beam hold, the wall does not go over whole', () => {
    const world = createDestruction({ seed: 2 })
    const id = world.add(gardenWall())
    const events: DestructionEvent[] = []
    world.on('*', (e) => events.push(e))
    // a 3.5 t concrete pole lands against the top of the wall's end at 4 to 6 m/s: some 40 and 60 kJ
    for (const energy of [40000, 60000]) {
      world.hit(id, { type: 'blunt', point: [-4.5, 2.0, 0.07], energy, radius: 0.2, part: 'wall' })
      for (let t = 0; t < 0.5; t += 1 / 60) world.update(1 / 60)
    }
    const breach = events.find((e) => e.type === 'stage' && e.part === 'wall' && e.stage === 2)
    expect(breach?.type === 'stage' && breach.opening ? breach.opening.radius : 0, 'the wall is breached where it was struck').toBeGreaterThan(0)
    expect(world.state(id)!.joints.filter((j) => j.open).map((j) => j.id), 'its 10 m bed and bond beam joint hold').toEqual([])
    expect(events.filter((e) => e.type === 'fracture' && e.part === 'wall'), 'the wall does not crumble whole').toEqual([])
    expect(world.part(id, 'wall')!.status).toBe('damaged')
    expect(events.filter((e) => e.type === 'fracture' && /^(bond_beam|pillar_)/.test(e.part)).map((e) => e.type === 'fracture' && e.part), 'the bond beam and the pillars stand whole').toEqual([])
  })

  it('a pole knocking the bond beam over the end of the wall crushes the beam there: its bed on the wall holds and the beam stays on the wall', () => {
    const world = createDestruction({ seed: 2 })
    const spec = gardenWall()
    // the bond beam as the houses cast it: its concrete in 10 cm blocks round its cage (`MEMBER_CAGE` of game-floorplan-structure), worn where it is struck
    spec.parts = spec.parts.map((p) => (p.id === 'bond_beam' ? { ...p, units: { size: [0.1, 0.1, 0.14], bond: 'stack' as const, mortar: 'concrete' } } : p))
    const id = world.add(spec)
    const events: DestructionEvent[] = []
    world.on('*', (e) => events.push(e))
    for (const energy of [40000, 60000]) {
      world.hit(id, { type: 'blunt', point: [-4.5, 2.35, 0.07], energy, radius: 0.2, part: 'bond_beam' })
      for (let t = 0; t < 1; t += 1 / 60) world.update(1 / 60)
    }
    expect(world.state(id)!.joints.filter((j) => j.open).map((j) => j.id), 'the 10 m bed of the bond beam on the wall holds').toEqual([])
    expect(world.part(id, 'bond_beam')!.status, 'the beam is crushed where it was struck, not broken whole').toBe('damaged')
    expect(world.part(id, 'wall')!.status).not.toBe('collapsed')
  })

  it('a blow on a cast member (a bond beam in blocks round its cage) takes out its blocks where it lands: it is never stripped whole', () => {
    for (const energy of [40000, 60000, 150000]) {
      const world = createDestruction({ seed: 2 })
      const spec = gardenWall()
      spec.parts = spec.parts.map((p) => (p.id === 'bond_beam' ? { ...p, units: { size: [0.1, 0.1, 0.14], bond: 'stack' as const, mortar: 'concrete' } } : p))
      const id = world.add(spec)
      const events: DestructionEvent[] = []
      world.on('*', (e) => events.push(e))
      world.hit(id, { type: 'blunt', point: [-2.5, 2.35, 0.07], energy, radius: 0.2, part: 'bond_beam' })
      for (let t = 0; t < 1; t += 1 / 60) world.update(1 / 60)
      const beam = world.part(id, 'bond_beam')!
      expect(beam.stripped ?? false, `${energy / 1000} kJ: the concrete of the 10 m beam away from the blow is still there`).toBe(false)
      expect(events.some((e) => e.type === 'chip' && e.part === 'bond_beam'), `${energy / 1000} kJ: its blocks come out where it was struck`).toBe(true)
      expect(beam.status, `${energy / 1000} kJ`).toBe('damaged')
      expect(world.state(id)!.joints.filter((j) => j.open).map((j) => j.id), `${energy / 1000} kJ: it stays on its wall and pillars`).toEqual([])
    }
  })
})
