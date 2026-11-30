import { describe, expect, it } from 'vitest'

import { createDestruction } from '../src'
import type { DestructibleSpec, DestructionEvent } from '../src'

// Trim held by its whole back on a part that carries (a tile in its adhesive, a skirting board nailed to the wall) breaks where it is struck: the pieces of
// its material's size around the point come off, the rest stays on the wall. The same plate held by nothing breaks as one, as before.

const WALL = { id: 'wall', material: 'brick', shape: { kind: 'box' as const, size: [3, 2.6, 0.15] as [number, number, number] }, position: [0, 1.3, 0] as [number, number, number], anchored: true, structure: { role: 'wall' as const } }

const plateSpec = (material: string, kind: 'glue' | 'nail' | null): DestructibleSpec => ({
  parts: [
    WALL,
    { id: 'plate', material, shape: { kind: 'box', size: [1.2, 0.3, 0.012] }, position: [0, 0.2, kind ? 0.081 : 0.5] },
  ],
  joints: kind ? [{ id: 'bond', a: 'plate', b: 'wall', kind, strength: 200 }] : [],
})

const setup = (material: string, kind: 'glue' | 'nail' | null) => {
  const world = createDestruction({ seed: 3 })
  const id = world.add(plateSpec(material, kind), { id: 'target' })
  const events: DestructionEvent[] = []
  world.on('*', (event) => events.push(event))
  const plate = () => world.part(id, 'plate')!
  return { world, id, events, plate, mass: plate().mass }
}

describe('a plate bonded to a wall', () => {
  for (const [material, kind] of [['ceramic', 'glue'], ['mdf', 'nail'], ['plywood', 'nail']] as const) {
    it(`of ${material}, ${kind}: a 9 mm round and a rifle round break the pieces at the hit and the plate stays on the wall`, () => {
      const { world, events, plate, mass } = setup(material, kind)
      world.shoot([-0.4, 0.2, 3], [0, 0, -1], 500, 9)
      world.shoot([-0.3, 0.2, 3], [0, 0, -1], 1800, 7.62)
      world.update(0.1)
      expect(plate().status).not.toBe('broken')
      expect(events.some((e) => e.type === 'fracture' && e.part === 'plate')).toBe(false)
      expect(events.some((e) => e.type === 'detach')).toBe(false)
      expect(plate().mass).toBeGreaterThan(mass * 0.6)
      const chips = events.filter((e): e is Extract<DestructionEvent, { type: 'chip' }> => e.type === 'chip' && e.part === 'plate' && !e.torn)
      expect(chips.length).toBeGreaterThan(0)
      for (const chip of chips) expect(Math.abs(chip.center[0] + 0.4)).toBeLessThan(0.3)
    })
  }

  it('a kick knocks out the piece it lands on, not the plate', () => {
    const { world, id, events, plate } = setup('ceramic', 'glue')
    world.hitPart(id, 'plate', { type: 'blunt', point: [0.4, 0.2, 0.088], energy: 400, radius: 0.08, source: 'kick' })
    world.update(0.1)
    expect(events.some((e) => e.type === 'chip' && e.part === 'plate')).toBe(true)
    expect(plate().status).not.toBe('broken')
  })

  it('a blast at its foot takes the stretch it reaches and leaves the far end on the wall', () => {
    const { world, events, plate } = setup('ceramic', 'glue')
    // a small charge (20 kJ): the tile breaks by its own resistance, so a grenade's 100 kJ would take most of this 1.2 m strip
    world.explode([-0.5, 0.15, 0.4], 2e4, 1.2, 'test')
    world.update(0.1)
    const chips = events.filter((e): e is Extract<DestructionEvent, { type: 'chip' }> => e.type === 'chip' && e.part === 'plate')
    expect(chips.length).toBeGreaterThan(0)
    expect(plate().status).not.toBe('broken')
    expect(chips.flatMap((chip) => chip.units ?? [chip]).every((unit) => unit.center[0] < 0.4)).toBe(true)
  })

  it('held by nothing (standing off the wall), the same tile breaks as one under a rifle round, as a loose plate does', () => {
    const { world, plate, events } = setup('ceramic', null)
    world.shoot([-0.4, 0.2, 3], [0, 0, -1], 1800, 7.62)
    world.update(0.1)
    expect(events.some((e) => e.type === 'fracture' && e.part === 'plate')).toBe(true)
    expect(plate().status).toBe('broken')
  })
})

// Revestimentos (floor tiles, baseboard tiles, wall tiles) and paving: one rule, by the material. A ceramic plate does not crater under a round, it shatters: the
// piece of its own size it is struck on breaks off whole, in shards; a blast breaks a bonded plate by its own resistance, crushing it on what carries it.

const SLAB = { id: 'slab', material: 'concrete', shape: { kind: 'box' as const, size: [3, 0.12, 3] as [number, number, number] }, position: [0, -0.06, 0] as [number, number, number], anchored: true, structure: { role: 'slab' as const } }

/** A ceramic floor tile in its mortar on a slab, a wall tile (azulejo) in its mortar on a wall, a baseboard tile in its adhesive: 8 mm of glazed ceramic each. */
const COVERINGS = {
  floor_tile: { carrier: SLAB, plate: { id: 'plate', material: 'ceramic', shape: { kind: 'box' as const, size: [0.6, 0.012, 0.6] as [number, number, number] }, position: [0, 0.006, 0] as [number, number, number] }, joint: 'mortar' as const, shot: { from: [0.05, 2, 0.05] as [number, number, number], dir: [0, -1, 0] as [number, number, number] } },
  wall_tile: { carrier: WALL, plate: { id: 'plate', material: 'ceramic', shape: { kind: 'box' as const, size: [0.3, 0.6, 0.012] as [number, number, number] }, position: [0, 1.4, 0.081] as [number, number, number] }, joint: 'mortar' as const, shot: { from: [0.03, 1.45, 3] as [number, number, number], dir: [0, 0, -1] as [number, number, number] } },
  baseboard: { carrier: WALL, plate: { id: 'plate', material: 'ceramic', shape: { kind: 'box' as const, size: [0.6, 0.3, 0.012] as [number, number, number] }, position: [0, 0.2, 0.081] as [number, number, number] }, joint: 'glue' as const, shot: { from: [0.05, 0.2, 3] as [number, number, number], dir: [0, 0, -1] as [number, number, number] } },
} as const

describe('a ceramic covering bonded on what carries it (floor tile, wall tile, baseboard)', () => {
  for (const [name, c] of Object.entries(COVERINGS)) {
    it(`${name}: a rifle round breaks off the whole piece of ceramic it lands on, in shards, not a crater a round wide`, () => {
      const world = createDestruction({ seed: 5 })
      const id = world.add({ parts: [c.carrier, c.plate], joints: [{ id: 'bond', a: 'plate', b: c.carrier.id, kind: c.joint, strength: 200 }] }, { id: 'target' })
      const events: DestructionEvent[] = []
      world.on('*', (event) => events.push(event))
      world.shoot(c.shot.from, c.shot.dir, 1800, 7.62)
      world.update(0.1)
      const chips = events.filter((e): e is Extract<DestructionEvent, { type: 'chip' }> => e.type === 'chip' && e.part === 'plate')
      expect(chips.length).toBeGreaterThan(0)
      // the piece is the ceramic's own size (its fragment size, about 12 cm), across the face, not the few centimetres of a crater
      const face = (chip: (typeof chips)[number]) => [...chip.size].sort((a, b) => b - a).slice(0, 2)
      for (const chip of chips) for (const side of face(chip)) expect(side, name).toBeGreaterThan(0.1)
      const shards = chips.flatMap((chip) => chip.fragments)
      expect(shards.length).toBeGreaterThan(0)
      expect(shards.every((f) => f.material === 'ceramic' && f.shape === 'shard')).toBe(true)
      expect(world.part(id, 'plate')!.status).not.toBe('broken')
    })
  }
})

describe('a concrete paving slab in its mortar on the ground (a sidewalk)', () => {
  it('under a 40 mm grenade bursting over it breaks by its own resistance where the blast reaches, not only within a hand of the burst', () => {
    const GROUND = { id: 'ground', material: 'concrete', shape: { kind: 'box' as const, size: [4, 0.5, 4] as [number, number, number] }, position: [0, -0.25, 0] as [number, number, number], anchored: true, structure: { role: 'foundation' as const } }
    const paving = { id: 'plate', material: 'concrete', shape: { kind: 'box' as const, size: [1.24, 0.045, 0.6] as [number, number, number] }, position: [0, 0.0225, 0] as [number, number, number] }
    const world = createDestruction({ seed: 5 })
    const id = world.add({ parts: [GROUND, paving], joints: [{ id: 'bond', a: 'plate', b: 'ground', kind: 'mortar', strength: 200 }] }, { id: 'target' })
    const events: DestructionEvent[] = []
    world.on('*', (event) => events.push(event))
    // the M32's round (m79_40mm: 102 kJ) bursting 7 cm over the slab
    world.explode([0.1, 0.115, 0.05], 102400, 4, 'test')
    world.update(0.1)
    const units = events.flatMap((e) => (e.type === 'chip' && e.part === 'plate' ? (e.units ?? [e]) : []))
    // the 45 g charge breaks the 4.5 cm slab over a few of its 25 cm pieces, the crater of a grenade on a sidewalk
    expect(units.length).toBeGreaterThanOrEqual(5)
    expect(world.part(id, 'plate')!.status).not.toBe('broken')
  })
})
