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
    world.explode([-0.5, 0.15, 0.4], 1e5, 1.2, 'test')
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
